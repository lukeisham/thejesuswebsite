-- Migration 121: Keep admin sessions across restarts.
--
-- Need: sessions lived in the API process, so each deploy signed the admin out,
-- part way through a bulk publish too.
--
-- Fix: a table of sessions. It holds the SHA-256 of each token, never the token.
--
-- Run: deploy.sh applies it once and records this filename.

.bail on

BEGIN;

CREATE TABLE IF NOT EXISTS admin_sessions (
    token_hash    TEXT PRIMARY KEY,
    user_handle   TEXT NOT NULL,
    credential_id TEXT,
    created_at    INTEGER NOT NULL,
    expires_at    INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_admin_sessions_user_handle ON admin_sessions(user_handle);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_credential_id ON admin_sessions(credential_id);
CREATE INDEX IF NOT EXISTS idx_admin_sessions_expires_at ON admin_sessions(expires_at);

COMMIT;
