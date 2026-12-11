# App initialization, dependency injection setup

import os

from fastapi import Depends, FastAPI
from fastapi.responses import JSONResponse
from sqlalchemy.exc import DataError
from fastapi.middleware.cors import CORSMiddleware
from routers import (
    admin,
    auth,
    avatars,
    health,
    live_games,
    users,
    quizzes,
    quiz_questions,
    quiz_question_options,
    quiz_attempts,
    quiz_responses,
    iala_lights_router,
    contact,
    public_quizzes,
    quiz_results,
)
from live_quiz.server import asgi_app as live_quiz_socket
from security import get_current_user

app = FastAPI(generate_unique_id_function=lambda route: route.name)

app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv(
        "CORS_ORIGINS",
        "http://localhost:3000,http://127.0.0.1:3000",
    ).split(","),
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

protected = [Depends(get_current_user)]

app.include_router(health.router)
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(avatars.router)
app.include_router(public_quizzes.public_router)
app.include_router(quizzes.router, dependencies=protected)
app.include_router(quiz_questions.router, dependencies=protected)
app.include_router(quiz_question_options.router, dependencies=protected)
app.include_router(quiz_attempts.router, dependencies=protected)
app.include_router(quiz_responses.router, dependencies=protected)
app.include_router(quiz_results.router, dependencies=protected)
app.include_router(iala_lights_router.router, prefix="/iala-lights", dependencies=protected)
app.include_router(contact.router)
# Admin only: the router's endpoints declare require_admin themselves.
app.include_router(admin.router)
# Creating a game needs a login, joining one does not: see the router.
app.include_router(live_games.router)
# The live quiz itself, over Socket.IO. It checks the game's own tokens.
app.mount("/socket.io", live_quiz_socket)


# Postgres still rejects what the schemas do not bound, such as NUL bytes.
@app.exception_handler(DataError)
def reject_invalid_data(request, exc):
    return JSONResponse(status_code=422, content={"detail": "Invalid data"})
