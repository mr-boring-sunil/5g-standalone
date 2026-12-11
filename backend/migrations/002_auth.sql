CREATE TABLE users (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username text NOT NULL UNIQUE,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('administrator', 'operator', 'viewer')),
    active boolean NOT NULL DEFAULT true
);

CREATE TABLE sessions (
    digest text PRIMARY KEY,
    user_id integer NOT NULL REFERENCES users(id),
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_user_id ON sessions(user_id);

CREATE TABLE audit_events (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    occurred_at timestamptz NOT NULL DEFAULT CURRENT_TIMESTAMP,
    actor_id integer REFERENCES users(id),
    action text NOT NULL,
    outcome text NOT NULL,
    target_id integer REFERENCES users(id)
);
