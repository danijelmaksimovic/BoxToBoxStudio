# BOX TO BOX – Running and maintaining the application

For the owner (one coach, one Supabase project, one Cloudflare Pages site). Setup steps that are done once are in the [README](../README.md).

## 1. How the pieces fit
| Piece | Where | What it holds |
|---|---|---|
| App (static files) | Cloudflare Pages, built from the `main` branch of the public GitHub repo | code only – no data, no secrets |
| Data | Supabase project (Postgres + Auth + Storage, region Frankfurt) | legends, boards, exercises, sessions, image attachments |
| Secrets | Supabase dashboard + password manager | database password, account password. The app contains only the public (anon/publishable) key, protected by Row Level Security |
| Device copy | browser IndexedDB, per user | data opened in the last 7 days, for reading offline. Deleted on sign-out |

## 2. Everyday use
- Open the site or the installed app and sign in once. The session renews itself.
- Changes save automatically about 1–1.5 s after the last edit. The status shows "Sačuvano" / "Čuvanje…" / "Čuvanje nije uspelo". After a lost connection, unsaved changes are sent again as soon as the internet is back. "Pokušaj ponovo" does the same by hand.
- Without internet: what you opened recently can be read, and the banner "Nema interneta" says so. Changes made offline are kept in the open page only until the connection returns. Do not close the page before the status shows "Sačuvano".

## 3. Releasing a new version
1. Work happens on a branch (`phase-N` or `fix-…`). `npm run check` and `npm run test:e2e` must pass.
2. Merge into `main` and push. Cloudflare builds and publishes in about 1–2 minutes. Check **Workers & Pages → project → Deployments**.
3. Open apps show "Dostupna je nova verzija aplikacije" → **Osveži**. Nothing reloads by itself while you edit. A tab that was opened before the deploy reloads once by itself when it opens a page that the new version replaced.
4. **Roll back:** Cloudflare → Deployments → an older deployment → **Rollback to this deployment**. The database is not rolled back (see §4).

## 4. Database changes (migrations)
- Every change is a new file in `supabase/migrations/` (never edit an applied file). It is tested locally first: `npm run test` runs all migrations in PGlite, including the security audit (`supabase/tests/security.test.ts`). The audit fails when a table has no RLS, anon gets access, or a function runs with elevated rights.
- Apply in the Supabase **SQL Editor**, in name order, once each. Apply the migration **before** releasing the app version that needs it.
- Applied so far: legends, boards, exercises, sessions, animations (Phases 2–6). Phase 7 and 8 have no migration.

## 5. Backups and data safety
- **Free Supabase plan:** no downloadable automatic backups, and an inactive project can be paused after a period without use (about a week – check the current plan terms). A paused project is resumed from the dashboard and no data is lost. Using the app regularly keeps it active.
- **Recommended monthly backup** (needs the database password; run on your own computer):
  ```powershell
  npx supabase db dump --db-url "postgresql://postgres:<PASSWORD>@db.<PROJECT-REF>.supabase.co:5432/postgres" --data-only -f backup-data.sql
  ```
  Keep the file privately (not in the repository). Images: Supabase → Storage → `attachments` → download the folders.
- Legends can also be exported as JSON in the app (Legende → ⋮ → Izvezi JSON).
- Deleted boards, exercises and sessions are soft-deleted (`deleted_at`) and can be restored by hand in the Table Editor if needed.
- The Pro plan adds daily backups and point-in-time recovery, if the data becomes business-critical.

## 6. Security checklist
- Never put the `service_role` / secret key in the app, `.env.local` or the repository (the repository is public).
- Public sign-up stays **off** (Authentication → Providers → Email). New users only via Authentication → Users.
- Response headers (`public/_headers`, used by Cloudflare) set a strict Content-Security-Policy (only own scripts, Supabase as the only other server), forbid embedding the site in other sites, and disable camera, microphone and location. When adding an external service (fonts, analytics, maps…), add its origin there or it will be blocked. The e2e test `security.spec.ts` fails on any violation.
- Dependencies: `npm audit` monthly. Update with `npm update`, then run `npm run check` and `npm run test:e2e` before releasing.

## 7. Troubleshooting
| Symptom | Cause / fix |
|---|---|
| Live site does not ask for login ("Lokalni prikaz") | Cloudflare env variables missing → set `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, then **Retry deployment** (variables are read at build time) |
| "Došlo je do greške" on every page | Supabase project paused or down → dashboard → Restore project; check status.supabase.com |
| Save shows "Čuvanje nije uspelo" | No internet or session expired → it resends when the connection returns. If it persists, sign out and in again |
| A new table / page loads but saving fails right after a release | The release needs a migration that was not applied → apply it in the SQL Editor |
| Installed app shows an old version | Open it, wait for "Dostupna je nova verzija" → Osveži. If needed, close all its windows and open again |
| PDF export fails offline | The PDF library and fonts load on the first export → export once with internet |
| Something blocked after adding an external service | Content-Security-Policy in `public/_headers` → add the origin |

## 8. Commands
| Command | Purpose |
|---|---|
| `npm run dev` | local development, http://localhost:5173 (without `.env.local`: local preview mode, nothing is saved) |
| `npm run check` | types + lint + unit/component/database tests + production build |
| `npm run test:e2e` | browser tests: desktop Chromium, Android Chromium, iPhone WebKit (security, accessibility, offline, export included) |
| `npm run build` / `npm run preview` | production build / serve it locally with the same headers as Cloudflare |
