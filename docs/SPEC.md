# BOX TO BOX – Functional Specification v1.0

Football Coaching & Training Platform. Architecture: `docs/BLUEPRINT.md` · Data: `docs/DATABASE.md`.
UI language: Serbian (Latin script); English prepared, not shipped in MVP.

## 1. Scope
**MVP:** Dashboard · Legend Builder · Tactical Board (Simple/Advanced) · Exercise Library · Training Planner · Animation (step-based) · Export PNG/PDF + print · PWA (install, offline read).
**Not in MVP:** AI notebook scanning and any AI integration · GIF/video export · share links · multi-user, clubs, collaboration, payments, marketplace · offline editing/sync · path-following animation · English UI · trash/restore UI for soft-deleted items.

## 2. General
- Works on Windows desktop browsers, Android phones/tablets (Chrome), iPhone/iPad (Safari); installable, but usable without installing.
- Light/dark theme (system default, switchable). Touch, mouse and keyboard.
- Single user: email + password login; no public registration.
- All lists show loading, empty and error states. Destructive actions ask for confirmation.
- Navigation: desktop sidebar (Početna, Treninzi, Vežbe, Taktička tabla, Legende, Podešavanja); mobile bottom bar (Početna, Treninzi, Vežbe, Tabla, Više).

## 3. Dashboard
- Sections: recent training sessions, recently created exercises, recently edited boards (5 each, with a small board preview). Exercises and boards are shown since Phase 4, sessions since Phase 5.
- Quick actions: Novi trening, Nova vežba, Otvori taktičku tablu, Biblioteka vežbi, Upravljaj legendama.
- Empty state for first use explains the three first steps (legend → exercise → training).

## 4. Legend Builder
- **Legends:** list, create, rename/edit, duplicate (deep copy with new ids), delete (soft, not the last one), set default.
- **Categories:** 9 initial (Igrači, Protivnici, Golmani, Oprema, Lopta, Kretanje, Dodavanje, Taktičke zone, Ostalo) + custom; rename, reorder, delete when empty.
- **Symbols:** create, edit, duplicate, delete (usage warning + confirmation), reorder (drag, touch), search by name/description, filter by category, active/inactive toggle.
- **Symbol fields:** name, shape (circle, square, triangle, X, line, arrow, text, custom SVG), fill/stroke colour, line style and width (line/arrow), label, number, default size, category, description, active.
- **Custom SVG:** upload/paste; sanitized; rejected with a clear message if unsafe or > 20 KB.
- **Preview:** live preview in the editor on a pitch-coloured tile, at board scale, in both themes.
- **JSON import/export:** export one legend (categories + symbols, format `box-to-box.legend`, version 1). Import validates fully, creates a **new** legend with new ids (never overwrites), reports errors per item.

## 5. Tactical Board
- **Pitch:** full, half, one-third, penalty area, blank (custom size); horizontal/vertical; switchable at any time (elements keep metre coordinates).
- **Legend:** board uses one legend profile, selectable; palette shows its active symbols by category.
- **Elements:** all legend symbols (players, GKs, opponents, opponent GKs, ball, cones, markers, goals, mannequins, ladders, hurdles, custom); drawing tools: straight arrow, dashed arrow, curved arrow, passing line, movement path (freehand), zone (rect/ellipse/polygon), text, numbered step.
- **Interaction:** place (tap or drag from palette), move, rotate, resize, duplicate, delete, lock, multi-select (marquee / long-press), group/ungroup, bring forward/back, undo/redo, zoom (buttons, wheel, pinch), pan, fit to screen. Properties panel: colour, label, number, line style, arrowheads.
- **Simple mode:** symbols of Igrači/Protivnici/Golmani/Lopta/Oprema, straight + dashed arrow, text; move/rotate/delete/undo. **Advanced mode:** everything.
- **Save:** autosave after 1.5 s of inactivity, when the app is hidden and on leave (status: Sačuvano / Čuvanje… / Nesačuvano / greška with retry); title editable; lists show a live preview of the board (no stored thumbnail); reopen restores exactly. New boards start vertical on portrait screens.
- **Probna tabla** (`/board/scratch`): the full editor with the default legend that is never saved – works in local preview mode without a database. "Ažuriraj prema legendi" refreshes symbol appearance from the current legend (with undo).

## 6. Exercise Library
- **Fields:** title, category, age group, players min–max, duration, area dimensions, equipment (chips), objective, organization, instructions, coaching points, variations, progressions, notes, tags, board (embedded editor), legend (via board), image attachments (JPEG/PNG/WebP, ≤ 10 MB, multiple).
- **Actions:** create (board created automatically), edit with autosave (the board is saved even while a form field is invalid; the form waits until it is valid – status "Proveri polja"), duplicate (copies board and image files), delete (soft, confirmation; sessions unaffected).
- **Find:** text search (title, tags; diacritics-insensitive), filters: category, age group, player count, duration range, equipment; sort: recently edited, name, duration.
- **Editor layout:** desktop – palette, board, and a side panel with tabs Opis / Organizacija / Prilozi / Svojstva (Svojstva opens while a board element is selected); mobile – tabs (Tabla / Opis / Organizacija / Prilozi). Tabs: Opis = category, age, objective, instructions, coaching points, variations, progressions, tags, notes; Organizacija = players, duration, area, equipment, organization.
- **Search state** (text, filters, sort) is kept in the address, so it survives opening an exercise and going back.
- **Probna vežba** (`/exercises/scratch`): the full exercise editor that is never saved (no images) – works in local preview mode.
- Custom exercise categories: allowed by the database, no UI yet (later phase if needed).

## 7. Training Planner
- **Session fields:** title, date, age group, player count, objective, notes, ordered exercises; total duration shown live.
- **Add exercise:** pick from library (search + filters) → snapshot is copied into the session; or create new directly in the session (saved to library and added as snapshot).
- **Per item:** reorder (drag, touch), duration, session notes, open details (board, description, organization, coaching points, equipment, variations, progressions), edit details (changes the session copy only), remove.
- **Sync actions per item:** "Osveži iz biblioteke" (confirm: replaces session copy with the current library version) and "Sačuvaj u biblioteku" (update original or save as new exercise). Item shows "verzija od <datum>" and "original obrisan" when applicable.
- **Actions on session:** create, edit, duplicate (with all snapshots), delete (soft), list sorted by date with search.
- **Implemented (Phase 5):** `/sessions` list (date desc, undated last, diacritics-insensitive search, duplicate, delete); `/sessions/:id` (fields autosave after 1 s, invalid values are not saved; up to 50 exercises; drag to reorder; duration and notes saved when leaving the field; badges "verzija od", "izmenjena u biblioteci", "original obrisan", "samo u treningu"); "Dodaj iz biblioteke" dialog (search + category, stays open to add several); "Nova vežba" creates a library exercise, adds it, opens the library editor and returns to the session, where the copy is refreshed; `/sessions/:id/items/:itemId` edits the session copy (board + Opis/Organizacija, autosave) with "Osveži iz biblioteke" and "Sačuvaj u biblioteku". "Ažuriraj original" is offered only while the original exists. Attachments stay in the library. Dashboard shows the 5 next/latest sessions.

## 8. Animation (Phase 6)
- Per board: one or more named animations; each a list of steps.
- Editing: add/duplicate/delete/reorder steps; in a step, move players/ball to new positions; set ball carrier; step duration.
- Playback: play, pause, previous/next step, restart, speed 0.5× / 1× / 1.5× / 2×; full-screen presentation mode.
- Arrows attached to players follow them; elements not moved in a step keep their previous position.
- Saved with the board; included in session snapshots.
- **Implemented (Phase 6):** "Animacija" button in every board editor (boards, exercises, session exercises, scratch board). Step buttons "Početak, 1, 2 …" + "Dodaj korak"; in a step, drag/rotate players, ball, text and step markers (the arrows and zones stay; arrows starting/ending on a player follow him). Ball: select the ball → "Lopta kod" a player (or Slobodna), or select a player → "Lopta ovom igraču" (a pass). Step menu: duplicate, earlier/later, delete; duration 0,5–5 s. Playback: play/pause, restart, previous/next, speed 0,5×–2×; "Prikaz preko celog ekrana" (browser full screen where allowed, Esc closes). Up to 10 named animations per board (new, rename, delete). Undo/redo cover animation changes. Keyboard: Space play/pause, arrows move the selection or change the step.

## 9. Export & print (Phase 7)
- Board → PNG (2× resolution, transparent or pitch background).
- Exercise → PDF (A4 portrait): BOX TO BOX header, title, category/age/players/duration/area, board, objective, organization, instructions, coaching points, variations/progressions, equipment.
- Session → PDF: cover with session data and exercise list with durations, then one section per exercise.
- Print: printer-friendly layouts for exercise and session (light theme, no UI chrome).
- Serbian characters correct in all exports. iPhone: share sheet / save; desktop: download.
- **Implemented (Phase 7):** exercise editor and session page menu → "Preuzmi PDF" and "Štampaj"; every board editor menu → "Izvezi sliku (PNG)" (Sa terenom / Providna). Session PDF: cover (title, date, age, players, objective, notes, exercise table with total minutes), then one page per exercise with "Trajanje u treningu" and the session note. On phones the finished file opens "Fajl je spreman" (Preuzmi / Podeli). File names without diacritics (`vezba-…pdf`, `trening-…-datum.pdf`, `tabla-…png`). Offline: opened data readable 7 days, banner "Nema interneta"; Settings → Instalacija.

## 10. Key workflows
1. **First run:** login → Default Football Legend created → dashboard.
2. **Create exercise:** Nova vežba → fill basics → draw on embedded board → save → appears in library and dashboard.
3. **Plan training:** Novi trening → set date/objective → add exercises from library → reorder, adjust durations → total updates → save → export PDF.
4. **Customize notation:** Legende → duplicate default → edit colours/shapes → set as default → new boards use it; old boards unchanged until "Ažuriraj prema legendi".
5. **Animate:** open board → Animacija → add steps by moving players/ball → play.

## 11. Non-functional
- First load on 4G < 3 s (app shell cached afterwards). Board interaction ≥ 50 fps with 100 elements on a mid-range phone.
- Accessibility: keyboard reachable controls, visible focus, contrast AA, touch targets ≥ 44 px.
- No secrets in the repository (public on GitHub). No personal data in logs.
