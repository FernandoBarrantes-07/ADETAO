-- =============================================================================
-- Acordado con Fernando Barrantes el 2026-12-08
--
-- Las funciones de public creadas desde archivos con saltos de línea CRLF
-- guardan el carácter CR en su cuerpo, y db diff las reporta como distintas de
-- las migraciones (que se versionan con LF, ver .gitattributes).
--
-- Cada función con CR se vuelve a crear con su propia definición sin CR.
-- pg_get_functiondef genera un create or replace, así que se conservan dueño,
-- permisos, security definer, search_path y los triggers que la usan.
-- Las funciones de extensiones no se tocan.
-- =============================================================================

do $$
declare
  f record;
begin
  for f in
    select p.oid
    from pg_proc p
    where p.pronamespace = 'public'::regnamespace
      and p.prokind = 'f'
      and position(chr(13) in p.prosrc) > 0
      and not exists (
        select 1
        from pg_depend d
        where d.classid = 'pg_proc'::regclass
          and d.objid = p.oid
          and d.deptype = 'e'
      )
  loop
    execute replace(pg_get_functiondef(f.oid), chr(13), '');
  end loop;
end;
$$;
