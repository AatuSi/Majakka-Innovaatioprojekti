# The rules of one live quiz game.
#
# A Game is plain state and the moves that change it: no sockets, no asyncio,
# no database. server.py feeds it the players' messages, calls tick() when a
# timed phase runs out and sends everyone the snapshot built here. The clock
# and the randomness are passed in, so the tests can play a whole game in an
# instant and know which questions come up.
#
# Phases:
#
#   lobby --start--> countdown --3 s--> question --time up / all answered--> reveal
#     ^                  ^                                                     | next
#     |                  +-----next----- leaderboard <----(not the last)-------+
#     +---play_again--- podium <-----------------------------(the last)--------+

import random
import secrets
import time
import unicodedata
from dataclasses import dataclass, field
from typing import Callable, Literal

from .questions import Question, QuestionBank
from .scoring import ScoringMode, points_for_answer, rank_by_score

Phase = Literal["lobby", "countdown", "question", "reveal", "leaderboard", "podium"]

QUESTION_TIME_MS = 20_000
COUNTDOWN_MS = 3_000
MAX_PLAYERS = 60
MAX_NICKNAME_LENGTH = 20


class GameError(Exception):
    """A move the rules do not allow. The code is sent back to the client,
    which shows its own message for it (see errorMessages in the frontend)."""

    def __init__(self, code: str):
        super().__init__(code)
        self.code = code


@dataclass
class Player:
    id: str
    token: str
    nickname: str
    connected: bool = True
    score: int = 0
    streak: int = 0
    previous_rank: int = 1
    correct_count: int = 0
    answered_count: int = 0
    total_answer_ms: int = 0

    def reset(self) -> None:
        self.score = 0
        self.streak = 0
        self.previous_rank = 1
        self.correct_count = 0
        self.answered_count = 0
        self.total_answer_ms = 0


@dataclass
class Answer:
    option_id: str
    elapsed_ms: int


@dataclass
class Reveal:
    answer_counts: dict[str, int]
    # Per player: what they picked, whether it was right and what it earned.
    results: dict[str, dict] = field(default_factory=dict)


def now_ms() -> int:
    return int(time.time() * 1000)


def clean_nickname(nickname: str) -> str:
    """The nickname as it is shown: no control characters, single spaces."""
    printable = "".join(
        " " if char.isspace() else char
        for char in nickname
        if char.isspace() or unicodedata.category(char)[0] != "C"
    )
    name = " ".join(printable.split())

    if not name or len(name) > MAX_NICKNAME_LENGTH:
        raise GameError("nickname-invalid")

    return name


class Game:
    def __init__(
        self,
        pin: str,
        bank: QuestionBank,
        *,
        clock: Callable[[], int] = now_ms,
        rng: random.Random | None = None,
    ):
        self.pin = pin
        self.bank = bank
        self.clock = clock
        self.rng = rng or random.Random()

        self.phase: Phase = "lobby"
        self.quiz_id: str | None = None
        self.mode: ScoringMode = "speed"
        # In joining order; a dict keeps it.
        self.players: dict[str, Player] = {}
        # The host may also play; then this is their player.
        self.host_player_id: str | None = None
        self.questions: list[Question] = []
        self.question_index = 0
        self.question_started_at = 0
        self.phase_ends_at: int | None = None
        self.answers: dict[str, Answer] = {}
        self.reveal: Reveal | None = None
        self.last_activity_at = clock()

    # --- Players ---------------------------------------------------------

    def join(self, nickname: str, *, as_host: bool = False) -> Player:
        """Adds a player. Joining is open in every phase: a latecomer starts
        from zero points and can answer from the current question on."""
        name = clean_nickname(nickname)

        if as_host and self.host_player_id is not None:
            raise GameError("already-joined")
        if len(self.players) >= MAX_PLAYERS:
            raise GameError("game-full")
        self._require_free_nickname(name)

        player = Player(
            id=secrets.token_urlsafe(8),
            token=secrets.token_urlsafe(24),
            nickname=name,
        )
        self.players[player.id] = player
        # A latecomer starts from wherever zero points puts them, so the
        # scoreboard does not show them as having dropped there.
        player.previous_rank = rank_by_score(self.players.values())[player.id]

        if as_host:
            self.host_player_id = player.id

        self._touch()
        return player

    def rename(self, player_id: str, nickname: str) -> None:
        """Names are fixed once the game starts, so the scoreboard stays readable."""
        player = self._require_player(player_id)
        name = clean_nickname(nickname)

        if self.phase != "lobby":
            raise GameError("wrong-phase")
        self._require_free_nickname(name, except_player_id=player_id)

        player.nickname = name
        self._touch()

    def remove(self, player_id: str) -> None:
        """Takes a player out: they left, or the host removed them."""
        self._require_player(player_id)
        del self.players[player_id]
        self.answers.pop(player_id, None)

        if self.host_player_id == player_id:
            self.host_player_id = None

        self._touch()
        self._end_question_if_all_answered()

    def set_connected(self, player_id: str, connected: bool) -> None:
        player = self.players.get(player_id)
        if player is None or player.connected == connected:
            return

        player.connected = connected
        # Nobody should have to sit out the timer for a phone that fell asleep.
        self._end_question_if_all_answered()

    def player_by_token(self, token: str) -> Player | None:
        for player in self.players.values():
            if secrets.compare_digest(player.token, token):
                return player
        return None

    # --- Host moves ------------------------------------------------------

    def configure(self, quiz_id: str | None, mode: ScoringMode) -> None:
        if self.phase != "lobby":
            raise GameError("wrong-phase")
        if not self.bank.has_quiz(quiz_id):
            raise GameError("quiz-not-found")

        self.quiz_id = quiz_id
        self.mode = mode
        self._touch()

    def start(self) -> None:
        if self.phase != "lobby":
            raise GameError("wrong-phase")
        if not self.players:
            raise GameError("no-players")

        questions = self.bank.pick(self.quiz_id, self.rng)
        if not questions:
            raise GameError("no-questions")

        self.questions = questions
        for player in self.players.values():
            player.reset()

        self._touch()
        self._show_countdown(0)

    def next(self) -> None:
        """reveal -> leaderboard -> next question, or reveal -> podium at the end."""
        is_last = self.question_index == len(self.questions) - 1

        if self.phase == "reveal":
            self._set_phase("podium" if is_last else "leaderboard")
        elif self.phase == "leaderboard":
            self._show_countdown(self.question_index + 1)
        else:
            raise GameError("wrong-phase")

        self._touch()

    def play_again(self) -> None:
        if self.phase != "podium":
            raise GameError("wrong-phase")

        for player in self.players.values():
            player.reset()

        self.questions = []
        self.question_index = 0
        self.answers = {}
        self.reveal = None
        self._set_phase("lobby")
        self._touch()

    # --- Player moves ----------------------------------------------------

    def answer(self, player_id: str, question_id: str, option_id: str) -> None:
        self._require_player(player_id)

        if self.phase != "question":
            raise GameError("wrong-phase")

        question = self.questions[self.question_index]
        if question.id != question_id:
            raise GameError("wrong-question")
        if player_id in self.answers:
            raise GameError("already-answered")
        if all(option.id != option_id for option in question.options):
            raise GameError("option-not-found")

        # Timed here, on arrival: the player's own clock is never trusted.
        self.answers[player_id] = Answer(
            option_id=option_id,
            elapsed_ms=max(0, self.clock() - self.question_started_at),
        )
        self._touch()
        self._end_question_if_all_answered()

    # --- Time ------------------------------------------------------------

    def tick(self) -> None:
        """Moves on when a timed phase has run out. Safe to call at any time."""
        if self.phase_ends_at is None or self.clock() < self.phase_ends_at:
            return

        if self.phase == "countdown":
            self._show_question()
        elif self.phase == "question":
            self._end_question()

    # --- Snapshots -------------------------------------------------------

    def snapshot_for(self, player_id: str | None, *, is_host: bool) -> dict:
        """The game as one participant may see it (GameSnapshot in types.ts).

        The correct answer and the explanation are only included once the
        question has ended, and everything personal is the receiver's own.
        """
        ranks = rank_by_score(self.players.values())
        players = sorted(
            (
                {
                    "id": player.id,
                    "nickname": player.nickname,
                    "score": player.score,
                    "streak": player.streak,
                    "rank": ranks[player.id],
                    "previousRank": player.previous_rank,
                    "connected": player.connected,
                }
                for player in self.players.values()
            ),
            key=lambda summary: summary["rank"],
        )

        you = self.players.get(player_id) if player_id else None
        question = self._current_question()
        answer = self.answers.get(player_id) if player_id else None

        return {
            "pin": self.pin,
            "phase": self.phase,
            "serverNow": self.clock(),
            "you": {"playerId": you.id if you else None, "isHost": is_host},
            "settings": {"quizId": self.quiz_id, "mode": self.mode},
            "quizChoices": [
                {"id": quiz.id, "name": quiz.name, "questionCount": len(quiz.questions)}
                for quiz in self.bank.quizzes
            ],
            "players": players,
            "questionIndex": self.question_index,
            "totalQuestions": len(self.questions),
            "question": self._public_question(question) if question else None,
            "phaseEndsAt": self.phase_ends_at,
            "answeredCount": len(self.answers),
            "yourAnswerId": answer.option_id if answer else None,
            "reveal": self._reveal_for(question, you) if question and self.reveal else None,
            "finalStats": self._final_stats(you) if self.phase == "podium" and you else None,
        }

    # --- Internals -------------------------------------------------------

    def _touch(self) -> None:
        self.last_activity_at = self.clock()

    def _require_player(self, player_id: str) -> Player:
        player = self.players.get(player_id)
        if player is None:
            raise GameError("not-joined")
        return player

    def _require_free_nickname(self, name: str, except_player_id: str | None = None) -> None:
        taken = any(
            player.nickname.casefold() == name.casefold()
            for player in self.players.values()
            if player.id != except_player_id
        )
        if taken:
            raise GameError("nickname-taken")

    def _set_phase(self, phase: Phase, duration_ms: int | None = None) -> None:
        self.phase = phase
        self.phase_ends_at = self.clock() + duration_ms if duration_ms else None

    def _show_countdown(self, index: int) -> None:
        self.question_index = index
        self.answers = {}
        self.reveal = None
        self._set_phase("countdown", COUNTDOWN_MS)

    def _show_question(self) -> None:
        self.question_started_at = self.clock()
        self._set_phase("question", QUESTION_TIME_MS)

    def _end_question_if_all_answered(self) -> None:
        if self.phase != "question" or not self.answers:
            return

        waiting = [
            player
            for player in self.players.values()
            if player.connected and player.id not in self.answers
        ]
        if not waiting:
            self._end_question()

    def _end_question(self) -> None:
        question = self.questions[self.question_index]
        ranks_before = rank_by_score(self.players.values())
        reveal = Reveal(answer_counts={option.id: 0 for option in question.options})

        for player in self.players.values():
            player.previous_rank = ranks_before[player.id]
            answer = self.answers.get(player.id)

            if answer is None:
                player.streak = 0
                continue

            correct = answer.option_id == question.correct_option_id
            points = points_for_answer(
                correct=correct,
                elapsed_ms=answer.elapsed_ms,
                time_limit_ms=QUESTION_TIME_MS,
                mode=self.mode,
            )

            reveal.answer_counts[answer.option_id] += 1
            reveal.results[player.id] = {
                "optionId": answer.option_id,
                "correct": correct,
                "points": points,
            }
            player.score += points
            player.streak = player.streak + 1 if correct else 0
            player.answered_count += 1
            player.total_answer_ms += answer.elapsed_ms
            if correct:
                player.correct_count += 1

        # Before the first question everyone is tied, so there is no earlier
        # place to compare with: no up/down arrows after question one.
        if self.question_index == 0:
            ranks_now = rank_by_score(self.players.values())
            for player in self.players.values():
                player.previous_rank = ranks_now[player.id]

        self.reveal = reveal
        # No timer: the host moves on when everyone has read the explanation.
        self._set_phase("reveal")

    def _current_question(self) -> Question | None:
        if self.phase not in ("countdown", "question", "reveal"):
            return None
        return self.questions[self.question_index]

    def _public_question(self, question: Question) -> dict:
        return {
            "id": question.id,
            "prompt": question.prompt,
            "hint": question.hint,
            # The countdown only shows the question; answers appear with the timer.
            "options": []
            if self.phase == "countdown"
            else [{"id": option.id, "label": option.label} for option in question.options],
            "timeLimitMs": QUESTION_TIME_MS,
        }

    def _reveal_for(self, question: Question, you: Player | None) -> dict:
        assert self.reveal is not None

        return {
            "correctOptionId": question.correct_option_id,
            "explanation": question.explanation,
            "imageUrl": question.image_url,
            "answerCounts": self.reveal.answer_counts,
            "you": self.reveal.results.get(you.id) if you else None,
        }

    def _final_stats(self, you: Player) -> dict:
        return {
            "correctCount": you.correct_count,
            "averageAnswerMs": you.total_answer_ms / you.answered_count
            if you.answered_count
            else None,
        }
