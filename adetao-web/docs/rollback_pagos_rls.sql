-- =============================================================================
-- SOLO PARA EMERGENCIA. NO APLICAR SIN ACORDARLO.
--
-- Revierte 20261211120000_pagos_rls.sql: quita las políticas nuevas y vuelve a
-- crear las dos originales, copiadas de 20261009141945_remote_schema.sql.
-- No devuelve a anon los privilegios revocados: anon nunca tuvo una política
-- sobre pagos, así que con RLS activo no cambia lo que puede hacer.
-- =============================================================================

drop policy if exists "pagos: admin o propio consulta" on public.pagos;
drop policy if exists "pagos: admin inserta" on public.pagos;
drop policy if exists "pagos: admin actualiza" on public.pagos;

CREATE POLICY "Usuarios autenticados pueden consultar pagos" ON "public"."pagos"
  FOR SELECT
  TO "authenticated"
  USING (true);

CREATE POLICY "Usuarios autenticados pueden modificar pagos" ON "public"."pagos"
  FOR ALL
  TO "authenticated"
  USING (true)
  WITH CHECK (true);
