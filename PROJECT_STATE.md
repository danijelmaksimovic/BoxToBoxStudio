# PROJECT_STATE – BOX TO BOX

**Product:** BOX TO BOX – Football Coaching & Training Platform (PWA).
**Repo:** github.com/danijelmaksimovic/BoxToBoxStudio (**public**) · local `C:\Users\Danijel\Desktop\Projekti\BoxToBoxStudio` · npm package `box-to-box`.
**Docs:** `docs/BLUEPRINT.md` (architecture) · `docs/SPEC.md` (requirements) · `docs/DATABASE.md` (schema) · `docs/CHANGELOG.md`.
**Rules:** one phase at a time; next phase only after the owner's explicit approval. Communication in Serbian, code/identifiers in English.

## Current phase
**Phase 1 – Foundation & UI: implemented and tested, awaiting owner review/approval.** Work branch `phase-1` (committed, not merged, not pushed).
Phase 0 approved 2026-12-14 and merged into `main`.

## Phases
- [x] Phase 0 – Architecture, schema, documentation, environment (approved 2026-12-14)
- [x] Phase 1 – Foundation & UI (awaiting approval)
- [ ] Phase 2 – Custom Legend Builder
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
- Logo concepts A/B/C in `docs/brand/logo-concepts.html` (decision pending).

## Blockers / owner actions
- Supabase project + user + `.env.local` (README → Supabase setup). Needed before Phase 2 (data is stored from Phase 2 on).
- Cloudflare Pages project connected to the repo (README → Deployment).
- Choose a logo concept (A, B or C) or request changes.

## Known issues / limitations
- Login against a real Supabase project not tested yet (no project exists); only local preview mode is tested end-to-end.
- Main JS bundle 646 kB (189 kB gzip) → Vite size warning. Acceptable for now; route-level code splitting planned when the board arrives (Phase 3).
- Service worker registers in Playwright Chromium; the Claude in-app browser pane refuses SW registration (pane limitation). Real-device install (iPhone, Android) to be checked after deployment.
- Temporary logo = concept A until a concept is approved.

## Next approved task
None. Phase 2 starts only after the owner's explicit approval of Phase 1.
