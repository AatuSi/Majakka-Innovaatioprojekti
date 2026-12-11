# Live quiz games: creating one and checking a PIN.
#
# The game itself is played over Socket.IO, see live_quiz/server.py.

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Path
from fastapi.concurrency import run_in_threadpool
from sqlalchemy.orm import Session

from database import get_db
from live_quiz import server
from live_quiz.questions import load_question_bank
from live_quiz.rooms import PIN_LENGTH, TooManyGames
from security import get_current_user
import models
import schemas

router = APIRouter(prefix="/live-games", tags=["live-games"])

Pin = Annotated[str, Path(pattern=rf"^\d{{{PIN_LENGTH}}}$")]


# async on purpose: the games live on the event loop that Socket.IO runs on,
# so they are only touched from it. The database is read on a worker thread.
@router.post("", status_code=201, response_model=schemas.LiveGameCreated)
async def create_live_game(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Opens a game and returns its PIN, and the token that makes the caller
    its host when they connect. A host has one game at a time: opening a new
    one ends the previous."""
    bank = await run_in_threadpool(load_question_bank, db)

    if not bank.quizzes:
        raise HTTPException(status_code=409, detail="No quiz has questions that can be played live")

    try:
        room = await server.create_game(bank, current_user.id)
    except TooManyGames:
        raise HTTPException(status_code=503, detail="Too many live games are running")

    return schemas.LiveGameCreated(pin=room.pin, host_token=room.host_token)


# Public on purpose: players join with a nickname, without an account.
@router.get("/{pin}", response_model=schemas.LiveGameInfo)
async def get_live_game(pin: Pin):
    """Tells whether a game with this PIN is open, before connecting to it."""
    room = server.registry.get(pin)

    if room is None:
        raise HTTPException(status_code=404, detail="Live game not found")

    return schemas.LiveGameInfo(
        pin=room.pin,
        phase=room.game.phase,
        player_count=len(room.game.players),
    )
