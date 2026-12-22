# Robot feedback validation

A person can confirm that robot feedback works and stays under the owner's control.

## Validation: Robot feedback
**Plan:** robot-feedback.md
**Date:** 2026-12-23

### Manual checks
- [ ] Closed or paused: each of the three doors refuses with a retry hint
- [ ] Open: one good submission through the form, JSON API and MCP tool reaches the Inbox
- [ ] A decoy topic or code submission looks received and stores nothing
- [ ] The third submission from one source in a day gets 429 with a retry time
- [ ] The manager token can list and triage, and cannot change settings or delete
- [ ] A revoked token or pass stops working at once
- [ ] The form is usable at 360px and 390px with 44px touch targets
- [ ] `/feedback.md` and `/.well-known/security.txt` show as text

### Code-review checks
- [ ] API-5, TEST-7 — each route has both gate tests and is named in D-168 or D-169
- [ ] JS-6, HTML-6 — feedback is escaped in every view and its links are not fetched
- [ ] SR-5 — secrets and tokens are not in the repo or a log
- [ ] TEST-10 — each robot-feedback guide test fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
