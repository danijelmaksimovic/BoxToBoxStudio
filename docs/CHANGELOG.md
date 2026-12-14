# BOX TO BOX – Changelog

## 2026-12-14 – Phase 0: Architecture & documentation
- Project identity fixed: BOX TO BOX (repo/folder `BoxToBoxStudio` kept as created on GitHub; npm package `box-to-box`).
- Local repository flattened from `Projekti/BoxToBoxStudio/BoxToBoxStudio` to `Projekti/BoxToBoxStudio`; work branch `phase-0`.
- Added BLUEPRINT, SPEC, DATABASE, PROJECT_STATE, README, `.gitignore`.
- Decisions: SVG + own interaction layer for the tactical board; board elements and animations stored as a versioned JSONB document; legend appearance snapshot per board element; session exercises stored as snapshots; Supabase + Cloudflare Pages; AI scanning excluded from MVP (preparation only).
- Environment: Node.js LTS (v26.15.0) and npm 11.21.3 installed via winget (verified).
