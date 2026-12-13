# Tests for uploaded profile pictures.

from io import BytesIO
from uuid import UUID

from PIL import Image

from main import app
import models
from security import get_current_user

MISSING_UUID = "00000000-0000-0000-0000-000000000000"


def make_image(format="PNG", size=(400, 300), color=(29, 144, 244), **save_options):
    output = BytesIO()
    Image.new("RGB", size, color).save(output, format=format, **save_options)
    return output.getvalue()


def upload(client, user_id, data, filename="avatar.png", content_type="image/png"):
    return client.put(
        f"/users/{user_id}/avatar",
        files={"file": (filename, data, content_type)},
    )


def login_as(user):
    """Makes the following requests run as the given regular user."""
    app.dependency_overrides[get_current_user] = lambda: models.User(
        id=UUID(user["id"]),
        role=models.UserRole.USER,
    )


def create_user(client, username):
    response = client.post("/users", json={"username": username, "password": "secret123"})
    assert response.status_code == 201
    return response.json()


def test_upload_saves_square_webp_and_clears_icon(client, created_user):
    client.put(f"/users/{created_user['id']}", json={"avatar_icon": "graduation-cap"})

    response = upload(client, created_user["id"], make_image())

    assert response.status_code == 200
    data = response.json()
    assert data["avatar_icon"] is None
    assert data["avatar_updated_at"] is not None

    picture = client.get(f"/users/{created_user['id']}/avatar")
    assert picture.status_code == 200
    assert picture.headers["content-type"] == "image/webp"
    image = Image.open(BytesIO(picture.content))
    assert image.format == "WEBP"
    assert image.size == (256, 256)


def test_user_response_shows_avatar_timestamp(client, created_user):
    assert client.get(f"/users/{created_user['id']}").json()["avatar_updated_at"] is None

    upload(client, created_user["id"], make_image())

    assert client.get(f"/users/{created_user['id']}").json()["avatar_updated_at"] is not None


def test_upload_accepts_jpeg_and_webp(client, created_user):
    jpeg = upload(client, created_user["id"], make_image("JPEG"), "a.jpg", "image/jpeg")
    webp = upload(client, created_user["id"], make_image("WEBP"), "a.webp", "image/webp")

    assert jpeg.status_code == 200
    assert webp.status_code == 200


def test_new_upload_replaces_old_one(client, created_user):
    first = upload(client, created_user["id"], make_image(color=(255, 0, 0))).json()
    second = upload(client, created_user["id"], make_image(color=(0, 255, 0))).json()

    assert second["avatar_updated_at"] > first["avatar_updated_at"]
    picture = Image.open(BytesIO(client.get(f"/users/{created_user['id']}/avatar").content))
    red, green, _ = picture.convert("RGB").getpixel((128, 128))
    assert green > red


def test_upload_drops_photo_metadata(client, created_user):
    exif = Image.Exif()
    exif[0x010F] = "PhoneMaker"  # camera make, standing in for GPS and other metadata
    original = make_image("JPEG", exif=exif.tobytes())
    assert b"PhoneMaker" in original

    upload(client, created_user["id"], original, "a.jpg", "image/jpeg")

    picture = client.get(f"/users/{created_user['id']}/avatar").content
    assert b"PhoneMaker" not in picture


def test_upload_rejects_files_that_are_not_images(client, created_user):
    response = upload(client, created_user["id"], b"not an image", "a.png", "image/png")

    assert response.status_code == 415
    assert client.get(f"/users/{created_user['id']}/avatar").status_code == 404


def test_upload_rejects_other_image_formats(client, created_user):
    response = upload(client, created_user["id"], make_image("GIF"), "a.gif", "image/gif")

    assert response.status_code == 415


def test_upload_rejects_too_large_file(client, created_user):
    response = upload(client, created_user["id"], b"0" * (2 * 1024 * 1024 + 1))

    assert response.status_code == 413


def test_upload_rejects_huge_dimensions(client, created_user):
    # A tiny file can claim enormous dimensions; it must be refused before decoding.
    huge = make_image("PNG", size=(8000, 6000), color=(0, 0, 0))

    response = upload(client, created_user["id"], huge)

    assert response.status_code == 413


def test_upload_to_missing_user_returns_not_found(client):
    response = upload(client, MISSING_UUID, make_image())

    assert response.status_code == 404


def test_user_cannot_change_another_users_avatar(client):
    alice = create_user(client, "alice")
    bob = create_user(client, "bob")
    login_as(alice)

    assert upload(client, bob["id"], make_image()).status_code == 403
    assert client.delete(f"/users/{bob['id']}/avatar").status_code == 403


def test_user_can_change_own_avatar(client):
    alice = create_user(client, "alice")
    login_as(alice)

    assert upload(client, alice["id"], make_image()).status_code == 200


def test_upload_requires_login(anon_client):
    alice = create_user(anon_client, "alice")

    response = upload(anon_client, alice["id"], make_image())

    assert response.status_code == 401


def test_viewing_avatar_is_public(client, anon_client):
    alice = create_user(client, "alice")
    upload(client, alice["id"], make_image())
    app.dependency_overrides.pop(get_current_user)

    response = anon_client.get(f"/users/{alice['id']}/avatar")

    assert response.status_code == 200


def test_missing_avatar_returns_not_found(client, created_user):
    response = client.get(f"/users/{created_user['id']}/avatar")

    assert response.status_code == 404


def test_delete_removes_picture(client, created_user):
    upload(client, created_user["id"], make_image())

    response = client.delete(f"/users/{created_user['id']}/avatar")

    assert response.status_code == 204
    assert client.get(f"/users/{created_user['id']}/avatar").status_code == 404
    assert client.get(f"/users/{created_user['id']}").json()["avatar_updated_at"] is None
    # Deleting again is fine.
    assert client.delete(f"/users/{created_user['id']}/avatar").status_code == 204


def test_choosing_icon_keeps_picture_for_switching_back(client, created_user):
    upload(client, created_user["id"], make_image())

    data = client.put(f"/users/{created_user['id']}", json={"avatar_icon": "user"}).json()

    assert data["avatar_icon"] == "user"
    assert data["avatar_updated_at"] is not None
    assert client.get(f"/users/{created_user['id']}/avatar").status_code == 200


def test_deleting_user_deletes_picture(client, created_user):
    upload(client, created_user["id"], make_image())

    assert client.delete(f"/users/{created_user['id']}").status_code == 204

    assert client.get(f"/users/{created_user['id']}/avatar").status_code == 404
