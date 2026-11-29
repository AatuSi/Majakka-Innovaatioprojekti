-- Brings an existing database up to date for the teacher role and classrooms,
-- without the data loss of init_db.py. Never deletes data, and running it
-- again is harmless. schema.sql already has all of this for new databases.
--
--   psql "$DATABASE_URL" -f migrations/002_classrooms.sql

-- A database created from models.py instead of schema.sql may lack the
-- user_role type, or keep users.role as plain text (VARCHAR(5) there, too
-- short for 'teacher'). Both are brought in line with schema.sql here.
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'user_role') THEN
        CREATE TYPE user_role AS ENUM ('admin', 'user');
    END IF;

    IF (
        SELECT data_type FROM information_schema.columns
        WHERE table_schema = current_schema() AND table_name = 'users' AND column_name = 'role'
    ) <> 'USER-DEFINED' THEN
        ALTER TABLE users ALTER COLUMN role DROP DEFAULT;
        ALTER TABLE users ALTER COLUMN role TYPE user_role USING role::user_role;
        ALTER TABLE users ALTER COLUMN role SET DEFAULT 'user';
    END IF;
END
$$;

ALTER TYPE user_role ADD VALUE IF NOT EXISTS 'teacher' BEFORE 'user';

-- A teacher's class, only for analytics. Students join with join_code.
CREATE TABLE IF NOT EXISTS classrooms (
    id         UUID         PRIMARY KEY DEFAULT gen_random_uuid(),
    name       VARCHAR(255) NOT NULL,
    teacher_id UUID         NOT NULL,
    join_code  VARCHAR(6)   NOT NULL,
    created_at TIMESTAMPTZ  NOT NULL DEFAULT now(),

    CONSTRAINT classrooms_join_code_key UNIQUE (join_code),
    CONSTRAINT classrooms_teacher_id_fkey
        FOREIGN KEY (teacher_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

-- Only attempts made after joined_at count in the classroom's analytics.
CREATE TABLE IF NOT EXISTS classroom_members (
    classroom_id UUID        NOT NULL,
    user_id      UUID        NOT NULL,
    joined_at    TIMESTAMPTZ NOT NULL DEFAULT now(),

    PRIMARY KEY (classroom_id, user_id),
    CONSTRAINT classroom_members_classroom_id_fkey
        FOREIGN KEY (classroom_id) REFERENCES classrooms (id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT classroom_members_user_id_fkey
        FOREIGN KEY (user_id) REFERENCES users (id)
        ON UPDATE CASCADE ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_classrooms_teacher_id ON classrooms (teacher_id);
CREATE INDEX IF NOT EXISTS idx_classroom_members_user_id ON classroom_members (user_id);
