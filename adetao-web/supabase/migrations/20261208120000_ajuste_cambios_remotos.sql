-- =============================================================================
-- Acordado con Fernando Barrantes el 2026-12-08
--
-- Cambios hechos a mano en el proyecto remoto, sin migración:
-- - arqueros.perfil_id se revierte: la relación oficial entre perfil y arquero
--   es perfiles.arquero_id. Al quitar la columna se van también sus índices
--   únicos y su llave foránea.
-- - El valor 'arquero' de user_role y la política "admin lee perfiles" se
--   formalizan tal como están en el remoto.
--
-- Todo es idempotente: en local, donde estos objetos no existen, la migración
-- deja el mismo resultado que en el remoto.
-- =============================================================================

alter table public.arqueros drop column if exists perfil_id;

alter type public.user_role add value if not exists 'arquero';

drop policy if exists "admin lee perfiles" on public.perfiles;

create policy "admin lee perfiles" on public.perfiles
  for select to authenticated
  using (public.es_admin());
