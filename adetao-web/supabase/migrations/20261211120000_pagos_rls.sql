-- =============================================================================
-- Acordado con Fernando Barrantes el 2026-12-11
--
-- RLS de pagos. Estas políticas reemplazan las del baseline (USING true), con
-- las que cualquier autenticado leía y modificaba todos los pagos.
--
-- El administrador lee, inserta y actualiza. El usuario lee solo los pagos de
-- su arquero (perfiles.arquero_id). El profesor no ve pagos. No hay DELETE.
-- Rollback de emergencia: docs/rollback_pagos_rls.sql
-- =============================================================================

alter table public.pagos enable row level security;

drop policy "Usuarios autenticados pueden consultar pagos" on public.pagos;
drop policy "Usuarios autenticados pueden modificar pagos" on public.pagos;

create policy "pagos: admin o propio consulta" on public.pagos
  for select to authenticated
  using (
    (select public.es_admin())
    or arquero_id = (select public.mi_arquero_id())
  );

create policy "pagos: admin inserta" on public.pagos
  for insert to authenticated
  with check ((select public.es_admin()));

create policy "pagos: admin actualiza" on public.pagos
  for update to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

revoke all on table public.pagos from anon;
revoke all on sequence public.pagos_id_seq from anon;
