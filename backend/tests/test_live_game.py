# The live quiz rules, played against a fake clock.

import random

import pytest

import models
from live_quiz.game import (
    COUNTDOWN_MS,
    MAX_PLAYERS,
    QUESTION_TIME_MS,
    Game,
    GameError,
)
from live_quiz.questions import QUESTIONS_PER_GAME, QuestionBank, to_question
from live_quiz.scoring import points_for_answer, rank_by_score

from tests.live_quiz_helpers import FakeClock, make_bank


@pytest.fixture
def clock():
    return FakeClock()


@pytest.fixture
def game(clock):
    return Game("123456", make_bank(), clock=clock, rng=random.Random(7))


def error_code(move) -> str:
    with pytest.raises(GameError) as raised:
        move()
    return raised.value.code


def start_question(game, clock):
    """Runs the countdown out, so the current question is open for answers."""
    clock.advance(COUNTDOWN_MS)
    game.tick()
    assert game.phase == "question"
    return game.questions[game.question_index]


def start_with(game, clock, *nicknames):
    players = [game.join(nickname) for nickname in nicknames]
    game.start()
    return players, start_question(game, clock)


def correct(question) -> str:
    return question.correct_option_id


def wrong(question) -> str:
    return next(option.id for option in question.options if option.id != correct(question))


# --- Scoring ---------------------------------------------------------------


@pytest.mark.parametrize(
    "elapsed_ms, expected",
    [
        (0, 1000),
        (499, 1000),
        (500, 988),  # Math.round(987.5) in the frontend's copy of the formula
        (10_000, 750),
        (20_000, 500),
        (25_000, 500),
    ],
)
def test_speed_mode_takes_off_up_to_half_for_slow_answers(elapsed_ms, expected):
    points = points_for_answer(
        correct=True,
        elapsed_ms=elapsed_ms,
        time_limit_ms=20_000,
        mode="speed",
    )

    assert points == expected


def test_accuracy_mode_ignores_speed():
    assert points_for_answer(correct=True, elapsed_ms=19_000, time_limit_ms=20_000, mode="accuracy") == 1000


def test_wrong_answer_scores_nothing():
    for mode in ("speed", "accuracy"):
        assert points_for_answer(correct=False, elapsed_ms=0, time_limit_ms=20_000, mode=mode) == 0


def test_equal_scores_share_a_place(game):
    a, b, c, d = (game.join(name) for name in "abcd")
    a.score, b.score, c.score, d.score = 500, 900, 500, 100

    assert rank_by_score(game.players.values()) == {b.id: 1, a.id: 2, c.id: 2, d.id: 4}


# --- Lobby -----------------------------------------------------------------


def test_join_tidies_the_nickname(game):
    player = game.join("  Meri \t karhu\u0000\n ")

    assert player.nickname == "Meri karhu"


@pytest.mark.parametrize("nickname", ["", "   ", "\u0000", "x" * 21])
def test_join_rejects_unusable_nicknames(game, nickname):
    assert error_code(lambda: game.join(nickname)) == "nickname-invalid"


def test_nicknames_are_unique_whatever_the_case(game):
    game.join("Kapteeni")

    assert error_code(lambda: game.join("kapteeni")) == "nickname-taken"


def test_rename_keeps_own_name_free_and_respects_others(game):
    alice = game.join("Alice")
    game.join("Bob")

    game.rename(alice.id, "ALICE")

    assert alice.nickname == "ALICE"
    assert error_code(lambda: game.rename(alice.id, "bob")) == "nickname-taken"


def test_rename_is_closed_once_the_game_runs(game, clock):
    [alice], _ = start_with(game, clock, "Alice")

    assert error_code(lambda: game.rename(alice.id, "Alicia")) == "wrong-phase"


def test_game_has_room_for_a_limited_number_of_players(game):
    for number in range(MAX_PLAYERS):
        game.join(f"player {number}")

    assert error_code(lambda: game.join("one too many")) == "game-full"


def test_host_can_take_one_seat_as_a_player(game):
    player = game.join("Ope", as_host=True)

    assert game.host_player_id == player.id
    assert error_code(lambda: game.join("Ope 2", as_host=True)) == "already-joined"


def test_start_needs_a_player(game):
    assert error_code(game.start) == "no-players"


def test_configure_rejects_an_unknown_quiz(game):
    assert error_code(lambda: game.configure("no-such-quiz", "speed")) == "quiz-not-found"


def test_configure_is_closed_once_the_game_runs(game, clock):
    start_with(game, clock, "Alice")

    assert error_code(lambda: game.configure(None, "accuracy")) == "wrong-phase"


# --- Questions ---------------------------------------------------------------


def test_chosen_quiz_supplies_all_questions(game, clock):
    game.configure("quiz2", "speed")
    start_with(game, clock, "Alice")

    assert len(game.questions) == QUESTIONS_PER_GAME
    assert all(question.id.startswith("quiz2-") for question in game.questions)
    assert len({question.id for question in game.questions}) == QUESTIONS_PER_GAME


def test_mixed_game_takes_an_equal_share_from_each_quiz():
    bank = make_bank(quizzes=2, questions=10)

    picked = bank.pick(None, random.Random(3))

    assert len(picked) == QUESTIONS_PER_GAME
    assert sum(question.id.startswith("quiz1-") for question in picked) == QUESTIONS_PER_GAME // 2


def test_short_quiz_gives_a_short_game():
    bank = make_bank(quizzes=1, questions=3)

    assert len(bank.pick("quiz1", random.Random(3))) == 3
    assert len(bank.pick(None, random.Random(3))) == 3


def test_quiz_without_playable_questions_is_not_offered():
    bank = QuestionBank(make_bank(quizzes=1).quizzes + make_bank(quizzes=1, questions=0).quizzes)

    assert len(bank.quizzes) == 1


def db_question(options, text="Mikä väri?"):
    return models.QuizQuestion(
        question_text=text,
        hint="Värit",
        explanation="Siksi.",
        options=[
            models.QuizQuestionOption(option_text=label, is_correct=is_correct)
            for label, is_correct in options
        ],
    )


def test_database_question_becomes_a_live_question():
    question = to_question(db_question([("Punainen", True), ("Vihreä", False)]))

    assert question.prompt == "Mikä väri?"
    assert [option.label for option in question.options] == ["Punainen", "Vihreä"]
    assert question.correct_option_id == question.options[0].id
    assert question.hint == "Värit"
    assert question.explanation == "Siksi."


@pytest.mark.parametrize(
    "options, text",
    [
        ([("Punainen", True)], "Mikä väri?"),  # too few options
        ([(str(n), n == 0) for n in range(5)], "Mikä väri?"),  # too many
        ([("Punainen", False), ("Vihreä", False)], "Mikä väri?"),  # no correct one
        ([("Punainen", True), ("Vihreä", True)], "Mikä väri?"),  # two correct ones
        ([("Punainen", True), ("", False)], "Mikä väri?"),  # option without text
        ([("Punainen", True), ("Vihreä", False)], "  "),  # no prompt
    ],
)
def test_questions_that_cannot_be_played_live_are_skipped(options, text):
    assert to_question(db_question(options, text)) is None


# --- A round ---------------------------------------------------------------


def test_countdown_shows_the_question_without_its_options(game, clock):
    alice = game.join("Alice")
    game.start()

    snapshot = game.snapshot_for(alice.id, is_host=False)

    assert snapshot["phase"] == "countdown"
    assert snapshot["phaseEndsAt"] == clock.now + COUNTDOWN_MS
    assert snapshot["question"]["prompt"]
    assert snapshot["question"]["options"] == []


def test_question_never_gives_the_answer_away(game, clock):
    [alice], question = start_with(game, clock, "Alice")

    snapshot = game.snapshot_for(alice.id, is_host=True)

    assert snapshot["phaseEndsAt"] == clock.now + QUESTION_TIME_MS
    assert len(snapshot["question"]["options"]) == 4
    assert snapshot["reveal"] is None
    assert correct(question) not in str(snapshot["question"]["options"][1:])
    assert "correct" not in str(snapshot).lower()
    assert question.explanation not in str(snapshot)


def test_tick_before_the_deadline_changes_nothing(game, clock):
    game.join("Alice")
    game.start()

    clock.advance(COUNTDOWN_MS - 1)
    game.tick()

    assert game.phase == "countdown"


def test_faster_correct_answer_scores_more(game, clock):
    [alice, bob, carol], question = start_with(game, clock, "Alice", "Bob", "Carol")

    clock.advance(2_000)
    game.answer(alice.id, question.id, correct(question))
    clock.advance(8_000)
    game.answer(bob.id, question.id, correct(question))
    game.answer(carol.id, question.id, wrong(question))

    assert game.phase == "reveal"
    assert (alice.score, bob.score, carol.score) == (950, 750, 0)
    assert (alice.streak, bob.streak, carol.streak) == (1, 1, 0)


def test_reveal_tells_each_player_their_own_result(game, clock):
    [alice, bob], question = start_with(game, clock, "Alice", "Bob")
    game.answer(alice.id, question.id, correct(question))
    game.answer(bob.id, question.id, wrong(question))

    for_alice = game.snapshot_for(alice.id, is_host=False)["reveal"]
    for_bob = game.snapshot_for(bob.id, is_host=False)["reveal"]
    for_screen = game.snapshot_for(None, is_host=True)["reveal"]

    assert for_alice["you"] == {"optionId": correct(question), "correct": True, "points": 1000}
    assert for_bob["you"] == {"optionId": wrong(question), "correct": False, "points": 0}
    assert for_screen["you"] is None
    assert for_screen["correctOptionId"] == correct(question)
    assert for_screen["explanation"] == question.explanation
    assert for_screen["answerCounts"][correct(question)] == 1
    assert for_screen["answerCounts"][wrong(question)] == 1
    assert sum(for_screen["answerCounts"].values()) == 2


def test_question_ends_when_time_runs_out(game, clock):
    [alice, bob], question = start_with(game, clock, "Alice", "Bob")
    game.answer(alice.id, question.id, correct(question))
    assert game.phase == "question"

    clock.advance(QUESTION_TIME_MS)
    game.tick()

    assert game.phase == "reveal"
    assert game.snapshot_for(bob.id, is_host=False)["reveal"]["you"] is None


def test_answer_is_timed_by_the_server_and_final(game, clock):
    [alice, _bob], question = start_with(game, clock, "Alice", "Bob")
    game.answer(alice.id, question.id, wrong(question))

    assert error_code(lambda: game.answer(alice.id, question.id, correct(question))) == "already-answered"
    assert game.snapshot_for(alice.id, is_host=False)["yourAnswerId"] == wrong(question)


def test_answer_must_fit_the_current_question(game, clock):
    [alice, _bob], question = start_with(game, clock, "Alice", "Bob")
    other = game.questions[1]

    assert error_code(lambda: game.answer(alice.id, other.id, correct(other))) == "wrong-question"
    assert error_code(lambda: game.answer(alice.id, question.id, correct(other))) == "option-not-found"
    assert error_code(lambda: game.answer("nobody", question.id, correct(question))) == "not-joined"


def test_answers_are_closed_outside_the_question_phase(game, clock):
    alice = game.join("Alice")
    game.start()
    question = game.questions[0]

    assert error_code(lambda: game.answer(alice.id, question.id, correct(question))) == "wrong-phase"

    start_question(game, clock)
    game.answer(alice.id, question.id, correct(question))

    assert error_code(lambda: game.answer(alice.id, question.id, correct(question))) == "wrong-phase"


def test_disconnected_player_does_not_hold_up_the_round(game, clock):
    [alice, bob], question = start_with(game, clock, "Alice", "Bob")
    game.set_connected(bob.id, False)
    assert game.phase == "question"

    game.answer(alice.id, question.id, correct(question))

    assert game.phase == "reveal"


def test_round_ends_when_the_last_one_missing_drops_out(game, clock):
    [alice, bob], question = start_with(game, clock, "Alice", "Bob")
    game.answer(alice.id, question.id, correct(question))

    game.set_connected(bob.id, False)

    assert game.phase == "reveal"


def test_empty_room_still_waits_for_the_timer(game, clock):
    [alice], _ = start_with(game, clock, "Alice")

    game.set_connected(alice.id, False)

    assert game.phase == "question"


def test_removing_a_player_forgets_them(game, clock):
    [alice, bob], question = start_with(game, clock, "Alice", "Bob")
    game.answer(alice.id, question.id, correct(question))

    game.remove(bob.id)

    assert game.phase == "reveal"
    assert [player["nickname"] for player in game.snapshot_for(None, is_host=True)["players"]] == ["Alice"]


def test_latecomer_joins_from_zero_and_can_answer(game, clock):
    [alice], first = start_with(game, clock, "Alice")
    game.answer(alice.id, first.id, correct(first))
    game.next()

    bob = game.join("Bob")
    game.next()
    second = start_question(game, clock)
    game.answer(bob.id, second.id, correct(second))
    game.answer(alice.id, second.id, wrong(second))

    assert (alice.score, bob.score) == (1000, 1000)
    assert bob.previous_rank == 2


# --- A whole game ----------------------------------------------------------


def play_round(game, clock, answers):
    """answers maps a player to (seconds taken, is the answer right)."""
    question = start_question(game, clock)
    started = clock.now

    for player, (seconds, is_right) in sorted(answers.items(), key=lambda item: item[1][0]):
        clock.now = started + seconds * 1000
        game.answer(player, question.id, correct(question) if is_right else wrong(question))

    if game.phase == "question":
        clock.now = started + QUESTION_TIME_MS
        game.tick()


def test_whole_game_from_lobby_to_podium_and_back(game, clock):
    alice, bob = game.join("Alice"), game.join("Bob")
    game.start()

    for index in range(QUESTIONS_PER_GAME):
        assert game.question_index == index
        # Bob is quicker but misses every other question.
        play_round(game, clock, {alice.id: (10, True), bob.id: (2, index % 2 == 0)})
        assert game.phase == "reveal"

        game.next()
        if index < QUESTIONS_PER_GAME - 1:
            assert game.phase == "leaderboard"
            game.next()
            assert game.phase == "countdown"

    assert game.phase == "podium"
    assert alice.score == QUESTIONS_PER_GAME * 750
    assert bob.score == QUESTIONS_PER_GAME // 2 * 950

    podium = game.snapshot_for(bob.id, is_host=False)
    assert [player["nickname"] for player in podium["players"]] == ["Alice", "Bob"]
    assert [player["rank"] for player in podium["players"]] == [1, 2]
    assert podium["finalStats"] == {"correctCount": QUESTIONS_PER_GAME // 2, "averageAnswerMs": 2000}
    assert podium["question"] is None
    assert game.snapshot_for(None, is_host=True)["finalStats"] is None

    game.play_again()

    assert game.phase == "lobby"
    assert (alice.score, bob.score, alice.streak) == (0, 0, 0)
    assert set(game.players) == {alice.id, bob.id}


def test_places_before_the_question_drive_the_arrows(game, clock):
    alice, bob = game.join("Alice"), game.join("Bob")
    game.start()

    play_round(game, clock, {alice.id: (1, True), bob.id: (1, False)})
    # No earlier standings after the first question: nobody moved.
    assert (alice.previous_rank, bob.previous_rank) == (1, 2)

    game.next()
    game.next()
    play_round(game, clock, {alice.id: (1, False), bob.id: (0, True)})

    ranks = {player["nickname"]: player for player in game.snapshot_for(None, is_host=True)["players"]}
    assert (ranks["Bob"]["rank"], ranks["Bob"]["previousRank"]) == (1, 2)
    assert (ranks["Alice"]["rank"], ranks["Alice"]["previousRank"]) == (2, 1)

    game.next()
    game.next()
    play_round(game, clock, {alice.id: (1, False), bob.id: (0, True)})

    ranks = {player["nickname"]: player for player in game.snapshot_for(None, is_host=True)["players"]}
    assert (ranks["Bob"]["rank"], ranks["Bob"]["previousRank"]) == (1, 1)
    assert ranks["Bob"]["streak"] == 2


def test_host_moves_only_fit_their_phases(game, clock):
    assert error_code(game.next) == "wrong-phase"
    assert error_code(game.play_again) == "wrong-phase"

    start_with(game, clock, "Alice")

    assert error_code(game.start) == "wrong-phase"
    assert error_code(game.next) == "wrong-phase"
