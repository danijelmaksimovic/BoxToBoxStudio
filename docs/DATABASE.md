# BOX TO BOX – Database v1.5 (legends, boards, exercises, training sessions and animation checks migrated)

Postgres on Supabase. Applied in Phases 2–6 as migrations in `supabase/migrations/`; this file is the reference and is updated with every migration.

| Migration | Phase | Content |
|---|---|---|
| `20261214120000_legends.sql` | 2 | enums `symbol_shape`, `line_style`; tables `legends`, `legend_categories`, `legend_symbols`; RLS; legend RPCs (§8) |
| `20261217120000_boards.sql` | 3 | enum `pitch_type`; table `boards`; `board_document_is_valid()`; trigger `prepare_board`; real `legend_symbol_usage` |
| `20261222120000_sessions.sql` | 5 | tables `training_sessions`, `session_exercises`; `session_snapshot_is_valid()`; trigger `prepare_session_exercise`; RPCs `reorder_session_items`, `duplicate_training_session`; `legend_symbol_usage` counts session items |
| `20261223120000_animations.sql` | 6 | `board_document_is_valid()` also checks animations: ≤ 50 steps, step `id`, `durationMs` 100–10 000, `transforms` object of `{x, y}` numbers, `ballCarrier` object |
| `20261221120000_exercises.sql` | 4 | `boards.kind`; tables `exercise_categories` (+ 11 system rows), `exercises`, `exercise_attachments`; triggers; RPCs `create_exercise`, `duplicate_exercise`, `delete_exercise`; Storage bucket `attachments` + policies |

Migrations are tested locally against Postgres in WASM (PGlite, `supabase/tests/`) with stub `auth` and `storage` schemas – no Docker needed.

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
| kind | text `standalone` \| `exercise` (Phase 4) | exercise boards are created by `create_exercise` and hidden from the board list |

Trigger `prepare_board` (before insert/update) validates the document, fills the derived columns and checks the legend owner. No thumbnail column: lists render a live SVG preview from the document (thumbnails/Storage return with export in Phase 7 if needed). Standalone boards (Dashboard "Otvori taktičku tablu") have `kind = 'standalone'`.

### exercise_categories
`id, owner_id null, system_key text null unique, name (1–60), sort_order, created_at, updated_at`; CHECK: system row ⇔ no owner.
- `owner_id is null` → the 11 system categories (§6), readable by every signed-in user, not editable. User categories (`owner_id` set) are allowed by the schema; there is no UI for them yet.
- The app keeps the same list in `SYSTEM_CATEGORIES` (`src/domain/exercise/types.ts`) for the scratch exercise; a DB test checks both match.

### exercises
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at, deleted_at | | |
| title | text 1–120 | the board gets the same title |
| category_id | uuid null → exercise_categories on delete restrict | null = "Bez kategorije"; must be a system category or the owner's (`category_not_found`) |
| board_id | uuid not null unique → boards on delete restrict | created together with the exercise (1:1); must be the owner's `kind = 'exercise'` board (`board_not_found`) |
| age_group | text null ≤ 30 | suggestions U7…U19, Seniori; free text allowed |
| players_min, players_max | smallint null 1–60 | CHECK min ≤ max |
| duration_min | smallint null 1–300 | |
| area_length_m, area_width_m | numeric(4,1) null 1–120 | training area dimensions |
| equipment | text[] not null default '{}' | ≤ 30 items, each trimmed, 1–40 chars (`text_array_is_valid`); GIN |
| objective, organization, instructions, coaching_points, variations, progressions, notes | text not null default '' ≤ 5 000 each | |
| tags | text[] not null default '{}' | ≤ 20 items, 1–30 chars; trigger lower-cases, de-duplicates and sorts; GIN |

Trigger `prepare_exercise` normalizes tags and checks board and category ownership. The app validates the same limits with zod (`exerciseFieldsSchema`).

### exercise_attachments
`id, owner_id, exercise_id → exercises on delete cascade, storage_path text unique, mime_type (image/jpeg|png|webp), size_bytes 1 B – 10 MB, caption text not null default '' ≤ 200, sort_order, created_at`
- `storage_path` = `{owner_id}/{exercise_id}/{uuid}.{jpg|png|webp}`; trigger `prepare_exercise_attachment` checks that the path belongs to this owner and exercise and limits an exercise to 20 images (`attachment_limit`).
- Clients may update only `caption` and `sort_order`.

### training_sessions
`id, owner_id, title (1–120), session_date date, age_group ≤ 30, player_count smallint 1–60 null, objective ≤ 2 000, notes ≤ 5 000, created_at, updated_at, deleted_at`

### session_exercises
| column | type | notes |
|---|---|---|
| id, owner_id, created_at, updated_at | | |
| session_id | uuid → training_sessions on delete cascade | |
| position | int | unique (session_id, position) deferrable |
| source_exercise_id | uuid → exercises on delete set null | link to the library original (may be soft-deleted) |
| snapshot | jsonb not null | copy of the exercise: `{ schemaVersion: 1, fields, legendId, document }` (fields = all exercise form fields, document = full board document); checked by `session_snapshot_is_valid()` (object ≤ 1.1 MB, title 1–120, valid board document) |
| symbol_ids | uuid[] | derived from the snapshot board by the trigger (GIN index), used for symbol usage |
| duration_min | smallint 1–300 null | session-specific duration (starts as the exercise duration) |
| session_notes | text ≤ 2 000 | |
| snapshot_taken_at | timestamptz | the library version the copy reflects (later of exercise/board `updated_at`); shown as "verzija od …" |

- Trigger `prepare_session_exercise`: validates the snapshot (`invalid_snapshot`), checks that the session (`session_not_found`) and the source exercise (`exercise_not_found`) belong to the owner, appends at the end when `position` is null, limits a session to 50 items (`session_item_limit`), derives `symbol_ids`.
- Snapshots do not include image attachments (they stay with the library exercise).
- UI states: "izmenjena u biblioteci" = source `updated_at` (exercise or its board) later than `snapshot_taken_at`; "original obrisan" = source soft-deleted; "samo u treningu" = no source.

Total session duration = `sum(duration_min)` (computed in the app, not stored).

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
Limits: ≤ 500 elements, ≤ 50 steps per animation, ≤ 10 animations per board, step duration 100–10 000 ms, document ≤ 1 MB.

Animation semantics (Phase 6, `src/domain/board/animation.ts`): state 0 = the board as drawn; state k = state k-1 with the poses of step k applied. Only symbols, texts and step markers move. `ballCarrier` holds from its step until changed (`null` = released, the ball stays where it was); a carried ball sits next to its player. Lines whose start/end lies on a player follow that player (implicit, computed from the board; the draft `attach` field is not used); a run arrow disappears when the player reaches its end. Playback eases each element from state k-1 to k. Animations are part of the board document, so exercise boards and session snapshots carry them automatically.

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
| Exercise duplicated | `duplicate_exercise` copies the exercise and its board; the app then copies every image file to the new exercise folder and registers it, so no two rows share a file. |
| Attachment deleted | Row deleted, then the Storage object is removed (each file belongs to exactly one row). |
| Exercise deleted | `delete_exercise` soft-deletes the exercise and its board together; attachments stay until a future purge. |

## 5. Row Level Security
- Enabled on **every** table; no table is accessible to `anon`.
- Owner tables: `select/insert/update/delete using (owner_id = auth.uid()) with check (owner_id = auth.uid())`.
- `exercise_categories`, system rows: `select using (owner_id is null or owner_id = auth.uid())`; write only own rows.
- Cross-row checks (e.g. a symbol's category belongs to the same legend, a session item's source exercise belongs to the same owner) enforced by FK + trigger, not only by the UI.
- Storage bucket `attachments` (created by the Phase 4 migration) is **private**, 10 MB per file, JPEG/PNG/WebP only; object path `{owner_id}/{exercise_id}/{file}`; select/insert/update/delete policies on `storage.objects` require the first folder to equal `auth.uid()`; images are shown through signed URLs (1 hour). No `thumbnails` bucket – previews are rendered live.

## 6. Seeding
- Global (migration): 11 system exercise categories (warm_up, technical, tactical, rondo, possession, finishing, attacking, defending, transitions, set_pieces, physical).
- Per user (on first visit of Legende, idempotent RPC `bootstrap_legends(payload)` with an advisory lock): "Default Football Legend" with the 9 categories and 19 default symbols, owned by the user so it can be edited. The payload is built by the app (`src/domain/legend/defaultLegend.ts`) and checked by the DB constraints.

## 7. Indexes
`owner_id` on all owner tables; `(owner_id, updated_at desc)` for dashboard lists; GIN on `boards.symbol_ids`, `exercises.tags`, `exercises.equipment`; `session_exercises(session_id, position)`; `exercise_attachments(exercise_id, sort_order)`. Exercise search runs in the app over the loaded library (title + tags, diacritics-insensitive, `normalizeText`), so no trigram/`unaccent` index is needed for the MVP.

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
| `legend_symbol_usage(uuid[]) → (symbol_id, usage)` | number of not-deleted boards plus items of not-deleted sessions whose `symbol_ids` contain the symbol | – |

Legend export file (`*.legend.json`): `{ format: "box-to-box.legend", version: 1, exportedAt, legend, categories[{key, name, systemKey, sortOrder}], symbols[{categoryKey, …appearance}] }` – no ids or owner, so it imports into any account. Validated by zod (`legendExportSchema`) with a per-item error list before anything is written.

## 9. Exercise functions (Phase 4)
All `security invoker` (RLS applies); `execute` granted to `authenticated` only.

| Function | Purpose | Errors |
|---|---|---|
| `create_exercise(title, category_id, legend_id, document) → uuid` | creates the exercise board (`kind = 'exercise'`) and the exercise in one transaction | `legend_not_found`, `category_not_found`, `invalid_board_document` |
| `duplicate_exercise(id, title) → uuid` | copies the exercise fields and its board | `exercise_not_found` |
| `delete_exercise(id)` | soft-deletes the exercise and its board | `exercise_not_found` |

## 10. Session functions (Phase 5)
All `security invoker` (RLS applies); `execute` granted to `authenticated` only.

| Function | Purpose | Errors |
|---|---|---|
| `reorder_session_items(session_id, ids[])` | sets positions 0…n-1 in the given order (every item exactly once) and touches the session | `session_not_found`, `invalid_order` |
| `duplicate_training_session(id, title) → uuid` | copies the session fields and all items with their snapshots | `session_not_found` |

Adding, editing and removing items, refresh from the library and "save to library" are plain table writes under RLS + the trigger above.
