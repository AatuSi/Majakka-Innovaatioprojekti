-- Brings an existing database up to date for uploaded profile pictures,
-- without the data loss of init_db.py. Only adds, never drops, so running it
-- again is harmless. schema.sql already has all of this for new databases.
--
--   psql "$DATABASE_URL" -f migrations/001_avatars.sql

ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_updated_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS user_avatars (
    user_id      UUID         PRIMARY KEY,
    image        BYTEA        NOT NULL,
    content_type VARCHAR(100) NOT NULL,
    updated_at   TIMESTAMPTZ  NOT NULL,

    CONSTRAINT user_avatars_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);
