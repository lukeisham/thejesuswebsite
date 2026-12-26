---
name: agent-tool
description: >
  Do admin jobs on the live site for Luke with api/scripts/agent.js: add or
  edit records and descriptions, upload pictures, publish. Use when Luke asks
  to create, change, illustrate or publish content on the website.
---

# Agent tool

## 1. Before you start

- `AGENT_KEY` must be in the root `.env`. If it is missing, ask Luke to add it. Never print it or write it anywhere else.
- Run each command from the repository root: `node api/scripts/agent.js <command>`.
- The tool changes the live site.

## 2. Commands

| Command | Does |
| :-- | :-- |
| `find <words>` | Search all content, drafts included |
| `list <type>` | List one type, for example `evidence` |
| `get <type> <id>` | Show one record |
| `create <type> <json-file>` | Make a record, as a draft |
| `update <type> <id> <json-file>` | Change the fields in the file |
| `text <type> <id> <field> <text-file>` | Replace a plain description. A blank line ends a paragraph, `## ` starts a heading |
| `upload <picture-file>` | Add a picture. Set alt text, caption and credit with `update pictures <id> <json-file>` |
| `set-picture <evidence-id> <picture-id>` | Put a picture on an evidence record |
| `publish <type> <id>` | Make a record live |
| `unpublish <type> <id>` | Return a record to draft |

## 3. Rules

1. Read the record with `get` before you change it. An edit has no undo.
2. An array in `update` replaces the whole set, so send every item that must stay.
3. Make new records as drafts. Ask Luke before you publish.
4. The key cannot delete. Ask Luke to delete in the admin.
5. The key works only from Luke's home network. On error `E-INPUT-069`, tell Luke the address in the error, and ask Luke to open admin Settings, then "Agent access", then "Allow". Never try to get round it.
