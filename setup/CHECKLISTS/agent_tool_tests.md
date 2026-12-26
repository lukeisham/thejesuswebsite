## Validation: Personal agent key
**Plan:** personal-agent-key.md
**Date:** 2026-12-26

### Manual checks
- [ ] With no `AGENT_KEY` set, every tool command answers 401
- [ ] With the key, `create` makes a draft that the admin can open
- [ ] A `DELETE` on a record with the key answers 403, and the record stays
- [ ] `upload` then `set-picture` shows the picture, alt text and caption on the record
- [ ] `text` refuses a description that has a footnote or a figure
- [ ] Settings shows `agent` as who saved the record
- [ ] The key appears in no log, output or tracked file

### Code-review checks
- [ ] SR-5 — `api/scripts/agent.js`, `api/middleware/agent-key.js`: the key is read from the environment only
- [ ] API-5, TEST-7 — `api/middleware/auth.js`: blocked and permitted tests both pass
- [ ] API-9 — `api/scripts/agent.js`: each request has a timeout
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-server-core.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-agent-tool.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

### Network lock
- [ ] The first command is refused, and Settings shows the same address as the refusal
- [ ] After "Allow", the command works
- [ ] From a phone hotspot, the command is refused
- [ ] The address in Settings is your home address, not a Cloudflare one
