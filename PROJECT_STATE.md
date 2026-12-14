# PROJECT_STATE – BOX TO BOX

**Product:** BOX TO BOX – Football Coaching & Training Platform (PWA).
**Repo:** github.com/danijelmaksimovic/BoxToBoxStudio (**public**) · local `C:\Users\Danijel\Desktop\Projekti\BoxToBoxStudio` · npm package `box-to-box`.
**Docs:** `docs/BLUEPRINT.md` (architecture) · `docs/SPEC.md` (requirements) · `docs/DATABASE.md` (schema) · `docs/CHANGELOG.md`.
**Rules:** one phase at a time; next phase only after the owner's explicit approval. Communication in Serbian, code/identifiers in English.

## Current phase
**Phase 0 – Architecture & project setup: approved by owner 2026-12-14, merged into `main` (not pushed).**

## Phases
- [x] Phase 0 – Architecture, schema, documentation, environment (approved 2026-12-14)
- [ ] Phase 1 – Foundation & UI (React/Vite/TS/Tailwind, theme, navigation, dashboard shell, PWA base, Supabase auth, deploy)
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
- `.gitignore`, README, CHANGELOG created.
- Node.js v26.15.0 + npm 11.21.3 installed (winget, verified).

## Blockers / owner actions before Phase 1
- Supabase: confirm the account exists; in Phase 1 create project `box-to-box` (region EU, e.g. Frankfurt) – guided.
- Cloudflare: account needed in Phase 1 for Pages deployment – guided.

## Known issues
- None (no code yet).

## Next approved task
None. Phase 1 starts only after the owner's explicit approval.
