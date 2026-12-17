# BOX TO BOX – Database v1.2 (legends + boards migrated; exercise/session tables still draft)

Postgres on Supabase. Applied in Phases 2–5 as migrations in `supabase/migrations/`; this file is the reference and is updated with every migration.

| Migration | Phase | Content |
|---|---|---|
| `20261214120000_legends.sql` | 2 | enums `symbol_shape`, `line_style`; tables `legends`, `legend_categories`, `legend_symbols`; RLS; legend RPCs (§8) |
| `20261217120000_boards.sql` | 3 | enum `pitch_type`; table `boards`; `board_document_is_valid()`; trigger `prepare_board`; real `legend_symbol_usage` |

Migrations are tested locally against Postgres in WASM (PGlite, `supabase/tests/`) with a stub `auth` schema – no Docker needed.

## 1. Conventions
- `id uuid primary key default gen_random_uuid()` – stable, never reused, never derived from names.
- Every user-owned table: `owner_id uuid not null default auth.uid() references auth.users on delete cascade`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (trigger `set_updated_at`).
- **Soft delete** (`deleted_at timestamptz`) for legends, symbols, boards, exercises, sessions. Nothing historical is hard-deleted by the app in the MVP.
- Enums as Postgres enums; free text with length CHECKs; arrays with GIN indexes where filtered.
- Board documents are JSONB. The app validates the full document with zod (`src/domain/board/schemas.ts`); the database re-checks structure and limits with the immutable function `board_document_is_valid()` (types of pitch/elements/animations, element kinds, ≤ 500 elements, ≤ 10 animations, ≤ 1 MB). `pg_jsonschema` was dropped: it cannot be tested locally (PGlite) and the structural check covers what the DB must guarantee.

## 2. Tables

### profiles (deferred – not needed until a later phase)
The default legend is `legends.is_default` (one per owner), so `profiles.default_legend_id` is dropped. Theme/locale stay in localStorage for now.

| column | type | notes |
|---|---|---|
| id | uuid PK → auth.users(id) on delete cascade | created by trigger on sign-up |
| display_name | text | ≤ 80 |
| locale | text | default `'sr-Latn'` |
| theme | enum `theme_mode` (system, light, dark) | default system |
| updated_at | timestamptz | |

### legends
`id, owner_id, name (1–80), description (≤ 500), is_default bool, sort_order int, created_at, updated_at, deleted_at`
- Partial unique index: one `is_default = true` per owner among non-deleted rows.
- The app never lets the last active legend be deleted.

### legend_categories
`id, owner_id, legend_id → legends on delete cascade, name (1–60), system_key text null, sort_order int, created_at, updated_at`
- `system_key` ∈ players, opponents, goalkeepers, equipment, ball, movement, passing, zones, custom for the 9 initial categories (used for the Simple-mode palette); null for user categories. Unique per legend. Names are stored (Serbian), not translated, so the user can rename them.
- A category that still contains active symbols cannot be deleted (`category_not_empty`); the `custom` category ("Ostalo") cannot be deleted at all. Soft-deleted symbols of a deleted category are moved to `custom`.

### legend_symbols
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at, deleted_at | | |
| legend_id | uuid → legends on delete cascade | |
| category_id | uuid → legend_categories on delete restrict | |
| name | text 1–60 | |
| shape | enum `symbol_shape` (circle, square, triangle, x, line, arrow, text, custom_svg) | |
| fill_color, stroke_color | text, CHECK `^#[0-9A-Fa-f]{6}$` | |
| line_style | enum (solid, dashed, dotted) null | for line/arrow |
| stroke_width | numeric 0.5–10 | unit = 0.1 m on the pitch (1.5 → 15 cm line) |
| label | text 1–4 null | optional text drawn on symbol; required for shape = text |
| number | smallint 0–99 null | optional |
| size | numeric 0.3–12 | diameter in metres (marker/goal); length for line/arrow |
| description | text ≤ 500 | meaning |
| svg_markup | text ≤ 20 000 | sanitized on input (DOMPurify: no script, style, foreignObject, image, use, href, on*); DB CHECK rejects script/foreignObject/javascript:/on* again; required iff shape = custom_svg; rendered only as an image data URL, never inlined into the DOM |
| is_active | bool default true | inactive = hidden from palette, still renders |
| sort_order | int | |

### boards
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at, deleted_at | | |
| title | text 1–120 | |
| legend_id | uuid → legends on delete set null | legend used by the palette; must belong to the same owner (`legend_not_found`) |
| document | jsonb not null | see §3, CHECK `board_document_is_valid(document)` |
| pitch_type | enum `pitch_type` (full, half, third, penalty, blank) | **derived** from the document by trigger, for lists |
| schema_version | smallint | **derived** from `document.schemaVersion` |
| symbol_ids | uuid[] not null default '{}' | **derived** on every save (symbolRef ids); GIN index → "where is this symbol used" |

Trigger `prepare_board` (before insert/update) validates the document, fills the derived columns and checks the legend owner. No thumbnail column: lists render a live SVG preview from the document (thumbnails/Storage return with export in Phase 7 if needed). Standalone boards (Dashboard "Otvori taktičku tablu") are rows with no exercise.

### exercise_categories
`id, owner_id null, system_key text null, name (1–60), sort_order, created_at, updated_at`
- `owner_id is null` → system rows (the 11 initial categories), readable by every user, not editable. User categories have `owner_id`.

### exercises
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at, deleted_at | | |
| title | text 1–120 | |
| category_id | uuid → exercise_categories on delete restrict | |
| board_id | uuid not null unique → boards on delete restrict | created together with the exercise (1:1) |
| age_group | text ≤ 30 | suggestions U7…U19, Seniori; free text allowed |
| players_min, players_max | smallint 1–60 | CHECK min ≤ max |
| duration_min | smallint 1–300 | |
| area_length_m, area_width_m | numeric 1–120 | training area dimensions |
| equipment | text[] | GIN |
| objective, organization, instructions, coaching_points, variations, progressions, notes | text ≤ 5 000 each | |
| tags | text[] | GIN, lower-cased |

### exercise_attachments
`id, owner_id, exercise_id → exercises on delete cascade, storage_path text unique, mime_type (image/jpeg|png|webp), size_bytes int ≤ 10 MB, caption ≤ 200, sort_order, created_at`

### training_sessions
`id, owner_id, title (1–120), session_date date, age_group ≤ 30, player_count smallint 1–60 null, objective ≤ 2 000, notes ≤ 5 000, created_at, updated_at, deleted_at`

### session_exercises
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at | | |
| session_id | uuid → training_sessions on delete cascade | |
| position | int | unique (session_id, position) deferrable |
| source_exercise_id | uuid → exercises on delete set null | link to the library original (may be soft-deleted) |
| snapshot | jsonb not null | exercise fields + full board document + legend id at the time of adding; validated by `pg_jsonschema` |
| duration_min | smallint 1–300 | session-specific duration |
| session_notes | text ≤ 2 000 | |
| snapshot_taken_at | timestamptz | shown as "verzija od …" |

Total session duration = `sum(duration_min)` (computed in queries/UI, not stored).

## 3. Board document (JSONB, schemaVersion 1)
```ts
type BoardDocument = {
  schemaVersion: 1
  pitch: { type: PitchType; lengthM: number; widthM: number;
           orientation: 'horizontal' | 'vertical'; surface: 'grass' | 'plain' }
  elements: BoardElement[]            // array order = z-order
  animations: Animation[]             // empty until Phase 6
}

type ElementBase = { id: string; locked?: boolean; groupId?: string }   // group = elements sharing groupId (no separate groups list)
type Appearance = { shape: SymbolShape; fillColor: string; strokeColor: string;
                    lineStyle?: LineStyle; strokeWidth: number; label?: string;
                    number?: number; size: number; svgMarkup?: string; name: string }
type SymbolRef = { legendId: string; symbolId: string }

type SymbolElement = ElementBase & { kind: 'symbol'; symbolRef: SymbolRef; appearance: Appearance;
                                     x: number; y: number; rotation: number; scale: number;
                                     label?: string | null; number?: number | null }   // per-element overrides, kept by "Ažuriraj prema legendi"
type LineElement   = ElementBase & { kind: 'line'; symbolRef?: SymbolRef; appearance?: Appearance;
                                     semantic: 'pass' | 'run' | 'dribble' | 'shot' | 'generic';
                                     path: 'straight' | 'curved' | 'freehand'; points: { x: number; y: number }[];
                                     lineStyle: LineStyle; color: string; width: number;
                                     arrowStart: boolean; arrowEnd: boolean;
                                     attach?: { startElementId?: string; endElementId?: string } }
type ZoneElement   = ElementBase & { kind: 'zone'; shape: 'rect' | 'ellipse' | 'polygon';
                                     points: { x: number; y: number }[]; rotation: number;
                                     fill: string; fillOpacity: number; stroke: string; lineStyle: LineStyle }
type TextElement   = ElementBase & { kind: 'text'; x: number; y: number; rotation: number;
                                     text: string; fontSize: number; color: string; align: 'start' | 'middle' | 'end' }
type StepElement   = ElementBase & { kind: 'step'; x: number; y: number; value: number; color: string }

type Animation = { id: string; name: string; steps: AnimationStep[] }
type AnimationStep = { id: string; durationMs: number;
                       transforms: Record<string, { x: number; y: number; rotation?: number }>;  // only moved elements
                       ballCarrier?: Record<string, string | null> }                              // ballId → playerId
```
Limits: ≤ 500 elements, ≤ 50 steps per animation, ≤ 10 animations per board, document ≤ 1 MB.

## 4. Data-integrity rules
| Situation | Rule |
|---|---|
| Symbol renamed / recoloured | Boards unaffected (appearance snapshot). Board shows "legenda izmenjena" hint; user may "Ažuriraj prema legendi". |
| Symbol deleted | Usage count = boards (`symbol_ids @> {id}`) + session snapshots. If > 0: warning with count, confirmation required; then soft delete. Existing boards keep rendering from their snapshot. |
| Legend deleted | Soft delete; its boards keep rendering; `boards.legend_id` stays (palette falls back to default legend). Last active legend cannot be deleted. |
| Category deleted | Blocked while it contains symbols (legend) or exercises (exercise categories). |
| Library exercise edited | Sessions unaffected (snapshots). |
| Library exercise deleted | Soft delete; sessions keep snapshots and show "original obrisan". |
| Session deleted | Soft delete; items remain until a future purge. |
| Attachment deleted | Row deleted + Storage object removed, unless another exercise (duplicate) or session snapshot still references the path (checked before removal). |

## 5. Row Level Security
- Enabled on **every** table; no table is accessible to `anon`.
- Owner tables: `select/insert/update/delete using (owner_id = auth.uid()) with check (owner_id = auth.uid())`.
- `exercise_categories`, system rows: `select using (owner_id is null or owner_id = auth.uid())`; write only own rows.
- Cross-row checks (e.g. a symbol's category belongs to the same legend, a session item's source exercise belongs to the same owner) enforced by FK + trigger, not only by the UI.
- Storage buckets `attachments` and `thumbnails` are **private**; object path `{owner_id}/{…}`; policies require the first path segment to equal `auth.uid()`; files served via signed URLs.

## 6. Seeding
- Global (migration): 11 system exercise categories (warm_up, technical, tactical, rondo, possession, finishing, attacking, defending, transitions, set_pieces, physical).
- Per user (on first visit of Legende, idempotent RPC `bootstrap_legends(payload)` with an advisory lock): "Default Football Legend" with the 9 categories and 19 default symbols, owned by the user so it can be edited. The payload is built by the app (`src/domain/legend/defaultLegend.ts`) and checked by the DB constraints.

## 7. Indexes
`owner_id` on all owner tables; `(owner_id, updated_at desc)` for dashboard lists; GIN on `boards.symbol_ids`, `exercises.tags`, `exercises.equipment`; `session_exercises(session_id, position)`; trigram/`unaccent` search on `exercises.title` (so "cucanje" finds "čučanje") – added in Phase 4.

## 8. Legend functions (Phase 2)
All `security invoker` (RLS applies); `execute` granted to `authenticated` only. Business errors are raised as exception messages that the app maps to Serbian texts (`src/lib/errors.ts`).

| Function | Purpose | Errors |
|---|---|---|
| `bootstrap_legends(p_default_payload jsonb) → uuid` | creates the default legend if the user has none | – |
| `import_legend(p_payload jsonb, p_make_default bool) → uuid` | one transaction: legend + categories + symbols (used by create, duplicate, import) | constraint errors (whole import rolled back) |
| `set_default_legend(p_legend_id)` | exactly one default per owner | `legend_not_found` |
| `delete_legend(p_legend_id)` | soft delete; moves the default to another legend | `last_legend`, `legend_not_found` |
| `delete_legend_category(p_category_id)` | deletes an empty category | `custom_category_protected`, `category_not_empty` |
| `reorder_legend_symbols(uuid[])`, `reorder_legend_categories(uuid[])` | sort_order = array position | – |
| `legend_symbol_usage(uuid[]) → (symbol_id, usage)` | number of not-deleted boards whose `symbol_ids` contain the symbol (Phase 3; session snapshots are added in Phase 5) | – |

Legend export file (`*.legend.json`): `{ format: "box-to-box.legend", version: 1, exportedAt, legend, categories[{key, name, systemKey, sortOrder}], symbols[{categoryKey, …appearance}] }` – no ids or owner, so it imports into any account. Validated by zod (`legendExportSchema`) with a per-item error list before anything is written.
