# Socket.IO side of the live quiz: connects players' devices to their Game.
#
# A client connects with { pin, hostToken?, playerToken? } and then sends
# "message" events carrying a ClientMessage. Each one is answered through the
# Socket.IO acknowledgement with { ok: true } or { ok: false, error: <code> }.
# After every change each connection gets a "snapshot" event with the game as
# that participant may see it, so a client that reconnects is up to date from
# the first event it receives. "ended" is sent just before the server closes
# a connection for good.

import asyncio
from uuid import UUID

import socketio
from pydantic import ValidationError
from socketio.exceptions import ConnectionRefusedError

from . import messages
from .game import GameError
from .questions import QuestionBank
from .rooms import Registry, Room, Seat

# CORS is left to FastAPI's CORSMiddleware, which wraps this app too. With
# both adding headers the browser would get them twice and refuse the answer.
sio = socketio.AsyncServer(async_mode="asgi", cors_allowed_origins=[])
asgi_app = socketio.ASGIApp(sio, socketio_path=None)

registry = Registry()


async def create_game(bank: QuestionBank, host_user_id: UUID) -> Room:
    """Opens a new game for the host, replacing any game they had open."""
    for room in registry.idle():
        await close_room(room, "expired")
    for room in registry.hosted_by(host_user_id):
        await close_room(room, "host-ended")

    return registry.create(bank, host_user_id)


async def close_room(room: Room, reason: str) -> None:
    registry.remove(room.pin)

    for sid in list(room.seats):
        await sio.emit("ended", {"reason": reason}, to=sid)
        await sio.disconnect(sid)

    room.seats.clear()


async def sync(room: Room) -> None:
    """Sends everyone the current state and sets the timer for the phase."""
    game = room.game

    for sid, seat in list(room.seats.items()):
        snapshot = game.snapshot_for(seat.player_id, is_host=seat.is_host)
        await sio.emit("snapshot", snapshot, to=sid)

    room.cancel_timer()
    if game.phase_ends_at is not None and registry.get(room.pin) is room:
        delay = max(0, game.phase_ends_at - game.clock()) / 1000
        room.timer = asyncio.get_running_loop().call_later(
            delay,
            lambda: asyncio.ensure_future(on_timer(room)),
        )


async def sync_locked(room: Room) -> None:
    async with room.lock:
        await sync(room)


async def on_timer(room: Room) -> None:
    async with room.lock:
        room.timer = None
        room.game.tick()
        await sync(room)


@sio.event
async def connect(sid, environ, auth):
    try:
        credentials = messages.ConnectAuth.model_validate(auth)
    except ValidationError:
        raise ConnectionRefusedError("invalid-auth")

    room = registry.get(credentials.pin)
    if room is None:
        raise ConnectionRefusedError("game-not-found")

    seat = Seat(is_host=False)

    if credentials.hostToken is not None:
        if not room.is_host_token(credentials.hostToken):
            raise ConnectionRefusedError("invalid-token")
        seat.is_host = True
        seat.player_id = room.game.host_player_id
    elif credentials.playerToken is not None:
        # An unknown token is not an error: the player was removed or the
        # game restarted, and they are welcome to join again.
        player = room.game.player_by_token(credentials.playerToken)
        seat.player_id = player.id if player else None

    room.seats[sid] = seat
    await sio.save_session(sid, {"pin": room.pin})

    if seat.player_id is not None:
        room.game.set_connected(seat.player_id, True)

    # Sent once this handler has returned: only then is the connection
    # accepted, and the client ready for its first snapshot.
    asyncio.ensure_future(sync_locked(room))


@sio.event
async def disconnect(sid, *_):
    room = await room_of(sid)
    if room is None:
        return

    async with room.lock:
        seat = room.seats.pop(sid, None)

        if seat and seat.player_id and not room.sids_of(seat.player_id):
            room.game.set_connected(seat.player_id, False)

        await sync(room)


@sio.event
async def message(sid, data):
    room = await room_of(sid)
    if room is None or sid not in room.seats:
        return {"ok": False, "error": "game-not-found"}

    try:
        parsed = messages.ClientMessage.validate_python(data)
    except ValidationError:
        return {"ok": False, "error": "invalid-message"}

    async with room.lock:
        seat = room.seats.get(sid)
        if seat is None:
            return {"ok": False, "error": "game-not-found"}
        if isinstance(parsed, messages.HOST_ONLY) and not seat.is_host:
            return {"ok": False, "error": "not-allowed"}

        try:
            reply = await handle(room, seat, parsed)
        except GameError as error:
            return {"ok": False, "error": error.code}

        if registry.get(room.pin) is room:
            await sync(room)

        return {"ok": True, **reply}


async def handle(room: Room, seat: Seat, message) -> dict:
    game = room.game

    match message:
        case messages.Join():
            if seat.player_id is not None:
                game.rename(seat.player_id, message.nickname)
                return {}

            player = game.join(message.nickname, as_host=seat.is_host)
            seat.player_id = player.id
            # The token brings the player back to their place after a
            # dropped connection or a reloaded page.
            return {"playerToken": player.token}

        case messages.Leave():
            if seat.player_id is not None:
                await unseat(room, seat.player_id)

        case messages.Answer():
            if seat.player_id is None:
                raise GameError("not-joined")
            game.answer(seat.player_id, message.questionId, message.optionId)

        case messages.Configure():
            game.configure(message.settings.quizId, message.settings.mode)

        case messages.Start():
            game.start()

        case messages.Next():
            game.next()

        case messages.PlayAgain():
            game.play_again()

        case messages.Kick():
            await unseat(room, message.playerId, notify="kicked")

        case messages.End():
            # Off the list at once, but the connections are closed only after
            # this message has been acknowledged to the host.
            registry.remove(room.pin)
            asyncio.ensure_future(close_room(room, "host-ended"))

    return {}


async def unseat(room: Room, player_id: str, notify: str | None = None) -> None:
    """Removes a player; their connections stay open but are no longer playing."""
    room.game.remove(player_id)

    for sid in room.sids_of(player_id):
        room.seats[sid].player_id = None
        if notify:
            await sio.emit("removed", {"reason": notify}, to=sid)


async def room_of(sid: str) -> Room | None:
    try:
        session = await sio.get_session(sid)
    except KeyError:
        return None

    return registry.get(session.get("pin", ""))
