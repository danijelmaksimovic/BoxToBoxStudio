-- BOX TO BOX – Phase 5: training planner.
-- A session holds ordered items; each item is a snapshot (copy) of an exercise – form fields, legend and
-- board document – so later library edits never change a planned session until the coach refreshes it.

create table public.training_sessions (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  session_date date,
  age_group text check (char_length(age_group) <= 30),
  player_count smallint check (player_count between 1 and 60),
  objective text not null default '' check (char_length(objective) <= 2000),
  notes text not null default '' check (char_length(notes) <= 5000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index training_sessions_owner_date on public.training_sessions (owner_id, session_date desc nulls last) where deleted_at is null;

create trigger training_sessions_updated_at before update on public.training_sessions
  for each row execute function public.set_updated_at();

alter table public.training_sessions enable row level security;
create policy training_sessions_owner on public.training_sessions for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.training_sessions from anon;
grant select, insert, update, delete on public.training_sessions to authenticated;

-- Structural check of an item snapshot: { schemaVersion, fields { title, … }, legendId, document }.
create or replace function public.session_snapshot_is_valid(p_snap jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    jsonb_typeof(p_snap) = 'object'
    and octet_length(p_snap::text) <= 1100000
    and coalesce(p_snap->>'schemaVersion', '') ~ '^[1-9][0-9]{0,3}$'
    and jsonb_typeof(p_snap->'fields') = 'object'
    and jsonb_typeof(p_snap->'fields'->'title') = 'string'
    and char_length(btrim(p_snap->'fields'->>'title')) between 1 and 120
    and coalesce(jsonb_typeof(p_snap->'legendId'), 'null') in ('string', 'null')
    and public.board_document_is_valid(p_snap->'document');
$$;

create table public.session_exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  session_id uuid not null references public.training_sessions (id) on delete cascade,
  position integer not null check (position >= 0),
  source_exercise_id uuid references public.exercises (id) on delete set null,
  snapshot jsonb not null check (public.session_snapshot_is_valid(snapshot)),
  -- derived from the snapshot's board by trigger (legend symbol usage)
  symbol_ids uuid[] not null default '{}',
  duration_min smallint check (duration_min between 1 and 300),
  session_notes text not null default '' check (char_length(session_notes) <= 2000),
  snapshot_taken_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint session_exercises_position unique (session_id, position) deferrable initially immediate
);

create index session_exercises_symbol_ids on public.session_exercises using gin (symbol_ids);
create index session_exercises_source on public.session_exercises (source_exercise_id);

create trigger session_exercises_updated_at before update on public.session_exercises
  for each row execute function public.set_updated_at();

-- Appends new items at the end, derives symbol_ids and checks that session and source belong to the owner.
create or replace function public.prepare_session_exercise()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.session_snapshot_is_valid(new.snapshot) then
    raise exception 'invalid_snapshot' using errcode = '23514';
  end if;
  if tg_op = 'INSERT' or new.session_id is distinct from old.session_id then
    if not exists (select 1 from public.training_sessions s where s.id = new.session_id and s.owner_id = new.owner_id) then
      raise exception 'session_not_found';
    end if;
  end if;
  if new.source_exercise_id is not null and (tg_op = 'INSERT' or new.source_exercise_id is distinct from old.source_exercise_id)
     and not exists (select 1 from public.exercises e where e.id = new.source_exercise_id and e.owner_id = new.owner_id) then
    raise exception 'exercise_not_found';
  end if;
  if tg_op = 'INSERT' and new.position is null then
    new.position := coalesce((select max(i.position) + 1 from public.session_exercises i where i.session_id = new.session_id), 0);
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.session_exercises i where i.session_id = new.session_id) >= 50 then
    raise exception 'session_item_limit';
  end if;
  new.symbol_ids := coalesce((
    select array_agg(distinct (e->'symbolRef'->>'symbolId')::uuid)
    from jsonb_array_elements(new.snapshot->'document'->'elements') e
    where e->'symbolRef'->>'symbolId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), '{}');
  return new;
end;
$$;

create trigger session_exercises_prepare before insert or update of snapshot, session_id, source_exercise_id, owner_id
  on public.session_exercises
  for each row execute function public.prepare_session_exercise();

alter table public.session_exercises enable row level security;
create policy session_exercises_owner on public.session_exercises for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.session_exercises from anon;
grant select, insert, update, delete on public.session_exercises to authenticated;

-- Puts the items of a session in the given order (all items must be listed exactly once).
create or replace function public.reorder_session_items(p_session_id uuid, p_ids uuid[])
returns void
language plpgsql
set search_path = ''
as $$
begin
  if (select count(*) from public.session_exercises where session_id = p_session_id) <> coalesce(array_length(p_ids, 1), 0)
     or exists (
       select 1 from unnest(p_ids) as x(id)
       where not exists (select 1 from public.session_exercises i where i.id = x.id and i.session_id = p_session_id)
     )
     or (select count(distinct id) from unnest(p_ids) as x(id)) <> coalesce(array_length(p_ids, 1), 0) then
    raise exception 'invalid_order';
  end if;
  update public.session_exercises i set position = x.pos - 1
  from unnest(p_ids) with ordinality as x(id, pos)
  where i.id = x.id and i.session_id = p_session_id;
  update public.training_sessions set updated_at = now() where id = p_session_id;
end;
$$;

-- Copies a session with all its items (snapshots included).
create or replace function public.duplicate_training_session(p_id uuid, p_title text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_src public.training_sessions;
  v_id uuid;
begin
  select * into v_src from public.training_sessions where id = p_id and deleted_at is null;
  if not found then
    raise exception 'session_not_found';
  end if;
  insert into public.training_sessions (title, session_date, age_group, player_count, objective, notes)
    values (p_title, v_src.session_date, v_src.age_group, v_src.player_count, v_src.objective, v_src.notes)
    returning id into v_id;
  insert into public.session_exercises (session_id, position, source_exercise_id, snapshot, duration_min, session_notes, snapshot_taken_at)
    select v_id, i.position, i.source_exercise_id, i.snapshot, i.duration_min, i.session_notes, i.snapshot_taken_at
    from public.session_exercises i where i.session_id = p_id;
  return v_id;
end;
$$;

-- Legend symbol usage now also counts items of (not deleted) training sessions.
create or replace function public.legend_symbol_usage(p_symbol_ids uuid[])
returns table (symbol_id uuid, usage_count integer)
language sql
stable
set search_path = ''
as $$
  select s.id,
    (select count(*)::integer from public.boards b where b.deleted_at is null and b.symbol_ids @> array[s.id])
    + (select count(*)::integer from public.session_exercises i
       join public.training_sessions ts on ts.id = i.session_id
       where ts.deleted_at is null and i.symbol_ids @> array[s.id])
  from unnest(p_symbol_ids) as s(id);
$$;

revoke execute on function public.session_snapshot_is_valid(jsonb), public.prepare_session_exercise(),
  public.reorder_session_items(uuid, uuid[]), public.duplicate_training_session(uuid, text) from public, anon;
grant execute on function public.session_snapshot_is_valid(jsonb), public.reorder_session_items(uuid, uuid[]),
  public.duplicate_training_session(uuid, text) to authenticated;
