import pytest

from database import SessionLocal
import models
from routers.classrooms import JOIN_CODE_ALPHABET

# Everything here runs with real tokens, because who may see what is the point.


def set_role(user_id, role):
    with SessionLocal() as db:
        db.query(models.User).filter(models.User.id == user_id).update({"role": role})
        db.commit()


def make_user(client, username, role=models.UserRole.USER, **details):
    user = client.post(
        "/users",
        json={"username": username, "password": "secret123", **details},
    ).json()

    if role != models.UserRole.USER:
        set_role(user["id"], role)

    token = client.post(
        "/auth/login",
        json={"username": username, "password": "secret123"},
    ).json()["access_token"]

    return {**user, "headers": {"Authorization": f"Bearer {token}"}}


@pytest.fixture
def admin(anon_client):
    return make_user(anon_client, "admin", models.UserRole.ADMIN)


@pytest.fixture
def teacher(anon_client):
    return make_user(anon_client, "teacher", models.UserRole.TEACHER, first_name="Tiina", last_name="Opettaja")


@pytest.fixture
def student(anon_client):
    return make_user(anon_client, "student")


def create_classroom(client, teacher, name="7A"):
    response = client.post("/classrooms", json={"name": name}, headers=teacher["headers"])
    assert response.status_code == 201
    return response.json()


def join(client, user, code):
    return client.post("/classrooms/join", json={"code": code}, headers=user["headers"])


# --- Creating and managing ---


def test_teacher_creates_a_classroom(anon_client, teacher):
    classroom = create_classroom(anon_client, teacher, "  7A  ")

    assert classroom["name"] == "7A"
    assert classroom["teacher_id"] == teacher["id"]
    assert classroom["student_count"] == 0
    assert len(classroom["join_code"]) == 6
    assert set(classroom["join_code"]) <= set(JOIN_CODE_ALPHABET)


def test_join_codes_differ(anon_client, teacher):
    codes = {create_classroom(anon_client, teacher, f"class {i}")["join_code"] for i in range(5)}

    assert len(codes) == 5


@pytest.mark.parametrize("role", [models.UserRole.USER, models.UserRole.ADMIN])
def test_only_teachers_create_classrooms(anon_client, role):
    user = make_user(anon_client, "someone", role)

    response = anon_client.post("/classrooms", json={"name": "7A"}, headers=user["headers"])

    assert response.status_code == 403


def test_classroom_name_cannot_be_blank(anon_client, teacher):
    response = anon_client.post("/classrooms", json={"name": "   "}, headers=teacher["headers"])

    assert response.status_code == 422


def test_teacher_lists_only_own_classrooms(anon_client, teacher):
    other = make_user(anon_client, "other-teacher", models.UserRole.TEACHER)
    mine = create_classroom(anon_client, teacher, "mine")
    create_classroom(anon_client, other, "theirs")

    response = anon_client.get("/classrooms", headers=teacher["headers"])

    assert [c["id"] for c in response.json()] == [mine["id"]]


def test_admin_lists_every_classroom(anon_client, admin, teacher):
    other = make_user(anon_client, "other-teacher", models.UserRole.TEACHER)
    create_classroom(anon_client, teacher, "first")
    create_classroom(anon_client, other, "second")

    response = anon_client.get("/classrooms", headers=admin["headers"])

    assert [c["name"] for c in response.json()] == ["first", "second"]


def test_student_cannot_list_classrooms(anon_client, student):
    response = anon_client.get("/classrooms", headers=student["headers"])

    assert response.status_code == 403


def test_teacher_renames_a_classroom(anon_client, teacher):
    classroom = create_classroom(anon_client, teacher)

    response = anon_client.put(
        f"/classrooms/{classroom['id']}",
        json={"name": "7B"},
        headers=teacher["headers"],
    )

    assert response.status_code == 200
    assert response.json()["name"] == "7B"


@pytest.mark.parametrize(
    "method, path, body",
    [
        ("GET", "", None),
        ("PUT", "", {"name": "hijacked"}),
        ("DELETE", "", None),
        ("POST", "/join-code", None),
        ("GET", "/analytics", None),
    ],
)
def test_other_users_cannot_manage_the_classroom(anon_client, teacher, student, method, path, body):
    other = make_user(anon_client, "other-teacher", models.UserRole.TEACHER)
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])

    for outsider in (other, student):
        response = anon_client.request(
            method,
            f"/classrooms/{classroom['id']}{path}",
            json=body,
            headers=outsider["headers"],
        )
        assert response.status_code == 403

    # And nothing changed.
    after = anon_client.get(f"/classrooms/{classroom['id']}", headers=teacher["headers"]).json()
    assert after == {**classroom, "student_count": 1}


def test_admin_can_open_any_classroom(anon_client, admin, teacher):
    classroom = create_classroom(anon_client, teacher)

    response = anon_client.get(f"/classrooms/{classroom['id']}/analytics", headers=admin["headers"])

    assert response.status_code == 200


def test_missing_classroom_returns_not_found(anon_client, teacher):
    response = anon_client.get(
        "/classrooms/00000000-0000-0000-0000-000000000000",
        headers=teacher["headers"],
    )

    assert response.status_code == 404


def test_new_join_code_replaces_the_old_one(anon_client, teacher, student):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])

    response = anon_client.post(f"/classrooms/{classroom['id']}/join-code", headers=teacher["headers"])

    assert response.status_code == 200
    new_code = response.json()["join_code"]
    assert new_code != classroom["join_code"]
    assert response.json()["student_count"] == 1
    late = make_user(anon_client, "late")
    assert join(anon_client, late, classroom["join_code"]).status_code == 404
    assert join(anon_client, late, new_code).status_code == 201


def test_deleting_a_classroom_keeps_quiz_attempts(anon_client, teacher, student, quiz):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])
    play(anon_client, student, quiz, [0])

    response = anon_client.delete(f"/classrooms/{classroom['id']}", headers=teacher["headers"])

    assert response.status_code == 204
    assert anon_client.get("/classrooms/joined", headers=student["headers"]).json() == []
    assert len(anon_client.get("/quiz-attempts/history", headers=student["headers"]).json()) == 1


def test_deleting_the_teacher_deletes_their_classrooms(anon_client, admin, teacher, student):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])

    anon_client.delete(f"/users/{teacher['id']}", headers=admin["headers"])

    assert anon_client.get("/classrooms", headers=admin["headers"]).json() == []
    assert anon_client.get("/classrooms/joined", headers=student["headers"]).json() == []


# --- Joining and leaving ---


def test_student_joins_with_the_code(anon_client, teacher, student):
    classroom = create_classroom(anon_client, teacher)

    response = join(anon_client, student, classroom["join_code"])

    assert response.status_code == 201
    joined = response.json()
    assert joined["id"] == classroom["id"]
    assert joined["name"] == "7A"
    assert joined["teacher_name"] == "Tiina Opettaja"
    assert "join_code" not in joined
    assert anon_client.get(f"/classrooms/{classroom['id']}", headers=teacher["headers"]).json()["student_count"] == 1


def test_join_code_ignores_case_spaces_and_dashes(anon_client, teacher, student):
    code = create_classroom(anon_client, teacher)["join_code"]
    typed = f" {code[:3].lower()}-{code[3:]} "

    assert join(anon_client, student, typed).status_code == 201


def test_teacher_name_falls_back_to_username(anon_client, student):
    teacher = make_user(anon_client, "nameless", models.UserRole.TEACHER)
    code = create_classroom(anon_client, teacher)["join_code"]

    assert join(anon_client, student, code).json()["teacher_name"] == "nameless"


def test_wrong_code_returns_not_found(anon_client, teacher, student):
    create_classroom(anon_client, teacher)

    assert join(anon_client, student, "ZZZZZZ").status_code == 404


def test_joining_twice_is_a_conflict(anon_client, teacher, student):
    code = create_classroom(anon_client, teacher)["join_code"]
    join(anon_client, student, code)

    assert join(anon_client, student, code).status_code == 409


def test_teacher_cannot_join_own_classroom(anon_client, teacher):
    code = create_classroom(anon_client, teacher)["join_code"]

    assert join(anon_client, teacher, code).status_code == 400


def test_student_lists_joined_classrooms_newest_first(anon_client, teacher, student):
    first = create_classroom(anon_client, teacher, "first")
    second = create_classroom(anon_client, teacher, "second")
    join(anon_client, student, first["join_code"])
    join(anon_client, student, second["join_code"])

    response = anon_client.get("/classrooms/joined", headers=student["headers"])

    assert [c["name"] for c in response.json()] == ["second", "first"]


def test_student_leaves_a_classroom(anon_client, teacher, student):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])

    response = anon_client.delete(f"/classrooms/joined/{classroom['id']}", headers=student["headers"])

    assert response.status_code == 204
    assert anon_client.get("/classrooms/joined", headers=student["headers"]).json() == []
    assert anon_client.delete(
        f"/classrooms/joined/{classroom['id']}", headers=student["headers"]
    ).status_code == 404


def test_teacher_removes_a_student(anon_client, teacher, student, quiz):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])
    play(anon_client, student, quiz, [0])

    response = anon_client.delete(
        f"/classrooms/{classroom['id']}/members/{student['id']}",
        headers=teacher["headers"],
    )

    assert response.status_code == 204
    assert analytics(anon_client, teacher, classroom)["students"] == []
    # The student's own results stay.
    assert len(anon_client.get("/quiz-attempts/history", headers=student["headers"]).json()) == 1


def test_removing_a_non_member_returns_not_found(anon_client, teacher, student):
    classroom = create_classroom(anon_client, teacher)

    response = anon_client.delete(
        f"/classrooms/{classroom['id']}/members/{student['id']}",
        headers=teacher["headers"],
    )

    assert response.status_code == 404


def test_student_cannot_remove_others(anon_client, teacher, student):
    classroom = create_classroom(anon_client, teacher)
    other = make_user(anon_client, "other")
    join(anon_client, student, classroom["join_code"])
    join(anon_client, other, classroom["join_code"])

    response = anon_client.delete(
        f"/classrooms/{classroom['id']}/members/{other['id']}",
        headers=student["headers"],
    )

    assert response.status_code == 403


# --- A teacher who loses the role ---


def test_demoted_teachers_classrooms_are_hidden_until_promoted_again(anon_client, admin, teacher, student):
    classroom = create_classroom(anon_client, teacher)
    join(anon_client, student, classroom["join_code"])
    set_role(teacher["id"], models.UserRole.USER)

    assert anon_client.get("/classrooms", headers=teacher["headers"]).status_code == 403
    assert anon_client.get(f"/classrooms/{classroom['id']}", headers=teacher["headers"]).status_code == 403
    assert anon_client.get("/classrooms/joined", headers=student["headers"]).json() == []
    assert join(anon_client, make_user(anon_client, "late"), classroom["join_code"]).status_code == 404
    # Kept, and admins still see it.
    assert len(anon_client.get("/classrooms", headers=admin["headers"]).json()) == 1

    set_role(teacher["id"], models.UserRole.TEACHER)

    assert anon_client.get(f"/classrooms/{classroom['id']}", headers=teacher["headers"]).json()["student_count"] == 1
    assert len(anon_client.get("/classrooms/joined", headers=student["headers"]).json()) == 1


# --- Analytics ---


@pytest.fixture
def quiz(anon_client, admin):
    """A quiz with two questions, each with a right (0) and a wrong (1) option."""
    response = anon_client.post(
        "/quizzes",
        json={
            "name": "IALA-tietovisa",
            "questions": [
                {
                    "question_text": f"Kysymys {position}",
                    "position": position,
                    "options": [
                        {"option_text": "Oikein", "is_correct": True, "position": 1},
                        {"option_text": "Väärin", "is_correct": False, "position": 2},
                    ],
                }
                for position in (1, 2)
            ],
        },
        headers=admin["headers"],
    )
    assert response.status_code == 201
    return response.json()


@pytest.fixture
def other_quiz(anon_client, admin, quiz):
    response = anon_client.post("/quizzes", json={"name": "COLREG-tietovisa"}, headers=admin["headers"])
    assert response.status_code == 201
    return response.json()


def play(client, user, quiz, choices, complete=True, duration=None):
    """Starts an attempt and answers question i with option choices[i]."""
    attempt_id = client.post(
        "/quiz-attempts",
        json={"user_id": user["id"], "quiz_id": quiz["id"]},
        headers=user["headers"],
    ).json()["id"]

    for question, choice in zip(quiz["questions"], choices):
        response = client.post(
            f"/quiz-attempts/{attempt_id}/responses",
            json={"question_id": question["id"], "selected_option_id": question["options"][choice]["id"]},
            headers=user["headers"],
        )
        assert response.status_code == 201

    if complete:
        assert client.post(f"/quiz-attempts/{attempt_id}/complete", headers=user["headers"]).status_code == 200

    if duration is not None:
        # Finishing in a test takes no time, so the duration is set by hand.
        with SessionLocal() as db:
            db.query(models.QuizAttempt).filter(models.QuizAttempt.id == attempt_id).update(
                {"duration_seconds": duration}
            )
            db.commit()

    return attempt_id


def analytics(client, user, classroom):
    response = client.get(f"/classrooms/{classroom['id']}/analytics", headers=user["headers"])
    assert response.status_code == 200
    return response.json()


def test_empty_classroom_analytics(anon_client, teacher, quiz):
    classroom = create_classroom(anon_client, teacher)

    data = analytics(anon_client, teacher, classroom)

    assert data["classroom"]["id"] == classroom["id"]
    assert data["students"] == []
    assert data["summary"] == {
        "student_count": 0,
        "active_student_count": 0,
        "completed_attempts": 0,
        "average_accuracy": None,
        "average_time_seconds": None,
        "average_total_time_seconds": None,
    }
    [quiz_stats] = data["quizzes"]
    assert quiz_stats["question_count"] == 2
    assert quiz_stats["completed_attempts"] == 0
    assert quiz_stats["accuracy"] is None


def test_analytics_counts_completed_attempts_after_joining(anon_client, teacher, student, quiz, other_quiz):
    classroom = create_classroom(anon_client, teacher)
    idle = make_user(anon_client, "idle", first_name="Iida")

    # Before joining: belongs to the student's history, not to this class.
    play(anon_client, student, quiz, [1, 1], duration=500)

    join(anon_client, student, classroom["join_code"])
    join(anon_client, idle, classroom["join_code"])

    play(anon_client, student, quiz, [0, 1], duration=60)   # 1 of 2 right
    play(anon_client, student, quiz, [0, 0], duration=30)   # 2 of 2 right
    play(anon_client, student, quiz, [1], complete=False)   # unfinished: not counted

    data = analytics(anon_client, teacher, classroom)

    students = {s["username"]: s for s in data["students"]}
    assert list(students) == ["idle", "student"]

    active = students["student"]
    assert active["completed_attempts"] == 2
    assert active["quizzes_completed"] == 1
    assert active["answer_count"] == 4
    assert active["correct_count"] == 3
    assert active["accuracy"] == 0.75
    assert active["total_time_seconds"] == 90
    assert active["average_time_seconds"] == 45
    assert active["last_completed_at"] is not None

    inactive = students["idle"]
    assert inactive["first_name"] == "Iida"
    assert inactive["completed_attempts"] == 0
    assert inactive["accuracy"] is None
    assert inactive["total_time_seconds"] == 0
    assert inactive["average_time_seconds"] is None
    assert inactive["last_completed_at"] is None

    assert data["summary"] == {
        "student_count": 2,
        "active_student_count": 1,
        "completed_attempts": 2,
        "average_accuracy": 0.75,
        "average_time_seconds": 45,
        "average_total_time_seconds": 90,
    }

    quizzes = {q["quiz_name"]: q for q in data["quizzes"]}
    assert quizzes["IALA-tietovisa"]["completed_attempts"] == 2
    assert quizzes["IALA-tietovisa"]["student_count"] == 1
    assert quizzes["IALA-tietovisa"]["accuracy"] == 0.75
    assert quizzes["IALA-tietovisa"]["average_time_seconds"] == 45
    assert quizzes["COLREG-tietovisa"]["completed_attempts"] == 0
    assert quizzes["COLREG-tietovisa"]["student_count"] == 0


def test_class_average_weighs_every_student_the_same(anon_client, teacher, student, quiz):
    classroom = create_classroom(anon_client, teacher)
    busy = make_user(anon_client, "busy")
    join(anon_client, student, classroom["join_code"])
    join(anon_client, busy, classroom["join_code"])

    play(anon_client, student, quiz, [0, 0], duration=10)  # 100 %
    for _ in range(3):
        play(anon_client, busy, quiz, [1, 1], duration=10)  # 0 %, three times

    summary = analytics(anon_client, teacher, classroom)["summary"]

    # Pooled over answers it would be 2 of 8; per student it is (1 + 0) / 2.
    assert summary["average_accuracy"] == 0.5
    assert summary["average_total_time_seconds"] == 20


def test_analytics_only_counts_members_of_this_classroom(anon_client, teacher, student, quiz):
    mine = create_classroom(anon_client, teacher, "mine")
    other = create_classroom(anon_client, teacher, "other")
    outsider = make_user(anon_client, "outsider")
    join(anon_client, student, mine["join_code"])
    join(anon_client, outsider, other["join_code"])

    play(anon_client, outsider, quiz, [0, 0], duration=10)

    data = analytics(anon_client, teacher, mine)

    assert [s["username"] for s in data["students"]] == ["student"]
    assert data["summary"]["completed_attempts"] == 0


def test_analytics_shows_no_personal_contact_details(anon_client, teacher):
    classroom = create_classroom(anon_client, teacher)
    student = make_user(anon_client, "private", email="private@example.com")
    join(anon_client, student, classroom["join_code"])

    [row] = analytics(anon_client, teacher, classroom)["students"]

    assert "email" not in row
    assert "private@example.com" not in str(row)
