# BOX TO BOX

Football Coaching & Training Platform – a progressive web app for creating exercises on an interactive tactical board, managing a personal exercise library, planning training sessions, animating movements and exporting professional PDFs.

**Status:** see [PROJECT_STATE.md](PROJECT_STATE.md).

## Documentation
- [PROJECT_STATE.md](PROJECT_STATE.md) – current phase, decisions, blockers
- [docs/BLUEPRINT.md](docs/BLUEPRINT.md) – architecture and technology decisions
- [docs/SPEC.md](docs/SPEC.md) – functional specification
- [docs/DATABASE.md](docs/DATABASE.md) – database schema and integrity rules
- [docs/CHANGELOG.md](docs/CHANGELOG.md) – change history
- [docs/MAINTENANCE.md](docs/MAINTENANCE.md) – running, releasing, backups, troubleshooting
- [docs/FINAL_REPORT.md](docs/FINAL_REPORT.md) – final project report (tests, security, performance, limitations)

## Stack
React 19 · TypeScript 6 · Vite 8 · Tailwind CSS 4 · React Router · Supabase (Postgres, Auth, Storage) · vite-plugin-pwa · Vitest · Playwright · Cloudflare Pages.

## Local development
Requirements: Node.js ≥ 22 (LTS).

```bash
npm install
npm run dev            # http://localhost:5173
```

Without `.env.local` the app runs in **local preview mode** (no login, nothing is saved, a banner says so).

| Command | Purpose |
|---|---|
| `npm run check` | type check + lint + unit tests + production build |
| `npm run test` | unit/component tests + database tests (Vitest; migrations run in PGlite) |
| `npm run test:e2e` | end-to-end tests on desktop Chromium, Android (Chromium) and iPhone (WebKit) against the production build; first time: `npx playwright install chromium webkit` |
| `npm run build` / `npm run preview` | production build / serve it on http://localhost:4173 |

## Supabase setup (once)
1. [supabase.com](https://supabase.com) → **New project**: name `box-to-box`, region **Central EU (Frankfurt)**, strong database password (keep it in a password manager).
2. **Authentication → Sign In / Providers**: keep *Email* enabled and **turn off "Allow new users to sign up"** (single-user app).
3. **Authentication → Users → Add user → Create new user**: your e-mail + password, tick *Auto Confirm User*.
4. **Project Settings → API Keys**: copy the *Project URL* and the **anon / publishable** key. Never use the `service_role` / secret key in this app.
5. Copy `.env.example` to `.env.local` and fill in `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`. `.env.local` is git-ignored – the repository is public.
6. `npm run dev` → the app now asks for login.

### Database migrations
Each phase that changes the database adds a file in `supabase/migrations/`. Apply new files **in name order**, once each:
1. Supabase dashboard → **SQL Editor → New query**.
2. Paste the whole content of the migration file (`20261214120000_legends.sql`, `20261217120000_boards.sql`, `20261221120000_exercises.sql`, `20261222120000_sessions.sql`, `20261223120000_animations.sql`) and press **Run**. It must end with "Success. No rows returned".
3. Run each file **only once** – running it again fails with "already exists" and changes nothing.
4. Nothing else is needed – the app creates the "Default Football Legend" on the first visit of **Legende**, and the exercises migration also creates the private Storage bucket `attachments` for exercise images.

Migrations are tested locally (`npm run test` runs them in an in-memory Postgres, PGlite), so no Docker or Supabase CLI is required.

## Deployment – Cloudflare Pages (once)
1. [dash.cloudflare.com](https://dash.cloudflare.com) → **Workers & Pages → Create → Pages → Connect to Git** → select the `BoxToBoxStudio` repository.
2. Production branch `main` · Build command `npm run build` · Output directory `dist`.
3. Environment variables (Production): `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `NODE_VERSION` = `22`.
4. Save and deploy. Every push to `main` (i.e. every approved phase) deploys automatically to `https://<project>.pages.dev`.

The app shell is public; all data is protected by login and Row Level Security. Security headers (Content-Security-Policy etc.) come from `public/_headers`, which Cloudflare Pages applies automatically. Releasing, rollback and backups: [docs/MAINTENANCE.md](docs/MAINTENANCE.md).
