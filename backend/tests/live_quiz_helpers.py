# Building blocks shared by the live quiz tests.

from live_quiz.questions import Option, Question, QuestionBank, QuizChoice

START_MS = 1_700_000_000_000


class FakeClock:
    """Stands in for the wall clock, so a test decides how fast time passes."""

    def __init__(self):
        self.now = START_MS

    def __call__(self) -> int:
        return self.now

    def advance(self, ms: int) -> None:
        self.now += ms


def make_question(quiz: str, number: int) -> Question:
    """A question whose correct option is always "<id>-a"."""
    question_id = f"{quiz}-{number}"

    return Question(
        id=question_id,
        prompt=f"Question {number} of {quiz}?",
        options=tuple(
            Option(id=f"{question_id}-{letter}", label=f"Option {letter}")
            for letter in "abcd"
        ),
        correct_option_id=f"{question_id}-a",
        hint="Topic",
        explanation=f"Because {number}.",
    )


def make_bank(quizzes: int = 2, questions: int = 10) -> QuestionBank:
    return QuestionBank(
        [
            QuizChoice(
                id=f"quiz{index}",
                name=f"Quiz {index}",
                questions=tuple(
                    make_question(f"quiz{index}", number)
                    for number in range(1, questions + 1)
                ),
            )
            for index in range(1, quizzes + 1)
        ]
    )
