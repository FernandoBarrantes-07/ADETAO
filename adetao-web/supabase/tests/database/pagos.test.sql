-- Pruebas del RLS de pagos: el administrador lee, inserta y actualiza; el
-- usuario solo lee los pagos de su arquero; el profesor no ve pagos; nadie
-- borra y anon no tiene privilegios.
-- PENDIENTE DE CORRER CON DOCKER: npx supabase db reset --local
--                                 npx supabase test db --local

begin;

create extension if not exists pgtap with schema extensions;

select plan(20);

-- -----------------------------------------------------------------------------
-- Datos de prueba (como postgres). Cada archivo corre en su transacción.
-- admin     88888888-...  administrador
-- profe     99999999-...  profesor
-- usuario   aaaaaaaa-...  usuario vinculado al arquero 3001
-- suelto    bbbbbbbb-...  usuario sin arquero
-- inactivo  cccccccc-...  perfil inactivo, vinculado al arquero 3003
-- -----------------------------------------------------------------------------
insert into auth.users (id, email) values
  ('88888888-8888-8888-8888-888888888888', 'admin-pagos@prueba.test'),
  ('99999999-9999-9999-9999-999999999999', 'profe-pagos@prueba.test'),
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'usuario-pagos@prueba.test'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'suelto-pagos@prueba.test'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'inactivo-pagos@prueba.test');

update public.perfiles set rol = 'administrador'
  where id = '88888888-8888-8888-8888-888888888888';
update public.perfiles set rol = 'profesor'
  where id = '99999999-9999-9999-9999-999999999999';

insert into public.arqueros (id, nombre, identificacion) values
  (3001, 'Arquero propio', 'PAG-3001'),
  (3002, 'Arquero ajeno', 'PAG-3002'),
  (3003, 'Arquero de perfil inactivo', 'PAG-3003');

update public.perfiles set arquero_id = 3001
  where id = 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa';
update public.perfiles set estado = 'inactivo', arquero_id = 3003
  where id = 'cccccccc-cccc-cccc-cccc-cccccccccccc';

insert into public.pagos (id, arquero_id, concepto, monto) values
  (4001, 3001, 'Cuota propia', 10000),
  (4002, 3002, 'Cuota ajena', 15000),
  (4003, 3003, 'Cuota de perfil inactivo', 20000);

select set_config(
  'test.pagos_total',
  (select count(*)::text from public.pagos),
  true
);

-- -----------------------------------------------------------------------------
-- Estructura
-- -----------------------------------------------------------------------------
select policies_are(
  'public',
  'pagos',
  array[
    'pagos: admin actualiza',
    'pagos: admin inserta',
    'pagos: admin o propio consulta'
  ],
  'pagos solo tiene consulta del administrador o propia, y escritura del administrador'
);

select ok(
  (select relrowsecurity from pg_class where oid = 'public.pagos'::regclass),
  'pagos tiene RLS activo'
);

-- -----------------------------------------------------------------------------
-- Administrador
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"88888888-8888-8888-8888-888888888888","role":"authenticated"}';

select is(
  (select count(*)::int from public.pagos),
  current_setting('test.pagos_total')::int,
  'Admin ve todos los pagos'
);

select lives_ok(
  $$insert into public.pagos (id, arquero_id, concepto, monto) values (4004, 3002, 'Cuota nueva', 5000)$$,
  'Admin inserta un pago'
);

select lives_ok(
  $$update public.pagos set monto = 12000 where id = 4001$$,
  'Admin actualiza un pago'
);

with d as (delete from public.pagos where id = 4002 returning 1)
select is(count(*)::int, 0, 'Admin no puede borrar un pago') from d;

select is(
  (select count(*)::int from public.pagos where id = 4002),
  1,
  'El pago sigue en la tabla después del DELETE bloqueado'
);

-- -----------------------------------------------------------------------------
-- Profesor
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"99999999-9999-9999-9999-999999999999","role":"authenticated"}';

select is(
  (select count(*)::int from public.pagos),
  0,
  'Profesor no ve pagos'
);

select throws_ok(
  $$insert into public.pagos (arquero_id, concepto, monto) values (3001, 'Del profesor', 1000)$$,
  '42501',
  null,
  'Profesor no puede insertar pagos'
);

with u as (update public.pagos set monto = 0 where id = 4001 returning 1)
select is(count(*)::int, 0, 'Profesor no puede actualizar pagos') from u;

-- -----------------------------------------------------------------------------
-- Usuario vinculado
-- -----------------------------------------------------------------------------
set local request.jwt.claims = '{"sub":"aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa","role":"authenticated"}';

select is(
  (select count(*)::int from public.pagos),
  1,
  'Usuario ve solo los pagos de su arquero'
);

select is(
  (select count(*)::int from public.pagos where arquero_id = 3002),
  0,
  'Usuario no ve los pagos de otro arquero'
);

select throws_ok(
  $$insert into public.pagos (arquero_id, concepto, monto) values (3001, 'Del usuario', 1000)$$,
  '42501',
  null,
  'Usuario no puede insertar pagos'
);

with u as (update public.pagos set monto = 0 where id = 4001 returning 1)
select is(count(*)::int, 0, 'Usuario no puede actualizar ni su propio pago') from u;

reset role;

select is(
  (select monto from public.pagos where id = 4001),
  12000::numeric(12,2),
  'El pago queda como lo dejó el administrador después de las pruebas del profesor y del usuario'
);

-- -----------------------------------------------------------------------------
-- Usuario sin arquero y perfil inactivo
-- -----------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub":"bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb","role":"authenticated"}';

select is(
  (select count(*)::int from public.pagos),
  0,
  'Usuario sin arquero no ve pagos'
);

set local request.jwt.claims = '{"sub":"cccccccc-cccc-cccc-cccc-cccccccccccc","role":"authenticated"}';

select is(
  (select count(*)::int from public.pagos),
  0,
  'Un perfil inactivo no ve pagos aunque tenga un arquero vinculado'
);

-- -----------------------------------------------------------------------------
-- Anónimo
-- -----------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role":"anon"}';

select throws_ok(
  $$select count(*) from public.pagos$$,
  '42501',
  null,
  'Anónimo no puede consultar pagos'
);

reset role;

select ok(
  not has_table_privilege(
    'anon',
    'public.pagos',
    'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER'
  ),
  'anon no tiene privilegios sobre pagos'
);

select ok(
  not has_sequence_privilege('anon', 'public.pagos_id_seq', 'USAGE, SELECT, UPDATE'),
  'anon no tiene privilegios sobre pagos_id_seq'
);

select * from finish();

rollback;
