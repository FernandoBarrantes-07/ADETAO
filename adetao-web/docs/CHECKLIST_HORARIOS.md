# Checklist — Horarios y profesores

Alcance: horarios semanales de entrenamiento por club (y opcionalmente por categoría), profesores asignados a cada horario y sesiones concretas de cada fecha. Las sesiones son el punto donde Fernando conectará la asistencia. Alcance de Brandon según `.cursor/rules/alcance-inventario.mdc`.

## Instrucciones para el agente

- Este archivo es la guía de trabajo del módulo de horarios. Los ítems están en orden de implementación.
- Al verificar o terminar un ítem, marcar su estado y agregar evidencia (archivo, migración, función, política, prueba).
- No marcar `[x]` sin evidencia verificable.
- Las migraciones de horarios no alteran tablas de Fernando (`categorias`, `arqueros`, `perfiles`): solo las referencian o las leen.
- No aplicar migraciones ni seed contra la base remota sin confirmación explícita. No hacer push sin preguntar.

| Marca | Significado |
|---|---|
| `[x]` | Hecho: funciona de punta a punta (BD + RLS + UI cuando aplica), con evidencia |
| `[~]` | Parcial: se indica qué falta |
| `[ ]` | Pendiente |
| `[?]` | Por verificar: se indica qué probar a mano |

Migraciones del módulo:

1. `supabase/migrations/20261117120000_horarios_estructura.sql`
2. `supabase/migrations/20261117120100_horarios_reglas.sql`
3. `supabase/migrations/20261117120200_horarios_rls.sql`

Verificación del 17 nov 2026, rama `horarios`, solo local. `npx supabase db reset --local` aplicó 14 migraciones (las 11 anteriores y las 3 de horarios) y el seed. `npx supabase test db --local`: Files=4, Tests=257, Result: PASS (arqueros 22, clubes 27, inventario 109 y horarios 99). `npm run lint`: 0 errores y 0 warnings. `npm run build`: correcto, con el aviso previo de chunk mayor a 500 kB. Nada se aplicó en DEV ni en producción.

---

## 1. Base de datos

- [x] Tabla `horarios` con CHECK de horas, día, cupo y vigencia — evidencia: `20261117120000_horarios_estructura.sql` (`horarios_horas_check`, `horarios_dia_check`, `horarios_cupo_check`, `horarios_vigencia_check`). pgTAP: "La hora de fin igual a la de inicio se rechaza", "El día 0/8 se rechaza", "Un cupo de 0 se rechaza", "Una vigencia que termina antes de empezar se rechaza".
- [x] Tabla `horario_profesores` (varios profesores por horario) — evidencia: PK `(horario_id, perfil_id)`; pgTAP "Un horario admite varios profesores".
- [x] Tabla `sesiones_entrenamiento` con `unique (horario_id, fecha)` y enum `estado_sesion` — evidencia: `sesiones_entrenamiento_horario_fecha_unique`, `sesiones_entrenamiento_cancelada_check`; pgTAP "No hay dos sesiones del mismo horario en la misma fecha", "Cancelar una sesión sin motivo se rechaza".
- [x] `updated_at` automático y `registrado_por default auth.uid()` — evidencia: `trg_horarios_updated_at`, `trg_sesiones_entrenamiento_updated_at`; pgTAP "La asignación guarda quién la registró".

## 2. Reglas

- [x] Solo perfiles activos con rol `profesor` se asignan a un horario — evidencia: `horario_profesor_validar()` en `20261117120100_horarios_reglas.sql`; pgTAP con rol usuario, administrador y profesor inactivo.
- [x] Un profesor no tiene dos horarios activos que se crucen — evidencia: `horario_validar_choque()` con `pg_advisory_xact_lock` y `horario_validar_cambio()`; pgTAP: choque rechazado, 10-12 / 12-14 no chocan, otro día, vigencias separadas, horario inactivo, reactivar con choque y mover a una hora que choca.
- [x] Una sesión cae en el día del horario, dentro de su vigencia y con el horario activo — evidencia: `sesion_validar()`; pgTAP de día distinto, antes de la vigencia, horario inactivo, horas copiadas, fecha inmutable y transiciones (realizada no vuelve).
- [x] Los triggers revisan el permiso antes de validar — evidencia: un usuario sin permiso recibe `42501` y no el detalle de otros horarios (pgTAP "El profesor no se asigna horarios", "Un usuario que inserta una sesión recibe sin permiso…"). Se detectó porque el trigger corre antes del `WITH CHECK` del RLS.

## 3. Permisos (RLS) y funciones

`20261117120200_horarios_rls.sql`.

| Rol | horarios | horario_profesores | sesiones_entrenamiento | RPC |
|---|---|---|---|---|
| administrador | lee todos, inserta y actualiza; sin DELETE | lee, asigna y quita | lee y actualiza | todas |
| profesor | lee solo los suyos | lee los suyos | lee las de sus horarios | `listar_horarios_visibles`, `asegurar_sesion` de sus horarios |
| usuario | lee los activos de su club y categoría | lee los de horarios visibles | lee las de horarios visibles | `listar_horarios_visibles` |
| anon | sin privilegios | sin privilegios | sin privilegios | ninguna |

- [x] El administrador crea y edita horarios; nadie los borra — evidencia: políticas `horarios: admin inserta`, `horarios: admin actualiza`; pgTAP "Admin no puede borrar un horario".
- [x] El profesor ve solo sus horarios y no escribe — evidencia: pgTAP "El profesor solo lista sus horarios", "El RLS de horarios le deja ver al profesor solo los suyos", "El profesor no crea/edita horarios".
- [x] El usuario ve los horarios activos de su club y su categoría — evidencia: `puede_ver_horario()`; pgTAP club A con categoría (con espacios y mayúsculas distintas), club B, sin arquero, arquero inactivo y profesor inactivo.
- [x] `anon` sin privilegios — evidencia: `revoke` en las tres tablas, secuencias y RPC; pgTAP de tablas, secuencias y funciones.
- [x] RPC `listar_profesores`, `listar_horarios_visibles`, `asegurar_sesion` (idempotente), `cancelar_sesion` (exige motivo) — evidencia: pgTAP por rol.

## 4. Pantallas

`src/modules/horarios/`: `Horarios.jsx`, `HorarioForm.jsx`, `AsignarProfesores.jsx`, `MisHorarios.jsx`, `SemanaHorarios.jsx`, `horariosService.js`, `constantes.js`, `Horarios.css`.

- [x] Listado semanal del administrador con filtros — evidencia: humo (admin) del 17 nov: grilla de lunes a domingo con los 7 horarios del seed; filtros de club, categoría ("Competitivo", "Desarrollo", "Recreativo") y profesor.
- [x] Formulario de horario — evidencia: humo: 19:00-18:00 mostró "La hora de fin debe ser posterior a la de inicio."; lunes 18:00-19:30 en Naranjo se creó ("Horario creado.") y el lugar vacío tomó la ubicación del club ("Naranjo").
- [~] Asignación de profesores — evidencia: humo: el modal lista "Profesor de prueba" con su correo y marca los ya asignados. No se completó en el navegador la asignación con choque (la herramienta del navegador rechazó el clic); la regla está cubierta por pgTAP. **Por verificar a mano:** asignar el profesor al lunes 18:00-19:30 de Naranjo debe mostrar `"Profesor de prueba" ya tiene un horario el lunes de 17:00 a 19:00 en "Club de Tiro con Arco de San Ramón" que se cruza con este.`
- [?] "Mis horarios" para profesor y usuario — no se probó en el navegador. **Por verificar a mano:** `profesor@adetao.test` ve los 6 horarios activos que tiene asignados; `usuario@adetao.test` (María, San Ramón, Desarrollo) ve los 3 de San Ramón sin categoría y el de Desarrollo (lunes), pero no el de Competitivo (viernes) ni los de Naranjo; ambos ven el aviso "Próximo entrenamiento".
- [x] Funciona a 390 px — evidencia: humo (admin) con emulación 390×844: selector de días con la cantidad de horarios, el día de hoy elegido y las tarjetas sin desbordar.

## 5. Pruebas

- [x] pgTAP `supabase/tests/database/horarios.test.sql` — `plan(99)`.
- [x] Las 158 pruebas anteriores siguen pasando — evidencia: después de cada migración, `db reset --local` y `test db --local` (187, 211 y 257 en total).
- [~] Prueba de humo con los tres usuarios del seed — hecha con el administrador; profesor y usuario quedan por verificar (sección 4).

## 6. Integración (pendiente de acordar con Fernando)

- [x] Seed de horarios (`seed.sql`, sin tocar tablas de Fernando) — commit `a2a6e28`.
- [x] Seed de categorías y club/categoría de María (commit aparte, revertible) — commit `0fc48b6`. Cambia que María tenga club: `CHECKLIST_CLUBES.md` describía el seed con arqueros sin club.
- [x] Menú en `Sidebar.jsx` y ramas en `Dashboard.jsx` (commit aparte, revertible) — commit `2c865e8`. "Horarios" en el menú del administrador; "Mis horarios" para profesor y usuario.

---

## Pendiente con Fernando

### Contrato de `sesiones_entrenamiento` y `asegurar_sesion`

- Columnas: `id`, `horario_id` (FK a `horarios`, RESTRICT), `fecha date`, `hora_inicio` y `hora_fin` (se copian del horario al crear la sesión, para que el historial no cambie si después se edita el horario), `estado public.estado_sesion` (`programada`, `realizada`, `cancelada`), `motivo_cancelacion`, `registrado_por`, `created_at`, `updated_at`.
- `unique (horario_id, fecha)`: una sesión por horario y fecha.
- La asistencia se conecta con `asistencias.sesion_id references public.sesiones_entrenamiento(id) on delete restrict`.
- `public.asegurar_sesion(p_horario_id bigint, p_fecha date) returns bigint`:
  - Idempotente: si la sesión ya existe devuelve su `id`; si no, la crea.
  - La pueden llamar el administrador o un profesor asignado a ese horario. Otro rol recibe `42501`.
  - Valida que la fecha caiga en el día del horario, dentro de su vigencia, y que el horario esté activo (`P0001` con mensaje en español).
- `public.cancelar_sesion(p_id bigint, p_motivo text)`: solo el administrador; el motivo es obligatorio.
- Pasar una sesión a `realizada` queda para la asistencia (decidir si lo hace un trigger de Fernando o el administrador).
- Qué arqueros se esperan en una sesión: los activos del club del horario y, si el horario tiene categoría, los de esa categoría. No hay inscripción por horario.

### `categoria_id` en `arqueros`

- Hoy `arqueros.categoria` es texto libre (`remote_schema.sql`, línea 12) y no hay FK hacia `categorias`.
- `public.puede_ver_horario()` compara de forma provisional `lower(categorias.nombre) = lower(btrim(arqueros.categoria))`.
- Cuando Fernando agregue `arqueros.categoria_id`, solo hay que cambiar esa comparación en `puede_ver_horario()` y en `listar_horarios_visibles()`.

### Permisos de `categorias`

- Cualquier usuario autenticado puede insertar, modificar y borrar `categorias`: siguen las políticas `USING (true)` del baseline ("Usuarios autenticados pueden modificar categorias", `remote_schema.sql`, líneas 437-446).
- La FK `horarios.categoria_id` usa `ON DELETE RESTRICT`: no se puede borrar una categoría que tenga horarios.

### Archivos compartidos

- `src/modules/Sidebar/Sidebar.jsx`: entradas de menú "Horarios" y "Mis horarios".
- `src/modules/dashboard/Dashboard.jsx`: imports, ramas de `renderContenido` y títulos.
- `supabase/seed.sql`: horarios del seed y, en un commit aparte, categorías y el club y la categoría de María (filas de `categorias` y `arqueros`).
- `supabase/migrations/20261009150000_base_roles.sql`: se usan `es_admin()`, `rol_actual()` y `mi_arquero_id()`; no se modifica.
- `src/modules/inventario/errores.js`: mensajes nuevos de horarios.
- Funciones nuevas que leen tablas de Fernando: `mi_club_id()` y `puede_ver_horario()` (leen `arqueros`), `listar_profesores()` y `listar_horarios_visibles()` (leen `perfiles`, porque su RLS solo deja leer el propio perfil).
- Las tres migraciones de horarios listadas arriba.

---

## Supuestos por validar con ADETAO

Decisiones provisionales. Cada una se puede cambiar con un ajuste chico.

- Horario por club o por categoría: el club es obligatorio y la categoría opcional (nula = todas las categorías del club). Pasar a "club opcional" es un `drop not null` más un CHECK.
- Varios profesores por horario. Si ADETAO dice que es uno solo, basta un índice único en `horario_profesores.horario_id`.
- Solo perfiles con rol `profesor` dan clases; el administrador no se asigna. Cambiarlo es una línea del trigger.
- El cupo es opcional e informativo; no hay inscripción por horario. Si se pide, se agrega `horario_arqueros`.
- El usuario ve los horarios activos de su club y su categoría; el profesor, solo los suyos. Ampliarlo es cambiar `puede_ver_horario()`.
- Las sesiones se crean bajo demanda con `asegurar_sesion`. La alternativa es generarlas por semana.
- Las cancelaciones (feriados, lluvia) las hace el administrador con un motivo. No hay profesor sustituto por sesión.
- No hay horarios que crucen la medianoche (`hora_fin > hora_inicio`).
- `vigente_desde` es obligatoria y `vigente_hasta` opcional, para cambiar un horario a mitad de año sin perder el historial.
- No se validan choques de lugar entre horarios; solo los del profesor.
