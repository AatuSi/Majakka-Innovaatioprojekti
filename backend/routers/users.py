# User endpoints

import io
from datetime import datetime, timezone
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from database import get_db
from security import authorize_owner, get_current_user, is_admin, password_hasher
import models
import schemas

router = APIRouter(prefix="/users", tags=["users"])

protected = [Depends(get_current_user)]


def duplicate_account_error(error: IntegrityError) -> HTTPException:
    if error.orig.diag.constraint_name == "users_email_lower_key":
        return HTTPException(status_code=409, detail="Email already exists")

    return HTTPException(status_code=409, detail="Username already exists")


@router.get("", response_model=list[schemas.UserSummary], dependencies=protected)
def list_users(db: Session = Depends(get_db)):
    return db.query(models.User).order_by(models.User.username).all()


@router.get("/{user_id}", response_model=schemas.UserResponse, dependencies=protected)
def get_user(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    authorize_owner(current_user, user_id)

    user = db.query(models.User).filter(models.User.id == user_id).first()

    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    return user


@router.post("", status_code=201, response_model=schemas.UserResponse)
def create_user(user: schemas.UserCreate, db: Session = Depends(get_db)):
    # Registering is public, so it only ever creates a regular user. Teachers
    # and admins get their role from an admin through PUT /users/{id}.
    if user.role not in (None, schemas.UserRole.USER):
        raise HTTPException(status_code=403, detail="Not allowed")

    hashed_password = password_hasher.hash(user.password)

    db_user = models.User(
        username=user.username,
        password_hash=hashed_password,
        role=models.UserRole.USER,
        first_name=user.first_name,
        last_name=user.last_name,
        email=user.email,
    )

    db.add(db_user)

    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise duplicate_account_error(error)

    db.refresh(db_user)
    return db_user


@router.put("/{user_id}", response_model=schemas.UserResponse, dependencies=protected)
def update_user(
    user_id: UUID,
    user: schemas.UserUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    authorize_owner(current_user, user_id)

    if user.role is not None and not is_admin(current_user):
        raise HTTPException(status_code=403, detail="Not allowed")

    db_user = db.query(models.User).filter(models.User.id == user_id).first()

    if db_user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if user.username is not None:
        db_user.username = user.username

    if user.role is not None:
        db_user.role = user.role

    for field in ("first_name", "last_name", "email", "avatar_icon"):
        if field in user.model_fields_set:
            setattr(db_user, field, getattr(user, field))

    try:
        db.commit()
    except IntegrityError as error:
        db.rollback()
        raise duplicate_account_error(error)

    db.refresh(db_user)
    return db_user


# A wrong current password is a 400, not a 401: the session itself is valid, and
# the frontend treats a 401 as an expired session and logs the user out.
@router.post("/{user_id}/password", status_code=204, dependencies=protected)
def change_password(
    user_id: UUID,
    passwords: schemas.PasswordChange,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    authorize_owner(current_user, user_id)

    db_user = db.query(models.User).filter(models.User.id == user_id).first()

    if db_user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if not password_hasher.verify(passwords.current_password, db_user.password_hash):
        raise HTTPException(status_code=400, detail="Current password is incorrect")

    db_user.password_hash = password_hasher.hash(passwords.new_password)
    db.commit()

    return Response(status_code=204)


@router.delete("/{user_id}", status_code=204, dependencies=protected)
def delete_user(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    authorize_owner(current_user, user_id)

    user = db.query(models.User).filter(models.User.id == user_id).first()

    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    db.delete(user)
    db.commit()

    return Response(status_code=204)



# --- Profile pictures ---

AVATAR_MAX_BYTES = 2 * 1024 * 1024
AVATAR_SIZE = 256
AVATAR_TYPES = {"image/png", "image/jpeg", "image/webp"}
AVATAR_FORMATS = {"PNG", "JPEG", "WEBP"}
# Refuse decompression bombs: a small file that expands to a huge image.
AVATAR_MAX_PIXELS = 40_000_000


def encode_avatar(data: bytes) -> bytes:
    """Crops the picture to a square and re-encodes it as a 256x256 WebP.

    Re-encoding also drops metadata such as a photo's GPS location, and means
    only pixels we produced ourselves are ever served back.
    """
    try:
        with Image.open(io.BytesIO(data)) as image:
            if image.format not in AVATAR_FORMATS:
                raise HTTPException(status_code=415, detail="Unsupported image type")

            if image.width * image.height > AVATAR_MAX_PIXELS:
                raise HTTPException(status_code=413, detail="Image is too large")

            image = ImageOps.exif_transpose(image)
            image = image.convert("RGBA" if "A" in image.getbands() else "RGB")
            image = ImageOps.fit(image, (AVATAR_SIZE, AVATAR_SIZE), Image.Resampling.LANCZOS)

            output = io.BytesIO()
            image.save(output, format="WEBP", quality=85)
            return output.getvalue()
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError):
        raise HTTPException(status_code=415, detail="Unsupported image type")


@router.put("/{user_id}/avatar", response_model=schemas.UserResponse, dependencies=protected)
def upload_avatar(
    user_id: UUID,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Saves a PNG, JPEG or WebP picture (max 2 MB) as the user's avatar and
    makes it the active one by clearing avatar_icon."""
    authorize_owner(current_user, user_id)

    db_user = db.query(models.User).filter(models.User.id == user_id).first()

    if db_user is None:
        raise HTTPException(status_code=404, detail="User not found")

    if file.content_type not in AVATAR_TYPES:
        raise HTTPException(status_code=415, detail="Unsupported image type")

    # One byte over the limit is enough to know it is too large.
    data = file.file.read(AVATAR_MAX_BYTES + 1)

    if len(data) > AVATAR_MAX_BYTES:
        raise HTTPException(status_code=413, detail="Image is too large")

    image = encode_avatar(data)

    if db_user.avatar is None:
        db_user.avatar = models.UserAvatar(image=image)
    else:
        db_user.avatar.image = image

    db_user.avatar_icon = None
    db_user.avatar_updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(db_user)
    return db_user


@router.get(
    "/{user_id}/avatar",
    response_class=Response,
    responses={
        200: {"content": {"image/webp": {}}},
        404: {"description": "Not Found"},
    },
)
def get_avatar(user_id: UUID, db: Session = Depends(get_db)):
    """Returns the user's uploaded picture. Add ?v=<avatar_updated_at> to the URL
    so that a new upload is not served from the browser cache."""
    avatar = (
        db.query(models.UserAvatar)
        .filter(models.UserAvatar.user_id == user_id)
        .first()
    )

    if avatar is None:
        raise HTTPException(status_code=404, detail="Avatar not found")

    # Public, so <img> can load it without a token. A new upload changes the
    # ?v= in the URL, so the cached copy never has to be revalidated.
    return Response(
        content=avatar.image,
        media_type="image/webp",
        headers={"Cache-Control": "public, max-age=31536000, immutable"},
    )


@router.delete("/{user_id}/avatar", status_code=204, dependencies=protected)
def delete_avatar(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Removes the uploaded picture. Succeeds also when there is none."""
    authorize_owner(current_user, user_id)

    db_user = db.query(models.User).filter(models.User.id == user_id).first()

    if db_user is None:
        raise HTTPException(status_code=404, detail="User not found")

    db_user.avatar = None
    db_user.avatar_updated_at = None
    db.commit()

    return Response(status_code=204)
