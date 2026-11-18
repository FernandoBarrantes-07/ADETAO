import { supabase } from '../../lib/supabase'
import { MENSAJE_SIN_PERMISO, traducirError } from '../inventario/errores'

function verificar({ data, error }) {
  if (error) {
    throw new Error(traducirError(error))
  }
  return data
}

function verificarFila(resultado) {
  const data = verificar(resultado)
  if (!data || data.length === 0) {
    throw new Error(MENSAJE_SIN_PERMISO)
  }
  return data[0]
}

export async function listarHorarios({ incluirInactivos = false } = {}) {
  return verificar(
    await supabase.rpc('listar_horarios_visibles', {
      p_incluir_inactivos: incluirInactivos,
    })
  )
}

export async function listarClubes() {
  return verificar(
    await supabase
      .from('clubes')
      .select('id, nombre, ubicacion, estado')
      .order('nombre')
  )
}

export async function listarCategorias() {
  return verificar(
    await supabase
      .from('categorias')
      .select('id, nombre, estado')
      .order('nombre')
  )
}

export async function guardarHorario(form) {
  const datos = {
    club_id: Number(form.club_id),
    categoria_id: form.categoria_id ? Number(form.categoria_id) : null,
    dia_semana: Number(form.dia_semana),
    hora_inicio: form.hora_inicio,
    hora_fin: form.hora_fin,
    lugar: form.lugar?.trim() || null,
    cupo: form.cupo === '' || form.cupo === null ? null : Number(form.cupo),
    vigente_desde: form.vigente_desde,
    vigente_hasta: form.vigente_hasta || null,
    observaciones: form.observaciones?.trim() || null,
  }

  const consulta = form.id
    ? supabase.from('horarios').update(datos).eq('id', form.id)
    : supabase.from('horarios').insert(datos)

  return verificarFila(await consulta.select())
}

export async function cambiarEstadoHorario(id, estado) {
  return verificarFila(
    await supabase
      .from('horarios')
      .update({ estado })
      .eq('id', id)
      .select()
  )
}

export async function listarProfesores() {
  return verificar(await supabase.rpc('listar_profesores'))
}

// Primero agrega y después quita: si un alta choca con otro horario, no se
// pierde ninguna asignación anterior.
export async function asignarProfesores(horarioId, actuales, elegidos) {
  const agregar = elegidos.filter((id) => !actuales.includes(id))
  const quitar = actuales.filter((id) => !elegidos.includes(id))

  if (agregar.length > 0) {
    verificar(
      await supabase
        .from('horario_profesores')
        .insert(agregar.map((perfilId) => ({ horario_id: horarioId, perfil_id: perfilId })))
    )
  }

  if (quitar.length > 0) {
    verificar(
      await supabase
        .from('horario_profesores')
        .delete()
        .eq('horario_id', horarioId)
        .in('perfil_id', quitar)
    )
  }
}

// Solo lectura del arquero propio (RLS de arqueros: staff o propio).
export async function obtenerMiArquero(arqueroId) {
  const data = verificar(
    await supabase
      .from('arqueros')
      .select('id, nombre, club_id, categoria, estado, clubes(nombre)')
      .eq('id', arqueroId)
  )
  return data[0] || null
}

export async function listarSesiones(horarioIds, desde, hasta) {
  if (horarioIds.length === 0) return []

  return verificar(
    await supabase
      .from('sesiones_entrenamiento')
      .select('id, horario_id, fecha, hora_inicio, hora_fin, estado, motivo_cancelacion')
      .in('horario_id', horarioIds)
      .gte('fecha', desde)
      .lte('fecha', hasta)
  )
}
