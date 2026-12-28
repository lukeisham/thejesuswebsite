-- Why: the cards on the Resources, Debate and Collections contents pages were typed
-- into their HTML files, so only a code change could reword them.
-- What: page_cards holds each card that the admin has reworded. A card with no row
-- keeps the committed wording, so the table starts empty.
-- Run: node api/scripts/apply-migrations.js --db database/thejesuswebsite.db

CREATE TABLE IF NOT EXISTS page_cards (
    card_url TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    description TEXT NOT NULL,
    updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%SZ', 'now'))
);
