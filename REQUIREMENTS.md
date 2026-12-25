# Round 2 requirements

From the supplied brief and developer handover, due December 27, 2026 at 11:59 PM IST. The external full brief and any additional required tool names were not supplied.

Teams run retros, brainstorms and system design sessions on whiteboards. Build Mirro: an infinite canvas where many people edit at once without conflicts, offline edits merge cleanly, and an AI facilitator clusters sticky notes, turns text into diagrams and summarises the board.

Use a web client, CRDT sync server, snapshots and incremental persistence, authentication/workspaces/permissions API and asynchronous AI worker.

- POST /api/eval/session gated by environment configuration creates a board with four users and returns board_id, owner_token, editor_token, commenter_token and viewer_token.
- GET /api/boards/{board_id}/objects returns {"objects":[{"id":"…","type":"…","x":0,"y":0,"w":180,"h":130,"text":"…"}]}.
- POST on that collection creates sticky, rect, ellipse, text, connector or frame and returns {"id":"…"}.
- PATCH /api/boards/{board_id}/objects/{id} updates fields. Bearer-authenticated calls must operate on the exact collaborative document visible to browsers.
- Include accounts, workspaces, role sharing, pan/zoom, selection, drag, resize, editable text, connectors, per-user undo, presence, offline reconnect, history restore, object threads, mentions and unread notifications.
- Verify ten concurrent clients, restart recovery and 2,000-object load under two seconds. Include editable, undoable AI output, action items, templates and PNG/SVG/PDF export.
- Public GitHub repository created after unlock on Dec 21, commits across five days, no secrets in history. README with setup, environment, logins, status and AI log. ARCHITECTURE with diagram, data model and trade-offs.
- Submit repo URL, incognito-tested live URL available through Jan 31 and three lines under 600 characters. Links lock on submission. Review personal authorship and understanding declaration before submitting.
