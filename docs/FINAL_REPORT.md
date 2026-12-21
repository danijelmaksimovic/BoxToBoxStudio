# BOX TO BOX – Final project report (MVP, Phase 8)

**Product:** BOX TO BOX – Football Coaching & Training Platform, a PWA for one coach (data model ready for more users).
**State:** Phases 0–7 approved and live on Cloudflare Pages from `main`. Phase 8 (final QA) is done on branch `phase-8` and awaits the owner's approval.
How to run and maintain it: [MAINTENANCE.md](MAINTENANCE.md).

## 1. What was delivered
| Module | Main capabilities |
|---|---|
| Foundation | Login (email + password, public sign-up off), Serbian Latin UI, light/dark/system theme, responsive layout (bottom navigation on phones), dashboard with recent items and quick actions |
| Custom legends | Several legends, categories, symbols (shapes, colours, line styles, numbers, own SVG – sanitized), reorder, JSON import/export, default legend, delete with usage warning |
| Tactical board | SVG board, 5 pitch types × 2 orientations, symbols from the legend, arrows/passes/curves/free paths, zones, text, numbered steps, move/rotate/resize, groups, lock, z-order, undo/redo, zoom/pan/pinch, simple/advanced mode, autosave |
| Exercise library | Exercise editor (board + description, organization, coaching points, variations, equipment, images), categories, search without diacritics, filters, sort, duplicate |
| Training planner | Sessions from library exercises (as copies), reorder, per-item duration and notes, total time, refresh from / save back to library |
| Animation | Steps with player/ball movement, ball possession, playback with speeds, full-screen presentation, several animations per board |
| Export & print | PDF for exercises and sessions (vector board, Serbian letters), print layouts, board PNG (pitch or transparent), share sheet on phones |
| PWA | Installable, works offline for reading (7-day device copy, per user), update prompt, install help in Settings |

Not in the MVP (by decision): AI notebook scanning, multi-user teams/sharing, curved runs in animations, images in PDF, offline editing.

## 2. Testing (all automated, run on every phase)
| Suite | Count | What it covers |
|---|---|---|
| Vitest – domain, components, hooks | 90 | board model and geometry, animation timeline, legends, exercises, sessions, i18n, export helpers, autosave (incl. resend after reconnect), stale-version reload |
| Vitest – database (PGlite) | 33 | all migrations, constraints, triggers, RPCs, RLS isolation between two users, **security audit** of the whole schema |
| Playwright e2e | 60 passed (+9 intentionally skipped where a profile cannot run the case) | desktop Chromium, Android Chromium, iPhone WebKit: navigation, legends, board, exercises, sessions, animation, export (PDF/PNG/print), offline, install help, security headers + CSP, accessibility |
| Static | – | TypeScript strict (`tsc -b`), ESLint, production build without warnings |

Manual (needs real devices, owner): touch drag and pinch on iPhone/Android, share sheet and saving files on iPhone, installing to the home screen, offline after install.

## 3. Security review (Phase 8)
- **Database:** RLS on all 9 tables. Every policy is for signed-in users only and checks `owner_id = auth.uid()`. Anon has no table access and can execute no function. No `SECURITY DEFINER` functions, and every function has a fixed `search_path`. Image bucket is private (JPEG/PNG/WebP, ≤ 10 MB) with owner-folder policies. Deleting a user cascades to all of their data. All of this is enforced by `supabase/tests/security.test.ts`.
- **Secrets:** none in the repository or its history. Only the public anon/publishable key is used. `.env*` is git-ignored.
- **Browser:** new `public/_headers`: strict Content-Security-Policy (no inline or eval scripts; Supabase as the only other origin), `frame-ancestors 'none'` / `X-Frame-Options: DENY`, `nosniff`, referrer policy, permissions policy. Made compatible: the theme script moved to a file, and zod runs without code generation (`jitless`).
- **Input:** zod validation in the app and structural checks in the database (documents, snapshots, lengths, limits). User SVG is sanitized (DOMPurify).
- **Privacy:** the offline copy is per user and deleted on sign-out. Signed image links are not stored.
- **Dependencies:** `npm audit` reports 4 moderate advisories in build-only tooling (`glob` / `minimatch` inside `workbox-build`, used by the PWA plugin while building). They are not part of the shipped app and not reachable by users. The suggested fix downgrades the PWA plugin, so it is not applied. Re-check when `vite-plugin-pwa` updates.

## 4. Performance
| Measure | Result | Target |
|---|---|---|
| Cold load, slow 4G (1.6 Mbit/s, 150 ms) + 4× slower CPU | first paint 2.3 s, dashboard ready 2.6 s | < 3 s |
| Cold load, fast 4G (9 Mbit/s) + 4× CPU | 1.4 s | – |
| Transferred on first visit (compressed) | ~470 kB, then cached by the service worker | – |
| Board with 100 elements, dragging, 4× slower CPU | 60 fps (median and 95th percentile frame 16.7 ms) | ≥ 50 fps |
| PDF of an exercise | ~0.7 s, ~85 kB | – |

Phase 8 split the libraries (React, Supabase, zod/query) into separate files. The app's own entry file is now 42 kB, and an update downloads only what changed. The PDF library and fonts load only on the first export.

## 5. Fixes made in Phase 8
- A tab opened before a deploy could fail to open a page of the new version → it now reloads once by itself.
- Autosave after a lost connection waited for a manual retry → it now resends when the connection returns.
- Accessibility: the editor got a `main` landmark, the menu button no longer points to a closed list, and dark-theme accent badges now reach 5.4:1 contrast (was 4.0:1).
- Execution order of split files made strict (`strictExecutionOrder`).

## 6. Known limitations
- Real-device checks (above) are manual. Touch is emulated in tests, not multi-touch.
- Offline: read-only, only data opened in the last 7 days, no login without internet.
- Session exercises are copies without image attachments. PDF contains the board and texts, not images.
- Animations move in straight lines. Arrows stay, except arrows attached to a player.
- On the free Supabase plan there are no automatic downloadable backups → monthly backup (MAINTENANCE §5).
- 4 moderate build-tool advisories (§3).

## 7. Possible next steps (not started)
English UI (i18n is ready), sharing an exercise or session as a read-only link, images in PDF, curved runs, offline editing with sync, team/club accounts (schema already has `owner_id` everywhere), AI notebook scanning (prepared by structured models; explicitly out of the MVP).
