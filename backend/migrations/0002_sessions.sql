CREATE TABLE sessions (
    token_hash BYTEA PRIMARY KEY,
    email      TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL
);
