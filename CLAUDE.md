# Project: AWS Route53 Clone (Internship Assignment - Scaler AI Labs)

## What this project is
A functional clone of the AWS Route53 web console. It recreates the Route53
user experience and CRUD workflows. It does NOT implement real DNS resolution.
Deliverables: GitHub repo (frontend/ + backend/), README, hosted demo link.
Evaluation criteria: UI similarity to Route53, frontend quality, API design,
database design, code quality, documentation, completeness.

## Tech stack (locked, do not substitute)
- Frontend: Next.js (App Router) + TypeScript + Tailwind CSS + shadcn/ui + TanStack Query
- Backend: FastAPI + SQLAlchemy ORM + Pydantic v2
- Database: SQLite
- Auth: mocked single seeded user, JWT stored in httpOnly cookie

## Repo structure
route53-clone/
├── frontend/          # Next.js app
├── backend/           # FastAPI app
├── CLAUDE.md
├── DECISIONS.md       # running log: decision -> reason -> alternative rejected
└── README.md

## Backend conventions
- Layout: backend/app/ with main.py, database.py, models.py, schemas.py,
  auth.py, routers/ (auth.py, zones.py, records.py), seed.py
- All endpoints prefixed /api
- List endpoints return envelope: { "items": [], "total": int, "page": int, "page_size": int }
- Errors return: { "detail": "message" }
- Status codes: 201 create, 204 delete, 401 unauthenticated, 404 not found, 422 validation
- IDs: AWS-style strings. Zones: "Z" + 13 random uppercase alphanumerics.
  Records: "R" + 13 random uppercase alphanumerics.
- Zone names and record names are FQDNs stored with trailing dot: "example.com."
- Creating a zone auto-creates its NS and SOA records (mock values), like real Route53
- Deleting a zone cascades to its records (enforced at DB level, ON DELETE CASCADE)
- record_count is computed with COUNT queries, never stored/denormalized
- Pagination is server-side offset-based via ?page=&page_size= (default page_size 10)
- Search is server-side, case-insensitive substring match on name
- Records list also supports ?type= filter
- Per-type validation in Pydantic:
  - A: value must be valid IPv4
  - AAAA: value must be valid IPv6
  - MX: requires priority (int)
  - SRV: requires priority, weight, port (ints)
  - CAA: value format "flag tag \"value\""
  - CNAME: reject if any other record exists with the same name in the zone
- TTL: integer, default 300
- Supported record types: A, AAAA, CNAME, TXT, MX, NS, PTR, SRV, CAA

## Database schema
users: id INTEGER PK, email TEXT UNIQUE, password_hash TEXT, created_at DATETIME
hosted_zones: id TEXT PK, user_id FK->users, name TEXT, type TEXT ('public'|'private'),
  comment TEXT NULL, created_at DATETIME, UNIQUE(user_id, name)
records: id TEXT PK, zone_id TEXT FK->hosted_zones ON DELETE CASCADE, name TEXT,
  type TEXT, ttl INTEGER DEFAULT 300, value TEXT, priority INTEGER NULL,
  weight INTEGER NULL, port INTEGER NULL, created_at DATETIME, updated_at DATETIME

## Auth model
- Single seeded user: demo@route53.dev / password "Demo@1234", bcrypt hashed
- POST /api/auth/login sets JWT in httpOnly cookie (SameSite=Lax)
- POST /api/auth/logout clears cookie
- GET /api/auth/me returns current user or 401
- All zone/record endpoints require auth via FastAPI dependency

## API surface
POST   /api/auth/login
POST   /api/auth/logout
GET    /api/auth/me
GET    /api/hosted-zones?search=&page=&page_size=
POST   /api/hosted-zones
GET    /api/hosted-zones/{zone_id}
PATCH  /api/hosted-zones/{zone_id}
DELETE /api/hosted-zones/{zone_id}
GET    /api/hosted-zones/{zone_id}/records?search=&type=&page=&page_size=
POST   /api/hosted-zones/{zone_id}/records
PATCH  /api/hosted-zones/{zone_id}/records/{record_id}
DELETE /api/hosted-zones/{zone_id}/records/{record_id}

## Frontend conventions
- App Router, route group (console) wraps all authenticated pages with shared
  layout: left sidebar + top navbar + breadcrumbs
- Pages: /login, /dashboard, /hosted-zones, /hosted-zones/[id],
  /traffic-policies, /health-checks, /resolver, /profiles
- Dashboard, Traffic Policies, Health Checks, Resolver, Profiles are
  "Coming Soon" placeholder pages
- All server data via TanStack Query; mutations invalidate relevant queries
- Typed API client in lib/api.ts; shared types in lib/types.ts mirroring
  Pydantic schemas
- Route53 visual fidelity: dark navy top bar (#232f3e), light gray content
  background, white cards, orange primary buttons (#ff9900 family), tables
  with checkbox row selection, breadcrumbs like "Route 53 > Hosted zones > example.com",
  toast notifications on every mutation, delete confirmation requires typing
  the zone name
- Record create/edit modal shows dynamic fields based on selected type
  (MX shows priority; SRV shows priority/weight/port; CAA shows flag/tag/value)

## Rules for Claude Code
1. Work ONLY on the phase/task given in the prompt. Do not build ahead.
2. Small, reviewable changes. After each task, list every file created/modified
   with a one-line purpose.
3. For every non-obvious technical choice, append one line to DECISIONS.md:
   decision -> reason -> alternative rejected.
4. Do not add any library not listed in this file without asking first.
5. No dead code, no commented-out blocks, no TODOs left behind.
6. Follow existing patterns in the codebase once established.
7. If something in the task is ambiguous, ask before implementing.
8. Commit message format: "phase-N: short description"

## Phase plan
- Phase 0: Scaffold frontend and backend, CORS, /health endpoint, .gitignore, git init
- Phase 1: Backend: DB setup, models, seed script, auth endpoints
- Phase 2: Backend: hosted zones + records CRUD, search, filter, pagination, validation
- Phase 3: Frontend: shell (sidebar, topbar, breadcrumbs), login page, auth guard, API client
- Phase 4: Frontend: Hosted Zones list page (table, search, pagination, modals, toasts)
- Phase 5: Frontend: Zone detail + Records CRUD (table, filter, dynamic form modal)
- Phase 6: Coming Soon pages, empty states, loading skeletons, polish
- Phase 7: Bonus: BIND export + dark mode
- Phase 8: README, deployment (Vercel + Render)
- Phase 9: End-to-end QA