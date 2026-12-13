# Uploaded profile pictures
#
# The picture is re-encoded on upload: it is cropped to a square, shrunk to
# AVATAR_SIZE and saved as WebP. Saving a fresh copy also drops the metadata of
# the original file, such as the GPS location a phone camera writes into it.

from datetime import datetime, timezone
from io import BytesIO
from uuid import UUID

from fastapi import APIRouter, Depends, File, HTTPException, Response, UploadFile
from PIL import Image, ImageOps, UnidentifiedImageError
from sqlalchemy.orm import Session

from database import get_db
from security import authorize_owner, get_current_user
import models
import schemas

router = APIRouter(prefix="/users", tags=["avatars"])

protected = [Depends(get_current_user)]

MAX_UPLOAD_BYTES = 2 * 1024 * 1024
# Checked before decoding, so a small file that claims huge dimensions cannot
# make the server allocate gigabytes of memory.
MAX_PIXELS = 40_000_000
ALLOWED_FORMATS = {"PNG", "JPEG", "WEBP"}
AVATAR_SIZE = (256, 256)
AVATAR_CONTENT_TYPE = "image/webp"


def get_existing_user(db: Session, user_id: UUID) -> models.User:
    user = db.query(models.User).filter(models.User.id == user_id).first()

    if user is None:
        raise HTTPException(status_code=404, detail="User not found")

    return user


def to_avatar_webp(data: bytes) -> bytes:
    """Validates an uploaded picture and returns it as a small square WebP."""
    try:
        image = Image.open(BytesIO(data))
    except UnidentifiedImageError:
        raise HTTPException(status_code=415, detail="File is not a supported image")

    if image.format not in ALLOWED_FORMATS:
        raise HTTPException(status_code=415, detail="Only PNG, JPEG and WebP images are allowed")

    width, height = image.size
    if width * height > MAX_PIXELS:
        raise HTTPException(status_code=413, detail="Image dimensions are too large")

    try:
        image.load()
    except (OSError, Image.DecompressionBombError):
        raise HTTPException(status_code=415, detail="Image file is damaged")

    # Phone photos are often stored sideways with a rotation flag; apply it.
    image = ImageOps.exif_transpose(image)
    image = image.convert("RGBA" if image.mode in ("RGBA", "LA", "P") else "RGB")
    image = ImageOps.fit(image, AVATAR_SIZE, Image.Resampling.LANCZOS)

    output = BytesIO()
    image.save(output, format="WEBP", quality=85)
    return output.getvalue()


# Public on purpose: an <img> tag cannot send the login token, user ids are not
# guessable, and a profile picture is meant to be shown.
@router.get(
    "/{user_id}/avatar",
    response_class=Response,
    responses={200: {"content": {AVATAR_CONTENT_TYPE: {}}}, 404: {}},
)
def get_avatar(user_id: UUID, db: Session = Depends(get_db)):
    """Returns the user's uploaded picture. Add ?v=<avatar_updated_at> to the URL
    so that a new upload is not served from the browser cache."""
    avatar = db.query(models.UserAvatar).filter(models.UserAvatar.user_id == user_id).first()

    if avatar is None:
        raise HTTPException(status_code=404, detail="Avatar not found")

    return Response(
        content=avatar.image,
        media_type=avatar.content_type,
        headers={"Cache-Control": "public, max-age=86400"},
    )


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
    user = get_existing_user(db, user_id)

    # One byte over the limit is enough to know the file is too large.
    data = file.file.read(MAX_UPLOAD_BYTES + 1)
    if len(data) > MAX_UPLOAD_BYTES:
        raise HTTPException(status_code=413, detail="Image is larger than 2 MB")

    image = to_avatar_webp(data)
    now = datetime.now(timezone.utc)

    if user.avatar is None:
        user.avatar = models.UserAvatar(image=image, content_type=AVATAR_CONTENT_TYPE)
    else:
        user.avatar.image = image
        user.avatar.content_type = AVATAR_CONTENT_TYPE

    user.avatar.updated_at = now
    user.avatar_updated_at = now
    user.avatar_icon = None

    db.commit()
    db.refresh(user)
    return user


@router.delete("/{user_id}/avatar", status_code=204, dependencies=protected)
def delete_avatar(
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Removes the uploaded picture. Succeeds also when there is none."""
    authorize_owner(current_user, user_id)
    user = get_existing_user(db, user_id)

    user.avatar = None
    user.avatar_updated_at = None
    db.commit()

    return Response(status_code=204)
