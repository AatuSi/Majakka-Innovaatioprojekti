# Initializing the database and starting the backend

To initialize the database, run:

```
python init_db.py
```

To start the backend, run:

```
python -m uvicorn main:app --env-file .env --reload --host 127.0.0.1 --port 8000
```

## Checking the connection

`GET /health` needs no login. It answers `{"status": "ok", "database": "ok"}`, or status 503 with `"database": "unavailable"` when the database cannot be reached.

## Contact messages and quiz results

`POST /contact` is public and stores a message from the contact form. Reading and deleting the stored messages is for admins only: `GET /contact` lists them newest first (`?topic=` filters by topic), `GET /contact/{message_id}` returns one and `DELETE /contact/{message_id}` deletes it. The frontend shows them at `/messages`.

`GET /quiz-results/by-topic` returns one row per quiz with the number of attempts, answers and correct answers. A regular user gets their own results. An admin gets everyone's results combined, or one user's with `?user_id=`. The frontend shows a user their own results on the profile's Tilastot page (`/profile/stats`) and an admin everyone's results at `/results`.

Registering always creates a `user`. To make someone an admin, set the role in the database by hand:

```sql
UPDATE users SET role = 'admin' WHERE lower(username) = lower('name');
```

The full API with every route is listed at `/docs` while the backend is running.

## Live quiz

The live quiz (Livevisa) is a Kahoot-style game: a host opens a game, players join it with a PIN and a nickname, and everyone answers the same questions at the same time.

`POST /live-games` (login required) opens a game and returns its `pin` and a `host_token`. `GET /live-games/{pin}` is public and tells whether a game is open. The game itself runs over Socket.IO at `/socket.io`: a client connects with `{ pin, hostToken?, playerToken? }`, sends `message` events and receives the whole game state as `snapshot` events. The messages are specified in `frontend/src/features/live-quiz/types.ts`, the rules are in `live_quiz/game.py`.

Questions come from the quizzes in the database. A question can be played live when it has a text, two to four options that all have a text, and exactly one correct option.

Games are kept in memory only, and nothing about them is stored. This means:

- Run the backend as **one process**. With `--workers 2` or more, players would land in a process that does not know their game.
- Restarting the backend ends the games that are running.
- A game that nobody touches for two hours is removed.

## Deployment notes

The backend reads its settings from environment variables, see `.env-template`. `DATABASE_URL` and `JWT_SECRET` must be set. If `DATABASE_URL` is missing, the backend does not fail but falls back to a local database at `localhost:5432`. `CORS_ORIGINS` must include the address of the deployed frontend, otherwise the browser blocks the API calls. The frontend finds the API through `VITE_API_URL`, which is set when the frontend is built.

`init_db.py` runs `schema.sql`, which drops all tables and creates them again with the seed data. Run it only once on a new database, never on one that has real data in it. There are no migrations yet, so later changes to the schema have to be applied by hand.

`init_db.py` also runs `CREATE EXTENSION IF NOT EXISTS pgcrypto`, so the database user needs permission to create extensions. On a managed database this may have to be allowed separately.

`GET /health` can be used for uptime checks and load balancer health checks. It returns 503 when the database is down.

## Updating an existing database

`init_db.py` wipes the database, so a database that already has data is brought up to date with the scripts in `migrations/` instead. They only add what is missing and can be run again safely:

```
psql "$DATABASE_URL" -f migrations/001_avatars.sql
```
