# Classroom endpoints
#
# A classroom exists only for analytics: a teacher creates one, shares its join
# code, and follows how the students who joined do in the quizzes. Teachers see
# their own classrooms and admins see every one. When a teacher loses the role,
# their classrooms are kept but hidden (and can't be joined) until they get the
# role back.

import re
import secrets
from collections import defaultdict
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Response
from sqlalchemy import and_, func, select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from database import get_db
from security import get_current_user, is_admin, is_teacher
import models
import schemas

router = APIRouter(prefix="/classrooms", tags=["classrooms"])

# No 0/O or 1/I, so a code read off the board can't be mistyped that way.
JOIN_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"
JOIN_CODE_LENGTH = 6


def new_join_code(db: Session) -> str:
    # 32^6 is about a billion codes, so a collision is very unlikely; the
    # unique constraint is the backstop for the rest.
    for _ in range(10):
        code = "".join(secrets.choice(JOIN_CODE_ALPHABET) for _ in range(JOIN_CODE_LENGTH))
        taken = db.query(models.Classroom.id).filter(models.Classroom.join_code == code).first()

        if taken is None:
            return code

    raise HTTPException(status_code=500, detail="Could not create a join code")


def normalize_join_code(code: str) -> str:
    return re.sub(r"[\s-]", "", code).upper()


def commit_join_code(db: Session) -> None:
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Join code was taken, try again")


def require_teacher(user: models.User = Depends(get_current_user)) -> models.User:
    if not is_teacher(user):
        raise HTTPException(status_code=403, detail="Not allowed")

    return user


def get_managed_classroom(db: Session, classroom_id: UUID, user: models.User) -> models.Classroom:
    """The classroom, when the user teaches it or is an admin."""
    classroom = (
        db.query(models.Classroom)
        .options(selectinload(models.Classroom.members))
        .filter(models.Classroom.id == classroom_id)
        .first()
    )

    if classroom is None:
        raise HTTPException(status_code=404, detail="Classroom not found")

    if not is_admin(user) and not (is_teacher(user) and classroom.teacher_id == user.id):
        raise HTTPException(status_code=403, detail="Not allowed")

    return classroom


def classroom_response(classroom: models.Classroom) -> schemas.ClassroomResponse:
    return schemas.ClassroomResponse(
        id=classroom.id,
        name=classroom.name,
        teacher_id=classroom.teacher_id,
        join_code=classroom.join_code,
        student_count=len(classroom.members),
        created_at=classroom.created_at,
    )


def display_name(user: models.User) -> str:
    full_name = " ".join(part for part in (user.first_name, user.last_name) if part)
    return full_name or user.username


def ratio(part: int, whole: int):
    return part / whole if whole else None


def mean(values: list):
    return sum(values) / len(values) if values else None


# --- Student side: joining and leaving ---
# These must stay above /{classroom_id}, which would read "joined" as a UUID.


@router.post("/join", status_code=201, response_model=schemas.JoinedClassroomResponse)
def join_classroom(
    request: schemas.ClassroomJoinRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    classroom = (
        db.query(models.Classroom)
        .join(models.User, models.User.id == models.Classroom.teacher_id)
        .filter(
            models.Classroom.join_code == normalize_join_code(request.code),
            # A demoted teacher's classroom is hidden, so it can't be joined either.
            models.User.role == models.UserRole.TEACHER,
        )
        .first()
    )

    if classroom is None:
        raise HTTPException(status_code=404, detail="Classroom not found")

    if classroom.teacher_id == current_user.id:
        raise HTTPException(status_code=400, detail="You teach this classroom")

    member = models.ClassroomMember(classroom_id=classroom.id, user_id=current_user.id)
    db.add(member)

    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(status_code=409, detail="Already joined this classroom")

    db.refresh(member)
    return schemas.JoinedClassroomResponse(
        id=classroom.id,
        name=classroom.name,
        teacher_name=display_name(classroom.teacher),
        joined_at=member.joined_at,
    )


@router.get("/joined", response_model=list[schemas.JoinedClassroomResponse])
def list_joined_classrooms(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """The classrooms the caller has joined as a student, newest first."""
    rows = (
        db.query(models.Classroom, models.ClassroomMember.joined_at, models.User)
        .join(models.ClassroomMember, models.ClassroomMember.classroom_id == models.Classroom.id)
        .join(models.User, models.User.id == models.Classroom.teacher_id)
        .filter(
            models.ClassroomMember.user_id == current_user.id,
            models.User.role == models.UserRole.TEACHER,
        )
        .order_by(models.ClassroomMember.joined_at.desc(), models.Classroom.id)
        .all()
    )

    return [
        schemas.JoinedClassroomResponse(
            id=classroom.id,
            name=classroom.name,
            teacher_name=display_name(teacher),
            joined_at=joined_at,
        )
        for classroom, joined_at, teacher in rows
    ]


@router.delete("/joined/{classroom_id}", status_code=204)
def leave_classroom(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Leaves a classroom. The student's quiz attempts are kept."""
    member = (
        db.query(models.ClassroomMember)
        .filter(
            models.ClassroomMember.classroom_id == classroom_id,
            models.ClassroomMember.user_id == current_user.id,
        )
        .first()
    )

    if member is None:
        raise HTTPException(status_code=404, detail="Not a member of this classroom")

    db.delete(member)
    db.commit()

    return Response(status_code=204)


# --- Teacher side ---


@router.get("", response_model=list[schemas.ClassroomResponse])
def list_classrooms(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """A teacher's own classrooms, or every classroom for an admin. Oldest first."""
    if not is_admin(current_user) and not is_teacher(current_user):
        raise HTTPException(status_code=403, detail="Not allowed")

    query = db.query(models.Classroom).options(selectinload(models.Classroom.members))

    if not is_admin(current_user):
        query = query.filter(models.Classroom.teacher_id == current_user.id)

    classrooms = query.order_by(models.Classroom.created_at, models.Classroom.id).all()
    return [classroom_response(classroom) for classroom in classrooms]


@router.post("", status_code=201, response_model=schemas.ClassroomResponse)
def create_classroom(
    classroom: schemas.ClassroomCreate,
    db: Session = Depends(get_db),
    teacher: models.User = Depends(require_teacher),
):
    db_classroom = models.Classroom(
        name=classroom.name,
        teacher_id=teacher.id,
        join_code=new_join_code(db),
    )
    db.add(db_classroom)
    commit_join_code(db)
    db.refresh(db_classroom)
    return classroom_response(db_classroom)


@router.get("/{classroom_id}", response_model=schemas.ClassroomResponse)
def get_classroom(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    return classroom_response(get_managed_classroom(db, classroom_id, current_user))


@router.put("/{classroom_id}", response_model=schemas.ClassroomResponse)
def update_classroom(
    classroom_id: UUID,
    classroom: schemas.ClassroomUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    db_classroom = get_managed_classroom(db, classroom_id, current_user)
    db_classroom.name = classroom.name
    db.commit()
    db.refresh(db_classroom)
    return classroom_response(db_classroom)


@router.delete("/{classroom_id}", status_code=204)
def delete_classroom(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Deletes the classroom and its memberships. Quiz attempts are kept."""
    db.delete(get_managed_classroom(db, classroom_id, current_user))
    db.commit()

    return Response(status_code=204)


@router.post("/{classroom_id}/join-code", response_model=schemas.ClassroomResponse)
def regenerate_join_code(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Replaces the join code, e.g. when it has leaked. Members stay."""
    classroom = get_managed_classroom(db, classroom_id, current_user)
    classroom.join_code = new_join_code(db)
    commit_join_code(db)
    db.refresh(classroom)
    return classroom_response(classroom)


@router.delete("/{classroom_id}/members/{user_id}", status_code=204)
def remove_member(
    classroom_id: UUID,
    user_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Removes a student from the classroom. Their quiz attempts are kept."""
    classroom = get_managed_classroom(db, classroom_id, current_user)
    member = next((m for m in classroom.members if m.user_id == user_id), None)

    if member is None:
        raise HTTPException(status_code=404, detail="Not a member of this classroom")

    classroom.members.remove(member)
    db.commit()

    return Response(status_code=204)


@router.get("/{classroom_id}/analytics", response_model=schemas.ClassroomAnalyticsResponse)
def get_classroom_analytics(
    classroom_id: UUID,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Per-student, per-quiz and whole-class statistics.

    Only completed attempts that a student started after joining count, so the
    teacher sees this class's progress and not the student's earlier history.
    """
    classroom = get_managed_classroom(db, classroom_id, current_user)

    # One row per counted attempt, with its answer and correct-answer counts.
    attempts = (
        db.query(
            models.QuizAttempt.user_id,
            models.QuizAttempt.quiz_id,
            models.QuizAttempt.duration_seconds,
            models.QuizAttempt.completed_at,
            func.count(models.QuizResponse.id).label("answers"),
            func.count(models.QuizResponse.id).filter(models.QuizResponse.is_correct).label("correct"),
        )
        .join(
            models.ClassroomMember,
            and_(
                models.ClassroomMember.user_id == models.QuizAttempt.user_id,
                models.ClassroomMember.classroom_id == classroom.id,
            ),
        )
        .outerjoin(models.QuizResponse, models.QuizResponse.attempt_id == models.QuizAttempt.id)
        .filter(
            models.QuizAttempt.completed_at.isnot(None),
            models.QuizAttempt.created_at >= models.ClassroomMember.joined_at,
        )
        .group_by(models.QuizAttempt.id)
        .all()
    )

    by_student = defaultdict(list)
    by_quiz = defaultdict(list)

    for attempt in attempts:
        by_student[attempt.user_id].append(attempt)
        by_quiz[attempt.quiz_id].append(attempt)

    def durations(rows):
        return [row.duration_seconds for row in rows if row.duration_seconds is not None]

    students = []

    for member in classroom.members:
        rows = by_student.get(member.user_id, [])
        answers = sum(row.answers for row in rows)
        correct = sum(row.correct for row in rows)
        times = durations(rows)

        students.append(
            schemas.ClassroomStudentStats(
                user_id=member.user_id,
                username=member.user.username,
                first_name=member.user.first_name,
                last_name=member.user.last_name,
                joined_at=member.joined_at,
                completed_attempts=len(rows),
                quizzes_completed=len({row.quiz_id for row in rows}),
                answer_count=answers,
                correct_count=correct,
                accuracy=ratio(correct, answers),
                total_time_seconds=sum(times),
                average_time_seconds=mean(times),
                last_completed_at=max((row.completed_at for row in rows), default=None),
            )
        )

    students.sort(key=lambda student: student.username.lower())

    question_count = (
        select(func.count(models.QuizQuestion.id))
        .where(models.QuizQuestion.quiz_id == models.Quiz.id)
        .correlate(models.Quiz)
        .scalar_subquery()
    )
    quizzes = (
        db.query(models.Quiz.id, models.Quiz.name, question_count.label("question_count"))
        .order_by(models.Quiz.created_at, models.Quiz.id)
        .all()
    )

    quiz_stats = []

    for quiz in quizzes:
        rows = by_quiz.get(quiz.id, [])
        quiz_stats.append(
            schemas.ClassroomQuizStats(
                quiz_id=quiz.id,
                quiz_name=quiz.name,
                question_count=quiz.question_count,
                completed_attempts=len(rows),
                student_count=len({row.user_id for row in rows}),
                accuracy=ratio(sum(row.correct for row in rows), sum(row.answers for row in rows)),
                average_time_seconds=mean(durations(rows)),
            )
        )

    active = [student for student in students if student.completed_attempts > 0]

    summary = schemas.ClassroomSummary(
        student_count=len(students),
        active_student_count=len(active),
        completed_attempts=len(attempts),
        average_accuracy=mean([s.accuracy for s in active if s.accuracy is not None]),
        average_time_seconds=mean(durations(attempts)),
        average_total_time_seconds=mean([s.total_time_seconds for s in active]),
    )

    return schemas.ClassroomAnalyticsResponse(
        classroom=classroom_response(classroom),
        summary=summary,
        students=students,
        quizzes=quiz_stats,
    )
