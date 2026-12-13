# What a client may send (ClientMessage in types.ts), validated on arrival.

from typing import Annotated, Literal, Optional, Union

from pydantic import BaseModel, Field, TypeAdapter

from .scoring import ScoringMode

# Generous bounds: they only keep junk out. The rules check the real limits.
Text = Annotated[str, Field(max_length=200)]


class Settings(BaseModel):
    # None mixes questions from every quiz.
    quizId: Optional[Text] = None
    mode: ScoringMode


class Join(BaseModel):
    type: Literal["join"]
    nickname: Text


class Leave(BaseModel):
    type: Literal["leave"]


class Answer(BaseModel):
    type: Literal["answer"]
    questionId: Text
    optionId: Text


class Configure(BaseModel):
    type: Literal["configure"]
    settings: Settings


class Start(BaseModel):
    type: Literal["start"]


class Next(BaseModel):
    type: Literal["next"]


class PlayAgain(BaseModel):
    type: Literal["playAgain"]


class Kick(BaseModel):
    type: Literal["kick"]
    playerId: Text


class End(BaseModel):
    type: Literal["end"]


HOST_ONLY = (Configure, Start, Next, PlayAgain, Kick, End)

ClientMessage = TypeAdapter(
    Annotated[
        Union[Join, Leave, Answer, Configure, Start, Next, PlayAgain, Kick, End],
        Field(discriminator="type"),
    ]
)


class ConnectAuth(BaseModel):
    """Sent when the socket connects: which game, and who is returning to it."""

    pin: Text
    hostToken: Optional[Text] = None
    playerToken: Optional[Text] = None
