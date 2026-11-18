-- Pruebas del módulo de horarios: estructura y CHECK.
-- Ejecutar con: npx supabase test db

begin;

create extension if not exists pgtap with schema extensions;

select plan(29);

-- -----------------------------------------------------------------------------
-- Datos de prueba (como postgres). Cada archivo corre en su transacción.
-- -----------------------------------------------------------------------------
insert into public.clubes (id, nombre, ubicacion) values
  (2001, 'Club horarios A', 'San Ramón'),
  (2002, 'Club horarios B', 'Palmares');

insert into public.categorias (id, nombre) values
  (2001, 'Competitivo horarios');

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

select * from finish();

rollback;
