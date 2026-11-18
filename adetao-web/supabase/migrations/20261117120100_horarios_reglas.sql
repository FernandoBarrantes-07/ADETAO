-- Horarios: reglas de profesores y sesiones.
--
-- - Solo un perfil activo con rol 'profesor' se asigna a un horario.
-- - Un profesor no tiene dos horarios activos que se crucen: mismo día, horas
--   que se solapan (10-12 y 12-14 no chocan) y vigencias que se solapan.
-- - Una sesión cae en el día del horario, dentro de su vigencia y con el horario
--   activo. Sus horas se copian del horario si no se indican.
--
-- Las funciones son security definer porque leen perfiles y horarios de otros
-- profesores, que el RLS de quien llama no siempre deja ver. Los triggers corren
-- antes del WITH CHECK del RLS, así que revisan el permiso primero: si no, un
-- usuario sin permiso vería en el mensaje de error datos de otros horarios.

-- -----------------------------------------------------------------------------
-- Choque de horarios de un profesor
-- -----------------------------------------------------------------------------
create or replace function public.horario_validar_choque(
  p_perfil_id   uuid,
  p_horario_id  bigint,
  p_dia_semana  smallint,
  p_hora_inicio time,
  p_hora_fin    time,
  p_desde       date,
  p_hasta       date
)
  returns void
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_nombre text;
  v_otro   public.horarios;
  v_club   text;
  v_dias   text[] := array['lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado', 'domingo'];
begin
  perform pg_advisory_xact_lock(hashtextextended('horario_profesor:' || p_perfil_id::text, 0));

  select h.*
    into v_otro
    from public.horario_profesores hp
    join public.horarios h on h.id = hp.horario_id
    where hp.perfil_id = p_perfil_id
      and h.id <> p_horario_id
      and h.estado = 'activo'
      and h.dia_semana = p_dia_semana
      and h.hora_inicio < p_hora_fin
      and p_hora_inicio < h.hora_fin
      and daterange(h.vigente_desde, h.vigente_hasta, '[]') && daterange(p_desde, p_hasta, '[]')
    order by h.hora_inicio
    limit 1;

  if not found then
    return;
  end if;

  select p.nombre into v_nombre from public.perfiles p where p.id = p_perfil_id;
  select c.nombre into v_club from public.clubes c where c.id = v_otro.club_id;

  raise exception '"%" ya tiene un horario el % de % a % en "%" que se cruza con este.',
    v_nombre,
    v_dias[v_otro.dia_semana],
    to_char(v_otro.hora_inicio, 'HH24:MI'),
    to_char(v_otro.hora_fin, 'HH24:MI'),
    v_club;
end;
$$;

-- -----------------------------------------------------------------------------
-- horario_profesores: rol profesor y choque
-- -----------------------------------------------------------------------------
create or replace function public.horario_profesor_validar()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_perfil  public.perfiles;
  v_horario public.horarios;
begin
  if auth.uid() is not null and not public.es_admin() then
    raise exception 'No tiene permisos para realizar esta acción.' using errcode = '42501';
  end if;

  select p.* into v_perfil from public.perfiles p where p.id = new.perfil_id;

  if not found then
    raise exception 'El profesor indicado no existe.';
  end if;

  if v_perfil.estado <> 'activo' then
    raise exception 'No se puede asignar a "%": su usuario está inactivo.', v_perfil.nombre;
  end if;

  if v_perfil.rol is distinct from 'profesor' then
    raise exception 'Solo se pueden asignar usuarios con rol profesor ("%" tiene rol "%").',
      v_perfil.nombre, v_perfil.rol;
  end if;

  select h.* into v_horario from public.horarios h where h.id = new.horario_id;

  if not found then
    raise exception 'El horario indicado no existe.';
  end if;

  if tg_op = 'INSERT' and auth.uid() is not null then
    new.registrado_por := auth.uid();
  end if;

  if v_horario.estado = 'activo' then
    perform public.horario_validar_choque(
      new.perfil_id,
      v_horario.id,
      v_horario.dia_semana,
      v_horario.hora_inicio,
      v_horario.hora_fin,
      v_horario.vigente_desde,
      v_horario.vigente_hasta
    );
  end if;

  return new;
end;
$$;

create trigger trg_horario_profesores_validar
  before insert or update of horario_id, perfil_id on public.horario_profesores
  for each row
  execute function public.horario_profesor_validar();

-- -----------------------------------------------------------------------------
-- horarios: al editar o reactivar, revisar el choque de cada profesor asignado
-- -----------------------------------------------------------------------------
create or replace function public.horario_validar_cambio()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_perfil_id uuid;
begin
  if new.estado <> 'activo' then
    return new;
  end if;

  if old.estado = 'activo'
     and new.dia_semana = old.dia_semana
     and new.hora_inicio = old.hora_inicio
     and new.hora_fin = old.hora_fin
     and new.vigente_desde = old.vigente_desde
     and new.vigente_hasta is not distinct from old.vigente_hasta then
    return new;
  end if;

  for v_perfil_id in
    select hp.perfil_id from public.horario_profesores hp where hp.horario_id = new.id
  loop
    perform public.horario_validar_choque(
      v_perfil_id,
      new.id,
      new.dia_semana,
      new.hora_inicio,
      new.hora_fin,
      new.vigente_desde,
      new.vigente_hasta
    );
  end loop;

  return new;
end;
$$;

create trigger trg_horarios_validar_cambio
  before update on public.horarios
  for each row
  execute function public.horario_validar_cambio();

-- -----------------------------------------------------------------------------
-- sesiones_entrenamiento
--   Alta: horario activo, día y vigencia; horas del horario si no se indican.
--   Cambios: no se mueve de horario ni de fecha.
--     programada -> realizada | cancelada
--     cancelada  -> programada (limpia el motivo)
--     realizada  -> (ninguno)
-- -----------------------------------------------------------------------------
create or replace function public.sesion_validar()
  returns trigger
  language plpgsql
  security definer
  set search_path = public
as $$
declare
  v_horario public.horarios;
begin
  if tg_op = 'INSERT' then
    if auth.uid() is not null
       and not public.es_admin()
       and not (
         coalesce(public.rol_actual() = 'profesor', false)
         and exists (
           select 1
           from public.horario_profesores hp
           where hp.horario_id = new.horario_id
             and hp.perfil_id = auth.uid()
         )
       ) then
      raise exception 'No tiene permisos para realizar esta acción.' using errcode = '42501';
    end if;

    select h.* into v_horario from public.horarios h where h.id = new.horario_id;

    if not found then
      raise exception 'El horario indicado no existe.';
    end if;

    if v_horario.estado <> 'activo' then
      raise exception 'No se pueden programar sesiones de un horario inactivo.';
    end if;

    if extract(isodow from new.fecha) <> v_horario.dia_semana then
      raise exception 'La fecha % no corresponde al día del horario.', to_char(new.fecha, 'DD/MM/YYYY');
    end if;

    if new.fecha < v_horario.vigente_desde
       or (v_horario.vigente_hasta is not null and new.fecha > v_horario.vigente_hasta) then
      raise exception 'La fecha % está fuera de la vigencia del horario.', to_char(new.fecha, 'DD/MM/YYYY');
    end if;

    if new.estado <> 'programada' then
      raise exception 'Una sesión nueva debe registrarse como programada.';
    end if;

    new.hora_inicio := coalesce(new.hora_inicio, v_horario.hora_inicio);
    new.hora_fin := coalesce(new.hora_fin, v_horario.hora_fin);

    if auth.uid() is not null then
      new.registrado_por := auth.uid();
    end if;

    return new;
  end if;

  if new.horario_id <> old.horario_id or new.fecha <> old.fecha then
    raise exception 'No se puede cambiar el horario ni la fecha de una sesión.';
  end if;

  if new.estado <> old.estado then
    if not (
      (old.estado = 'programada' and new.estado in ('realizada', 'cancelada'))
      or (old.estado = 'cancelada' and new.estado = 'programada')
    ) then
      raise exception 'Una sesión no puede pasar de "%" a "%".', old.estado, new.estado;
    end if;
  end if;

  if new.estado = 'programada' then
    new.motivo_cancelacion := null;
  end if;

  return new;
end;
$$;

create trigger trg_sesiones_entrenamiento_validar
  before insert or update on public.sesiones_entrenamiento
  for each row
  execute function public.sesion_validar();

-- Las funciones de trigger no se llaman por la API.
revoke all on function public.horario_validar_choque(uuid, bigint, smallint, time, time, date, date) from public, anon, authenticated;
revoke all on function public.horario_profesor_validar() from public, anon, authenticated;
revoke all on function public.horario_validar_cambio() from public, anon, authenticated;
revoke all on function public.sesion_validar() from public, anon, authenticated;
