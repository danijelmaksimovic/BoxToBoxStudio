# BOX TO BOX – Changelog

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
