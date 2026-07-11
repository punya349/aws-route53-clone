# Route 53 Console Clone

A functional clone of the AWS Route 53 web console: hosted zones and DNS
records with full CRUD, search, pagination, and validation matching real
DNS/BIND semantics. Authentication is mocked (a single seeded user, no
signup) and DNS resolution is mocked (records are stored and served, but
nothing actually resolves on the public internet) — the goal is to
faithfully reproduce the console UI and a correct, persistent data model
behind it, not to run a real nameserver.

## Live demo

- **App:** https://aws-route53-clone-mu.vercel.app
- **API docs (Swagger):** https://aws-route53-clone-7hue.onrender.com/docs
- **Demo credentials:** `demo@route53.dev` / `Demo@1234`

The backend is on Render's free tier and sleeps after inactivity — the
first request can take ~50 seconds while it spins back up.

## Tech stack

- **Frontend:** Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query
- **Backend:** FastAPI + SQLAlchemy ORM + Pydantic v2
- **Database:** SQLite
- **Auth:** mocked single seeded user, JWT stored in an httpOnly cookie

## Setup

### Prerequisites

- Python 3.11+
- Node.js 20+

### Backend

```bash
cd backend
python -m venv venv
venv\Scripts\activate          # Windows; use `source venv/bin/activate` on macOS/Linux
pip install -r requirements.txt
python -m app.seed             # creates the DB, the demo user, and 2 sample zones
uvicorn app.main:app --reload --port 8000
```

The API is now running at `http://localhost:8000` (interactive docs at
`http://localhost:8000/docs`).

### Frontend

In a second terminal:

```bash
cd frontend
npm install
npm run dev
```

The console is now running at `http://localhost:3000`.

### Demo credentials

```
email:    demo@route53.dev
password: Demo@1234
```

## Architecture

The frontend and backend are independent deployables that only talk over
HTTP; the backend owns all state in SQLite and the frontend holds no
server state of its own (TanStack Query caches API responses client-side,
but the frontend has no database).

```
+--------------------+                   +--------------------+            +----------------+
|    Next.js app     |  --HTTPS/JSON-->  |    FastAPI app     |  --SQL-->  |     SQLite     |
|  (Vercel / :3000)  |  <--JWT cookie--  |  (Render / :8000)  | <--rows--  |   route53.db   |
+--------------------+                   +--------------------+            +----------------+
```

On the frontend, all authenticated pages live under the `(console)` route
group, whose `layout.tsx` acts as an auth guard: it calls `GET /api/auth/me`
via a `useAuth()` hook on every navigation into that group, shows a loading
state while that resolves, and redirects to `/login` if it 401s. Once past
the guard, the shared layout renders the dark navy top bar + sidebar and
`{children}` is one of the console pages (`/hosted-zones`,
`/hosted-zones/[id]`, `/dashboard`, and the other "Coming soon" sections).
`/login` itself sits outside the route group and has no guard.

## Database schema

**`users`**

| Column | Type | Constraints |
|---|---|---|
| `id` | INTEGER | PK, autoincrement |
| `email` | TEXT | UNIQUE, NOT NULL |
| `password_hash` | TEXT | NOT NULL (bcrypt) |
| `created_at` | DATETIME | server default `now()` |

**`hosted_zones`**

| Column | Type | Constraints |
|---|---|---|
| `id` | TEXT | PK (`"Z" + 13` random uppercase alphanumerics) |
| `user_id` | INTEGER | FK → `users.id` |
| `name` | TEXT | FQDN with trailing dot, e.g. `"example.com."` |
| `type` | TEXT | CHECK `IN ('public', 'private')` |
| `comment` | TEXT | nullable |
| `created_at` | DATETIME | server default `now()` |
| — | — | UNIQUE `(user_id, name)` |

**`records`**

| Column | Type | Constraints |
|---|---|---|
| `id` | TEXT | PK (`"R" + 13` random uppercase alphanumerics) |
| `zone_id` | TEXT | FK → `hosted_zones.id`, `ON DELETE CASCADE` |
| `name` | TEXT | FQDN with trailing dot |
| `type` | TEXT | `A`, `AAAA`, `CNAME`, `TXT`, `MX`, `NS`, `PTR`, `SRV`, `CAA`, or `SOA` (SOA only auto-created, never user-creatable) |
| `ttl` | INTEGER | default `300` |
| `value` | TEXT | NOT NULL |
| `priority` | INTEGER | nullable (MX, SRV) |
| `weight` | INTEGER | nullable (SRV) |
| `port` | INTEGER | nullable (SRV) |
| `created_at` | DATETIME | server default `now()` |
| `updated_at` | DATETIME | server default `now()`, updates `on update` |

`record_count` on a hosted zone is always computed with a `COUNT` query,
never stored. SQLite foreign-key enforcement is explicitly turned on per
connection (off by default in SQLite) so `ON DELETE CASCADE` actually works.

## API overview

All endpoints below are prefixed with `/api` and (except login) require the
`access_token` httpOnly cookie set by login. Full interactive
request/response schemas are at `/docs` (Swagger UI) once the backend is
running — this table is intentionally just a map, not a duplicate spec.

| Method | Path | Auth | Description |
|---|---|---|---|
| POST | `/auth/login` | No | Log in, sets the JWT cookie |
| POST | `/auth/logout` | Yes | Clears the session cookie |
| GET | `/auth/me` | Yes | Current user |
| GET | `/hosted-zones` | Yes | List zones (`search`, `page`, `page_size`) |
| POST | `/hosted-zones` | Yes | Create a zone (auto-creates NS + SOA records) |
| GET | `/hosted-zones/{zone_id}` | Yes | Get one zone |
| PATCH | `/hosted-zones/{zone_id}` | Yes | Update `type`/`comment` (name is immutable) |
| DELETE | `/hosted-zones/{zone_id}` | Yes | Delete a zone (cascades to its records) |
| GET | `/hosted-zones/{zone_id}/export` | Yes | Export the zone; `?format=bind` or `?format=json` |
| GET | `/hosted-zones/{zone_id}/records` | Yes | List records (`search`, `type`, `page`, `page_size`) |
| POST | `/hosted-zones/{zone_id}/records` | Yes | Create a record (per-type validation) |
| PATCH | `/hosted-zones/{zone_id}/records/{record_id}` | Yes | Update a record (type is immutable) |
| DELETE | `/hosted-zones/{zone_id}/records/{record_id}` | Yes | Delete a record |
| GET | `/health` | No | Liveness check (not under `/api`) |

## Bonus features

**Implemented:**
- **Zone export** as a real BIND zone file (`$ORIGIN`/`$TTL`, a proper
  parenthesized SOA block, correct per-type value formatting, NS split one
  nameserver per line, TXT quoting, SOA-then-NS-then-alphabetical ordering)
  and as JSON (zone + all records, suitable for backup/re-import).
- **Zone import** from a BIND zone file — parses `$ORIGIN`/`$TTL` and each
  resource record, validates every record through the same per-type
  Pydantic rules as manual record creation, skips NS/SOA (the zone already
  has its own), and reports a `created`/`skipped`/`errors` summary so one
  bad line doesn't fail the whole import.
- **Dark mode** — a class-based Tailwind theme toggle, persisted across
  sessions with `prefers-color-scheme` as the first-load default.

**Deliberately not done**, given the assignment's time budget:
- **Keyboard shortcuts / bulk operations** — real Route53 supports neither
  particularly deeply on the hosted-zones/records screens this clone
  covers, so they weren't prioritized over CRUD correctness and validation
  fidelity.

## Known limitations

- **No real DNS resolution.** Records are stored and validated but nothing
  is actually published to the public DNS system — this is a console/data
  clone, not a nameserver.
- **Single mocked user, no registration.** Auth exists to gate the console
  behind a login screen and demonstrate the pattern (httpOnly JWT cookie),
  not to support multiple real accounts.
- **SQLite single-writer.** Fine for a demo/single-user app; would need a
  real RDBMS (Postgres, etc.) to support concurrent writers at any scale.
- **No email verification, password reset, or rate limiting** — out of
  scope for a mocked auth system.
- **Free-tier deploys sleep.** On Render's free tier, the backend spins
  down after inactivity, so the first request after idling can be slow.
- **Live demo data is ephemeral.** Render's free tier has no persistent
  disk, so the live demo's SQLite file resets to the seeded state on every
  redeploy or restart. `DATABASE_PATH` (see `backend/.env.example`) already
  supports pointing at a mounted persistent disk — this is a paid-tier
  Render feature, not a code limitation.

## Deployment

See `DECISIONS.md` for why Vercel + Render were chosen. Steps below match
what was actually deployed.

### Deploy the backend to Render

1. Push this repo to GitHub (if not already).
2. In Render, **New → Web Service**, connect the repo, set **Root
   Directory** to `backend`.
3. **Build Command:** `pip install -r requirements.txt`
4. **Start Command:** `python -m app.seed && uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   — Render's free tier has no shell access and no pre-deploy command
   step, so seeding runs on every boot ahead of the server; this is safe
   because `python -m app.seed` is idempotent (see `backend/app/seed.py`).
5. Set environment variables on the service:
   - `JWT_SECRET_KEY` — a long random string
   - `ENVIRONMENT` — `production` (required: the frontend and backend are
     on different domains, so the session cookie must be
     `SameSite=None; Secure`, which this flag turns on — see `DECISIONS.md`)
   - `CORS_ORIGINS` — the Vercel URL (deploy the frontend first per the
     next section, then come back and set this, then redeploy)
6. Deploy.

### Deploy the frontend to Vercel

1. In Vercel, **New Project**, import the same repo, set **Root
   Directory** to `frontend`.
2. Framework preset: Next.js (auto-detected).
3. Set environment variable:
   - `NEXT_PUBLIC_API_URL` — the Render backend's public URL (e.g.
     `https://aws-route53-clone-7hue.onrender.com`)
4. Deploy.
5. Copy the resulting Vercel URL and set it as `CORS_ORIGINS` on the
   Render backend (step 5 above), then redeploy the backend so it accepts
   requests from the live frontend.

## Decision log

See [`DECISIONS.md`](./DECISIONS.md) for the running log of non-obvious
technical decisions made throughout the project, each with its reasoning
and the alternative that was rejected.
