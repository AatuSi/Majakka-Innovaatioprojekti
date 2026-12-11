# The games that are running right now.
#
# They live in this process's memory and nowhere else: a game is over when
# its podium has been shown, so there is nothing worth storing. That is also
# why the backend must run as a single process (no --workers): a second one
# would not know the first one's games.

import asyncio
import secrets
from dataclasses import dataclass, field
from uuid import UUID

from .game import Game, now_ms
from .questions import QuestionBank

PIN_LENGTH = 6
MAX_GAMES = 200
# A game nobody has touched for this long is forgotten.
IDLE_LIMIT_MS = 2 * 60 * 60 * 1000


class TooManyGames(Exception):
    pass


@dataclass
class Seat:
    """One connection to a game: the host's screen or a player's device."""

    is_host: bool
    # None until the connection has joined with a nickname.
    player_id: str | None = None


@dataclass
class Room:
    game: Game
    host_token: str
    host_user_id: UUID
    # By Socket.IO session id.
    seats: dict[str, Seat] = field(default_factory=dict)
    timer: asyncio.TimerHandle | None = None
    # Messages and timers of one game are handled one at a time.
    lock: asyncio.Lock = field(default_factory=asyncio.Lock)

    @property
    def pin(self) -> str:
        return self.game.pin

    def is_host_token(self, token: str) -> bool:
        return secrets.compare_digest(self.host_token, token)

    def sids_of(self, player_id: str) -> list[str]:
        return [sid for sid, seat in self.seats.items() if seat.player_id == player_id]

    def cancel_timer(self) -> None:
        if self.timer is not None:
            self.timer.cancel()
            self.timer = None


class Registry:
    def __init__(self) -> None:
        self.rooms: dict[str, Room] = {}

    def get(self, pin: str) -> Room | None:
        return self.rooms.get(pin)

    def create(self, bank: QuestionBank, host_user_id: UUID) -> Room:
        if len(self.rooms) >= MAX_GAMES:
            raise TooManyGames()

        room = Room(
            game=Game(self._free_pin(), bank),
            host_token=secrets.token_urlsafe(24),
            host_user_id=host_user_id,
        )
        self.rooms[room.pin] = room
        return room

    def remove(self, pin: str) -> None:
        room = self.rooms.pop(pin, None)
        if room is not None:
            room.cancel_timer()

    def hosted_by(self, user_id: UUID) -> list[Room]:
        return [room for room in self.rooms.values() if room.host_user_id == user_id]

    def idle(self) -> list[Room]:
        limit = now_ms() - IDLE_LIMIT_MS
        return [room for room in self.rooms.values() if room.game.last_activity_at < limit]

    def _free_pin(self) -> str:
        while True:
            # No leading zero, so the code survives being typed as a number.
            pin = str(secrets.randbelow(9 * 10 ** (PIN_LENGTH - 1)) + 10 ** (PIN_LENGTH - 1))
            if pin not in self.rooms:
                return pin
