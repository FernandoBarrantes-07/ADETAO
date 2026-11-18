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

---

## 1. Base de datos

- [ ] Tabla `horarios` con CHECK de horas, día, cupo y vigencia.
- [ ] Tabla `horario_profesores` (varios profesores por horario).
- [ ] Tabla `sesiones_entrenamiento` con `unique (horario_id, fecha)` y enum `estado_sesion`.
- [ ] `updated_at` automático y `registrado_por default auth.uid()`.

## 2. Reglas

- [ ] Solo perfiles activos con rol `profesor` se asignan a un horario.
- [ ] Un profesor no tiene dos horarios activos que se crucen (mismo día, horas y vigencia).
- [ ] Una sesión cae en el día del horario, dentro de su vigencia y con el horario activo.

## 3. Permisos (RLS) y funciones

- [ ] El administrador crea y edita horarios; nadie los borra (se desactivan).
- [ ] El profesor ve solo sus horarios y no escribe.
- [ ] El usuario ve los horarios activos de su club y su categoría.
- [ ] `anon` sin privilegios.
- [ ] RPC `listar_profesores`, `listar_horarios_visibles`, `asegurar_sesion`, `cancelar_sesion`.

## 4. Pantallas

- [ ] Listado semanal del administrador con filtros.
- [ ] Formulario de horario.
- [ ] Asignación de profesores.
- [ ] "Mis horarios" para profesor y usuario.
- [ ] Funciona a 390 px.

## 5. Pruebas

- [ ] pgTAP `supabase/tests/database/horarios.test.sql`.
- [ ] Las 158 pruebas anteriores siguen pasando.
- [ ] Prueba de humo con los tres usuarios del seed.

## 6. Integración (pendiente de acordar con Fernando)

- [ ] Seed de horarios (`seed.sql`, sin tocar tablas de Fernando).
- [ ] Seed de categorías y club/categoría de María (commit aparte, revertible).
- [ ] Menú en `Sidebar.jsx` y ramas en `Dashboard.jsx` (commit aparte, revertible).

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
