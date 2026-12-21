# PROJECT_STATE – BOX TO BOX

**Product:** BOX TO BOX – Football Coaching & Training Platform (PWA).
**Repo:** github.com/danijelmaksimovic/BoxToBoxStudio (**public**) · local `C:\Users\Danijel\Desktop\Projekti\BoxToBoxStudio` · npm package `box-to-box`.
**Docs:** `docs/BLUEPRINT.md` (architecture) · `docs/SPEC.md` (requirements) · `docs/DATABASE.md` (schema) · `docs/CHANGELOG.md`.
**Rules:** one phase at a time; next phase only after the owner's explicit approval. Communication in Serbian, code/identifiers in English.

## Current phase
**Phase 8 – Final QA & deployment: approved by owner 2026-12-21, merged into `main` and pushed.** No database migration. Final report: `docs/FINAL_REPORT.md`; running and maintenance: `docs/MAINTENANCE.md`.
All planned phases (0–8) are complete. MVP is in production use; further work only on the owner's request.

## Phases
- [x] Phase 0 – Architecture, schema, documentation, environment (approved 2026-12-14)
- [x] Phase 1 – Foundation & UI (approved 2026-12-14)
- [x] Phase 2 – Custom Legend Builder (approved 2026-12-14)
- [x] Phase 3 – Tactical Board (approved 2026-12-17)
- [x] Phase 4 – Exercise Library (approved 2026-12-21)
- [x] Phase 5 – Training Planner (approved 2026-12-22)
- [x] Phase 6 – Animation System (approved 2026-12-23)
- [x] Phase 7 – Export & PWA improvements (approved 2026-12-21)
- [x] Phase 8 – Final QA & deployment (approved 2026-12-21)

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

## Completed in Phase 3
- Migration `20261217120000_boards.sql` + 5 DB tests (derived columns, usage count, invalid documents, RLS, legend owner).
- Board domain model `src/domain/board` + 10 unit tests; editor store tests (history, drag = one step).
- Board editor (`src/features/board/editor`): pitches, palette, all drawing tools, handles, multi-select, groups, lock, z-order, undo/redo, zoom/pan/pinch, properties, Simple/Advanced, refresh from legend.
- `/board` list with live previews; `/board/:id` editor with autosave; `/board/scratch` unsaved board (works in local preview mode).
- Tests: 74 Vitest, 29 Playwright e2e (3 device profiles; new board.spec.ts).

## Completed in Phase 4
- Migration `20261221120000_exercises.sql` + 6 DB tests (create with board, field checks and tag normalization, duplicate/delete, RLS, attachment paths and Storage policies, categories match the app).
- Exercise domain `src/domain/exercise` (schema, search/filters/sort) + 6 unit tests.
- `/exercises` library (search, filters, sort, previews, duplicate, delete), `/exercises/:id` editor (board + Opis/Organizacija/Prilozi, autosave, image attachments), `/exercises/scratch` (no database).
- `BoardEditor` panels/tabs, generic `useAutosave`; board list shows standalone boards only; dashboard recent exercises/boards.
- Tests: 89 Vitest (incl. exercise UI with mocked API), 32 Playwright e2e (new exercise.spec.ts).

## Completed in Phase 5
- Migration `20261222120000_sessions.sql` + 5 DB tests (append/reorder/invalid snapshot, copy kept after library delete, duplicate, symbol usage, RLS).
- Session domain `src/domain/session` + 4 unit tests.
- `/sessions` list, `/sessions/:id` planner, `/sessions/:id/items/:itemId` item editor, add-from-library dialog, "Nova vežba" round trip, refresh/save-to-library, dashboard recent sessions.
- Tests: 104 Vitest (incl. 6 planner UI tests with mocked API), 32 Playwright e2e.

## Completed in Phase 6
- Animation domain `src/domain/board/animation.ts` + 5 unit tests; zod validation of steps.
- Migration `20261223120000_animations.sql` + 1 DB test (valid animation accepted, malformed steps rejected).
- Animation mode in the board editor, ball possession, playback, full-screen presentation.
- Tests: 110 Vitest, 35 Playwright e2e (new animation.spec.ts).

## Completed in Phase 7
- PDF files (jsPDF + svg2pdf.js, embedded Inter): exercise (A4, vector board) and training session (cover with exercise table and total, then one page per exercise). Checked visually: Serbian letters, board, layout.
- Print layouts for exercise and session ("Štampaj", light, no app UI, page per exercise).
- Board → PNG (2400 px, pitch or transparent background; white lines turn dark on transparent).
- Phones: "Fajl je spreman" → Preuzmi / Podeli (share sheet); desktop: download.
- Offline reading: loaded data kept in IndexedDB for 7 days per user, deleted on sign-out; "Nema interneta" banner; PDF fonts cached by the service worker after the first export.
- Settings → Instalacija: install button (Chrome/Edge/Android) or instructions (iPhone: Deli → Dodaj na početni ekran).
- Tests: 112 Vitest, 27 DB, 44 Playwright e2e (new export.spec.ts, pwa.spec.ts).

## Completed in Phase 8
- Security review: database audit test (RLS, grants, no definer functions, search_path, private bucket, cascade on user delete); security headers + strict CSP (`public/_headers`, also served by `vite preview`), theme script moved to `public/theme.js`, zod `jitless`; no secrets in repo.
- Performance: libraries split into stable chunks (`react`, `supabase`, `data`), strict execution order; measured 2.6 s cold load on slow 4G + 4× CPU, 60 fps dragging with 100 elements.
- Error handling: one automatic reload when a page file of an older version is missing after a deploy; autosave resends after the connection returns.
- Accessibility: axe WCAG 2.1 A/AA on 10 pages × 2 themes × 3 devices; fixes (editor `main` landmark, menu `aria-controls`, dark accent contrast).
- Tests: 123 Vitest (incl. 33 DB), 60 Playwright e2e passed / 9 skipped (new security.spec.ts, a11y.spec.ts, stale-version test).
- Docs: MAINTENANCE.md, FINAL_REPORT.md, README fixes.

## Blockers / owner actions
- **Phase 6 migration `20261223120000_animations.sql` must be run in the Supabase SQL Editor** (not verifiable from outside: the function is not exposed to anon). Without it boards still save; the database just does not re-check animation steps.
- Phase 5 migration `20261222120000_sessions.sql` applied (verified 2026-12-23: `training_sessions` exists, anon denied).
- Phase 2 and Phase 3 migrations applied (boards verified 2026-12-21: table exists, anon denied). Cloudflare env variables set, production connects to the database (owner, 2026-12-21).
- Phase 4 migration applied and exercises tested by the owner, including duplicate (2026-12-21). Card menus fixed after owner feedback (menus are now rendered over the page).
- ~~Supabase project + user + `.env.local`~~ – done 2026-12-14: publishable key, auth healthy, public sign-up disabled, email provider on (verified). Owner logs in with the real account; production on Cloudflare connects to the database (2026-12-21).
- ~~Cloudflare Pages project connected to the repo~~ – done 2026-12-14, production build from `main` succeeds (owner confirmed). Real-device install check still pending.

## Known issues / limitations
- `npm audit`: 4 moderate advisories in build-only tooling (`glob`/`minimatch` in `workbox-build` via `vite-plugin-pwa`); not in the shipped app. The offered fix downgrades the PWA plugin → not applied; re-check on plugin updates.
- Free Supabase plan: no downloadable automatic backups; inactive projects can be paused → monthly backup (MAINTENANCE.md §5).
- CSP allows only own scripts and `*.supabase.co`: any new external service must be added to `public/_headers`.
- Export: on phones without the share sheet (some Android browsers) the file is downloaded directly. The share sheet and iPhone saving cannot be automated – please test "Preuzmi PDF" and "Izvezi sliku" on iPhone and Android.
- Export: PDF fonts (2 × 340 kB) and the PDF library (~400 kB) load on the first export only; offline export works after one export online.
- Export: image attachments are not in the PDF (only the board and texts).
- Offline: only data that was opened while online is available; editing without internet is not saved (the banner says so). Login without internet is not possible.
- PNG: Chrome needs a short pause so the embedded font draws the board texts (~0.3 s, handled in code); first-export text was missing before the fix.
- Animation: movement is a straight line between steps (no curved runs, post-MVP). Only players, ball, text and step markers move; arrows and zones stay, except that an arrow starting or ending on a player follows him. Drag in a step is checked with mouse in e2e; touch drag uses the same code as the board – please test on iPhone and Android.
- Animation: full-screen uses the browser full screen where allowed; on iPhone (Safari does not allow it for pages) the presentation covers the app window instead.
- Login with the real Supabase project: redirect to /login and the wrong-credentials message verified locally; successful login is confirmed by the owner (Claude does not enter real passwords).
- Initial JS ~ 750 kB (≈ 225 kB gzip) in 4 files (app 42 kB + react, supabase, data libraries); measured under the 3 s target (FINAL_REPORT §4).
- Session exercises are copies: image attachments are not copied, the library exercise keeps them.
- "Nova vežba" from a session opens the library editor; the session copy is refreshed when you return with "Nazad". If you leave another way, use "Osveži iz biblioteke" on the item.
- Sessions are tested against mocks and PGlite, not the real Supabase project – please test with the real account after the migration.
- Exercise list and dashboard load each board document for the previews; fine for a personal library (hundreds of exercises), revisit if it grows large.
- Image upload, signed links and duplicate-with-images are tested against mocks and the DB policies, not against the real Storage – please test with the real account.
- Images are uploaded as they are (no resizing); large photos take longer on mobile data.
- Pinch-zoom and touch drag are covered by code and manual checks only (Playwright emulates taps, not multi-touch); please test on iPhone and Android.
- Default legend symbols are 2 m wide, so on a full pitch on a phone they are small; zoom in, use half/third pitch, or enlarge symbols in the legend / with "Veličina".
- Service worker registers in Playwright Chromium; the Claude in-app browser pane refuses SW registration (pane limitation). Real-device install (iPhone, Android) to be checked after deployment.

## Next approved task
None – all phases approved. Owner steps: real-device checks (touch, share sheet, iPhone saving, install, offline; FINAL_REPORT §2), check login and exercise images on the live site after this deploy (new CSP), first monthly backup (MAINTENANCE.md §5).
