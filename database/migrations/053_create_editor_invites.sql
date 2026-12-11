-- Migration 053: Create the editor_invites table.
--
-- Need: the owner invites an editor with a one-time link that expires, and the
-- server must know which links are still open.
--
-- Fix: one row per pending invite. Only the SHA-256 of the link token is
-- stored. A used or cancelled invite is deleted. Safe to run twice.
--
-- Run with: sqlite3 database/thejesuswebsite.db < database/migrations/053_create_editor_invites.sql

CREATE TABLE IF NOT EXISTS editor_invites (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    token_hash  TEXT UNIQUE NOT NULL,
    user_handle TEXT UNIQUE NOT NULL,
    expires_at  TEXT NOT NULL,
    created_at  DATETIME DEFAULT CURRENT_TIMESTAMP
);
