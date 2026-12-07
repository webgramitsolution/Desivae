-- One-time export of the full database design (no data) from the old host.
-- Returns one text value: a SQL script that recreates enums, tables, constraints,
-- indexes, functions, views, triggers, RLS, policies, grants and storage buckets.
with parts(ord, sql) as (
  select 0, 'SET check_function_bodies = off;'
  union all
  select 1, 'CREATE EXTENSION IF NOT EXISTS ' || quote_ident(extname) || ';'
    from pg_extension where extname <> 'plpgsql'
  union all
  select 2, 'CREATE TYPE public.' || quote_ident(t.typname) || ' AS ENUM (' ||
         string_agg(quote_literal(e.enumlabel), ', ' order by e.enumsortorder) || ');'
    from pg_type t join pg_enum e on e.enumtypid = t.oid
    join pg_namespace n on n.oid = t.typnamespace
   where n.nspname = 'public' group by t.typname
  union all
  select 3, 'CREATE SEQUENCE IF NOT EXISTS public.' || quote_ident(sequencename) || ';'
    from pg_sequences where schemaname = 'public'
  union all
  select 4, 'CREATE TABLE public.' || quote_ident(c.relname) || ' (' ||
         string_agg(quote_ident(a.attname) || ' ' || format_type(a.atttypid, a.atttypmod) ||
           coalesce(' DEFAULT ' || pg_get_expr(d.adbin, d.adrelid), '') ||
           case when a.attnotnull then ' NOT NULL' else '' end, ', ' order by a.attnum) || ');'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    left join pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
   where n.nspname = 'public' and c.relkind = 'r' group by c.relname
  union all
  select case co.contype when 'f' then 6 else 5 end,
         'ALTER TABLE public.' || quote_ident(cl.relname) || ' ADD CONSTRAINT ' ||
         quote_ident(co.conname) || ' ' || pg_get_constraintdef(co.oid) || ';'
    from pg_constraint co join pg_class cl on cl.oid = co.conrelid
    join pg_namespace n on n.oid = cl.relnamespace
   where n.nspname = 'public' and co.contype in ('p', 'u', 'c', 'f', 'x')
  union all
  select 7, indexdef || ';' from pg_indexes
   where schemaname = 'public' and indexname not in (select conname from pg_constraint)
  union all
  select 8, pg_get_functiondef(p.oid) || ';'
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind in ('f', 'p')
     and not exists (select 1 from pg_depend dp where dp.objid = p.oid and dp.deptype = 'e')
  union all
  select 9, 'CREATE VIEW public.' || quote_ident(viewname) || ' AS ' || definition
    from pg_views where schemaname = 'public'
  union all
  select 10, pg_get_triggerdef(t.oid) || ';'
    from pg_trigger t join pg_proc p on p.oid = t.tgfoid
    join pg_namespace pn on pn.oid = p.pronamespace
   where not t.tgisinternal and pn.nspname = 'public'
  union all
  select 11, 'ALTER TABLE public.' || quote_ident(c.relname) || ' ENABLE ROW LEVEL SECURITY;'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind = 'r' and c.relrowsecurity
  union all
  select 12, 'CREATE POLICY ' || quote_ident(policyname) || ' ON ' || schemaname || '.' ||
         quote_ident(tablename) || ' AS ' || permissive || ' FOR ' || cmd || ' TO ' ||
         array_to_string(roles, ', ') ||
         coalesce(' USING (' || qual || ')', '') ||
         coalesce(' WITH CHECK (' || with_check || ')', '') || ';'
    from pg_policies where schemaname in ('public', 'storage')
  union all
  select 13, 'REVOKE ALL ON TABLE public.' || quote_ident(c.relname) || ' FROM PUBLIC, anon, authenticated;'
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
   where n.nspname = 'public' and c.relkind in ('r', 'v')
  union all
  select 14, format('GRANT %s ON TABLE public.%I TO %s;', a.privilege_type, c.relname,
         case when a.grantee = 0 then 'PUBLIC' else quote_ident(r.rolname) end)
    from pg_class c join pg_namespace n on n.oid = c.relnamespace
    cross join lateral aclexplode(coalesce(c.relacl, acldefault('r', c.relowner))) a
    left join pg_roles r on r.oid = a.grantee
   where n.nspname = 'public' and c.relkind in ('r', 'v')
     and (a.grantee = 0 or r.rolname in ('anon', 'authenticated', 'service_role'))
  union all
  select 13, 'REVOKE ALL ON FUNCTION ' || p.oid::regprocedure::text || ' FROM PUBLIC, anon, authenticated;'
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
   where n.nspname = 'public' and p.prokind = 'f'
     and not exists (select 1 from pg_depend dp where dp.objid = p.oid and dp.deptype = 'e')
  union all
  select 14, format('GRANT EXECUTE ON FUNCTION %s TO %s;', p.oid::regprocedure::text,
         case when a.grantee = 0 then 'PUBLIC' else quote_ident(r.rolname) end)
    from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    cross join lateral aclexplode(coalesce(p.proacl, acldefault('f', p.proowner))) a
    left join pg_roles r on r.oid = a.grantee
   where n.nspname = 'public' and p.prokind = 'f'
     and not exists (select 1 from pg_depend dp where dp.objid = p.oid and dp.deptype = 'e')
     and (a.grantee = 0 or r.rolname in ('anon', 'authenticated', 'service_role'))
  union all
  select 15, format('INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types) VALUES (%L, %L, %s, %s, %L) ON CONFLICT (id) DO NOTHING;',
         id, name, public, coalesce(file_size_limit::text, 'NULL'), allowed_mime_types)
    from storage.buckets
)
select string_agg(sql, E'\n' order by ord) as full_schema from parts;
