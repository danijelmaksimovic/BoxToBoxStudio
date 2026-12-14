-- BOX TO BOX – Phase 2: legend profiles, categories and symbols.
-- Every row belongs to its owner (RLS). Functions are SECURITY INVOKER, so RLS also applies inside them.
-- Business errors are raised with stable message keys (e.g. 'last_legend') that the app translates.

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create type public.symbol_shape as enum ('circle', 'square', 'triangle', 'x', 'line', 'arrow', 'text', 'custom_svg');
create type public.line_style as enum ('solid', 'dashed', 'dotted');

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table public.legends (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 80),
  description text not null default '' check (char_length(description) <= 500),
  is_default boolean not null default false,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint legends_deleted_not_default check (not (is_default and deleted_at is not null))
);
create unique index legends_one_default_per_owner on public.legends (owner_id) where is_default and deleted_at is null;
create index legends_owner_order_idx on public.legends (owner_id, sort_order);

create table public.legend_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  legend_id uuid not null references public.legends (id) on delete cascade,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  system_key text check (
    system_key in ('players', 'opponents', 'goalkeepers', 'equipment', 'ball', 'movement', 'passing', 'zones', 'custom')
  ),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint legend_categories_system_key_unique unique (legend_id, system_key)
);
create index legend_categories_legend_idx on public.legend_categories (legend_id, sort_order);

create table public.legend_symbols (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  legend_id uuid not null references public.legends (id) on delete cascade,
  category_id uuid not null references public.legend_categories (id) on delete restrict,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  shape public.symbol_shape not null,
  fill_color text not null check (fill_color ~ '^#[0-9A-Fa-f]{6}$'),
  stroke_color text not null check (stroke_color ~ '^#[0-9A-Fa-f]{6}$'),
  line_style public.line_style,
  stroke_width numeric(4, 2) not null default 1.5 check (stroke_width between 0.5 and 10),
  label text check (char_length(label) between 1 and 4),
  number smallint check (number between 0 and 99),
  size numeric(5, 2) not null default 2 check (size between 0.3 and 12),
  description text not null default '' check (char_length(description) <= 500),
  svg_markup text check (
    char_length(svg_markup) <= 20000
    and svg_markup !~* '<script|<foreignobject|javascript:|\son[a-z]+\s*='
  ),
  is_active boolean not null default true,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  constraint legend_symbols_svg_iff_custom check ((shape = 'custom_svg') = (svg_markup is not null)),
  constraint legend_symbols_text_needs_label check (shape <> 'text' or label is not null)
);
create index legend_symbols_legend_idx on public.legend_symbols (legend_id, category_id, sort_order);
create index legend_symbols_category_idx on public.legend_symbols (category_id);

create trigger legends_updated_at before update on public.legends
  for each row execute function public.set_updated_at();
create trigger legend_categories_updated_at before update on public.legend_categories
  for each row execute function public.set_updated_at();
create trigger legend_symbols_updated_at before update on public.legend_symbols
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------------
-- Cross-row integrity (FK checks bypass RLS, so ownership is re-checked here;
-- the SELECTs below run under the caller's RLS and only see the caller's rows)
-- ---------------------------------------------------------------------------
create or replace function public.check_legend_category_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.legends l where l.id = new.legend_id and l.owner_id = new.owner_id) then
    raise exception 'legend_not_found' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger legend_categories_parent before insert or update of legend_id, owner_id on public.legend_categories
  for each row execute function public.check_legend_category_parent();

create or replace function public.check_legend_symbol_parent()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not exists (
    select 1
    from public.legend_categories c
    join public.legends l on l.id = c.legend_id
    where c.id = new.category_id and c.legend_id = new.legend_id and l.owner_id = new.owner_id
  ) then
    raise exception 'category_not_in_legend' using errcode = '23503';
  end if;
  return new;
end;
$$;

create trigger legend_symbols_parent before insert or update of legend_id, category_id, owner_id on public.legend_symbols
  for each row execute function public.check_legend_symbol_parent();

-- ---------------------------------------------------------------------------
-- Row Level Security
-- ---------------------------------------------------------------------------
alter table public.legends enable row level security;
alter table public.legend_categories enable row level security;
alter table public.legend_symbols enable row level security;

create policy legends_owner on public.legends for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy legend_categories_owner on public.legend_categories for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy legend_symbols_owner on public.legend_symbols for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));

revoke all on public.legends, public.legend_categories, public.legend_symbols from anon;
grant select, insert, update, delete on public.legends, public.legend_categories, public.legend_symbols to authenticated;

-- ---------------------------------------------------------------------------
-- Operations that must be atomic
-- ---------------------------------------------------------------------------

-- Makes one legend the default (exactly one default per owner).
create or replace function public.set_default_legend(p_legend_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
begin
  if not exists (select 1 from public.legends where id = p_legend_id and deleted_at is null) then
    raise exception 'legend_not_found' using errcode = 'P0002';
  end if;
  update public.legends set is_default = false where is_default and id <> p_legend_id;
  update public.legends set is_default = true where id = p_legend_id;
end;
$$;

-- Creates a legend with categories and symbols from an export payload
-- (format 'box-to-box.legend', version 1). New ids are always generated; nothing is overwritten.
create or replace function public.import_legend(p_payload jsonb, p_make_default boolean default false)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_legend_id uuid;
  v_category jsonb;
  v_symbol jsonb;
  v_category_id uuid;
  v_keys jsonb := '{}'::jsonb;
begin
  if p_payload ->> 'format' is distinct from 'box-to-box.legend' or (p_payload ->> 'version') is distinct from '1' then
    raise exception 'unsupported_format' using errcode = '22023';
  end if;

  insert into public.legends (name, description, sort_order)
  values (
    p_payload -> 'legend' ->> 'name',
    coalesce(p_payload -> 'legend' ->> 'description', ''),
    coalesce((select max(sort_order) + 1 from public.legends where deleted_at is null), 0)
  )
  returning id into v_legend_id;

  for v_category in select value from jsonb_array_elements(coalesce(p_payload -> 'categories', '[]'::jsonb)) loop
    insert into public.legend_categories (legend_id, name, system_key, sort_order)
    values (v_legend_id, v_category ->> 'name', v_category ->> 'systemKey', coalesce((v_category ->> 'sortOrder')::integer, 0))
    returning id into v_category_id;
    v_keys := v_keys || jsonb_build_object(v_category ->> 'key', v_category_id);
  end loop;

  -- every legend has the protected "custom" category
  if not exists (select 1 from public.legend_categories where legend_id = v_legend_id and system_key = 'custom') then
    insert into public.legend_categories (legend_id, name, system_key, sort_order)
    values (v_legend_id, 'Ostalo', 'custom', 1000);
  end if;

  for v_symbol in select value from jsonb_array_elements(coalesce(p_payload -> 'symbols', '[]'::jsonb)) loop
    if not (v_keys ? (v_symbol ->> 'categoryKey')) then
      raise exception 'unknown_category' using errcode = '22023';
    end if;
    insert into public.legend_symbols (
      legend_id, category_id, name, shape, fill_color, stroke_color, line_style, stroke_width,
      label, number, size, description, svg_markup, is_active, sort_order
    ) values (
      v_legend_id,
      (v_keys ->> (v_symbol ->> 'categoryKey'))::uuid,
      v_symbol ->> 'name',
      (v_symbol ->> 'shape')::public.symbol_shape,
      v_symbol ->> 'fillColor',
      v_symbol ->> 'strokeColor',
      (v_symbol ->> 'lineStyle')::public.line_style,
      coalesce((v_symbol ->> 'strokeWidth')::numeric, 1.5),
      v_symbol ->> 'label',
      (v_symbol ->> 'number')::smallint,
      coalesce((v_symbol ->> 'size')::numeric, 2),
      coalesce(v_symbol ->> 'description', ''),
      v_symbol ->> 'svgMarkup',
      coalesce((v_symbol ->> 'isActive')::boolean, true),
      coalesce((v_symbol ->> 'sortOrder')::integer, 0)
    );
  end loop;

  if p_make_default or not exists (select 1 from public.legends where is_default and deleted_at is null) then
    perform public.set_default_legend(v_legend_id);
  end if;

  return v_legend_id;
end;
$$;

-- First-run seeding: creates the default legend only if the user has no legend yet.
-- Serialized per user, so two tabs opening at once cannot create two default legends.
create or replace function public.bootstrap_legends(p_default_payload jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
begin
  perform pg_advisory_xact_lock(hashtext('bootstrap_legends:' || auth.uid()::text));
  if exists (select 1 from public.legends where deleted_at is null) then
    return null;
  end if;
  return public.import_legend(p_default_payload, true);
end;
$$;

-- Soft-deletes a legend. The last legend cannot be deleted; the default moves to another legend.
create or replace function public.delete_legend(p_legend_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_was_default boolean;
begin
  select is_default into v_was_default from public.legends where id = p_legend_id and deleted_at is null;
  if not found then
    raise exception 'legend_not_found' using errcode = 'P0002';
  end if;
  if (select count(*) from public.legends where deleted_at is null) <= 1 then
    raise exception 'last_legend' using errcode = 'P0001';
  end if;
  update public.legends set deleted_at = now(), is_default = false where id = p_legend_id;
  if v_was_default then
    perform public.set_default_legend(
      (select id from public.legends where deleted_at is null order by sort_order, created_at limit 1)
    );
  end if;
end;
$$;

-- Deletes an empty category. The "custom" category is protected. Soft-deleted symbols that still
-- point to the category are moved to "custom", so history is never lost.
create or replace function public.delete_legend_category(p_category_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_category public.legend_categories;
  v_custom_id uuid;
begin
  select * into v_category from public.legend_categories where id = p_category_id;
  if not found then
    raise exception 'category_not_found' using errcode = 'P0002';
  end if;
  if v_category.system_key = 'custom' then
    raise exception 'custom_category_protected' using errcode = 'P0001';
  end if;
  if exists (select 1 from public.legend_symbols where category_id = p_category_id and deleted_at is null) then
    raise exception 'category_not_empty' using errcode = 'P0001';
  end if;
  select id into v_custom_id from public.legend_categories where legend_id = v_category.legend_id and system_key = 'custom';
  update public.legend_symbols set category_id = v_custom_id where category_id = p_category_id;
  delete from public.legend_categories where id = p_category_id;
end;
$$;

-- Applies a new order (position in the array = sort_order).
create or replace function public.reorder_legend_symbols(p_symbol_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.legend_symbols s set sort_order = o.position
  from unnest(p_symbol_ids) with ordinality as o(id, position)
  where s.id = o.id;
$$;

create or replace function public.reorder_legend_categories(p_category_ids uuid[])
returns void
language sql
set search_path = ''
as $$
  update public.legend_categories c set sort_order = o.position
  from unnest(p_category_ids) with ordinality as o(id, position)
  where c.id = o.id;
$$;

-- Number of boards using each symbol. Boards arrive in Phase 3, which replaces this function body;
-- the app already calls it before deleting a symbol.
create or replace function public.legend_symbol_usage(p_symbol_ids uuid[])
returns table (symbol_id uuid, usage_count integer)
language sql
stable
set search_path = ''
as $$
  select id, 0 from unnest(p_symbol_ids) as id;
$$;

revoke execute on function
  public.set_default_legend(uuid),
  public.import_legend(jsonb, boolean),
  public.bootstrap_legends(jsonb),
  public.delete_legend(uuid),
  public.delete_legend_category(uuid),
  public.reorder_legend_symbols(uuid[]),
  public.reorder_legend_categories(uuid[]),
  public.legend_symbol_usage(uuid[])
from public, anon;

grant execute on function
  public.set_default_legend(uuid),
  public.import_legend(jsonb, boolean),
  public.bootstrap_legends(jsonb),
  public.delete_legend(uuid),
  public.delete_legend_category(uuid),
  public.reorder_legend_symbols(uuid[]),
  public.reorder_legend_categories(uuid[]),
  public.legend_symbol_usage(uuid[])
to authenticated;
