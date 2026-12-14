# BOX TO BOX – Database v1.0 (draft, not yet applied)

Postgres on Supabase. Applied in Phases 1–5 as migrations in `supabase/migrations/`; this file is the reference and is updated with every migration.

## 1. Conventions
- `id uuid primary key default gen_random_uuid()` – stable, never reused, never derived from names.
- Every user-owned table: `owner_id uuid not null default auth.uid() references auth.users on delete cascade`, `created_at timestamptz not null default now()`, `updated_at timestamptz not null default now()` (trigger `set_updated_at`).
- **Soft delete** (`deleted_at timestamptz`) for legends, symbols, boards, exercises, sessions. Nothing historical is hard-deleted by the app in the MVP.
- Enums as Postgres enums; free text with length CHECKs; arrays with GIN indexes where filtered.
- Board documents are JSONB validated by `pg_jsonschema` (schema generated from the zod schema in `src/domain/board`).

## 2. Tables

### profiles
| column | type | notes |
|---|---|---|
| id | uuid PK → auth.users(id) on delete cascade | created by trigger on sign-up |
| display_name | text | ≤ 80 |
| locale | text | default `'sr-Latn'` |
| theme | enum `theme_mode` (system, light, dark) | default system |
| default_legend_id | uuid → legends(id) on delete set null | |
| updated_at | timestamptz | |

### legends
`id, owner_id, name (1–80), description (≤ 500), is_default bool, sort_order int, created_at, updated_at, deleted_at`
- Partial unique index: one `is_default = true` per owner among non-deleted rows.
- The app never lets the last active legend be deleted.

### legend_categories
`id, owner_id, legend_id → legends on delete cascade, name (1–60), system_key text null, sort_order int, created_at, updated_at`
- `system_key` ∈ players, opponents, goalkeepers, equipment, ball, movement, passing, zones, custom for the 9 initial categories (used for i18n of the name and for Simple-mode palette); null for user categories.
- A category that still contains symbols cannot be deleted; its symbols must be moved first (default target: `custom`).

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
| stroke_width | numeric 0.5–10 | |
| label | text ≤ 4 | optional text drawn on symbol |
| number | smallint 0–99 null | optional |
| size | numeric 0.3–5 | default size in metres |
| description | text ≤ 500 | meaning |
| svg_markup | text ≤ 20 000 | sanitized on input (DOMPurify) and re-validated; required iff shape = custom_svg |
| is_active | bool default true | inactive = hidden from palette, still renders |
| sort_order | int | |

### boards
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at, deleted_at | | |
| title | text 1–120 | |
| legend_id | uuid → legends on delete set null | legend used by the palette |
| pitch_type | enum `pitch_type` (full, half, third, penalty, blank) | denormalized from document for lists |
| document | jsonb not null | see §3, CHECK `jsonb_matches_schema(...)` |
| schema_version | smallint not null | equals `document.schemaVersion` |
| symbol_ids | uuid[] not null default '{}' | recomputed on every save; GIN index → "where is this symbol used" |
| thumbnail_path | text null | Storage `thumbnails/` |

Standalone boards (Dashboard "Open Tactical Board") are rows with no exercise.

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
  groups: { id: string; elementIds: string[] }[]
  animations: Animation[]             // empty until Phase 6
}

type ElementBase = { id: string; locked?: boolean; groupId?: string }
type Appearance = { shape: SymbolShape; fillColor: string; strokeColor: string;
                    lineStyle?: LineStyle; strokeWidth: number; label?: string;
                    number?: number; size: number; svgMarkup?: string; name: string }
type SymbolRef = { legendId: string; symbolId: string }

type SymbolElement = ElementBase & { kind: 'symbol'; symbolRef: SymbolRef; appearance: Appearance;
                                     x: number; y: number; rotation: number; scale: number; label?: string }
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
- Per user (on first login, idempotent RPC `bootstrap_user()`): "Default Football Legend" with the 9 categories and the default symbols (player, goalkeeper, opponent, opponent GK, ball, cone, marker, mini goal, goal, mannequin, ladder, hurdle, pass arrow, run arrow, dribble line, zone) – owned by the user so it can be edited.

## 7. Indexes
`owner_id` on all owner tables; `(owner_id, updated_at desc)` for dashboard lists; GIN on `boards.symbol_ids`, `exercises.tags`, `exercises.equipment`; `session_exercises(session_id, position)`; trigram/`unaccent` search on `exercises.title` (so "cucanje" finds "čučanje") – added in Phase 4.
