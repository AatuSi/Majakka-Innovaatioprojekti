# The questions a live game is played with.
#
# They are read from the database once, when the game is created, and kept in
# memory with their correct answers. Nothing here is ever sent to players as
# is: game.py decides what each phase may reveal.

import random
from dataclasses import dataclass

from sqlalchemy.orm import Session, selectinload

import models

QUESTIONS_PER_GAME = 8

# The answer tiles have four colours and shapes, and keys 1-4 pick them.
MIN_OPTIONS = 2
MAX_OPTIONS = 4


@dataclass(frozen=True)
class Option:
    id: str
    label: str


@dataclass(frozen=True)
class Question:
    id: str
    prompt: str
    options: tuple[Option, ...]
    correct_option_id: str
    hint: str | None = None
    image_url: str | None = None
    explanation: str | None = None


@dataclass(frozen=True)
class QuizChoice:
    id: str
    name: str
    questions: tuple[Question, ...]


class QuestionBank:
    """The quizzes a game's host can choose from."""

    def __init__(self, quizzes: list[QuizChoice]):
        self.quizzes = [quiz for quiz in quizzes if quiz.questions]

    def has_quiz(self, quiz_id: str | None) -> bool:
        """None is always a valid choice: it mixes every quiz."""
        return quiz_id is None or any(quiz.id == quiz_id for quiz in self.quizzes)

    def pick(self, quiz_id: str | None, rng: random.Random) -> list[Question]:
        """A random set of questions for one game.

        With no quiz chosen the questions are dealt from every quiz in turn,
        so each one gets an equal share however many questions it has.
        """
        if quiz_id is not None:
            for quiz in self.quizzes:
                if quiz.id == quiz_id:
                    return rng.sample(
                        quiz.questions,
                        min(QUESTIONS_PER_GAME, len(quiz.questions)),
                    )
            return []

        piles = [rng.sample(quiz.questions, len(quiz.questions)) for quiz in self.quizzes]
        rng.shuffle(piles)

        picked: list[Question] = []
        while len(picked) < QUESTIONS_PER_GAME and any(piles):
            for pile in piles:
                if pile and len(picked) < QUESTIONS_PER_GAME:
                    picked.append(pile.pop())

        rng.shuffle(picked)
        return picked


def to_question(question: models.QuizQuestion) -> Question | None:
    """The question in playable form, or None when it cannot be played live.

    A live question needs a prompt, two to four options that all have text,
    and exactly one correct option.
    """
    prompt = (question.question_text or "").strip()
    options = tuple(
        Option(id=str(option.id), label=(option.option_text or "").strip())
        for option in question.options
    )
    correct = [option for option in question.options if option.is_correct]

    if (
        not prompt
        or not MIN_OPTIONS <= len(options) <= MAX_OPTIONS
        or any(not option.label for option in options)
        or len(correct) != 1
    ):
        return None

    return Question(
        id=str(question.id),
        prompt=prompt,
        options=options,
        correct_option_id=str(correct[0].id),
        hint=question.hint or question.topic or None,
        image_url=question.answer_image_url or None,
        explanation=question.explanation or None,
    )


def load_question_bank(db: Session) -> QuestionBank:
    quizzes = (
        db.query(models.Quiz)
        .options(selectinload(models.Quiz.questions).selectinload(models.QuizQuestion.options))
        .order_by(models.Quiz.created_at, models.Quiz.id)
        .all()
    )

    return QuestionBank(
        [
            QuizChoice(
                id=str(quiz.id),
                name=quiz.name or "Tietovisa",
                questions=tuple(
                    playable
                    for playable in map(to_question, quiz.questions)
                    if playable is not None
                ),
            )
            for quiz in quizzes
        ]
    )
