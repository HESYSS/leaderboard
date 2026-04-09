# Gamification Leaderboard Service

Monorepo with:

- `backend/` — Node.js + TypeScript + Express + MariaDB + Prisma + Redis (cache) + worker for aggregates
- `frontend/` — Next.js UI (Top 100 leaderboard + load-test page + search + user modal)

## What was added and why

### Backend

- **Event storage (`scores`)**: every score is stored as an immutable event (source of truth).
- **Aggregates in `users`**: `total_score`, `scores_count`, `last_activity` are stored in `users` so leaderboard queries don’t need `GROUP BY scores` each time.
- **Worker**: processes new `scores` rows (`processed_at IS NULL`) and updates aggregates in `users`, then marks rows as processed.
- **Auto-worker on POST**: optional in-process kick after `POST /scores` for demo convenience (eventual consistency but “feels realtime”).
- **Redis cache for leaderboard**: caches paginated `/leaderboard` responses for a short TTL to reduce DB load under frequent reads.
- **Pagination**: `/leaderboard?page=...&limit=...` implemented on the backend and capped to **Top 100**.
- **User search**: `/users/search?q=...` finds by numeric `id` or by `username` substring.
- **Prisma**: added for more convenient and safer DB access (raw SQL kept where it’s simpler, e.g. rank count).
- **Idempotent migration script**: adds missing columns/indexes when schema changes.

### Frontend

- **Leaderboard page** with backend pagination and top-3 highlighting.
- **Search input** (by user id or username) using `/users/search`.
- **Modal on user click** that calls `/users/:id/rank` and displays `{ user_id, username, rank, total_score }`.
- **Load-test page** that sends many `POST /scores` requests from the browser.

## Local setup

### 1) Start infrastructure (MariaDB + Redis)

```bash
docker compose -p leaderboard up -d
```

If you get `project name must not be empty`, clear `COMPOSE_PROJECT_NAME` or pass `-p leaderboard`.

Tip: `npm run dev:backend` automatically runs `docker compose -p leaderboard up -d mariadb redis`.

### 2) Install dependencies

From repo root:

```bash
npm install
```

If `npm install` fails with permissions on npm cache, use a local cache (PowerShell):

```powershell
New-Item -ItemType Directory -Force .npm-cache | Out-Null
$env:NPM_CONFIG_CACHE=(Resolve-Path .npm-cache)
npm install
```

### 3) Backend env

```bash
cp backend/.env.example backend/.env
```

Make sure `backend/.env` contains `DATABASE_URL` (used by Prisma).

### 4) Apply schema / migrations

Fresh DB (recommended):

```powershell
Get-Content backend/db/schema.sql | docker exec -i leaderboard_mariadb mariadb -uapp -papp leaderboard
```

If you already created tables with an older schema, run the idempotent migration:

```bash
npm --workspace backend run migrate
```

### 5) Generate Prisma Client

```bash
npm --workspace backend run prisma:generate
```

### 6) Seed data

```bash
npm run seed
```

By default, seeding also runs the worker once to build `users.total_score / users.scores_count / users.last_activity`.
To disable: set `SEED_RUN_WORKER=0`.

### 7) Run backend API

```bash
npm run dev:backend
```

Backend default: `http://localhost:3001`

### 8) Run frontend

```bash
cp frontend/.env.example frontend/.env.local
npm run dev:frontend
```

Frontend default: `http://localhost:3000`

## Backend API

### POST `/scores`

Body:

```json
{ "user_id": 1, "value": 150 }
```

Notes:

- Inserts a new event into `scores`.
- If `AUTO_WORKER_ON_POST=1`, the backend also starts processing pending events in the background.

### GET `/leaderboard`

Query:

- `page` (default `1`)
- `limit` (default `100`, max `100`)

Response:

```json
{ "page": 1, "limit": 25, "total": 100, "items": [ ... ] }
```

Notes:

- Returns **Top 100** users only (pagination is capped to the first 100 rows).
- Data comes from `users` aggregates (fast).
- Cached in Redis for a short TTL (see `LEADERBOARD_CACHE_TTL_SECONDS`).
- Response includes `X-Cache: HIT|MISS` when caching is enabled.

### GET `/users/:id/rank`

Response:

```json
{ "user_id": 1, "username": "alice", "rank": 42, "total_score": 15420 }
```

### GET `/users/search`

Query:

- `q` (required): numeric `id` or part of `username`
- `limit` (default `20`, max `50`)

Response:

```json
{ "items": [ ... ] }
```

## Worker

Run continuously (separate terminal):

```bash
npm --workspace backend run worker
```

Run once and exit:

```powershell
$env:WORKER_ONCE="1"; npm --workspace backend run worker
```

Auto-worker mode (for demo):

- Set `AUTO_WORKER_ON_POST=1` in `backend/.env`

## What I would improve with more time

- Replace rank computation with a proper read-model (e.g. Redis Sorted Set) to avoid counting “better users” in SQL.
- Add idempotency keys for score events to handle retries without duplicates.
- Add proper migrations toolchain, CI, and load tests.
- Add rate limiting, metrics, and dashboards.
- Introduce user tiers/levels (e.g., Bronze, Silver, Gold) based on total score to improve gamification and engagement
- Track additional metrics:
  - total number of games played
  - daily activity (games per day)
- Add advanced filtering and sorting in leaderboard:
  - by total score
  - by average score
  - by username
  - by activity (games count, daily activity)
- Improve frontend UX:
  - better leaderboard visualization
  - clearer ranking display
- Extend user profile modal:
  - show last N games
  - display score per game
  - activity timeline
