# BOX TO BOX – Changelog

## 2026-12-21 – Phase 8: Final QA (awaiting approval)
- Security: database audit test over all migrations; security headers and strict Content-Security-Policy (`public/_headers`, applied by Cloudflare and `vite preview`); inline theme script moved to `public/theme.js`; zod without code generation (`jitless`).
- Performance: libraries in separate long-cached files, strict module execution order; measurements in `docs/FINAL_REPORT.md`.
- After a deploy, a tab with an older version reloads once instead of showing an error; autosave resends when the connection returns.
- Accessibility fixes (editor landmark, menu ARIA, dark-theme contrast); automated axe checks.
- New dev dependency: `@axe-core/playwright` (accessibility checks in e2e tests only).
- Docs: `docs/MAINTENANCE.md` (running, releasing, rollback, backups, troubleshooting), `docs/FINAL_REPORT.md`; README fixes.

## 2026-12-21 – Phase 7: Export & PWA improvements (approved)
- PDF export (jsPDF + svg2pdf.js, lazy loaded; Inter embedded): exercise and training session, A4, vector board, page numbers.
- Print layouts for exercise and session ("Štampaj").
- Board → PNG (pitch or transparent background).
- Phones: share sheet ("Podeli") or download; desktop: download.
- Offline reading: react-query cache in IndexedDB (7 days, per user, cleared on sign-out); "Nema interneta" banner; PDF fonts cached by the service worker.
- Settings → Instalacija (install button / iPhone instructions).
- Fix: action menus no longer close when a text field scrolls its text or the phone keyboard closes.
- New dependencies: `jspdf`, `svg2pdf.js` (PDF with vector board), `@tanstack/react-query-persist-client` + `@tanstack/query-async-storage-persister` (offline cache, ~3 kB), dev `@expo-google-fonts/inter` (TTF for the PDF; fontsource has only woff2). 0 npm audit findings.
- Tests: export.spec.ts, pwa.spec.ts (e2e), export helper unit tests.

## 2026-12-23 – Phase 6: Animation System (approved)
- Animation model in the board document: steps with poses of moved elements and ball possession; timeline with eased interpolation; run arrows follow their player (+ unit tests).
- Migration `20261223120000_animations.sql`: the database also validates animation steps (1 new DB test).
- Board editor "Animacija" mode: steps (add, duplicate, reorder, delete, duration), drag players/ball per step, "Lopta kod" / "Lopta ovom igraču", several named animations, undo/redo, autosave.
- Playback (play/pause, restart, previous/next, speed 0,5×–2×) and full-screen presentation.
- E2E test for animating the scratch board (desktop, Android, iPhone profiles).

## 2026-12-22 – Phase 5: Training Planner (approved)
- Migration `20261222120000_sessions.sql`: `training_sessions`, `session_exercises` (snapshot JSONB with validation, derived symbol ids, 50 items per session), trigger `prepare_session_exercise`, RPCs `reorder_session_items` and `duplicate_training_session`; `legend_symbol_usage` now also counts session items. 5 PGlite DB tests.
- Session domain (`src/domain/session`): snapshot model, schemas, library-source state, sorting and search (+ unit tests).
- `/sessions` list (search, duplicate, delete) and `/sessions/:id` planner: fields with autosave, add from library, "Nova vežba" (returns to the session), drag-to-reorder, per-item duration and notes, live total, "Osveži iz biblioteke", "Sačuvaj u biblioteku" (original or new), remove.
- `/sessions/:id/items/:itemId`: board + form editor for the session copy (library unchanged unless saved back).
- Dashboard "Poslednji treninzi"; the symbol delete warning mentions boards, exercises and sessions.
- Removed the "module in development" placeholder (all navigation modules now exist).
- Deviations from the Phase 0 draft: no `pg_jsonschema` (SQL function check), snapshots exclude image attachments.

## 2026-12-21 – Phase 4: Exercise Library (approved)
- Action menus (⋮) are rendered over the page, so cards no longer cut them off (owner feedback).
- Migration `20261221120000_exercises.sql`: `boards.kind`, `exercise_categories` (11 system categories), `exercises`, `exercise_attachments`, ownership/normalization triggers, RPCs `create_exercise` / `duplicate_exercise` / `delete_exercise`, private Storage bucket `attachments` with owner-folder policies. 6 PGlite DB tests (stub `storage` schema added to the harness).
- Exercise domain (`src/domain/exercise`): types, zod schema mirroring the DB checks, diacritics-insensitive search, filters, sorting (+ unit tests).
- Library `/exercises`: search, filters (category, age, players, duration range, equipment), sort, cards with board preview; duplicate and delete.
- Exercise editor `/exercises/:id`: embedded board editor + form (Opis, Organizacija, Prilozi), live validation, autosave, image attachments (JPEG/PNG/WebP ≤ 10 MB, ≤ 20 per exercise) with captions; duplicate (copies images) and delete.
- "Probna vežba" (`/exercises/scratch`) works without a database.
- Dashboard shows the 5 newest exercises and 5 last edited boards; the dashboard is now a lazy chunk.
- Board list shows only standalone boards. `useAutosave` is generic; `SaveStatus` has an "invalid form" state.
- Deviations from the Phase 0 draft: search runs in the app instead of a trigram/`unaccent` index; duplicating copies image files instead of sharing them; no custom exercise categories UI yet; category is optional.

## 2026-12-17 – Phase 3: Tactical Board (approved)
- Migration `20261217120000_boards.sql`: `boards` table (JSONB document, derived pitch_type/schema_version/symbol_ids, legend owner check, RLS), `board_document_is_valid()`, real `legend_symbol_usage` (legend symbol delete now warns with the number of boards).
- Board document model in `src/domain/board` (types, zod schema + migrate, operations: add/update/remove, duplicate, z-order, groups, refresh from legend; geometry: frames, boxes, rotation, path simplification/smoothing).
- Editor: SVG board with pitches (full/half/third/penalty/blank, horizontal/vertical, grass/plain), legend palette (tap to place or drag onto the board), tools (straight/dashed/pass/curved arrow, freehand path, rect/ellipse/polygon zone, text, numbered step), move/rotate/resize/point handles, marquee and long-press multi-select, group/ungroup, lock, z-order, undo/redo (100 steps, a drag = one step), zoom (buttons, wheel, pinch), pan (two fingers, middle button, Space+drag), fit, keyboard shortcuts, properties panel, Simple/Advanced mode (remembered), "Ažuriraj prema legendi" with undo, autosave.
- Boards list with live previews, new board, delete; "Probna tabla" works without a database.
- New dependency: zustand (editor state; ~1 kB) – planned in the blueprint.
- Deviations from the Phase 0 draft: no `pg_jsonschema` (structural SQL check instead), no stored thumbnails (live SVG previews), groups as `groupId` on elements instead of a `groups` list, symbol label/number overrides per element.
- PWA "ready offline" notice hides itself after 5 s and sits above the board toolbar.

## 2026-12-14 – Phase 2: Custom Legend Builder (approved)
- Migration `20261214120000_legends.sql`: `legends`, `legend_categories`, `legend_symbols` with CHECK constraints, single-default index, same-legend triggers, RLS (owner only, no anon) and RPCs (bootstrap, import, set default, delete with "last legend" protection, category delete rules, reorder, symbol usage).
- Database tests on PGlite (Postgres in WASM) – 11 tests incl. RLS isolation between two users.
- Domain: legend types, zod schemas (form + export v1), default legend (9 categories, 19 symbols), export/import with per-item errors, diacritics-insensitive search.
- UI: legend list (create, import, duplicate, export, set default, delete), legend editor (search, category filter, drag-and-drop order, inactive symbols), symbol form with live preview on pitch and paper, categories dialog, custom SVG upload (sanitized with DOMPurify, rendered as an image only).
- New dependencies: @tanstack/react-query, @dnd-kit/core + sortable + utilities, dompurify; dev: @electric-sql/pglite.
- Legend routes are code-split (lazy). Toasts and confirm dialogs added to the UI kit.
- Tests: Vitest and Playwright e2e always run in local preview mode (env overridden), independent of `.env.local`.
- Schema changes vs. the Phase 0 draft: `profiles` deferred (default legend = `legends.is_default`), symbol size 0.3–12 m, `stroke_width` unit 0.1 m, label 1–4 chars, category names stored instead of translated.

## 2026-12-14 – After Phase 1
- Logo concept A (pitch mark) approved as the official BOX TO BOX logo.
- Supabase project connected locally (publishable key, sign-up disabled); Cloudflare Pages production build from `main` succeeds.

## 2026-12-14 – Phase 1: Foundation & UI
- Project initialized: Vite 8, React 19, TypeScript 6 (strict), Tailwind CSS 4, React Router, ESLint, Vitest, Playwright.
- Runtime dependencies: react, react-dom, react-router, @supabase/supabase-js, zod, lucide-react (icons), @fontsource-variable/inter (self-hosted font, Latin subsets only).
- Dev dependencies: vite-plugin-pwa + workbox-window + @vite-pwa/assets-generator (PWA, icons), Tailwind, testing libraries.
- TypeScript 6 chosen over 7 because typescript-eslint supports < 6.1.
- Theme tokens (light/dark), typed i18n, UI kit, responsive layout and navigation, dashboard, settings, login + route guard, local preview mode, PWA manifest / service worker / update prompt.
- Deferred until needed: @tanstack/react-query and @dnd-kit (Phase 2), zustand (Phase 3).
- Logo concepts A/B/C prepared for approval; concept A is the temporary mark.

## 2026-12-14 – Phase 0: Architecture & documentation
- Project identity fixed: BOX TO BOX (repo/folder `BoxToBoxStudio` kept as created on GitHub; npm package `box-to-box`).
- Local repository flattened from `Projekti/BoxToBoxStudio/BoxToBoxStudio` to `Projekti/BoxToBoxStudio`; work branch `phase-0`.
- Added BLUEPRINT, SPEC, DATABASE, PROJECT_STATE, README, `.gitignore`.
- Decisions: SVG + own interaction layer for the tactical board; board elements and animations stored as a versioned JSONB document; legend appearance snapshot per board element; session exercises stored as snapshots; Supabase + Cloudflare Pages; AI scanning excluded from MVP (preparation only).
- Environment: Node.js LTS (v26.15.0) and npm 11.21.3 installed via winget (verified).
