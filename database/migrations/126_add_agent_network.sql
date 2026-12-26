-- 126_add_agent_network.sql
-- Why: a copy of AGENT_KEY alone must not be enough, so the key works only from
--      networks that the owner allows.
-- Fix: one row for each address family (4 or 6): the allowed address, and the
--      last one refused, which the owner can allow from admin Settings.
-- Run: deploy.sh applies it (api/lib/migrations.js).

CREATE TABLE IF NOT EXISTS agent_network (
    family    INTEGER PRIMARY KEY CHECK (family IN (4, 6)),
    allowed   TEXT,
    tried     TEXT,
    tried_at  TEXT
);
