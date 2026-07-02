
## Environment variables (local install)

Copy `.env.local.example` → `.env` before running `bun dev`:

```
VITE_SUPABASE_URL=http://127.0.0.1:54321
VITE_SUPABASE_PUBLISHABLE_KEY=<anon key printed by `supabase start`>
VITE_SUPABASE_PROJECT_ID=local
SUPABASE_URL=http://127.0.0.1:54321
SUPABASE_PUBLISHABLE_KEY=<anon key printed by `supabase start`>
```

After `supabase start`, no request leaves your machine — the app talks only
to `127.0.0.1:54321`. Disconnecting the internet will not affect anything.

## Owner account (single-user)

Public sign-up is disabled server-side. Seed the single owner locally after
`supabase start`:

```bash
supabase auth signup --email owner@volt.local --password 'ChangeMe!123'
```

Then sign in at `/auth`. Change the password anytime under **Settings**.
# VOLT Gym Management ERP

A production-ready gym management system: members, QR attendance, memberships, payments (with receipts), inventory / POS, trainers, reports (PDF/Excel), notifications, role-based staff access (admin / receptionist / trainer).

Stack: React 19 · TanStack Start · TypeScript · Tailwind v4 · shadcn/ui · Supabase (Postgres + Auth + Storage) · Recharts · Chart.js-style dashboards · html5-qrcode · jsPDF · SheetJS.

---

## Run 100% locally (Windows / macOS / Linux)

Nothing in this project talks to a cloud service you don't control — the entire backend runs on your machine via the Supabase CLI (Postgres + Auth + Storage + Studio in Docker).

### 1. Prerequisites

| Tool | Version | Notes |
|---|---|---|
| [Node.js](https://nodejs.org) | 20+ | or [Bun](https://bun.sh) 1.1+ (recommended) |
| [Docker Desktop](https://www.docker.com/products/docker-desktop) | latest | Must be **running** before `supabase start` |
| [Supabase CLI](https://supabase.com/docs/guides/local-development/cli/getting-started) | 1.200+ | `npm i -g supabase` or `scoop install supabase` |

### 2. Install dependencies

```bash
bun install       # or: npm install
```

### 3. Start the local backend

```bash
supabase start
```

First run downloads Docker images (~2 min). It prints URLs and keys — you can ignore them, the defaults are already wired up. It also **runs every file in `supabase/migrations/` in order**, so your DB, storage buckets, RLS policies, triggers, and seed data are ready immediately.

Local endpoints:

| Service | URL |
|---|---|
| API (PostgREST + Auth + Storage) | http://127.0.0.1:54321 |
| Postgres | postgresql://postgres:postgres@127.0.0.1:54322/postgres |
| Studio (DB admin UI) | http://127.0.0.1:54323 |
| Inbucket (captured emails) | http://127.0.0.1:54324 |

### 4. Configure env

```bash
cp .env.local.example .env
```

The example file already contains the standard local Supabase demo keys — no editing needed.

### 5. Start the app

```bash
bun dev           # or: npm run dev
```

Open **http://localhost:8080**.

### 6. Create your admin account

Go to `/auth` and register. **The first user to register is automatically promoted to `admin`** (via the `handle_new_user_role` trigger). Every subsequent registration defaults to `receptionist`; an admin can change roles under **Users**.

Email confirmations are disabled in local mode (`supabase/config.toml → auth.email.enable_confirmations = false`) so you can log in immediately.

---

## Useful commands

```bash
supabase stop              # stop the local stack (keeps data)
supabase stop --no-backup  # stop and wipe the local DB volume
supabase db reset          # drop the DB and re-run every migration + seed
supabase migration new my_change    # scaffold a new migration file
supabase status            # show URLs + keys again
```

---

## Project layout

```
.
├── src/
│   ├── routes/                    # File-based routes (TanStack Router)
│   │   ├── __root.tsx             # HTML shell + providers
│   │   ├── index.tsx              # Landing / auth redirect
│   │   ├── auth.tsx               # Sign in / register
│   │   └── _authenticated/        # Protected subtree (redirects to /auth)
│   │       ├── route.tsx          # Auth guard
│   │       ├── dashboard.tsx      # KPIs + charts
│   │       ├── members.tsx
│   │       ├── members.$id.tsx    # Profile + QR + membership actions
│   │       ├── attendance.tsx     # QR scanner + manual check-in
│   │       ├── memberships.tsx    # Plans + all memberships
│   │       ├── trainers.tsx
│   │       ├── payments.tsx       # History + printable receipts
│   │       ├── inventory.tsx      # Products + POS
│   │       ├── reports.tsx        # PDF / Excel exports
│   │       ├── notifications.tsx  # Expiring memberships, alerts
│   │       └── users.tsx          # Staff role management (admin only)
│   ├── components/
│   │   ├── app-sidebar.tsx        # RBAC-aware nav
│   │   ├── page-header.tsx
│   │   └── ui/                    # shadcn/ui primitives
│   ├── hooks/
│   │   └── use-auth.ts            # Session + role
│   ├── lib/
│   │   ├── format.ts              # currency / date helpers
│   │   └── pdf-utils.ts           # Receipt + report generators
│   ├── integrations/supabase/     # Auto-generated client + types
│   └── styles.css                 # VOLT dark/red theme (Tailwind v4)
├── supabase/
│   ├── config.toml                # Local CLI config (ports, auth, storage)
│   └── migrations/                # Full schema + policies + seed
├── .env.local.example             # Copy to .env for local dev
├── package.json
├── vite.config.ts
└── tsconfig.json
```

---

## Features

- **Auth & RBAC** — Email/password auth. Three roles (`admin`, `receptionist`, `trainer`) stored in a separate `user_roles` table (avoids privilege escalation). Enforced by RLS + `has_role()` SECURITY DEFINER function.
- **Members** — CRUD, photo upload to Supabase Storage, auto-generated `VOLT-####` code, unique QR token.
- **QR Attendance** — Camera scan (html5-qrcode) or manual code entry. Records check-in with method.
- **Memberships** — Plans (Monthly / Quarterly / Annual / Day Pass seeded). Assign, renew, freeze, cancel. Auto-expiry status.
- **Payments** — Auto-numbered receipts (`RCP-####` via sequence). Printable PDF receipt (jsPDF).
- **Inventory / POS** — Products with stock. Sale trigger auto-decrements stock atomically.
- **Reports** — Members / Memberships / Payments / Attendance to PDF and Excel (jsPDF + SheetJS).
- **Notifications** — Expiring memberships, low stock alerts.
- **Theme** — Custom VOLT dark black / neon red brand, Oswald + Inter typography.

---

## Point at your own hosted Supabase instead

If you'd rather use a hosted Supabase project instead of the local Docker stack:

1. Create a project at https://supabase.com
2. Link it: `supabase link --project-ref <your-ref>`
3. Push migrations: `supabase db push`
4. Copy the project URL + `anon` key into `.env` (`VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`)
5. `bun dev`

Everything else is identical.

---

## Troubleshooting

**`supabase start` fails / hangs** — Docker Desktop must be running. On Windows enable WSL 2 integration.

**Port already in use** — Change ports in `supabase/config.toml` (54321-54324) and update `.env` accordingly.

**"Failed to fetch" in the browser** — The local backend isn't running. Run `supabase status`; if it shows nothing, `supabase start`.

**Login says "invalid credentials" for a brand-new account** — Confirm email is off in local mode; if you re-enabled it, check http://127.0.0.1:54324 (Inbucket) for the confirmation email.

**Reset everything** — `supabase db reset` drops the DB and re-runs every migration + the plan seed.

---

## License

MIT