"""Live quiz: a Kahoot-style multiplayer game over Socket.IO.

game.py holds the rules and knows nothing about networking, server.py
connects it to Socket.IO, and routers/live_games.py creates the games.
The messages are specified in frontend/src/features/live-quiz/types.ts.
"""
