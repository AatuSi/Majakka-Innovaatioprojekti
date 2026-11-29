import io

from PIL import Image

from routers.users import AVATAR_MAX_BYTES


def make_user(client, username):
    user = client.post(
        "/users",
        json={"username": username, "password": "secret123"},
    ).json()
    token = client.post(
        "/auth/login",
        json={"username": username, "password": "secret123"},
    ).json()["access_token"]

    return {**user, "headers": {"Authorization": f"Bearer {token}"}}


def image_bytes(size=(400, 300), format="PNG", **save_options):
    output = io.BytesIO()
    Image.new("RGB", size, (29, 144, 244)).save(output, format=format, **save_options)
    return output.getvalue()


def upload(client, user, data, content_type="image/png", owner=None):
    return client.put(
        f"/users/{(owner or user)['id']}/avatar",
        files={"file": ("avatar", data, content_type)},
        headers=user["headers"],
    )


def test_upload_saves_a_square_webp(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, alice, image_bytes())

    assert response.status_code == 200
    assert response.json()["avatar_updated_at"] is not None

    picture = anon_client.get(f"/users/{alice['id']}/avatar")
    assert picture.status_code == 200
    assert picture.headers["content-type"] == "image/webp"

    with Image.open(io.BytesIO(picture.content)) as image:
        assert image.format == "WEBP"
        assert image.size == (256, 256)


def test_upload_clears_the_chosen_icon(anon_client):
    alice = make_user(anon_client, "alice")
    anon_client.put(
        f"/users/{alice['id']}",
        json={"avatar_icon": "graduation-cap"},
        headers=alice["headers"],
    )

    response = upload(anon_client, alice, image_bytes())

    assert response.json()["avatar_icon"] is None


def test_upload_drops_photo_metadata(anon_client):
    alice = make_user(anon_client, "alice")
    exif = Image.Exif()
    exif[0x010F] = "Camera maker"

    upload(anon_client, alice, image_bytes(format="JPEG", exif=exif), "image/jpeg")

    picture = anon_client.get(f"/users/{alice['id']}/avatar")
    with Image.open(io.BytesIO(picture.content)) as image:
        assert not image.getexif()


def test_new_upload_replaces_the_old_one(anon_client):
    alice = make_user(anon_client, "alice")
    first = upload(anon_client, alice, image_bytes()).json()["avatar_updated_at"]

    second = upload(anon_client, alice, image_bytes((100, 100))).json()["avatar_updated_at"]

    assert second > first
    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 200


def test_upload_rejects_a_type_that_is_not_allowed(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, alice, image_bytes(format="GIF"), "image/gif")

    assert response.status_code == 415


def test_upload_rejects_a_file_that_only_claims_to_be_an_image(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, alice, b"<html>not a picture</html>")

    assert response.status_code == 415


def test_upload_rejects_a_mislabelled_format(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, alice, image_bytes(format="GIF"), "image/png")

    assert response.status_code == 415


def test_upload_rejects_a_file_over_two_megabytes(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, alice, b"\0" * (AVATAR_MAX_BYTES + 1))

    assert response.status_code == 413


def test_cannot_upload_for_another_user(anon_client):
    alice = make_user(anon_client, "alice")
    bob = make_user(anon_client, "bob")

    response = upload(anon_client, bob, image_bytes(), owner=alice)

    assert response.status_code == 403
    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 404


def test_upload_requires_login(anon_client):
    alice = make_user(anon_client, "alice")

    response = upload(anon_client, {**alice, "headers": {}}, image_bytes())

    assert response.status_code == 401


def test_missing_avatar_returns_not_found(anon_client):
    alice = make_user(anon_client, "alice")

    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 404


def test_delete_removes_the_picture(anon_client):
    alice = make_user(anon_client, "alice")
    upload(anon_client, alice, image_bytes())

    response = anon_client.delete(f"/users/{alice['id']}/avatar", headers=alice["headers"])

    assert response.status_code == 204
    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 404
    user = anon_client.get(f"/users/{alice['id']}", headers=alice["headers"]).json()
    assert user["avatar_updated_at"] is None


def test_delete_without_a_picture_succeeds(anon_client):
    alice = make_user(anon_client, "alice")

    response = anon_client.delete(f"/users/{alice['id']}/avatar", headers=alice["headers"])

    assert response.status_code == 204


def test_cannot_delete_another_users_picture(anon_client):
    alice = make_user(anon_client, "alice")
    bob = make_user(anon_client, "bob")
    upload(anon_client, alice, image_bytes())

    response = anon_client.delete(f"/users/{alice['id']}/avatar", headers=bob["headers"])

    assert response.status_code == 403
    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 200


def test_deleting_the_user_deletes_the_picture(anon_client):
    alice = make_user(anon_client, "alice")
    upload(anon_client, alice, image_bytes())

    anon_client.delete(f"/users/{alice['id']}", headers=alice["headers"])

    assert anon_client.get(f"/users/{alice['id']}/avatar").status_code == 404
