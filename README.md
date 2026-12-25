# Mirro

Collaborative whiteboard for retrospectives, brainstorming and architecture sessions. Angular 22 renders HTML objects and SVG connectors. ASP.NET Core 10 handles accounts and board access. Node 24 runs Hocuspocus/Yjs and a separate AI worker. PostgreSQL 17 stores both collaboration history and application records.

## Start locally

Copy .env.example to .env if missing. Keep .env private. Choose independent random JWT_SECRET and INTERNAL_SECRET values (at least 32 random bytes each, hex encoded). Set PGPASSWORD. Compose uses that value for both database clients. Use an alphanumeric password to avoid connection string delimiters. For native development also update ConnectionStrings__Mirro to match your own database.

### Linux containers

Run `docker compose up --build -d`, then `docker compose ps`. Open http://localhost:8080 and check /health/db. New PostgreSQL volumes initialize from schema.sql. For existing databases, back up first and run schema.sql once with psql. It creates missing tables and indexes without dropping data. Check pre-existing column definitions against the script. Older notifications are left untouched and new deliveries use comment_notifications.

For public hosting use a persistent Linux host, HTTPS termination forwarding WebSocket upgrades to port 8080, WEB_ORIGIN set to the exact public origin and ENABLE_EVAL=true for evaluation. Keep database, sync and internal HTTP ports private. Back up the data volume. Check the site in a fresh browser, test the eval endpoints, monitor availability through Jan 31 and set provider spending limits. This deployment has not been performed or verified.

### Windows without Docker

Use Node 24, a .NET SDK with net10.0 targeting packs, PostgreSQL 17 and PowerShell. Run from the repository root. Apply the schema to the existing mirro database with the correct PostgreSQL credentials.

```powershell
psql -U postgres -d mirro -v ON_ERROR_STOP=1 -f schema.sql
npm.cmd ci --prefix frontend
npm.cmd ci --prefix sync-server
dotnet restore
```

Run each service in its own terminal. For .NET set JWT_SECRET, INTERNAL_SECRET, ENABLE_EVAL, ConnectionStrings__Mirro and SYNC_API_URL in the process environment. The following PowerShell snippet loads simple unquoted KEY=value lines for the API without printing them.

```powershell
Get-Content .env | ForEach-Object {
  if ($_ -match '^(JWT_SECRET|INTERNAL_SECRET|ENABLE_EVAL|ConnectionStrings__Mirro|SYNC_API_URL|WEB_ORIGIN)=(.*)$') {
    [Environment]::SetEnvironmentVariable($Matches[1], $Matches[2], 'Process')
  }
}
dotnet run --project 'Ai Whiteboard' --no-launch-profile --urls http://localhost:5000
```

```powershell
node --env-file=.env sync-server/server.mjs
node --env-file=.env sync-server/worker.mjs
npm.cmd start --prefix frontend
```

Open http://localhost:4200. Local Angular expects API port 5000 and WebSocket port 1234. Production uses same-origin /api and /sync through Nginx. Express listens on loopback port 1235 locally. Stop any older copies of the services before starting updated ones.

## AI configuration

Only the AI features need a provider. Pick an OpenAI-compatible chat completions endpoint with JSON object response support. Create a private provider API key with a spending limit and choose an enabled model. In .env set the full endpoint URL, exact model ID and key.

```dotenv
AI_URL=https://your-provider.example/v1/chat/completions
AI_MODEL=your-model-id
AI_KEY=your-private-key
```

Restart the worker from the root with `node --env-file=.env sync-server/worker.mjs` or recreate it with `docker compose up -d --force-recreate worker`. Existing process variables override Node env files. Avoid putting keys in Angular. Tools & sharing lets editors send a prompt, selected sticky text or board text to the provider. Keep the tab open until completion. Try a two-node diagram and verify Undo in another browser. No production fallback fabricates results. Missing configuration, provider errors and rejected responses produce failed jobs.

## Access and test instructions

Register with a unique lowercase handle of 3–32 letters, digits or underscores and a password of 10–256 characters. Create a workspace and board. Owners can create seven-day role links in Tools & sharing. Open a link in a private window and sign in or register a second user. Membership persists. Use @handle in Comments to notify that person. No shared test passwords are shipped.

With ENABLE_EVAL=true, POST /api/eval/session without authentication. The response has board_id, owner_token, editor_token, commenter_token and viewer_token. Use @owner, @editor, @commenter or @viewer in this board. Tokens last 24 hours. Send Authorization: Bearer TOKEN for board routes. For evaluator compatibility the UI accepts /?board=BOARD_ID&token=TOKEN and immediately removes the token from the address bar. Initial URLs can still enter logs. Use account sign-in and share links for ordinary use.

| Route under /api/boards/{board_id} | Contract |
|---|---|
| GET /objects | {"objects":[{"id":"…","type":"sticky","x":0,"y":0,"w":180,"h":130,"text":"…"}]} |
| POST /objects | Send type, x, y, w, h, text and optionally color, sourceId, targetId. Returns {"id":"…"} |
| PATCH /objects/{id} | Send changed fields |
| GET, POST /versions | List or save with label |
| POST /versions/{id}/restore | Restore live state |
| GET /members | Mention handles |
| GET, POST /comments | Send object_id, body and optional parent_id |
| PATCH /comments/{id}/resolve | Toggle a root thread |
| GET /notifications | items and unread |
| PATCH /notifications/{id}/read | Mark own item read |
| POST /ai, GET /ai/{id} | Submit kind diagram with prompt, cluster with ids, or summary. Poll for status and result |

The six types are sticky, rect, ellipse, text, connector and frame. Owners and editors can write, resolve and use AI. Commenters can also post and reply. Viewers can read and manage their own inbox. Account endpoints include POST /api/auth/register and /login (under /api/auth), GET or POST /api/workspaces, POST /api/workspaces/{id}/boards, POST /api/boards/{id}/open, POST /api/boards/{id}/invite and POST /api/join/{code}.

## Verification

Run `dotnet build -c Release`, `npm.cmd run build --prefix frontend`, `npm.cmd test --prefix frontend -- --watch=false`, then `./test-local.ps1` on Windows with Chrome and PostgreSQL 17 installed. The harness uses an isolated temporary PostgreSQL cluster on loopback with trust authentication, ports 55439 and 15434–15438, generated credentials and a local HTTP fixture. Use only on a trusted development machine. It stops its own services and leaves the temporary data directory for inspection.

See [status and limitations](PROJECT_STATUS.md), [architecture](ARCHITECTURE.md), [requirements](REQUIREMENTS.md) and [AI assistance log](AI_USAGE.md).
