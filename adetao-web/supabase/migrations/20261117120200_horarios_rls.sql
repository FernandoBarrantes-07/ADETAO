-- Horarios: funciones auxiliares, políticas RLS por rol y RPC.
--
-- - Administrador: lee todo, crea y edita horarios, asigna profesores y cancela sesiones.
-- - Profesor: lee solo los horarios que tiene asignados y sus sesiones.
-- - Usuario: lee los horarios activos del club de su arquero (activo) y, si el
--   horario tiene categoría, solo si coincide con la de su arquero.
-- - Nadie borra horarios ni sesiones (se desactivan o cancelan).
--
-- Las funciones auxiliares son security definer: así las políticas de horarios
-- y horario_profesores no se consultan entre sí (evita la recursión) y se pueden
-- leer arqueros y perfiles sin cambiar sus políticas (son tablas de Fernando).
--
-- PENDIENTE DE ACORDAR CON FERNANDO: arqueros.categoria es texto libre. La
-- coincidencia de categoría compara nombres sin mayúsculas ni espacios; cuando
-- exista arqueros.categoria_id hay que cambiarla en puede_ver_horario().

-- -----------------------------------------------------------------------------
-- Funciones auxiliares
-- -----------------------------------------------------------------------------
create or replace function public.mi_club_id()
  returns bigint
  language sql
  stable
  security definer
  set search_path = public
as $$
  select a.club_id
  from public.arqueros a
  where a.id = public.mi_arquero_id()
    and a.estado = 'activo';
$$;

create or replace function public.es_profesor_de_horario(p_horario_id bigint)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select coalesce(public.rol_actual() = 'profesor', false)
    and exists (
      select 1
      from public.horario_profesores hp
      where hp.horario_id = p_horario_id
        and hp.perfil_id = auth.uid()
    );
$$;

create or replace function public.puede_ver_horario(p_horario_id bigint)
  returns boolean
  language sql
  stable
  security definer
  set search_path = public
as $$
  select public.es_admin()
    or public.es_profesor_de_horario(p_horario_id)
    or (
      coalesce(public.rol_actual() = 'usuario', false)
      and exists (
        select 1
        from public.horarios h
        join public.arqueros a on a.id = public.mi_arquero_id()
        left join public.categorias c on c.id = h.categoria_id
        where h.id = p_horario_id
          and h.estado = 'activo'
          and h.club_id = public.mi_club_id()
          and (
            h.categoria_id is null
            or lower(btrim(c.nombre)) = lower(btrim(a.categoria))
          )
      )
    );
$$;

-- -----------------------------------------------------------------------------
-- horarios: visibles leen; admin inserta y actualiza; sin DELETE
-- -----------------------------------------------------------------------------
create policy "horarios: visibles consultan" on public.horarios
  for select to authenticated
  using ((select public.es_admin()) or public.puede_ver_horario(id));

create policy "horarios: admin inserta" on public.horarios
  for insert to authenticated
  with check ((select public.es_admin()));

create policy "horarios: admin actualiza" on public.horarios
  for update to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

-- -----------------------------------------------------------------------------
-- horario_profesores: admin, el propio profesor o quien ve el horario leen;
-- admin asigna y quita
-- -----------------------------------------------------------------------------
create policy "horario_profesores: visibles consultan" on public.horario_profesores
  for select to authenticated
  using (
    (select public.es_admin())
    or perfil_id = (select auth.uid())
    or public.puede_ver_horario(horario_id)
  );

create policy "horario_profesores: admin asigna" on public.horario_profesores
  for insert to authenticated
  with check ((select public.es_admin()));

create policy "horario_profesores: admin quita" on public.horario_profesores
  for delete to authenticated
  using ((select public.es_admin()));

-- -----------------------------------------------------------------------------
-- sesiones_entrenamiento: quien ve el horario lee; solo admin actualiza; se
-- crean con asegurar_sesion(); sin DELETE
-- -----------------------------------------------------------------------------
create policy "sesiones_entrenamiento: visibles consultan" on public.sesiones_entrenamiento
  for select to authenticated
  using ((select public.es_admin()) or public.puede_ver_horario(horario_id));

create policy "sesiones_entrenamiento: admin actualiza" on public.sesiones_entrenamiento
  for update to authenticated
  using ((select public.es_admin()))
  with check ((select public.es_admin()));

-- -----------------------------------------------------------------------------
-- RPC
-- -----------------------------------------------------------------------------

-- Profesores que se pueden asignar. El RLS de perfiles solo deja leer el propio.
create or replace function public.listar_profesores()
  returns table (id uuid, nombre text, correo text)
  language plpgsql
  stable
  security definer
  set search_path = public
as $$
begin
  if not public.es_admin() then
    raise exception 'No tiene permisos para realizar esta acción.' using errcode = '42501';
  end if;

  return query
    select p.id, p.nombre::text, p.correo::text
    from public.perfiles p
    where p.rol = 'profesor'
      and p.estado = 'activo'
    order by p.nombre;
end;
$$;

-- Horarios que ve quien llama, con club, categoría y nombres de los profesores.
create or replace function public.listar_horarios_visibles(p_incluir_inactivos boolean default false)
  returns table (
    id               bigint,
    club_id          bigint,
    club_nombre      text,
    club_ubicacion   text,
    categoria_id     bigint,
    categoria_nombre text,
    dia_semana       smallint,
    hora_inicio      time,
    hora_fin         time,
    lugar            text,
    cupo             integer,
    vigente_desde    date,
    vigente_hasta    date,
    observaciones    text,
    estado           public.record_status,
    profesores       jsonb
  )
  language sql
  stable
  security definer
  set search_path = public
as $$
  select
    h.id,
    h.club_id,
    c.nombre::text,
    c.ubicacion::text,
    h.categoria_id,
    cat.nombre::text,
    h.dia_semana,
    h.hora_inicio,
    h.hora_fin,
    h.lugar::text,
    h.cupo,
    h.vigente_desde,
    h.vigente_hasta,
    h.observaciones,
    h.estado,
    coalesce(
      (
        select jsonb_agg(jsonb_build_object('id', p.id, 'nombre', p.nombre) order by p.nombre)
        from public.horario_profesores hp
        join public.perfiles p on p.id = hp.perfil_id
        where hp.horario_id = h.id
      ),
      '[]'::jsonb
    )
  from public.horarios h
  join public.clubes c on c.id = h.club_id
  left join public.categorias cat on cat.id = h.categoria_id
  where (p_incluir_inactivos or h.estado = 'activo')
    and public.puede_ver_horario(h.id)
  order by h.dia_semana, h.hora_inicio, c.nombre;
$$;

-- Devuelve la sesión de un horario en una fecha y la crea si no existe.
-- Es el punto de entrada de la asistencia (Fernando).
create or replace function public.asegurar_sesion(p_horario_id bigint, p_fecha date)
  returns bigint
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_id bigint;
begin
  if not (public.es_admin() or public.es_profesor_de_horario(p_horario_id)) then
    raise exception 'No tiene permisos para realizar esta acción.' using errcode = '42501';
  end if;

  select s.id into v_id
    from public.sesiones_entrenamiento s
    where s.horario_id = p_horario_id
      and s.fecha = p_fecha;

  if v_id is not null then
    return v_id;
  end if;

  insert into public.sesiones_entrenamiento (horario_id, fecha)
    values (p_horario_id, p_fecha)
    on conflict on constraint sesiones_entrenamiento_horario_fecha_unique do nothing
    returning id into v_id;

  if v_id is null then
    select s.id into v_id
      from public.sesiones_entrenamiento s
      where s.horario_id = p_horario_id
        and s.fecha = p_fecha;
  end if;

  return v_id;
end;
$$;

create or replace function public.cancelar_sesion(p_id bigint, p_motivo text)
  returns public.sesiones_entrenamiento
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_sesion public.sesiones_entrenamiento;
begin
  if not public.es_admin() then
    raise exception 'No tiene permisos para realizar esta acción.' using errcode = '42501';
  end if;

  if nullif(btrim(p_motivo), '') is null then
    raise exception 'Indique el motivo de la cancelación.';
  end if;

  update public.sesiones_entrenamiento
    set estado = 'cancelada',
        motivo_cancelacion = btrim(p_motivo)
    where id = p_id
    returning * into v_sesion;

  if not found then
    raise exception 'La sesión indicada no existe.';
  end if;

  return v_sesion;
end;
$$;

-- -----------------------------------------------------------------------------
-- Privilegios de las funciones
-- -----------------------------------------------------------------------------
revoke all on function public.mi_club_id() from public, anon;
revoke all on function public.es_profesor_de_horario(bigint) from public, anon;
revoke all on function public.puede_ver_horario(bigint) from public, anon;
revoke all on function public.listar_profesores() from public, anon;
revoke all on function public.listar_horarios_visibles(boolean) from public, anon;
revoke all on function public.asegurar_sesion(bigint, date) from public, anon;
revoke all on function public.cancelar_sesion(bigint, text) from public, anon;

grant execute on function public.mi_club_id() to authenticated, service_role;
grant execute on function public.es_profesor_de_horario(bigint) to authenticated, service_role;
grant execute on function public.puede_ver_horario(bigint) to authenticated, service_role;
grant execute on function public.listar_profesores() to authenticated, service_role;
grant execute on function public.listar_horarios_visibles(boolean) to authenticated, service_role;
grant execute on function public.asegurar_sesion(bigint, date) to authenticated, service_role;
grant execute on function public.cancelar_sesion(bigint, text) to authenticated, service_role;
