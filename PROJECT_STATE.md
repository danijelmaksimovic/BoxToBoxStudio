# PROJECT_STATE – BOX TO BOX

**Product:** BOX TO BOX – Football Coaching & Training Platform (PWA).
**Repo:** github.com/danijelmaksimovic/BoxToBoxStudio (**public**) · local `C:\Users\Danijel\Desktop\Projekti\BoxToBoxStudio` · npm package `box-to-box`.
**Docs:** `docs/BLUEPRINT.md` (architecture) · `docs/SPEC.md` (requirements) · `docs/DATABASE.md` (schema) · `docs/CHANGELOG.md`.
**Rules:** one phase at a time; next phase only after the owner's explicit approval. Communication in Serbian, code/identifiers in English.

## Current phase
**Phase 2 – Custom Legend Builder: approved by owner 2026-12-14, merged into `main` and pushed.**
The migration must be applied by the owner in the Supabase SQL Editor before Legende works with the real database. Phase 3 (Tactical Board) not started – requires explicit approval.

## Phases
- [x] Phase 0 – Architecture, schema, documentation, environment (approved 2026-12-14)
- [x] Phase 1 – Foundation & UI (approved 2026-12-14)
- [x] Phase 2 – Custom Legend Builder (approved 2026-12-14)
- [ ] Phase 3 – Tactical Board
- [ ] Phase 4 – Exercise Library
- [ ] Phase 5 – Training Planner
- [ ] Phase 6 – Animation System
- [ ] Phase 7 – Export & PWA improvements
- [ ] Phase 8 – Final QA & deployment

## Key decisions (approved 2026-12-14)
- Stack: React + TS + Vite + Tailwind; Supabase (Postgres, Auth, Storage); Cloudflare Pages hosting.
- Tactical board: SVG + own interaction layer (no canvas library).
- Board elements + animations: one versioned JSONB document per board (no element/animation tables); validated by zod + `pg_jsonschema`.
- Every board element keeps `symbolRef` **and** an appearance snapshot → old boards keep their look; explicit "Ažuriraj prema legendi".
- Session exercises are snapshots of library exercises (+ `source_exercise_id`); explicit refresh / save-back.
- Soft delete for all historical data; symbol deletion warns with usage count.
- UI in Serbian Latin; typed i18n prepared for English.
- No AI in MVP – preparation only (structured models, stable ids, attachments).
- Single user: email + password, public sign-up disabled; RLS on every table.
- Repo is public → no secrets or personal data committed (`.env*` git-ignored).

## Completed in Phase 0
- Environment inspected; local repo flattened and kept under its GitHub name.
- Architecture, specification and database design documented.
- Node.js v26.15.0 + npm 11.21.3 installed (winget, verified).

## Completed in Phase 1
- Vite 8 + React 19 + TypeScript 6 (strict) + Tailwind 4; ESLint; path alias `@/`; `.gitattributes` (LF).
- Design tokens (navy/charcoal + pitch green) for light/dark; theme System/Light/Dark saved locally, applied before first paint.
- i18n: typed `t()` with Serbian plural rules; all UI strings in `src/i18n/sr.ts`.
- UI kit: Button, IconButton, Card, Field, EmptyState, PageHeader, Spinner, Logo.
- Layout: desktop sidebar; mobile top bar + bottom bar (Početna, Treninzi, Vežbe, Tabla, Više); safe-area aware.
- Routes: dashboard, placeholders for sessions/exercises/board/legends (with phase number), settings, "Više", login, not-found/error page.
- Dashboard: 5 quick actions, three "recent" sections (empty states), getting-started steps.
- Supabase client + email/password login, route guard, sign-out; local preview mode without env variables.
- PWA: manifest, generated icons (incl. maskable + apple-touch), Workbox precache, update prompt.
- Tests: 13 unit/component (Vitest), 19 e2e (Playwright: desktop Chromium, Android Chromium, iPhone WebKit).
- Logo concepts A/B/C in `docs/brand/logo-concepts.html`; **concept A approved** 2026-12-14.

## Completed in Phase 2
- Migration `supabase/migrations/20261214120000_legends.sql` (tables, constraints, RLS, RPCs) + 11 DB tests on PGlite.
- Domain layer `src/domain/legend` (types, zod schemas, default legend, export/import v1, search).
- API layer `src/features/legends/api.ts` (only Supabase consumer, validated rows) + react-query hooks with toasts and optimistic reorder.
- Pages: `/legends` (list) and `/legends/:legendId` (editor), lazy-loaded; local preview mode shows "Potrebna je baza podataka".
- Symbol form: 8 shapes, colours with swatches, line style/width, label, number, size, description, active flag, custom SVG (sanitized), live preview on pitch and paper; duplicate and delete (with usage count – 0 until Phase 3).
- Categories: add, rename, drag reorder, delete (blocked when not empty; "Ostalo" protected).
- Export `<name>.legend.json` and import with a per-item error list; import is one DB transaction.
- UI kit: Dialog (bottom sheet on phone), ConfirmDialog, Menu, SortableList (dnd-kit, handle only), Toaster, ColorField, form controls.
- Tests: 56 Vitest (domain, lib, DB, components), 22 Playwright e2e (3 device profiles).

## Blockers / owner actions
- **Apply the Phase 2 migration** in Supabase SQL Editor (README → Database migrations), then test Legende with the real account.
- ~~Supabase project + user + `.env.local`~~ – done 2026-12-14: publishable key, auth healthy, public sign-up disabled, email provider on (verified). Owner to confirm a successful login with the real account. Cloudflare env variables for production still to be set by owner.
- ~~Cloudflare Pages project connected to the repo~~ – done 2026-12-14, production build from `main` succeeds (owner confirmed). Real-device install check still pending.

## Known issues / limitations
- Login with the real Supabase project: redirect to /login and the wrong-credentials message verified locally; successful login is confirmed by the owner (Claude does not enter real passwords).
- Main JS bundle 686 kB (201 kB gzip) → Vite size warning. Legend pages are already lazy chunks; splitting the Supabase client / vendor chunk is planned with the board (Phase 3).
- Symbol usage count is always 0 until boards exist (Phase 3 replaces `legend_symbol_usage`).
- Legend UI was verified with mocked API in component tests and in local preview mode; the real-database flow is verified only after the owner applies the migration.
- Service worker registers in Playwright Chromium; the Claude in-app browser pane refuses SW registration (pane limitation). Real-device install (iPhone, Android) to be checked after deployment.

## Next approved task
None. Phase 3 (Tactical Board) starts only after the owner's explicit approval.
