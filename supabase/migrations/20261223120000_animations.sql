-- BOX TO BOX – Phase 6: board animations.
-- Animations live inside the board document (animations[] → steps[]); this migration only tightens the
-- structural check of the document, so the database rejects malformed animation steps as well.
-- Safe to run once on top of Phase 5; existing boards (animations = []) stay valid.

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
    )
    and not exists (
      select 1 from jsonb_array_elements(p_doc->'animations') a
      where case
        when jsonb_typeof(a) <> 'object' or jsonb_typeof(a->'id') <> 'string' or jsonb_typeof(a->'name') <> 'string' then true
        when char_length(a->>'name') > 60 or jsonb_typeof(a->'steps') <> 'array' then true
        when jsonb_array_length(a->'steps') > 50 then true
        else exists (
          select 1 from jsonb_array_elements(a->'steps') s
          where case
            when jsonb_typeof(s) <> 'object' or jsonb_typeof(s->'id') <> 'string' then true
            when jsonb_typeof(s->'durationMs') <> 'number' or jsonb_typeof(s->'transforms') <> 'object' then true
            when (s->>'durationMs')::numeric not between 100 and 10000 then true
            when s ? 'ballCarrier' and jsonb_typeof(s->'ballCarrier') <> 'object' then true
            else exists (
              select 1 from jsonb_each(s->'transforms') t
              where jsonb_typeof(t.value) <> 'object'
                 or jsonb_typeof(t.value->'x') <> 'number'
                 or jsonb_typeof(t.value->'y') <> 'number'
            )
          end
        )
      end
    );
$$;
