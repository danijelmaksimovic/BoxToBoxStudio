-- BOX TO BOX – Phase 4: exercise library.
-- An exercise owns exactly one board (boards.kind = 'exercise'), created together with it.
-- Image attachments live in the private Storage bucket "attachments" under {owner_id}/{exercise_id}/.

-- Boards that belong to an exercise are hidden from the standalone board list.
alter table public.boards add column kind text not null default 'standalone' check (kind in ('standalone', 'exercise'));

-- Every item of a text array is non-empty, trimmed and at most p_len characters; at most p_items items.
create or replace function public.text_array_is_valid(p_arr text[], p_items integer, p_len integer)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(array_length(p_arr, 1), 0) <= p_items
    and not exists (select 1 from unnest(p_arr) v where v is null or v = '' or v <> btrim(v) or char_length(v) > p_len);
$$;

-- Exercise categories: rows without owner are the system categories, readable by everyone.
create table public.exercise_categories (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references auth.users (id) on delete cascade,
  system_key text unique,
  name text not null check (char_length(btrim(name)) between 1 and 60),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check ((owner_id is null) = (system_key is not null))
);

create trigger exercise_categories_updated_at before update on public.exercise_categories
  for each row execute function public.set_updated_at();

insert into public.exercise_categories (system_key, name, sort_order) values
  ('warm_up', 'Zagrevanje', 0),
  ('technical', 'Tehnika', 1),
  ('tactical', 'Taktika', 2),
  ('rondo', 'Rondo', 3),
  ('possession', 'Posed lopte', 4),
  ('finishing', 'Završnica', 5),
  ('attacking', 'Napad', 6),
  ('defending', 'Odbrana', 7),
  ('transitions', 'Tranzicija', 8),
  ('set_pieces', 'Prekidi', 9),
  ('physical', 'Kondicija', 10);

alter table public.exercise_categories enable row level security;
create policy exercise_categories_read on public.exercise_categories for select to authenticated
  using (owner_id is null or owner_id = (select auth.uid()));
create policy exercise_categories_write on public.exercise_categories for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.exercise_categories from anon;
grant select, insert, update, delete on public.exercise_categories to authenticated;

create table public.exercises (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  title text not null check (char_length(btrim(title)) between 1 and 120),
  category_id uuid references public.exercise_categories (id) on delete restrict,
  board_id uuid not null unique references public.boards (id) on delete restrict,
  age_group text check (char_length(age_group) <= 30),
  players_min smallint check (players_min between 1 and 60),
  players_max smallint check (players_max between 1 and 60),
  duration_min smallint check (duration_min between 1 and 300),
  area_length_m numeric(4, 1) check (area_length_m between 1 and 120),
  area_width_m numeric(4, 1) check (area_width_m between 1 and 120),
  equipment text[] not null default '{}' check (public.text_array_is_valid(equipment, 30, 40)),
  objective text not null default '' check (char_length(objective) <= 5000),
  organization text not null default '' check (char_length(organization) <= 5000),
  instructions text not null default '' check (char_length(instructions) <= 5000),
  coaching_points text not null default '' check (char_length(coaching_points) <= 5000),
  variations text not null default '' check (char_length(variations) <= 5000),
  progressions text not null default '' check (char_length(progressions) <= 5000),
  notes text not null default '' check (char_length(notes) <= 5000),
  tags text[] not null default '{}' check (public.text_array_is_valid(tags, 20, 30)),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  deleted_at timestamptz,
  check (players_min is null or players_max is null or players_min <= players_max)
);

create index exercises_owner_updated on public.exercises (owner_id, updated_at desc) where deleted_at is null;
create index exercises_tags on public.exercises using gin (tags);
create index exercises_equipment on public.exercises using gin (equipment);

create trigger exercises_updated_at before update on public.exercises
  for each row execute function public.set_updated_at();

-- Lower-cases and de-duplicates tags; checks that board and category belong to the owner.
create or replace function public.prepare_exercise()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.tags := coalesce((select array_agg(distinct lower(v) order by lower(v)) from unnest(new.tags) v), '{}');
  if tg_op = 'INSERT' or new.board_id is distinct from old.board_id then
    if not exists (select 1 from public.boards b where b.id = new.board_id and b.owner_id = new.owner_id and b.kind = 'exercise') then
      raise exception 'board_not_found';
    end if;
  end if;
  if new.category_id is not null and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
     and not exists (
       select 1 from public.exercise_categories c
       where c.id = new.category_id and (c.owner_id is null or c.owner_id = new.owner_id)
     ) then
    raise exception 'category_not_found';
  end if;
  return new;
end;
$$;

create trigger exercises_prepare before insert or update on public.exercises
  for each row execute function public.prepare_exercise();

alter table public.exercises enable row level security;
create policy exercises_owner on public.exercises for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.exercises from anon;
grant select, insert, update, delete on public.exercises to authenticated;

create table public.exercise_attachments (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  exercise_id uuid not null references public.exercises (id) on delete cascade,
  storage_path text not null unique
    check (storage_path ~ '^[0-9a-f-]{36}/[0-9a-f-]{36}/[0-9a-f-]{36}\.(jpg|png|webp)$'),
  mime_type text not null check (mime_type in ('image/jpeg', 'image/png', 'image/webp')),
  size_bytes integer not null check (size_bytes between 1 and 10485760),
  caption text not null default '' check (char_length(caption) <= 200),
  sort_order integer not null default 0,
  created_at timestamptz not null default now()
);

create index exercise_attachments_exercise on public.exercise_attachments (exercise_id, sort_order);

-- The file must sit in the owner's folder of this exercise; at most 20 images per exercise.
create or replace function public.prepare_exercise_attachment()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if split_part(new.storage_path, '/', 1) <> new.owner_id::text or split_part(new.storage_path, '/', 2) <> new.exercise_id::text then
    raise exception 'invalid_attachment_path' using errcode = '23514';
  end if;
  if not exists (select 1 from public.exercises e where e.id = new.exercise_id and e.owner_id = new.owner_id) then
    raise exception 'exercise_not_found';
  end if;
  if tg_op = 'INSERT' and (select count(*) from public.exercise_attachments a where a.exercise_id = new.exercise_id) >= 20 then
    raise exception 'attachment_limit';
  end if;
  return new;
end;
$$;

create trigger exercise_attachments_prepare before insert or update on public.exercise_attachments
  for each row execute function public.prepare_exercise_attachment();

alter table public.exercise_attachments enable row level security;
create policy exercise_attachments_owner on public.exercise_attachments for all to authenticated
  using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
revoke all on public.exercise_attachments from anon;
grant select, insert, delete on public.exercise_attachments to authenticated;
grant update (caption, sort_order) on public.exercise_attachments to authenticated;

-- Creates the exercise together with its board, in one transaction.
create or replace function public.create_exercise(p_title text, p_category_id uuid, p_legend_id uuid, p_document jsonb)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_board uuid;
  v_id uuid;
begin
  insert into public.boards (title, legend_id, document, kind) values (p_title, p_legend_id, p_document, 'exercise')
    returning id into v_board;
  insert into public.exercises (title, category_id, board_id) values (p_title, p_category_id, v_board)
    returning id into v_id;
  return v_id;
end;
$$;

-- Copies an exercise and its board (attachment files are copied by the app, then registered).
create or replace function public.duplicate_exercise(p_id uuid, p_title text)
returns uuid
language plpgsql
set search_path = ''
as $$
declare
  v_src public.exercises;
  v_board uuid;
  v_id uuid;
begin
  select * into v_src from public.exercises where id = p_id and deleted_at is null;
  if not found then
    raise exception 'exercise_not_found';
  end if;
  insert into public.boards (title, legend_id, document, kind)
    select p_title, b.legend_id, b.document, 'exercise' from public.boards b where b.id = v_src.board_id
    returning id into v_board;
  insert into public.exercises (
    title, category_id, board_id, age_group, players_min, players_max, duration_min, area_length_m, area_width_m,
    equipment, objective, organization, instructions, coaching_points, variations, progressions, notes, tags
  ) values (
    p_title, v_src.category_id, v_board, v_src.age_group, v_src.players_min, v_src.players_max, v_src.duration_min,
    v_src.area_length_m, v_src.area_width_m, v_src.equipment, v_src.objective, v_src.organization, v_src.instructions,
    v_src.coaching_points, v_src.variations, v_src.progressions, v_src.notes, v_src.tags
  ) returning id into v_id;
  return v_id;
end;
$$;

-- Soft-deletes an exercise and its board together.
create or replace function public.delete_exercise(p_id uuid)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_board uuid;
begin
  update public.exercises set deleted_at = now() where id = p_id and deleted_at is null returning board_id into v_board;
  if v_board is null then
    raise exception 'exercise_not_found';
  end if;
  update public.boards set deleted_at = now() where id = v_board;
end;
$$;

revoke execute on function public.create_exercise(text, uuid, uuid, jsonb), public.duplicate_exercise(uuid, text),
  public.delete_exercise(uuid), public.prepare_exercise(), public.prepare_exercise_attachment(),
  public.text_array_is_valid(text[], integer, integer) from public, anon;
grant execute on function public.create_exercise(text, uuid, uuid, jsonb), public.duplicate_exercise(uuid, text),
  public.delete_exercise(uuid), public.text_array_is_valid(text[], integer, integer) to authenticated;

-- Storage: private bucket for exercise images; every user reads and writes only their own folder.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('attachments', 'attachments', false, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

create policy attachments_read on storage.objects for select to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_update on storage.objects for update to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy attachments_delete on storage.objects for delete to authenticated
  using (bucket_id = 'attachments' and (storage.foldername(name))[1] = (select auth.uid())::text);
