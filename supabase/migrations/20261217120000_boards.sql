-- BOX TO BOX – Phase 3: tactical boards.
-- A board is one versioned JSON document (pitch + elements + animations) in pitch metres.
-- The app validates the full document with zod; the database re-checks its structure and limits,
-- and derives pitch_type, schema_version and symbol_ids from it, so they can never disagree.

create type public.pitch_type as enum ('full', 'half', 'third', 'penalty', 'blank');

-- Structural check of a board document (types, sizes, limits). Immutable, used in a CHECK constraint.
create or replace function public.board_document_is_valid(p_doc jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select
    jsonb_typeof(p_doc) = 'object'
    and octet_length(p_doc::text) <= 1000000
    and coalesce(p_doc->>'schemaVersion', '') ~ '^[1-9][0-9]{0,3}$'
    and jsonb_typeof(p_doc->'pitch') = 'object'
    and coalesce(p_doc->'pitch'->>'type', '') in ('full', 'half', 'third', 'penalty', 'blank')
    and coalesce(p_doc->'pitch'->>'orientation', '') in ('horizontal', 'vertical')
    and jsonb_typeof(p_doc->'pitch'->'lengthM') = 'number'
    and jsonb_typeof(p_doc->'pitch'->'widthM') = 'number'
    and (p_doc->'pitch'->>'lengthM')::numeric between 5 and 120
    and (p_doc->'pitch'->>'widthM')::numeric between 5 and 120
    and jsonb_typeof(p_doc->'elements') = 'array'
    and jsonb_array_length(p_doc->'elements') <= 500
    and jsonb_typeof(p_doc->'animations') = 'array'
    and jsonb_array_length(p_doc->'animations') <= 10
    and not exists (
      select 1 from jsonb_array_elements(p_doc->'elements') e
      where jsonb_typeof(e) <> 'object'
         or jsonb_typeof(e->'id') <> 'string'
         or coalesce(e->>'kind', '') not in ('symbol', 'line', 'zone', 'text', 'step')
    );
$$;

create table public.boards (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  legend_id uuid references public.legends (id) on delete set null,
  document jsonb not null check (public.board_document_is_valid(document)),
  -- derived from document by trigger
  pitch_type public.pitch_type not null default 'full',
  schema_version smallint not null default 1,
  symbol_ids uuid[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz
);

create index boards_owner_updated on public.boards (owner_id, updated_at desc) where deleted_at is null;
create index boards_symbol_ids on public.boards using gin (symbol_ids);

create trigger boards_updated_at before update on public.boards
  for each row execute function public.set_updated_at();

-- Derives the denormalized columns and checks that the legend belongs to the same owner.
create or replace function public.prepare_board()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not public.board_document_is_valid(new.document) then
    raise exception 'invalid_board_document' using errcode = '23514';
  end if;
  new.pitch_type := (new.document->'pitch'->>'type')::public.pitch_type;
  new.schema_version := (new.document->>'schemaVersion')::smallint;
  new.symbol_ids := coalesce((
    select array_agg(distinct (e->'symbolRef'->>'symbolId')::uuid)
    from jsonb_array_elements(new.document->'elements') e
    where e->'symbolRef'->>'symbolId' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
  ), '{}');
  if new.legend_id is not null
     and (tg_op = 'INSERT' or new.legend_id is distinct from old.legend_id)
     and not exists (select 1 from public.legends l where l.id = new.legend_id and l.owner_id = new.owner_id) then
    raise exception 'legend_not_found';
  end if;
  return new;
end;
$$;

create trigger boards_prepare before insert or update of document, legend_id, owner_id on public.boards
  for each row execute function public.prepare_board();

alter table public.boards enable row level security;
create policy boards_owner on public.boards for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.boards from anon;
grant select, insert, update, delete on public.boards to authenticated;

-- Replaces the Phase 2 placeholder: number of (not deleted) boards using each symbol.
create or replace function public.legend_symbol_usage(p_symbol_ids uuid[])
returns table (symbol_id uuid, usage_count integer)
language sql
stable
set search_path = ''
as $$
  select s.id, (
    select count(*)::integer from public.boards b
    where b.deleted_at is null and b.symbol_ids @> array[s.id]
  )
  from unnest(p_symbol_ids) as s(id);
$$;

revoke execute on function public.board_document_is_valid(jsonb), public.prepare_board() from public, anon;
grant execute on function public.board_document_is_valid(jsonb) to authenticated;
