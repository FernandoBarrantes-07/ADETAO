# Diagrama entidad-relación — esquema `public`

Generado a partir de `supabase/migrations` (de `20261009141945_remote_schema.sql` a
`20261117120200_horarios_rls.sql`) y contrastado con el esquema local
(`npx supabase db dump --local --schema public`): 13 tablas, 1 vista, 6 enums y 20 llaves foráneas.

`auth.users` no pertenece a `public`; aparece solo porque `perfiles.id` la referencia.

## Diagrama

```mermaid
erDiagram
    auth_users {
        uuid id PK "auth.users (Supabase)"
    }

    perfiles {
        uuid id PK, FK "auth.users.id"
        varchar(150) nombre
        varchar(255) correo UK
        timestamptz created_at
        timestamptz updated_at
        record_status estado
        user_role rol
        bigint arquero_id FK, UK
    }

    clubes {
        bigint id PK
        varchar(150) nombre UK "único también sin mayúsculas"
        varchar(250) ubicacion
        text descripcion
        timestamptz created_at
        timestamptz updated_at
        record_status estado
    }

    categorias {
        bigint id PK
        varchar(100) nombre UK
        text descripcion
        timestamptz created_at
        timestamptz updated_at
        record_status estado
    }

    tipos_arco {
        bigint id PK
        varchar(100) nombre UK
        text descripcion
        timestamptz created_at
        timestamptz updated_at
        record_status estado
    }

    arqueros {
        bigint id PK
        varchar(150) nombre
        varchar(30) identificacion UK
        date fecha_nacimiento
        varchar(30) telefono
        varchar(255) correo
        varchar(20) mano_dominante
        bigint tipo_arco_id FK
        varchar(100) categoria "texto libre, sin FK"
        varchar(100) afiliacion "texto libre, sin FK"
        bigint club_id FK
        text observaciones
        timestamptz created_at
        timestamptz updated_at
        payment_status estado_pago
        record_status estado
    }

    pagos {
        bigint id PK
        bigint arquero_id FK
        varchar(150) concepto
        numeric monto "numeric(12,2)"
        date fecha_pago
        varchar(50) periodo
        varchar(50) metodo_pago
        varchar(100) referencia
        text observaciones
        uuid registrado_por FK
        timestamptz created_at
    }

    inventario {
        bigint id PK
        varchar(150) nombre
        varchar(50) codigo UK
        varchar(100) tipo
        text descripcion
        integer cantidad
        integer cantidad_disponible
        varchar(150) ubicacion
        timestamptz created_at
        timestamptz updated_at
        inventory_status estado
        bigint tipo_arco_id FK "obligatorio si tipo = arco"
    }

    piezas {
        bigint id PK
        varchar(150) nombre
        varchar(100) tipo
        text descripcion
        integer cantidad
        integer cantidad_disponible
        timestamptz created_at
        timestamptz updated_at
        inventory_status estado
        varchar(50) codigo UK
        varchar(150) ubicacion
    }

    asignaciones {
        bigint id PK
        bigint arquero_id FK
        bigint inventario_id FK
        integer cantidad
        timestamptz fecha_asignacion
        timestamptz fecha_devolucion
        estado_asignacion estado
        text observaciones
        uuid registrado_por FK
        timestamptz created_at
        timestamptz updated_at
    }

    asignaciones_piezas {
        bigint id PK
        bigint arquero_id FK
        bigint pieza_id FK
        integer cantidad
        timestamptz fecha_asignacion
        timestamptz fecha_devolucion
        estado_asignacion estado
        text observaciones
        uuid registrado_por FK
        timestamptz created_at
        timestamptz updated_at
    }

    horarios {
        bigint id PK
        bigint club_id FK
        bigint categoria_id FK "nulo = todas las categorías"
        smallint dia_semana "ISO 8601: 1 lunes ... 7 domingo"
        time hora_inicio
        time hora_fin
        varchar(150) lugar
        integer cupo
        date vigente_desde
        date vigente_hasta
        text observaciones
        record_status estado
        timestamptz created_at
        timestamptz updated_at
    }

    horario_profesores {
        bigint horario_id PK, FK
        uuid perfil_id PK, FK
        uuid registrado_por FK
        timestamptz created_at
    }

    sesiones_entrenamiento {
        bigint id PK
        bigint horario_id FK, UK "único con fecha"
        date fecha UK "único con horario_id"
        time hora_inicio
        time hora_fin
        estado_sesion estado
        text motivo_cancelacion
        uuid registrado_por FK
        timestamptz created_at
        timestamptz updated_at
    }

    auth_users ||--o| perfiles : "id"
    arqueros |o--o| perfiles : "arquero_id"

    clubes |o--o{ arqueros : "club_id"
    tipos_arco |o--o{ arqueros : "tipo_arco_id"

    arqueros ||--o{ pagos : "arquero_id"
    perfiles |o--o{ pagos : "registrado_por"

    tipos_arco |o--o{ inventario : "tipo_arco_id"
    arqueros ||--o{ asignaciones : "arquero_id"
    inventario ||--o{ asignaciones : "inventario_id"
    perfiles |o--o{ asignaciones : "registrado_por"
    arqueros ||--o{ asignaciones_piezas : "arquero_id"
    piezas ||--o{ asignaciones_piezas : "pieza_id"
    perfiles |o--o{ asignaciones_piezas : "registrado_por"

    clubes ||--o{ horarios : "club_id"
    categorias |o--o{ horarios : "categoria_id"
    horarios ||--o{ horario_profesores : "horario_id"
    perfiles ||--o{ horario_profesores : "perfil_id"
    perfiles |o--o{ horario_profesores : "registrado_por"
    horarios ||--o{ sesiones_entrenamiento : "horario_id"
    perfiles |o--o{ sesiones_entrenamiento : "registrado_por"
```

## Relaciones

| Llave foránea | Desde | Hacia | Cardinalidad | ON DELETE |
|---|---|---|---|---|
| `perfiles_id_fkey` | `perfiles.id` | `auth.users.id` | 1 usuario : 0..1 perfil | CASCADE |
| `perfiles_arquero_id_fkey` | `perfiles.arquero_id` | `arqueros.id` | 0..1 arquero : 0..1 perfil (único) | SET NULL |
| `arqueros_club_id_fkey` | `arqueros.club_id` | `clubes.id` | 0..1 club : N arqueros | SET NULL |
| `arqueros_tipo_arco_id_fkey` | `arqueros.tipo_arco_id` | `tipos_arco.id` | 0..1 tipo : N arqueros | SET NULL |
| `pagos_arquero_id_fkey` | `pagos.arquero_id` | `arqueros.id` | 1 arquero : N pagos | CASCADE |
| `pagos_registrado_por_fkey` | `pagos.registrado_por` | `perfiles.id` | 0..1 perfil : N pagos | SET NULL |
| `inventario_tipo_arco_id_fkey` | `inventario.tipo_arco_id` | `tipos_arco.id` | 0..1 tipo : N artículos | RESTRICT |
| `asignaciones_arquero_id_fkey` | `asignaciones.arquero_id` | `arqueros.id` | 1 arquero : N asignaciones | RESTRICT |
| `asignaciones_inventario_id_fkey` | `asignaciones.inventario_id` | `inventario.id` | 1 artículo : N asignaciones | RESTRICT |
| `asignaciones_registrado_por_fkey` | `asignaciones.registrado_por` | `perfiles.id` | 0..1 perfil : N asignaciones | SET NULL |
| `asignaciones_piezas_arquero_id_fkey` | `asignaciones_piezas.arquero_id` | `arqueros.id` | 1 arquero : N asignaciones | RESTRICT |
| `asignaciones_piezas_pieza_id_fkey` | `asignaciones_piezas.pieza_id` | `piezas.id` | 1 pieza : N asignaciones | RESTRICT |
| `asignaciones_piezas_registrado_por_fkey` | `asignaciones_piezas.registrado_por` | `perfiles.id` | 0..1 perfil : N asignaciones | SET NULL |
| `horarios_club_id_fkey` | `horarios.club_id` | `clubes.id` | 1 club : N horarios | RESTRICT |
| `horarios_categoria_id_fkey` | `horarios.categoria_id` | `categorias.id` | 0..1 categoría : N horarios | RESTRICT |
| `horario_profesores_horario_id_fkey` | `horario_profesores.horario_id` | `horarios.id` | 1 horario : N profesores | CASCADE |
| `horario_profesores_perfil_id_fkey` | `horario_profesores.perfil_id` | `perfiles.id` | 1 perfil : N horarios | RESTRICT |
| `horario_profesores_registrado_por_fkey` | `horario_profesores.registrado_por` | `perfiles.id` | 0..1 perfil : N registros | SET NULL |
| `sesiones_entrenamiento_horario_id_fkey` | `sesiones_entrenamiento.horario_id` | `horarios.id` | 1 horario : N sesiones (una por fecha) | RESTRICT |
| `sesiones_entrenamiento_registrado_por_fkey` | `sesiones_entrenamiento.registrado_por` | `perfiles.id` | 0..1 perfil : N sesiones | SET NULL |

Todas las llaves hacia `public` usan `ON UPDATE CASCADE`. `horario_profesores` es la tabla intermedia
de la relación N:M entre `horarios` y `perfiles` (profesores).

Relaciones que no son llaves foráneas:

- `arqueros.categoria` y `arqueros.afiliacion` son texto libre. `puede_ver_horario()` compara
  `arqueros.categoria` con `categorias.nombre` sin mayúsculas ni espacios.
- La asistencia (pendiente) se conectará con `asistencias.sesion_id → sesiones_entrenamiento.id`
  (`ON DELETE RESTRICT`).

## Enums

| Enum | Valores | Usado en |
|---|---|---|
| `record_status` | `activo`, `inactivo` | `arqueros.estado`, `categorias.estado`, `clubes.estado`, `perfiles.estado`, `tipos_arco.estado`, `horarios.estado` |
| `user_role` | `administrador`, `usuario`, `profesor` | `perfiles.rol` |
| `payment_status` | `al_dia`, `pendiente`, `vencido` | `arqueros.estado_pago` |
| `inventory_status` | `disponible`, `prestado`, `mantenimiento`, `dañado`, `no_disponible`, `perdido` | `inventario.estado`, `piezas.estado` |
| `estado_asignacion` | `activo`, `devuelto`, `perdido`, `dañado` | `asignaciones.estado`, `asignaciones_piezas.estado` |
| `estado_sesion` | `programada`, `realizada`, `cancelada` | `sesiones_entrenamiento.estado` |

## Vistas

| Vista | Propósito | Módulo | Responsable |
|---|---|---|---|
| `v_historial_asignaciones` | Historial unificado de asignaciones de inventario y piezas, con nombres de artículo, arquero y quien registró (`security_invoker`, respeta el RLS) | Inventario y trazabilidad | Brandon |

## Tablas, propósito y responsable

| Tabla | Propósito | Módulo | Responsable |
|---|---|---|---|
| `perfiles` | Perfil de cada usuario de `auth.users`: nombre, rol, estado y arquero vinculado | Usuarios y autenticación | Fernando (`arquero_id` compartido) |
| `clubes` | Clubes de la asociación | Clubes | Fernando (tabla base); Brandon (módulo: permisos, nombre único y pantallas) |
| `categorias` | Catálogo de categorías de arqueros | Arqueros | Fernando |
| `arqueros` | Registro de arqueros: datos personales, club, tipo de arco, categoría, afiliación y estado de pago | Arqueros | Fernando (CRUD); Brandon (permisos por rol) |
| `pagos` | Pagos registrados por arquero | Pagos | Por definir |
| `tipos_arco` | Catálogo de tipos de arco; se desactiva en lugar de borrarse | Inventario y trazabilidad | Brandon |
| `inventario` | Artículos (arcos y equipo) con stock total y disponible | Inventario y trazabilidad | Brandon |
| `piezas` | Piezas y repuestos con stock total y disponible | Inventario y trazabilidad | Brandon |
| `asignaciones` | Préstamos de artículos de inventario a arqueros y su devolución | Inventario y trazabilidad | Brandon |
| `asignaciones_piezas` | Préstamos de piezas a arqueros y su devolución | Inventario y trazabilidad | Brandon |
| `horarios` | Horarios semanales de entrenamiento por club y categoría, con vigencia | Horarios | Brandon |
| `horario_profesores` | Profesores asignados a cada horario (N:M) | Horarios | Brandon |
| `sesiones_entrenamiento` | Cada fecha concreta de un horario, con su estado y motivo de cancelación | Horarios (la asistencia que se conecta es de Fernando) | Brandon |
