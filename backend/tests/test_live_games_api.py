# Creating live games and checking PINs over REST, and a whole game played
# over Socket.IO against a real server.

import asyncio
import threading
import time
from uuid import uuid4

import aiohttp
import pytest
import socketio
import uvicorn

import models
from live_quiz import game as game_rules
from live_quiz import server
from live_quiz.rooms import IDLE_LIMIT_MS
from main import app
from security import create_access_token, get_current_user


@pytest.fixture(autouse=True)
def no_games_left_over():
    server.registry.rooms.clear()
    yield
    server.registry.rooms.clear()


@pytest.fixture
def quiz(client):
    """A quiz with three questions; the first option is always the right one."""
    response = client.post(
        "/quizzes",
        json={
            "name": "Väylämerkit",
            "questions": [
                {
                    "question_text": f"Kysymys {number}?",
                    "explanation": f"Perustelu {number}.",
                    "hint": "Merkit",
                    "position": number,
                    "options": [
                        {"option_text": "Oikea", "is_correct": True, "position": 1},
                        {"option_text": "Väärä", "is_correct": False, "position": 2},
                        {"option_text": "Myös väärä", "is_correct": False, "position": 3},
                    ],
                }
                for number in range(1, 4)
            ],
        },
    )
    assert response.status_code == 201
    return response.json()


def act_as(user_id):
    app.dependency_overrides[get_current_user] = lambda: models.User(
        id=user_id,
        role=models.UserRole.USER,
    )


@pytest.fixture
def host(client):
    user_id = uuid4()
    act_as(user_id)
    return user_id


# --- REST ------------------------------------------------------------------


def test_create_game_returns_pin_and_host_token(client, quiz, host):
    response = client.post("/live-games")

    assert response.status_code == 201
    data = response.json()
    assert len(data["pin"]) == 6 and data["pin"].isdigit()
    assert data["host_token"]
    assert server.registry.get(data["pin"]).host_user_id == host


def test_create_game_requires_login(anon_client):
    assert anon_client.post("/live-games").status_code == 401


def test_create_game_needs_playable_questions(client, host):
    client.post("/quizzes", json={"name": "Tyhjä"})

    response = client.post("/live-games")

    assert response.status_code == 409


def test_game_offers_only_quizzes_that_can_be_played(client, quiz, host):
    client.post("/quizzes", json={"name": "Tyhjä"})

    pin = client.post("/live-games").json()["pin"]

    choices = server.registry.get(pin).game.snapshot_for(None, is_host=True)["quizChoices"]
    assert choices == [{"id": quiz["id"], "name": "Väylämerkit", "questionCount": 3}]


def test_new_game_replaces_the_hosts_previous_one(client, quiz, host):
    first = client.post("/live-games").json()["pin"]
    second = client.post("/live-games").json()["pin"]

    assert client.get(f"/live-games/{first}").status_code == 404
    assert client.get(f"/live-games/{second}").status_code == 200


def test_hosts_do_not_end_each_others_games(client, quiz, host):
    first = client.post("/live-games").json()["pin"]
    act_as(uuid4())
    second = client.post("/live-games").json()["pin"]

    assert client.get(f"/live-games/{first}").status_code == 200
    assert client.get(f"/live-games/{second}").status_code == 200


def test_forgotten_games_are_cleared_away(client, quiz, host):
    stale = client.post("/live-games").json()["pin"]
    server.registry.get(stale).game.last_activity_at -= IDLE_LIMIT_MS + 1
    act_as(uuid4())

    client.post("/live-games")

    assert client.get(f"/live-games/{stale}").status_code == 404


def test_pin_can_be_checked_without_login(client, anon_client, quiz, host):
    pin = client.post("/live-games").json()["pin"]
    app.dependency_overrides.pop(get_current_user)

    response = anon_client.get(f"/live-games/{pin}")

    assert response.status_code == 200
    assert response.json() == {"pin": pin, "phase": "lobby", "player_count": 0}


def test_checking_a_pin_never_reveals_the_host_token(client, quiz, host):
    created = client.post("/live-games").json()

    assert created["host_token"] not in client.get(f"/live-games/{created['pin']}").text


@pytest.mark.parametrize("pin", ["000000", "12345", "1234567", "abcdef"])
def test_unknown_or_malformed_pin_is_not_found(client, pin):
    assert client.get(f"/live-games/{pin}").status_code in (404, 422)


# --- Socket.IO ---------------------------------------------------------------


@pytest.fixture
def live_url(monkeypatch):
    """The real app on a real port, with the countdown cut short."""
    monkeypatch.setattr(game_rules, "COUNTDOWN_MS", 50)
    app.dependency_overrides.clear()

    uvicorn_server = uvicorn.Server(
        uvicorn.Config(app, host="127.0.0.1", port=0, log_level="warning", lifespan="off")
    )
    thread = threading.Thread(target=uvicorn_server.run, daemon=True)
    thread.start()

    deadline = time.monotonic() + 10
    while not uvicorn_server.started:
        assert time.monotonic() < deadline, "the test server did not start"
        time.sleep(0.01)

    port = uvicorn_server.servers[0].sockets[0].getsockname()[1]
    yield f"http://127.0.0.1:{port}"

    uvicorn_server.should_exit = True
    thread.join(timeout=10)


@pytest.fixture
def host_token(client, created_user):
    return create_access_token(created_user["id"])


class Participant:
    """One browser in the game: the host's screen or a player's phone."""

    def __init__(self, url, **auth):
        self.url = url
        self.auth = auth
        self.socket = socketio.AsyncClient(reconnection=False)
        self.snapshot = None
        self.events = []
        self.socket.on("snapshot", self._on_snapshot)
        self.socket.on("ended", lambda data: self.events.append(("ended", data["reason"])))
        self.socket.on("removed", lambda data: self.events.append(("removed", data["reason"])))

    def _on_snapshot(self, snapshot):
        self.snapshot = snapshot

    async def connect(self):
        await self.socket.connect(self.url, auth=self.auth, transports=["websocket"])
        await self.until(lambda snapshot: True)
        return self

    async def send(self, **message):
        return await self.socket.call("message", message, timeout=5)

    async def until(self, condition, timeout=5):
        """Waits for a snapshot that satisfies the condition and returns it."""
        deadline = time.monotonic() + timeout
        while self.snapshot is None or not condition(self.snapshot):
            assert time.monotonic() < deadline, f"timed out; last snapshot: {self.snapshot}"
            await asyncio.sleep(0.01)
        return self.snapshot

    async def in_phase(self, phase):
        return await self.until(lambda snapshot: snapshot["phase"] == phase)

    async def close(self):
        await self.socket.disconnect()


async def open_game(url, token):
    async with aiohttp.ClientSession() as http:
        response = await http.post(
            f"{url}/live-games",
            headers={"Authorization": f"Bearer {token}"},
        )
        assert response.status == 201
        return await response.json()


def play(scenario):
    """Runs an async scenario and closes every participant it opened."""

    async def run():
        participants = []

        async def join(url, **auth):
            participant = Participant(url, **auth)
            participants.append(participant)
            return await participant.connect()

        try:
            await scenario(join)
        finally:
            for participant in participants:
                if participant.socket.connected:
                    await participant.close()

    asyncio.run(run())


def test_whole_game_over_sockets(live_url, quiz, host_token):
    async def scenario(join):
        created = await open_game(live_url, host_token)
        pin = created["pin"]

        screen = await join(live_url, pin=pin, hostToken=created["host_token"])
        assert screen.snapshot["you"] == {"playerId": None, "isHost": True}
        assert screen.snapshot["quizChoices"][0]["name"] == "Väylämerkit"

        alice = await join(live_url, pin=pin)
        bob = await join(live_url, pin=pin)
        assert alice.snapshot["you"] == {"playerId": None, "isHost": False}

        joined = await alice.send(type="join", nickname="Alice")
        assert joined["ok"] and joined["playerToken"]
        assert (await bob.send(type="join", nickname="alice")) == {"ok": False, "error": "nickname-taken"}
        assert (await bob.send(type="join", nickname="Bob"))["ok"]
        await screen.until(lambda s: [p["nickname"] for p in s["players"]] == ["Alice", "Bob"])

        # Only the host runs the game.
        assert (await alice.send(type="start")) == {"ok": False, "error": "not-allowed"}
        assert (await alice.send(type="nonsense")) == {"ok": False, "error": "invalid-message"}

        settings = {"quizId": quiz["id"], "mode": "accuracy"}
        assert (await screen.send(type="configure", settings=settings))["ok"]
        await alice.until(lambda s: s["settings"] == settings)
        assert (await screen.send(type="start"))["ok"]

        for index in range(3):
            question = (await alice.in_phase("question"))["question"]
            await bob.in_phase("question")
            assert alice.snapshot["questionIndex"] == index
            assert alice.snapshot["reveal"] is None
            by_label = {option["label"]: option["id"] for option in question["options"]}

            # The screen is not a player, so it has nothing to answer with.
            refused = await screen.send(type="answer", questionId=question["id"], optionId=by_label["Oikea"])
            assert refused == {"ok": False, "error": "not-joined"}

            assert (await alice.send(type="answer", questionId=question["id"], optionId=by_label["Oikea"]))["ok"]
            assert (await bob.send(type="answer", questionId=question["id"], optionId=by_label["Väärä"]))["ok"]

            reveal = (await alice.in_phase("reveal"))["reveal"]
            assert reveal["correctOptionId"] == by_label["Oikea"]
            assert reveal["you"] == {"optionId": by_label["Oikea"], "correct": True, "points": 1000}
            assert (await bob.in_phase("reveal"))["reveal"]["you"]["correct"] is False

            assert (await screen.send(type="next"))["ok"]
            if index < 2:
                await alice.in_phase("leaderboard")
                assert (await screen.send(type="next"))["ok"]

        podium = await bob.in_phase("podium")
        assert [(p["nickname"], p["score"], p["rank"]) for p in podium["players"]] == [
            ("Alice", 3000, 1),
            ("Bob", 0, 2),
        ]
        assert podium["finalStats"]["correctCount"] == 0
        assert (await alice.in_phase("podium"))["finalStats"]["correctCount"] == 3

        assert (await screen.send(type="end"))["ok"] is True
        await asyncio.sleep(0.2)
        assert ("ended", "host-ended") in alice.events
        assert not alice.socket.connected

    play(scenario)


def test_question_ends_by_the_servers_timer(live_url, quiz, host_token, monkeypatch):
    monkeypatch.setattr(game_rules, "QUESTION_TIME_MS", 150)

    async def scenario(join):
        created = await open_game(live_url, host_token)
        screen = await join(live_url, pin=created["pin"], hostToken=created["host_token"])
        alice = await join(live_url, pin=created["pin"])
        await alice.send(type="join", nickname="Alice")
        await screen.send(type="start")

        question = await alice.in_phase("question")
        assert question["phaseEndsAt"] > question["serverNow"]

        reveal = await alice.in_phase("reveal")
        assert reveal["reveal"]["you"] is None

    play(scenario)


def test_player_returns_to_their_place_with_the_token(live_url, quiz, host_token):
    async def scenario(join):
        created = await open_game(live_url, host_token)
        pin = created["pin"]
        screen = await join(live_url, pin=pin, hostToken=created["host_token"])
        alice = await join(live_url, pin=pin)
        token = (await alice.send(type="join", nickname="Alice"))["playerToken"]
        player_id = (await alice.until(lambda s: s["you"]["playerId"]))["you"]["playerId"]

        await alice.close()
        await screen.until(lambda s: s["players"][0]["connected"] is False)

        back = await join(live_url, pin=pin, playerToken=token)
        assert back.snapshot["you"]["playerId"] == player_id
        await screen.until(lambda s: s["players"][0]["connected"] is True)
        assert len(screen.snapshot["players"]) == 1

    play(scenario)


def test_host_returns_with_the_host_token_and_can_play_too(live_url, quiz, host_token):
    async def scenario(join):
        created = await open_game(live_url, host_token)
        pin = created["pin"]
        screen = await join(live_url, pin=pin, hostToken=created["host_token"])
        assert (await screen.send(type="join", nickname="Ope"))["ok"]
        player_id = (await screen.until(lambda s: s["you"]["playerId"]))["you"]["playerId"]
        await screen.close()

        back = await join(live_url, pin=pin, hostToken=created["host_token"])

        assert back.snapshot["you"] == {"playerId": player_id, "isHost": True}
        assert (await back.send(type="start"))["ok"]

    play(scenario)


def test_host_can_remove_a_player(live_url, quiz, host_token):
    async def scenario(join):
        created = await open_game(live_url, host_token)
        pin = created["pin"]
        screen = await join(live_url, pin=pin, hostToken=created["host_token"])
        alice = await join(live_url, pin=pin)
        await alice.send(type="join", nickname="Rumasana")
        player_id = (await alice.until(lambda s: s["you"]["playerId"]))["you"]["playerId"]

        assert (await alice.send(type="kick", playerId=player_id)) == {"ok": False, "error": "not-allowed"}
        assert (await screen.send(type="kick", playerId=player_id))["ok"]

        await alice.until(lambda s: s["you"]["playerId"] is None)
        assert ("removed", "kicked") in alice.events
        await screen.until(lambda s: s["players"] == [])
        assert (await screen.send(type="kick", playerId=player_id)) == {"ok": False, "error": "not-joined"}

    play(scenario)


def test_player_can_leave(live_url, quiz, host_token):
    async def scenario(join):
        created = await open_game(live_url, host_token)
        screen = await join(live_url, pin=created["pin"], hostToken=created["host_token"])
        alice = await join(live_url, pin=created["pin"])
        await alice.send(type="join", nickname="Alice")
        await screen.until(lambda s: len(s["players"]) == 1)

        assert (await alice.send(type="leave"))["ok"]

        await screen.until(lambda s: s["players"] == [])

    play(scenario)


def test_connection_is_refused_without_a_valid_game_or_token(live_url, quiz, host_token):
    async def refused(**auth):
        """Tries to connect and returns the reason the server gave for refusing."""
        participant = Participant(live_url, **auth)
        reasons = []
        participant.socket.on("connect_error", lambda data: reasons.append(data["message"]))

        with pytest.raises(socketio.exceptions.ConnectionError):
            await participant.socket.connect(live_url, auth=auth, transports=["websocket"])

        return reasons

    async def scenario(join):
        created = await open_game(live_url, host_token)

        assert await refused(pin="000000") == ["game-not-found"]
        assert await refused(pin=created["pin"], hostToken="wrong") == ["invalid-token"]
        assert await refused(nothing="here") == ["invalid-auth"]

        # A player token the game does not know just means "not joined yet".
        stranger = await join(live_url, pin=created["pin"], playerToken="stale")
        assert stranger.snapshot["you"] == {"playerId": None, "isHost": False}

    play(scenario)


def test_polling_transport_gets_one_cors_header(live_url, quiz, host_token):
    """FastAPI's CORS middleware covers the Socket.IO endpoint; Socket.IO's
    own CORS handling is off, or the header would be sent twice."""

    async def scenario(join):
        async with aiohttp.ClientSession() as http:
            response = await http.get(
                f"{live_url}/socket.io/?EIO=4&transport=polling",
                headers={"Origin": "http://localhost:3000"},
            )

            assert response.status == 200
            assert response.headers.getall("Access-Control-Allow-Origin") == ["http://localhost:3000"]

    play(scenario)
