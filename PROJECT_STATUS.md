# Mirro status · December 25, 2026

Changes are local on b1. No push, public deployment, purchase or submission. Existing development services and the user's mirro database were left alone. Apply schema.sql and restart services before trying the updated application. Fresh schema tested, pre-existing database schema compatibility unverified.

## Implemented

- ASP.NET controllers and Npgsql services, hashed accounts, owned workspaces, board creation, opening and rename API, persistent membership and seven-day invitations.
- Four-role evaluation sessions and corrected objects envelope. REST and WebSocket paths share Yjs. Read-only socket enforcement corrected. Connector endpoint fields supported.
- Object threads, replies, resolve and reopen, validated @mentions, transactional reply and mention notifications, unread count, read action and four-second polling.
- Per-user IndexedDB namespace, incremental object cache, connector index, grouped REST mutations, ordered update replay, compaction threshold and manual history.
- AI job queue, worker, structured validation, diagram, cluster and summary layouts, local undo, retro and Kanban templates, SVG, PNG and browser print to PDF.
- Linux Dockerfiles, Compose, Nginx, schema, setup and architecture docs.

## Verification on an isolated Windows development machine

Final Release build passed with zero warnings and errors. Angular production build and three unit tests passed. test-local.ps1 passed with PostgreSQL 17, fresh signing keys, .NET API, Node worker and sync server, Node providers and headless Chrome.

- Evaluation, cross-board REST denial, roles, replies, resolve/reopen, unknown mentions, inbox ownership, account registration, login, workspace and invite flow.
- 100 concurrent PATCH calls and 48 concurrent creates across six types. Connector PATCH and version restoration.
- Ten simultaneous provider connections using four role tokens. Viewer and commenter mutations did not persist. REST updates reached providers. Disconnected edits merged on reconnect.
- After clients closed and sync restarted, 2,000 objects loaded by REST in 188 ms. In a separate Chrome test the same board reached 2,000 attached DOM objects in 922 ms. Single local measurements, no guarantee of frame rate, first paint or deployed latency.
- Two browser contexts, sticky synchronization, comment submission, PNG/SVG downloads, print view rendered with Chrome PDF backend, retro insertion and Undo. Download checks verify file generation, not pixel accuracy.
- Worker failure path and diagram success through a test-only HTTP fixture, remote connector geometry and synchronized Undo. Unit tests cover editable generated text, undo/redo and cluster undo.

## Remaining work and risks

- Configure and test a real provider for all three AI operations. No live model tested. Closing the tab before completion prevents automatic insertion. No AI usage quota yet.
- Docker was unavailable. Validate Compose, public HTTPS/WSS, hosting uptime and incognito access before submission. Verify public repository creation date and audit history for secrets separately. Current branch history shows Dec 24 and 25 only. Do not fabricate earlier commits.
- Workspace administration is basic. Membership removal, role changes, invitation revocation and token refresh are missing. Existing WebSockets do not recheck expiration. Online count is client-based.
- One sync process only. Unsaved operations can be lost on abrupt crashes. Older board-only IndexedDB caches are not migrated. Offline reconnection was tested with Yjs providers, not a browser restart offline.
- Print/PDF depends on browser support. Long text may clip in exports. Browser testing did not exhaust all shapes, pointer gestures, browser families or multi-user simultaneous typing.
- Debug output was locked by an existing API process. The sandbox reported a Data Protection key storage permission issue during troubleshooting. JWT-based Release tests passed. Use a writable key directory for production if relying on ASP.NET Data Protection.
