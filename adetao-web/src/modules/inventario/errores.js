const MENSAJES_UNIQUE = {
  tipos_arco_nombre_unique: 'Ya existe un tipo de arco con ese nombre.',
  inventario_codigo_unique: 'Ya existe un artículo con ese código.',
  piezas_codigo_unique: 'Ya existe una pieza con ese código.',
  clubes_nombre_unique: 'Ya existe un club con ese nombre.',
  clubes_nombre_lower_unique: 'Ya existe un club con ese nombre.',
  horario_profesores_pkey: 'Ese profesor ya está asignado a este horario.',
  sesiones_entrenamiento_horario_fecha_unique: 'Ya existe una sesión de ese horario en esa fecha.',
}

const MENSAJES_CHECK = {
  inventario_arco_tipo_arco_check: 'Los arcos deben tener un tipo de arco.',
  inventario_cantidad_check: 'La cantidad no puede ser negativa.',
  piezas_cantidad_check: 'La cantidad no puede ser negativa.',
  asignaciones_cantidad_check: 'La cantidad prestada debe ser mayor que 0.',
  asignaciones_piezas_cantidad_check: 'La cantidad prestada debe ser mayor que 0.',
  asignaciones_fechas_check: 'La fecha de devolución no puede ser anterior a la fecha del préstamo.',
  asignaciones_piezas_fechas_check: 'La fecha de devolución no puede ser anterior a la fecha del préstamo.',
  asignaciones_devuelto_fecha_check: 'Una devolución debe tener fecha.',
  asignaciones_piezas_devuelto_fecha_check: 'Una devolución debe tener fecha.',
  horarios_horas_check: 'La hora de fin debe ser posterior a la de inicio.',
  horarios_dia_check: 'El día de la semana no es válido.',
  horarios_cupo_check: 'El cupo debe ser mayor que 0.',
  horarios_vigencia_check: 'El fin de la vigencia no puede ser anterior a su inicio.',
  sesiones_entrenamiento_horas_check: 'La hora de fin debe ser posterior a la de inicio.',
  sesiones_entrenamiento_cancelada_check: 'Indique el motivo de la cancelación.',
}

export const MENSAJE_SIN_PERMISO = 'No tiene permisos para realizar esta acción.'

export function traducirError(error) {
  if (!error) return null

  const mensaje = error.message || ''

  if (error.code === '23505') {
    const constraint = Object.keys(MENSAJES_UNIQUE).find((c) => mensaje.includes(`"${c}"`))
    return constraint ? MENSAJES_UNIQUE[constraint] : 'Ya existe un registro con esos datos.'
  }

  if (error.code === '23514') {
    const constraint = Object.keys(MENSAJES_CHECK).find((c) => mensaje.includes(`"${c}"`))
    return constraint ? MENSAJES_CHECK[constraint] : 'Los datos no cumplen las reglas del sistema.'
  }

  if (error.code === '23503') {
    return 'El registro está relacionado con otros datos y no se puede modificar así.'
  }

  if (error.code === '42501') {
    return MENSAJE_SIN_PERMISO
  }

  if (error.code === 'P0001') {
    return mensaje
  }

  if (mensaje.includes('Failed to fetch')) {
    return 'No se pudo conectar con el servidor. Revise su conexión.'
  }

  return 'Ocurrió un error inesperado. Intente de nuevo.'
}
