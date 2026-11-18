-- Pruebas del módulo de horarios: estructura, CHECK, reglas de profesores y
-- sesiones, RLS por rol, RPC y privilegios de anon.
-- Ejecutar con: npx supabase test db

begin;

create extension if not exists pgtap with schema extensions;

select plan(99);

-- -----------------------------------------------------------------------------
-- Datos de prueba (como postgres). Cada archivo corre en su transacción.
-- admin      b1000000-...-01  administrador
-- profe1     b1000000-...-02  profesor
-- profe2     b1000000-...-03  profesor
-- usuario    b1000000-...-04  usuario, arquero 2001 (club A, "Competitivo horarios")
-- usuario2   b1000000-...-05  usuario, arquero 2002 (club B)
-- sinarq     b1000000-...-06  usuario sin arquero
-- profeinac  b1000000-...-07  profesor inactivo
-- -----------------------------------------------------------------------------
insert into auth.users (id, email, raw_user_meta_data) values
  ('b1000000-0000-0000-0000-000000000001', 'admin-horarios@prueba.test',    '{"nombre":"Admin horarios"}'),
  ('b1000000-0000-0000-0000-000000000002', 'profe1-horarios@prueba.test',   '{"nombre":"Profe Uno"}'),
  ('b1000000-0000-0000-0000-000000000003', 'profe2-horarios@prueba.test',   '{"nombre":"Profe Dos"}'),
  ('b1000000-0000-0000-0000-000000000004', 'usuario-horarios@prueba.test',  '{"nombre":"Usuario A"}'),
  ('b1000000-0000-0000-0000-000000000005', 'usuario2-horarios@prueba.test', '{"nombre":"Usuario B"}'),
  ('b1000000-0000-0000-0000-000000000006', 'sinarq-horarios@prueba.test',   '{"nombre":"Sin arquero"}'),
  ('b1000000-0000-0000-0000-000000000007', 'inactivo-horarios@prueba.test', '{"nombre":"Profe Inactivo"}');

update public.perfiles set rol = 'administrador'
  where id = 'b1000000-0000-0000-0000-000000000001';
update public.perfiles set rol = 'profesor'
  where id in (
    'b1000000-0000-0000-0000-000000000002',
    'b1000000-0000-0000-0000-000000000003',
    'b1000000-0000-0000-0000-000000000007'
  );
update public.perfiles set estado = 'inactivo'
  where id = 'b1000000-0000-0000-0000-000000000007';

insert into public.clubes (id, nombre, ubicacion) values
  (2001, 'Club horarios A', 'San Ramón'),
  (2002, 'Club horarios B', 'Palmares');

insert into public.categorias (id, nombre) values
  (2001, 'Competitivo horarios'),
  (2002, 'Recreativo horarios');

insert into public.arqueros (id, nombre, identificacion, club_id, categoria) values
  (2001, 'Arquero club A', 'H-2001', 2001, ' competitivo HORARIOS '),
  (2002, 'Arquero club B', 'H-2002', 2002, null);

update public.perfiles set arquero_id = 2001
  where id = 'b1000000-0000-0000-0000-000000000004';
update public.perfiles set arquero_id = 2002
  where id = 'b1000000-0000-0000-0000-000000000005';

-- -----------------------------------------------------------------------------
-- Estructura
-- -----------------------------------------------------------------------------
select has_table('public', 'horarios', 'Existe la tabla horarios');
select has_table('public', 'horario_profesores', 'Existe la tabla horario_profesores');
select has_table('public', 'sesiones_entrenamiento', 'Existe la tabla sesiones_entrenamiento');

select enum_has_labels(
  'public',
  'estado_sesion',
  array['programada', 'realizada', 'cancelada'],
  'estado_sesion tiene programada, realizada y cancelada'
);

select col_is_pk(
  'public',
  'horario_profesores',
  array['horario_id', 'perfil_id'],
  'La PK de horario_profesores es (horario_id, perfil_id)'
);

select fk_ok('public', 'horarios', 'club_id', 'public', 'clubes', 'id',
  'horarios.club_id referencia clubes');
select fk_ok('public', 'horarios', 'categoria_id', 'public', 'categorias', 'id',
  'horarios.categoria_id referencia categorias');
select fk_ok('public', 'horario_profesores', 'perfil_id', 'public', 'perfiles', 'id',
  'horario_profesores.perfil_id referencia perfiles');
select fk_ok('public', 'sesiones_entrenamiento', 'horario_id', 'public', 'horarios', 'id',
  'sesiones_entrenamiento.horario_id referencia horarios');

select has_index('public', 'horarios', 'idx_horarios_dia_hora',
  'Existe el índice por día y hora de inicio');
select has_index('public', 'horario_profesores', 'idx_horario_profesores_perfil',
  'Existe el índice por profesor');

select has_trigger('public', 'horarios', 'trg_horarios_updated_at',
  'horarios actualiza updated_at');
select has_trigger('public', 'sesiones_entrenamiento', 'trg_sesiones_entrenamiento_updated_at',
  'sesiones_entrenamiento actualiza updated_at');

select ok(
  (select bool_and(relrowsecurity)
   from pg_class
   where oid in (
     'public.horarios'::regclass,
     'public.horario_profesores'::regclass,
     'public.sesiones_entrenamiento'::regclass
   )),
  'RLS activo en las tres tablas de horarios'
);

-- -----------------------------------------------------------------------------
-- CHECK de horarios
-- -----------------------------------------------------------------------------
select lives_ok(
  $$insert into public.horarios (id, club_id, dia_semana, hora_inicio, hora_fin, vigente_desde)
    values (2001, 2001, 1, '17:00', '19:00', '2026-01-01')$$,
  'Se registra un horario válido sin categoría'
);

select lives_ok(
  $$insert into public.horarios (id, club_id, categoria_id, dia_semana, hora_inicio, hora_fin, cupo, vigente_desde)
    values (2002, 2001, 2001, 3, '08:00', '10:00', 12, '2026-01-01')$$,
  'Se registra un horario válido con categoría y cupo'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin)
    values (2001, 1, '10:00', '10:00')$$,
  '23514',
  null,
  'La hora de fin igual a la de inicio se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin)
    values (2001, 1, '10:00', '09:00')$$,
  '23514',
  null,
  'La hora de fin anterior a la de inicio se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin)
    values (2001, 0, '10:00', '11:00')$$,
  '23514',
  null,
  'El día 0 se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin)
    values (2001, 8, '10:00', '11:00')$$,
  '23514',
  null,
  'El día 8 se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin, cupo)
    values (2001, 1, '10:00', '11:00', 0)$$,
  '23514',
  null,
  'Un cupo de 0 se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin, vigente_desde, vigente_hasta)
    values (2001, 1, '10:00', '11:00', '2026-06-01', '2026-05-31')$$,
  '23514',
  null,
  'Una vigencia que termina antes de empezar se rechaza'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin)
    values (999999, 1, '10:00', '11:00')$$,
  '23503',
  null,
  'Un club inexistente se rechaza'
);

-- -----------------------------------------------------------------------------
-- CHECK de sesiones (2026-11-23 es lunes)
-- -----------------------------------------------------------------------------
select lives_ok(
  $$insert into public.sesiones_entrenamiento (id, horario_id, fecha, hora_inicio, hora_fin)
    values (2001, 2001, '2026-11-23', '17:00', '19:00')$$,
  'Se registra una sesión válida'
);

select throws_ok(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha, hora_inicio, hora_fin)
    values (2001, '2026-11-23', '17:00', '19:00')$$,
  '23505',
  null,
  'No hay dos sesiones del mismo horario en la misma fecha'
);

select throws_ok(
  $$update public.sesiones_entrenamiento set estado = 'cancelada' where id = 2001$$,
  '23514',
  null,
  'Cancelar una sesión sin motivo se rechaza'
);

select throws_ok(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha, hora_inicio, hora_fin)
    values (2001, '2026-11-30', '19:00', '17:00')$$,
  '23514',
  null,
  'Una sesión con la hora de fin anterior a la de inicio se rechaza'
);

-- -----------------------------------------------------------------------------
-- Privilegios de anon
-- -----------------------------------------------------------------------------
select ok(
  not has_table_privilege('anon', 'public.horarios', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
  and not has_table_privilege('anon', 'public.horario_profesores', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER')
  and not has_table_privilege('anon', 'public.sesiones_entrenamiento', 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'),
  'anon no tiene privilegios sobre las tablas de horarios'
);

select ok(
  not has_sequence_privilege('anon', 'public.horarios_id_seq', 'USAGE, SELECT, UPDATE')
  and not has_sequence_privilege('anon', 'public.sesiones_entrenamiento_id_seq', 'USAGE, SELECT, UPDATE'),
  'anon no tiene privilegios sobre las secuencias de horarios'
);

-- -----------------------------------------------------------------------------
-- Reglas: rol de profesor
-- -----------------------------------------------------------------------------
select throws_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2001, 'b1000000-0000-0000-0000-000000000004')$$,
  'P0001',
  null,
  'Un usuario con rol usuario no se asigna como profesor'
);

select throws_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2001, 'b1000000-0000-0000-0000-000000000001')$$,
  'P0001',
  null,
  'El administrador no se asigna como profesor'
);

select throws_like(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2001, 'b1000000-0000-0000-0000-000000000007')$$,
  '%inactivo%',
  'Un profesor inactivo no se asigna'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2001, 'b1000000-0000-0000-0000-000000000002')$$,
  'Profe Uno se asigna al lunes 17:00-19:00'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2001, 'b1000000-0000-0000-0000-000000000003')$$,
  'Un horario admite varios profesores'
);

-- -----------------------------------------------------------------------------
-- Reglas: choque de horarios del profesor (lunes 17:00-19:00 vigente desde 2026)
-- -----------------------------------------------------------------------------
insert into public.horarios (id, club_id, dia_semana, hora_inicio, hora_fin, vigente_desde, vigente_hasta, estado) values
  (2003, 2002, 1, '18:00', '20:00', '2026-01-01', null,         'activo'),
  (2004, 2002, 1, '19:00', '21:00', '2026-01-01', null,         'activo'),
  (2005, 2002, 2, '17:00', '19:00', '2026-01-01', null,         'activo'),
  (2006, 2002, 1, '17:00', '19:00', '2025-01-01', '2025-12-31', 'activo'),
  (2007, 2002, 1, '17:30', '18:30', '2026-01-01', null,         'inactivo');

select throws_like(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2003, 'b1000000-0000-0000-0000-000000000002')$$,
  '%se cruza con este%',
  'Un horario que se cruza con otro del mismo profesor se rechaza'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2004, 'b1000000-0000-0000-0000-000000000002')$$,
  'Un horario que empieza cuando termina el otro no choca'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2005, 'b1000000-0000-0000-0000-000000000002')$$,
  'Un horario a la misma hora en otro día no choca'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2006, 'b1000000-0000-0000-0000-000000000002')$$,
  'Un horario a la misma hora con vigencias que no se cruzan no choca'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2007, 'b1000000-0000-0000-0000-000000000002')$$,
  'Un horario inactivo no cuenta para el choque'
);

select throws_like(
  $$update public.horarios set estado = 'activo' where id = 2007$$,
  '%se cruza con este%',
  'Reactivar un horario que choca con otro del profesor se rechaza'
);

select throws_like(
  $$update public.horarios set dia_semana = 1, hora_inicio = '18:00', hora_fin = '19:30' where id = 2005$$,
  '%se cruza con este%',
  'Mover un horario a una hora que choca se rechaza'
);

select lives_ok(
  $$update public.horarios set hora_inicio = '19:30' where id = 2004$$,
  'Mover un horario a una hora libre se permite'
);

select lives_ok(
  $$update public.horarios set observaciones = 'Traer protector' where id = 2001$$,
  'Editar un dato que no es día, hora ni vigencia no revisa choques'
);

-- -----------------------------------------------------------------------------
-- Reglas: sesiones (lunes 17:00-19:00, vigente desde 2026-01-01)
-- -----------------------------------------------------------------------------
select throws_like(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha) values (2001, '2026-11-24')$$,
  '%no corresponde al día del horario%',
  'Una sesión en un día distinto al del horario se rechaza'
);

select throws_like(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha) values (2001, '2025-12-29')$$,
  '%fuera de la vigencia%',
  'Una sesión antes de la vigencia del horario se rechaza'
);

select throws_like(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha) values (2007, '2026-11-23')$$,
  '%horario inactivo%',
  'Una sesión de un horario inactivo se rechaza'
);

select lives_ok(
  $$insert into public.sesiones_entrenamiento (id, horario_id, fecha) values (2002, 2001, '2026-12-07')$$,
  'Una sesión sin horas toma las del horario'
);

select is(
  (select hora_inicio::text || '-' || hora_fin::text from public.sesiones_entrenamiento where id = 2002),
  '17:00:00-19:00:00',
  'La sesión copió las horas del horario'
);

select throws_like(
  $$update public.sesiones_entrenamiento set fecha = '2026-12-14' where id = 2002$$,
  '%ni la fecha%',
  'La fecha de una sesión no se cambia'
);

select lives_ok(
  $$update public.sesiones_entrenamiento set estado = 'cancelada', motivo_cancelacion = 'Feriado' where id = 2002$$,
  'Una sesión programada se cancela con motivo'
);

select lives_ok(
  $$update public.sesiones_entrenamiento set estado = 'programada' where id = 2002$$,
  'Una sesión cancelada vuelve a programada'
);

select is(
  (select motivo_cancelacion from public.sesiones_entrenamiento where id = 2002),
  null,
  'Volver a programada limpia el motivo de cancelación'
);

update public.sesiones_entrenamiento set estado = 'realizada' where id = 2002;

select throws_like(
  $$update public.sesiones_entrenamiento set estado = 'programada' where id = 2002$$,
  '%no puede pasar de%',
  'Una sesión realizada no vuelve a programada'
);

-- -----------------------------------------------------------------------------
-- RLS: estructura
-- Estado hasta aquí:
--   2001 club A lunes 17-19 sin categoría        (Profe Uno, Profe Dos)
--   2002 club A miércoles 08-10 "Competitivo"    (sin profesor)
--   2003 club B lunes 18-20                      (sin profesor)
--   2004 club B lunes 19:30-21                   (Profe Uno)
--   2005 club B martes 17-19                     (Profe Uno)
--   2006 club B lunes 17-19, vigencia 2025       (Profe Uno)
--   2007 club B lunes 17:30-18:30, inactivo      (Profe Uno)
--   sesiones del 2001: 2001 (23/11 programada), 2002 (07/12 realizada)
-- -----------------------------------------------------------------------------
insert into public.horarios (id, club_id, categoria_id, dia_semana, hora_inicio, hora_fin, vigente_desde, estado) values
  (2008, 2001, 2002, 5, '10:00', '12:00', '2026-01-01', 'activo'),
  (2009, 2001, null, 6, '09:00', '10:00', '2026-01-01', 'inactivo');

select policies_are(
  'public',
  'horarios',
  array['horarios: admin actualiza', 'horarios: admin inserta', 'horarios: visibles consultan'],
  'horarios tiene consulta por visibilidad y escritura del administrador, sin DELETE'
);

select policies_are(
  'public',
  'horario_profesores',
  array['horario_profesores: admin asigna', 'horario_profesores: admin quita', 'horario_profesores: visibles consultan'],
  'horario_profesores tiene consulta, alta y baja del administrador'
);

select policies_are(
  'public',
  'sesiones_entrenamiento',
  array['sesiones_entrenamiento: admin actualiza', 'sesiones_entrenamiento: visibles consultan'],
  'sesiones_entrenamiento no tiene INSERT ni DELETE directos'
);

-- -----------------------------------------------------------------------------
-- Administrador
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000001","role":"authenticated"}';

select lives_ok(
  $$insert into public.horarios (id, club_id, dia_semana, hora_inicio, hora_fin, vigente_desde)
    values (2010, 2002, 4, '16:00', '18:00', '2026-01-01')$$,
  'Admin crea un horario'
);

select lives_ok(
  $$update public.horarios set lugar = 'Cancha 2', cupo = 15 where id = 2010$$,
  'Admin edita un horario'
);

with d as (delete from public.horarios where id = 2009 returning 1)
select is(count(*)::int, 0, 'Admin no puede borrar un horario') from d;

select is(
  (select count(*)::int from public.horarios where id between 2001 and 2099),
  10,
  'Admin ve todos los horarios, también los inactivos'
);

select lives_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2002, 'b1000000-0000-0000-0000-000000000003')$$,
  'Admin asigna un profesor'
);

select is(
  (select registrado_por from public.horario_profesores
   where horario_id = 2002 and perfil_id = 'b1000000-0000-0000-0000-000000000003'),
  'b1000000-0000-0000-0000-000000000001'::uuid,
  'La asignación guarda quién la registró'
);

with d as (
  delete from public.horario_profesores
  where horario_id = 2002 and perfil_id = 'b1000000-0000-0000-0000-000000000003'
  returning 1
)
select is(count(*)::int, 1, 'Admin quita un profesor') from d;

select is(
  (select count(*)::int from public.listar_profesores()
   where id in ('b1000000-0000-0000-0000-000000000002', 'b1000000-0000-0000-0000-000000000003')),
  2,
  'listar_profesores devuelve los profesores activos'
);

select ok(
  not exists (
    select 1 from public.listar_profesores()
    where id in ('b1000000-0000-0000-0000-000000000007', 'b1000000-0000-0000-0000-000000000004')
  ),
  'listar_profesores no incluye profesores inactivos ni usuarios'
);

select is(
  public.asegurar_sesion(2001, '2026-11-23'),
  2001::bigint,
  'asegurar_sesion devuelve la sesión que ya existe'
);

select ok(
  public.asegurar_sesion(2001, '2026-11-30') is not null,
  'asegurar_sesion crea la sesión si no existe'
);

select is(
  public.asegurar_sesion(2001, '2026-11-30'),
  (select id from public.sesiones_entrenamiento where horario_id = 2001 and fecha = '2026-11-30'),
  'asegurar_sesion es idempotente'
);

select throws_like(
  $$select public.cancelar_sesion(2001, '  ')$$,
  '%motivo%',
  'Cancelar una sesión exige un motivo'
);

select lives_ok(
  $$select public.cancelar_sesion(2001, 'Lluvia')$$,
  'Admin cancela una sesión'
);

select throws_ok(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha) values (2001, '2026-12-14')$$,
  '42501',
  null,
  'Nadie inserta sesiones directo: se usa asegurar_sesion'
);

-- -----------------------------------------------------------------------------
-- Profesor
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000002","role":"authenticated"}';

select set_eq(
  $$select id from public.listar_horarios_visibles(true) where id between 2001 and 2099$$,
  array[2001, 2004, 2005, 2006, 2007]::bigint[],
  'El profesor solo lista sus horarios'
);

select is(
  (select count(*)::int from public.horarios where id between 2001 and 2099),
  5,
  'El RLS de horarios le deja ver al profesor solo los suyos'
);

select is(
  (select jsonb_array_length(profesores) from public.listar_horarios_visibles() where id = 2001),
  2,
  'El profesor ve a los dos profesores de su horario'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin) values (2001, 7, '08:00', '09:00')$$,
  '42501',
  null,
  'El profesor no crea horarios'
);

with u as (update public.horarios set lugar = 'Cambio profesor' where id = 2001 returning 1)
select is(count(*)::int, 0, 'El profesor no edita horarios') from u;

select throws_ok(
  $$insert into public.horario_profesores (horario_id, perfil_id)
    values (2003, 'b1000000-0000-0000-0000-000000000002')$$,
  '42501',
  null,
  'El profesor no se asigna horarios'
);

select ok(
  public.asegurar_sesion(2004, '2026-11-23') is not null,
  'El profesor abre una sesión de su horario'
);

select throws_ok(
  $$select public.asegurar_sesion(2003, '2026-11-23')$$,
  '42501',
  null,
  'El profesor no abre sesiones de horarios ajenos'
);

select throws_ok(
  $$select public.cancelar_sesion(2001, 'Profesor')$$,
  '42501',
  null,
  'El profesor no cancela sesiones'
);

with u as (update public.sesiones_entrenamiento set estado = 'realizada' where id = 2001 returning 1)
select is(count(*)::int, 0, 'El profesor no actualiza sesiones directo') from u;

select throws_ok(
  $$select * from public.listar_profesores()$$,
  '42501',
  null,
  'El profesor no lista profesores'
);

select is(
  (select count(*)::int from public.sesiones_entrenamiento where horario_id = 2001),
  3,
  'El profesor ve las sesiones de su horario'
);

-- -----------------------------------------------------------------------------
-- Usuario del club A, categoría " competitivo HORARIOS "
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000004","role":"authenticated"}';

select set_eq(
  $$select id from public.listar_horarios_visibles(true) where id between 2001 and 2099$$,
  array[2001, 2002]::bigint[],
  'El usuario ve los horarios activos de su club sin categoría o de su categoría'
);

select is(
  (select count(*)::int from public.horarios where id between 2001 and 2099),
  2,
  'El RLS de horarios coincide con listar_horarios_visibles para el usuario'
);

select is(
  (select count(*)::int from public.horario_profesores where horario_id = 2001),
  2,
  'El usuario ve quién da los horarios que puede ver'
);

select is(
  (select count(*)::int from public.sesiones_entrenamiento where horario_id = 2001),
  3,
  'El usuario ve las sesiones de los horarios que puede ver'
);

select is(
  (select count(*)::int from public.sesiones_entrenamiento where horario_id = 2004),
  0,
  'El usuario no ve sesiones de otro club'
);

select throws_ok(
  $$insert into public.horarios (club_id, dia_semana, hora_inicio, hora_fin) values (2001, 7, '08:00', '09:00')$$,
  '42501',
  null,
  'El usuario no crea horarios'
);

select throws_ok(
  $$select public.asegurar_sesion(2001, '2026-12-14')$$,
  '42501',
  null,
  'El usuario no abre sesiones'
);

select throws_ok(
  $$insert into public.sesiones_entrenamiento (horario_id, fecha) values (2004, '2026-11-24')$$,
  '42501',
  null,
  'Un usuario que inserta una sesión recibe "sin permiso" y no el detalle del horario'
);

select throws_ok(
  $$select * from public.listar_profesores()$$,
  '42501',
  null,
  'El usuario no lista profesores'
);

-- -----------------------------------------------------------------------------
-- Usuario del club B (sin categoría), usuario sin arquero, arquero inactivo y
-- profesor inactivo
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000005","role":"authenticated"}';

select set_eq(
  $$select id from public.listar_horarios_visibles(true) where id between 2001 and 2099$$,
  array[2003, 2004, 2005, 2006, 2010]::bigint[],
  'El usuario del club B ve solo los horarios activos del club B'
);

set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000006","role":"authenticated"}';

select is(
  (select count(*)::int from public.horarios where id between 2001 and 2099),
  0,
  'Un usuario sin arquero vinculado no ve horarios'
);

reset role;
update public.arqueros set estado = 'inactivo' where id = 2001;
set local role authenticated;
set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000004","role":"authenticated"}';

select is(
  (select count(*)::int from public.listar_horarios_visibles() where id between 2001 and 2099),
  0,
  'Un usuario con el arquero inactivo no ve horarios'
);

set local request.jwt.claims = '{"sub":"b1000000-0000-0000-0000-000000000007","role":"authenticated"}';

select is(
  (select count(*)::int from public.listar_horarios_visibles(true) where id between 2001 and 2099),
  0,
  'Un profesor inactivo no ve horarios'
);

reset role;

-- -----------------------------------------------------------------------------
-- Anónimo
-- -----------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(
  $$select count(*) from public.horarios$$,
  '42501',
  null,
  'Anónimo no puede consultar horarios'
);

select throws_ok(
  $$select * from public.listar_horarios_visibles()$$,
  '42501',
  null,
  'Anónimo no puede llamar a listar_horarios_visibles'
);

reset role;

select ok(
  not has_function_privilege('anon', 'public.asegurar_sesion(bigint, date)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.cancelar_sesion(bigint, text)', 'EXECUTE')
  and not has_function_privilege('anon', 'public.listar_profesores()', 'EXECUTE'),
  'anon no puede ejecutar las RPC de horarios'
);

select * from finish();

rollback;
