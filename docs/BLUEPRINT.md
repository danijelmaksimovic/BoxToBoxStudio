# BOX TO BOX – Technical Blueprint v1.0

Football Coaching & Training Platform. Requirements: `docs/SPEC.md` · Schema: `docs/DATABASE.md`.
This file records *how* the requirements are met and *why*.

## 1. Product shape
Personal-first PWA for one coach; data model is multi-user ready (every row has `owner_id`, RLS on every table).
Module chain: **Legend → Tactical Board → Exercise → Training Session → Export**. Animation extends the board; it is not a separate editor.
AI notebook scanning is **out of scope** for the MVP (see §11 for the preparation-only hooks).

## 2. Stack
| Area | Choice | Reason |
|---|---|---|
| UI | React 19 + TypeScript 6 (strict) + Vite 8 + Tailwind CSS 4 | preferred stack; TS 6 (not 7) because typescript-eslint supports < 6.1 |
| Routing | react-router | standard |
| Server state | @tanstack/react-query (added in Phase 2) | caching, loading/error states, later offline persistence |
| Editor state | zustand (added in Phase 3) | tool, selection, zoom, history outside React tree |
| Validation | zod | one schema for forms, board documents, JSON import; reused to generate JSON Schema for DB checks |
| Backend | Supabase (Postgres, Auth, Storage) | no own server needed: no secrets live in the app (MVP has no AI/paid APIs) |
| List reordering | @dnd-kit (added in Phase 2) | touch-capable sortable lists (symbols, session exercises) |
| Icons | lucide-react | consistent, tree-shaken SVG icons |
| PWA | vite-plugin-pwa (Workbox) + @vite-pwa/assets-generator | manifest + service worker; icons generated from `public/favicon.svg` at build time |
| Font | Inter via @fontsource-variable (self-hosted, OFL; only Latin + Latin Ext subsets in `src/fonts.css`) | full Serbian Latin (č ć đ š ž), works offline, embeddable in PDF |
| Export (Phase 7) | jsPDF + svg2pdf.js (lazy chunk); Inter TTF from @expo-google-fonts/inter (dev dependency, bundled as assets) | vector board in PDF, embedded Inter (jsPDF needs TTF; fontsource ships only woff2); html2canvas/canvg aliased to a stub (unused) |
| Tests | Vitest, Testing Library, Playwright (Chromium + WebKit + mobile emulation) | |
| Hosting | Cloudflare Pages (static, HTTPS, deploy from GitHub); headers from `public/_headers` (CSP, frame and permission policies, immutable `/assets`) | free tier allows commercial use; HTTPS required for PWA install |

Any new dependency must be justified in `CHANGELOG.md`.

## 3. Tactical board technology (decision)
| Option | Pros | Cons |
|---|---|---|
| **SVG + React, own interaction layer** ✅ | crisp at any zoom and in print, vector PDF, CSS theming, DOM hit-testing, no dependency, animation = interpolating model values | transform handles, rotation and group transforms written in-house |
| react-konva (Canvas) | ready Transformer, good touch, built-in tweens | raster-only export, larger API, theming via JS |
| Fabric.js | feature-rich editor | model tied to Fabric objects (violates "model independent of rendering"), awkward with React |
| tldraw / Excalidraw | complete editors | not football notation; tldraw needs a commercial licence |

Expected load is < 200 elements per board, well within SVG performance.

## 4. Architecture layers
```
ui/  ──►  features/*  ──►  domain/  (pure TS + zod, no React, no Supabase)
                 │
                 └──►  features/*/api.ts  ──►  lib/supabase.ts  ──►  Supabase
```
- `domain/` – types, zod schemas, pure functions (board operations, history, duration sums, snapshot creation, legend appearance resolution, document migrations). Fully unit-tested.
- `features/*/api.ts` – the only place that talks to Supabase; returns validated domain types. Wrapped by react-query hooks.
- Components never call Supabase directly and never contain business rules.

## 5. Folder structure
```
BoxToBoxStudio/              (git repo; npm package name: box-to-box)
  src/
    app/        router, layouts, providers, theme, PWA registration
    ui/         design system: Button, IconButton, Input, Select, Dialog, Sheet, Card, Tabs, Toast, EmptyState
    domain/     board/ legend/ exercise/ session/ shared/ (ids, dates, validation)
    lib/        supabase client, i18n, utilities
    features/
      dashboard/  legends/  exercises/  sessions/  settings/
      board/      model/ (store, history) render/ (SVG) interaction/ (pointer, gestures, handles) tools/
      animation/  export/
    i18n/       sr.ts (source of truth), en.ts (later)
  supabase/     migrations/*.sql, seed.sql
  tests/e2e/    Playwright specs
  public/       icons, manifest assets
  docs/         BLUEPRINT, SPEC, DATABASE, CHANGELOG
  PROJECT_STATE.md, README.md
```

## 6. Tactical board model
The board is a **versioned JSON document** stored in `boards.document` (see DATABASE.md §3). Rendering, interaction, animation and export only read/write this document.

- **Coordinates in pitch metres** (origin top-left of the pitch area, x along length). Zoom/pan are view state, never stored.
- **Pitch types**: `full` 105×68 · `half` 52.5×68 · `third` 35×68 · `penalty` 24×44 · `blank` (user size). Orientation horizontal/vertical.
- **Element kinds**: `symbol` (players, GKs, ball, cones, goals, ladders… – every placeable item comes from a legend), `line` (straight/curved/freehand; solid/dashed/dotted; arrowheads; semantic `pass|run|dribble|shot|generic`; optional attachment to element ids so lines follow players), `zone` (rect/ellipse/polygon), `text`, `step` (numbered sequence badge).
- **Legend reference + appearance snapshot**: an element stores `symbolRef {legendId, symbolId}` **and** a copy of the appearance (shape, colours, label, number, SVG) taken when placed. Old boards keep their original look when a legend changes; the board offers an explicit "Ažuriraj prema legendi" (refresh from legend) action that re-copies appearance for referenced symbols that still exist.
- **Array order = z-order.** A group is the set of elements with the same `groupId`; selecting one member selects the whole group, so moves/deletes apply to all members.
- **Display frame**: vertical boards are the same pitch turned 90° clockwise at render time (`pitchFrame()`); stored coordinates never change, symbols and text stay upright.
- **Editor code** (`src/features/board/editor/`): `store.ts` (zustand, one store per editor: document, history, selection, tool, view), `interaction.ts` (pointer/gesture state machine), `BoardCanvas.tsx` (SVG, selection handles), `ElementView.tsx` + `PitchView.tsx` (pure rendering, reused for previews and later export), `Palette`, `Toolbar`, `PropertiesPanel`. Editors are full-screen routes (`/board/:id`, `/board/scratch`, `/exercises/:id`, `/exercises/scratch`) outside the app navigation. `BoardEditor` accepts `panels` (extra tabs: on phones next to the board, on desktop a side panel together with element properties) – the exercise editor is the board editor plus its form panels. `useAutosave<T>` saves the board document together with any related data (board title/legend, exercise form).
- **History**: snapshot-based undo/redo of the document (structural sharing; max 100 steps; continuous drags commit once on pointer-up).
- **Simple vs Advanced mode**: one editor; the mode filters toolbars and panels. Data is identical.
- **Migrations**: `schemaVersion` + `migrateBoardDocument()` in `domain/board`; old documents are upgraded on load, never rejected.

## 7. Interaction (mouse + touch)
- Pointer Events only; `touch-action: none` on the board surface.
- One finger / mouse: select, drag, draw with the active tool. Two fingers: pinch-zoom + pan (always, cancels the current one-finger action). Mouse wheel zoom, space/middle-drag pan.
- Larger hit areas and handles on `pointer: coarse`. Long-press = add to selection on touch; marquee selection with mouse.
- Keyboard: Delete, Ctrl+Z/Y, Ctrl+D, Ctrl+G/Shift+G, arrows (nudge).
- Palette: symbols of the board's legend grouped by category; Simple mode shows the most used categories only.

## 8. Animation (Phase 6)
Stored inside the board document: `animations[]` → `steps[]`. Step 0 is the static board. Each step stores the target position/rotation only for elements that move, plus ball possession (`ballCarrier`: ball follows a player). Playback linearly interpolates between steps; lines attached to elements follow them. Play/pause, speed 0.5×–2×, step-by-step. Path-following along drawn curves is post-MVP. No player/ball logic is duplicated: the same renderer draws interpolated documents.
Implementation (Phase 6): `src/domain/board/animation.ts` (states, timeline `frameAt`/`stepDocument`, step editing) and `src/features/board/animation` (`useAnimationEditor`, `AnimationBar`, `PresentationView`). Animation mode reuses the board interaction on a second editor store that holds the board at the selected step (non-movable elements locked, movable ones drawn on top); each finished change is turned into step poses and committed to the main store, so undo/redo and autosave work unchanged.

## 9. Exercises and sessions
- Creating an exercise creates its board automatically (1:1). The board editor is embedded in the exercise editor.
- A session stores **snapshots**: adding a library exercise copies the exercise fields + board document into `session_exercises.snapshot` and keeps `source_exercise_id`. Edits inside the session change only the snapshot. Explicit actions: "Osveži iz biblioteke" (overwrite snapshot from current library version) and "Sačuvaj u biblioteku" (save snapshot back as new or existing exercise).
- Total session duration is computed from items, never stored.
- Implementation (Phase 5): `src/domain/session` (snapshot type, zod schemas, source state, sorting/search), `src/features/sessions` (api, queries, list, session page, item editor). The exercise form panels are shared through `features/exercises/exerciseEditing.tsx`. Session fields autosave with `src/lib/useValueAutosave.ts` (debounced, flush on hide/unmount); item edits save on blur; reorder is optimistic. The exercise editor accepts `?back=/sessions/…` to return to a session.

## 10. Cross-cutting
- **Auth**: Supabase email + password; without env variables the app runs in *local preview mode* (no login, banner shown); public sign-ups disabled in the Supabase dashboard (single user). Every query is protected by RLS, so the public anon/publishable key is safe in the frontend. The service-role key is never used in the app or committed.
- **Env**: `.env.local` (git-ignored) with `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`; `.env.example` committed without values. The GitHub repo is **public**: no personal data, keys or real exercises in the repo.
- **Validation**: zod on every form, import and API response; Postgres CHECK constraints, enums and a structural check function on board documents so the DB never relies on the frontend alone.
- **Errors**: react-query error states, toast for transient errors, inline messages for forms, error boundary per route. Optimistic UI only for reorder.
- **i18n**: typed dictionary `sr.ts` + `t()` (plain function, typed keys; a locale switch will reload the app); plurals via `Intl.PluralRules('sr-Latn')`; dates via `Intl.DateTimeFormat`. No hard-coded UI strings.
- **Theme**: CSS variables (light/dark) mapped to Tailwind tokens. Foundation navy/charcoal (`#0F172A`-range), accent pitch green (`#16A34A`-range), neutral greys. Theme follows system by default, switchable in Settings.
- **Branding**: logo concept **A (pitch mark)** approved 2026-12-14 – navy rounded square with green pitch outline, both penalty boxes and the halfway line, next to the "BOX TO BOX" wordmark (Inter ExtraBold, wide tracking). Source: `public/favicon.svg` (PWA icons are generated from it) and `src/ui/Logo.tsx`. Alternatives B/C kept in `docs/brand/logo-concepts.html`.
- **PWA**: `registerType: prompt` – a new version is activated only after the user taps "Osveži" (never reloads unsaved work); manifest (name/short_name "BOX TO BOX", description "Football Coaching & Training Platform", theme colours, icons incl. apple-touch-icon, standalone). App shell cached; data offline read-only (Phase 7: react-query persisted to IndexedDB with @tanstack/react-query-persist-client, 7 days, keyed by user id, cleared on sign-out; signed image links not persisted). PDF fonts cached at runtime (CacheFirst). Editing requires a connection and the "Nema interneta" banner says so. Install: `beforeinstallprompt` button in Settings, iOS instructions.
- **iOS**: safe-area insets, `100dvh`, inputs ≥ 16 px, installed PWA has its own login session.

## 11. Future AI scanner – preparation only
Nothing AI-related is implemented. The architecture already allows it: board documents are structured and render-independent, legends/symbols have stable ids, exercise fields are structured, exercises accept image attachments, and `domain/` exposes `createExerciseDraft()` / board builders that any future importer can call.

## 12. Development workflow
- One branch per phase (`phase-N`), small logical commits. At phase end: tests, docs, `PROJECT_STATE.md` update, report → owner approval → merge to `main` (+ push only with approval).
- DB changes only through SQL files in `supabase/migrations/`, applied to the hosted project by the owner in the Supabase SQL Editor (README → Database migrations). They are tested first against Postgres in WASM (`@electric-sql/pglite`, dev dependency) with a stub `auth` schema: constraints, triggers, RPCs and RLS isolation between two users.
- Testing per phase: `tsc -b`, lint, Vitest (domain + components + DB), Playwright e2e (built in mode `e2e` = always local preview, never touches real data), Playwright e2e for main flows (Chromium, WebKit, mobile viewport), build, console-error check. RLS tested with two test users. Real-device checks (iPhone + Android) listed as manual steps.

## 13. Phases
| # | Scope | Verification |
|---|---|---|
| 0 | Architecture, schema, docs, environment | owner review |
| 1 | Vite/React/TS/Tailwind, theme, layout, navigation, dashboard shell, UI kit, i18n, PWA base, Supabase client + auth, Cloudflare deploy | build, types, e2e navigation, Lighthouse PWA |
| 2 | Legend Builder (profiles, categories, symbols, preview, reorder, JSON import/export, usage-safe delete) | unit + e2e CRUD, RLS test |
| 3 | Tactical Board (pitches, palette, tools, transforms, groups, undo/redo, zoom/pan, save/open) | unit (model) + e2e mouse/touch emulation + device test |
| 4 | Exercise Library (editor with embedded board, filters, tags, attachments) | e2e workflows |
| 5 | Training Planner (snapshots, reorder, durations, notes) | unit (snapshot) + e2e |
| 6 | Animation (steps, playback, speed, persistence) | unit (interpolation) + e2e |
| 7 | Export PNG/PDF, print layouts, offline read, install polish | export checks + devices |
| 8 | QA, security review, performance, deployment docs | full regression |
