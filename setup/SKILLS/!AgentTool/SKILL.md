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
| `gaps` | List the evidence records with no era, pin, source or alt text |
| `preview <json-file>` | Show what a batch changes. It saves nothing |
| `batch <json-file>` | Change up to 100 evidence records. All save, or none |
| `td-preview <json-file>` | Show what a timeline-data batch makes and changes. It saves nothing |
| `td-batch <json-file>` | Make and change up to 100 timeline-data records. All save, or none |
| `pin <evidence-id> <json-file>` | Set a map pin: `{"lat": 32.88, "lng": 35.57, "map_keys": ["galilee"]}` |
| `upload <picture-file>` | Add a picture. Set alt text, caption and credit with `update pictures <id> <json-file>` |
| `set-picture <evidence-id> <picture-id>` | Put a picture on an evidence record |
| `ai-list <type> <id>` | Show the numbered blocks and what is marked as AI |
| `ai-mark <type> <id> <use> <target>` | Mark a part as AI |
| `ai-unmark <type> <id> <use> <target>` | Remove that mark |
| `publish <type> <id>` | Make a record live |
| `unpublish <type> <id>` | Return a record to draft |

## 3. Batch file

`set` replaces a field. `add` and `remove` change one item of a set and keep the others. The sets are `resource_list_keys`, `mla_source_ids`, `identifier_ids`, `link_evidence_ids` and `link_context_ids`. Send `version_update` from `get` to refuse a record that changed after you read it.

```json
{"changes": [{"id": 12, "version_update": 3, "set": {"timeline_era": "Life"}, "add": {"mla_source_ids": [4]}}]}
```

### 3.1 Timeline-data batch file

A change with an `id` edits that record, and sends only the fields to change. A change with no `id` makes a draft, and needs `title` and `slug`. A bad change is named by its place in the list, counted from 0.

```json
{"changes": [{"id": 3, "note": "The Tiberius tribute penny"}, {"title": "Lapis Tiburtinus", "slug": "lapis-tiburtinus", "year_from": -6, "year_to": 14, "fact_key": "quirinius-twice-legate"}]}
```

## 4. AI marks

The AI line on a page colours what is marked. Types: `evidence`, `essays`, `responses`, `blog-posts`, `pictures`. Uses: `brainstorming`, `search`, `analysis`, `generation`, `spelling`.

| Target | Marks |
| :-- | :-- |
| `block:3` | The third block of the body, as `ai-list` numbers it |
| `"words:exact words"` | Words that occur once in the body |
| `part:sources` | The list of sources |
| `all` | A picture, with type `pictures`. The wash shows on every page that uses it |

When Luke says "mark the second paragraph as generated", run `ai-list`, find that paragraph's block number, run `ai-mark`, and report the list it prints. Mark only what Luke names.

## 5. Rules

1. Read the record with `get` before you change it. Run `preview` before each `batch`. An edit has no undo.
2. An array in `update` replaces the whole set, so send every item that must stay.
3. Make new records as drafts. Ask Luke before you publish.
4. The key cannot delete, and cannot promote timeline data to a witness. Ask Luke to do these in the admin.
5. Timeline data takes the most conservative, consensus date, description and title. Research it and upload it that way.
6. A timeline-data `note` only explains what an unclear title means. No doubts, no debate, no comment on who agrees.
7. The key works only from Luke's home network. On error `E-INPUT-069`, tell Luke the address in the error, and ask Luke to open admin Settings, then "Agent access", then "Allow". Never try to get round it.
