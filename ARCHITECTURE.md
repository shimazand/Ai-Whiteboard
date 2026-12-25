# Mirro architecture

```mermaid
flowchart LR
  Browser[Angular + IndexedDB] -->|Bearer HTTP| API[ASP.NET Core]
  Browser <-->|WebSocket Yjs + awareness| Sync[Hocuspocus]
  API -->|private Express + shared secret| Sync
  API --> PG[(PostgreSQL)]
  Sync --> PG
  Worker[Node worker] <-->|claim jobs and save results| PG
  Worker --> Provider[Chat completions]
```

## Identity and access

ASP.NET Identity PasswordHasher salts and hashes passwords in users_mirro. A login token represents an account. Workspace owners create boards. Opening a board checks board_members and issues a signed board token containing sub, board_id, name and role. Invitations are opaque, reusable UUIDs with seven-day expiry. Joining preserves existing roles. The Angular tab stores tokens in sessionStorage. The API checks signed scope on each request. Hocuspocus independently validates issuer, audience, signature, board and role, then sets connectionConfig.readOnly for viewers and commenters. Presence is ephemeral client-reported awareness, not an authorization source.

## State and durability

The collaborative source of truth is one Y.Doc per board. objects maps IDs to nested Y.Map records. Scalar fields hold geometry, color, type and connector references. Y.Text lets concurrent text operations merge. A scalar written twice resolves deterministically, so two simultaneous moves do not preserve both positions. IndexedDB persists local operations per board and subject. On reconnect peers exchange missing updates. The client caches unchanged records and indexes connector endpoints by ID.

REST requests enter the same document via a direct connection. A Yjs transaction groups each mutation. The onChange hook queues binary board_updates by board. Loading reads board_snapshots plus ordered increments in a repeatable-read transaction. Store hooks compact batches of at least 100 updates in one SQL transaction using a temporary document. Smaller tails remain replayable. The queue is process-local. An abrupt crash can lose an in-flight asynchronous write. The restart test waits for writes to settle.

board_versions stores explicit snapshots. Restore reconstructs historical objects separately and replaces live objects through fresh operations. Applying an old update directly would merge history and leave newer operations intact.

## Discussions

board_comments references stable object IDs. Object existence is checked against the live document before SQL. Object deletion can race this check. Existing discussion history remains available. A single statement locks the open root, verifies the same board and object, checks all mentioned handles, inserts the comment and delivers deduplicated comment_notifications to mentioned members and the parent author. Commenters never receive canvas write access. Polling every four seconds trades simplicity for latency and database traffic.

## AI and undo

The API snapshots relevant text into ai_jobs with the authenticated requester. Workers claim a pending row with FOR UPDATE SKIP LOCKED, call a configured provider outside the transaction and validate node indices, action strings or exact note coverage. Running jobs older than three minutes fail. The requester polls pending, running, completed or failed. The browser applies the validated result in a single local transaction between UndoManager capture boundaries. That preserves user-specific Undo. Other peers receive normal Yjs updates. Closing the initiating tab before application leaves an unapplied job. A cluster can become stale if notes change while processing.

## Operations

Run one sync process. Horizontal growth needs board routing or shared update distribution and coordinated compaction. The SQL queue supports multiple workers. Consider retention for job payloads and history, quotas on anonymous evaluation sessions and AI requests, and membership revocation with active socket termination before wider use.
