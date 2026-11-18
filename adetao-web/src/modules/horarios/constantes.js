// dia_semana sigue ISO 8601: 1 = lunes ... 7 = domingo.
export const DIAS = [
  { valor: 1, nombre: 'Lunes', corto: 'Lun' },
  { valor: 2, nombre: 'Martes', corto: 'Mar' },
  { valor: 3, nombre: 'Miércoles', corto: 'Mié' },
  { valor: 4, nombre: 'Jueves', corto: 'Jue' },
  { valor: 5, nombre: 'Viernes', corto: 'Vie' },
  { valor: 6, nombre: 'Sábado', corto: 'Sáb' },
  { valor: 7, nombre: 'Domingo', corto: 'Dom' },
]

export function nombreDia(valor) {
  return DIAS.find((dia) => dia.valor === Number(valor))?.nombre || ''
}

export function formatearHora(hora) {
  return hora ? hora.slice(0, 5) : ''
}

export function rangoHoras(horario) {
  return `${formatearHora(horario.hora_inicio)} - ${formatearHora(horario.hora_fin)}`
}

export function diaIsoDeHoy() {
  const dia = new Date().getDay()
  return dia === 0 ? 7 : dia
}

// Fecha local en formato YYYY-MM-DD (toISOString usa UTC y cambia el día de noche).
export function fechaLocal(fecha) {
  const anio = fecha.getFullYear()
  const mes = String(fecha.getMonth() + 1).padStart(2, '0')
  const dia = String(fecha.getDate()).padStart(2, '0')
  return `${anio}-${mes}-${dia}`
}

export function vigenteEn(horario, fecha) {
  return horario.vigente_desde <= fecha
    && (!horario.vigente_hasta || horario.vigente_hasta >= fecha)
}

// Próxima fecha (desde hoy, inclusive) en que cae el horario dentro de su vigencia.
export function proximaFecha(horario, hoy = new Date()) {
  for (let i = 0; i < 7 * 8; i += 1) {
    const fecha = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + i)
    const diaIso = fecha.getDay() === 0 ? 7 : fecha.getDay()
    if (diaIso !== horario.dia_semana) continue

    const texto = fechaLocal(fecha)
    if (horario.vigente_hasta && texto > horario.vigente_hasta) return null
    if (texto >= horario.vigente_desde) return texto
  }
  return null
}

export function formatearFecha(texto) {
  if (!texto) return ''
  const [anio, mes, dia] = texto.split('-')
  return `${dia}/${mes}/${anio}`
}

export function nombresProfesores(horario) {
  return (horario.profesores || []).map((p) => p.nombre).join(', ')
}
