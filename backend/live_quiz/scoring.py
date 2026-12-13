# Scoring for the live quiz. Mirrors frontend/src/features/live-quiz/scoring.ts,
# which scores the practice game against bots: keep the two in step.

from typing import Iterable, Literal, Protocol

ScoringMode = Literal["speed", "accuracy"]

MAX_POINTS = 1000

# Answers faster than this always get full points, so a fast tap is not luck.
INSTANT_ANSWER_MS = 500


def points_for_answer(
    *,
    correct: bool,
    elapsed_ms: float,
    time_limit_ms: float,
    mode: ScoringMode,
) -> int:
    """Points for one answer, following Kahoot's published formula.

    The share of the time limit used is halved and taken off the maximum, so
    a correct answer at the last moment still earns half the points. In
    accuracy mode speed does not matter.
    """
    if not correct:
        return 0

    if mode == "accuracy" or elapsed_ms < INSTANT_ANSWER_MS:
        return MAX_POINTS

    share = min(1.0, max(0.0, elapsed_ms / time_limit_ms))

    # int(x + 0.5) rounds halves up like JavaScript's Math.round; Python's
    # round() would round them to the nearest even number.
    return int(MAX_POINTS * (1 - share / 2) + 0.5)


class Scored(Protocol):
    id: str
    score: int


def rank_by_score(players: Iterable[Scored]) -> dict[str, int]:
    """1-based places by score, highest first. Equal scores share a place."""
    ranks: dict[str, int] = {}
    previous: Scored | None = None

    # sorted() is stable, so tied players keep the order they joined in.
    for index, player in enumerate(sorted(players, key=lambda p: -p.score)):
        if previous is not None and previous.score == player.score:
            ranks[player.id] = ranks[previous.id]
        else:
            ranks[player.id] = index + 1
        previous = player

    return ranks
