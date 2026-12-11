# Kanban

A team Kanban board for managing project progress. Built with Next.js (App Router),
TailwindCSS, Drizzle ORM, and PostgreSQL.

## Features

- **Auth** — email/password sign up & login (JWT session in an httpOnly cookie), password reset, and login rate-limiting
- **Boards** — create, rename, delete; a dashboard of boards you belong to
- **Sharing** — invite teammates by email (existing users are added instantly; new users get an email invite link that onboards them straight onto the board)
- **Columns & cards** — full CRUD; drag-and-drop across and within columns
- **Card details** — description, assignee, due date (with overdue/soon badges), labels
- **Comments** — threaded discussion on each card; author or board owner can delete
- **Checklists** — a checklist per card with a progress bar shown on the card face
- **Activity log** — who did what, as a board-wide drawer and a per-card feed
- **Search & filters** — by text, assignee, due status, and labels (combined with AND)
- **Live-ish sync** — the board and open card poll every few seconds so teammates' changes appear

## Tech stack

| Concern        | Choice                                  |
| -------------- | --------------------------------------- |
| Framework      | Next.js 16 (App Router, Server Actions) |
| Styling        | TailwindCSS v4                          |
| Database       | PostgreSQL 16 (via Docker)              |
| ORM/migrations | Drizzle ORM + drizzle-kit               |
| Auth           | bcrypt + jose (JWT), httpOnly cookie    |
| Drag & drop    | @dnd-kit                                |
| Data/polling   | TanStack Query                          |
| Validation     | Zod                                     |

## Getting started

Prerequisites: Node 20+, Docker.

```bash
# 1. Install dependencies
npm install

# 2. Configure env (a .env is included for local dev; see .env.example)
#    DATABASE_URL and AUTH_SECRET must be set.

# 3. Start Postgres
docker compose up -d

# 4. Apply the database schema
npm run db:migrate

# 5. (Optional) Seed demo data — two users on a shared board
npm run db:seed
#    Logins: alice@example.com / bob@example.com  (password: password123)

# 6. Run the app
npm run dev
# → http://localhost:3000
```

Email delivery is optional: without `SMTP_URL`, invite and password-reset links are
printed to the server console (handy for local testing).

## Deployment

A production image and stack are included.

```bash
# Configure secrets (see .env.production.example)
cp .env.production.example .env   # then set AUTH_SECRET, POSTGRES_PASSWORD, APP_URL, SMTP_URL…

# Build + run Postgres, apply migrations, and start the app
docker compose -f docker-compose.prod.yml up --build
```

- The **Dockerfile** is multi-stage and emits a minimal `output: "standalone"` runner
  image (~300 MB); a `migrator` stage applies Drizzle migrations as a one-shot step.
- Required env: `DATABASE_URL` (built from `POSTGRES_*` by compose), `AUTH_SECRET`,
  `APP_URL` (public base URL for links). Optional: `SMTP_URL`, `EMAIL_FROM`.
- **CI** (`.github/workflows/ci.yml`) runs migrate → lint → type-check → test → build
  against a Postgres service on every push/PR.

### Behind Traefik

`docker-compose.prod.yml` is set up to sit behind the host's **existing shared Traefik**
proxy at `https://kanban.drbioright.org` (Let's Encrypt HTTP-01). The `app` container
publishes **no host port** — Traefik reaches it over a shared external network described
by router labels. Set these to match your Traefik (see `.env.production.example`):

- `APP_HOST` / `APP_URL` — the hostname and public base URL
- `TRAEFIK_NETWORK` — the external docker network Traefik watches (default `traefik`)
- `TRAEFIK_ENTRYPOINT` — the HTTPS entrypoint (default `websecure`)
- `TRAEFIK_CERTRESOLVER` — the ACME resolver name (default `le`)

DNS for the host must point at the Traefik machine with 80/443 reachable. After
`docker compose -f docker-compose.prod.yml up -d`, verify with
`curl -I https://kanban.drbioright.org` (expect `200` and a valid cert).

## Scripts

| Script                | Purpose                                  |
| --------------------- | ---------------------------------------- |
| `npm run dev`         | Start the dev server                     |
| `npm run build`       | Production build                         |
| `npm run db:generate` | Generate a migration from schema changes |
| `npm run db:migrate`  | Apply migrations                         |
| `npm run db:push`     | Push schema directly (quick dev)         |
| `npm run db:seed`     | Seed demo data                           |
| `npm run db:studio`   | Open Drizzle Studio                      |
| `npm test`            | Run unit + integration tests (Vitest)    |

## Testing

`npm test` runs:

- **Unit** — fractional ordering logic (`src/lib/ordering.test.ts`)
- **Integration** — server actions against Postgres, covering card/column CRUD,
  cross-column moves, ordering persistence, and authorization
  (`src/lib/actions/board-flow.test.ts`)

The integration tests use the running Postgres from `docker compose` and clean up
after themselves.

## Project structure

```
src/
  app/
    (auth)/            login & signup pages
    (app)/             authenticated area (header + guard)
      boards/          board list + /boards/[boardId] board view
    api/boards/[id]/   polling endpoint (returns board JSON)
  components/
    auth/  boards/  board/   UI (Column, Card, CardModal, dialogs, BoardView)
    providers/               TanStack Query provider
  lib/
    db/          Drizzle schema, client, seed
    auth/        password, session (JWT), authz helpers, auth actions
    actions/     server actions: boards, columns, cards, labels, members
    data/        board queries (getBoardData, getBoardsForUser)
    ordering.ts  fractional position helpers
    validation.ts  Zod schemas
    types.ts     shared view types
drizzle/         generated SQL migrations
docker-compose.yml
```

## Design notes

- **Authorization** is centralized in `src/lib/auth/authz.ts`. Every board/column/card
  mutation and the polling query verify membership through `board_members` before
  touching data.
- **Ordering** uses fractional `position` values (doubles). Moving an item writes the
  midpoint between its new neighbors, so a move updates a single row rather than
  renumbering the list.
- **Sync** is polling-based (TanStack Query `refetchInterval`) — deliberately simpler
  than WebSockets for a small team, and easy to upgrade later.
