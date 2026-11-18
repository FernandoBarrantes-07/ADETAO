import { useEffect, useState } from 'react'

import SemanaHorarios from './SemanaHorarios'
import {
  fechaLocal,
  formatearFecha,
  nombreDia,
  proximaFecha,
  rangoHoras,
  vigenteEn,
} from './constantes'
import { listarHorarios, listarSesiones, obtenerMiArquero } from './horariosService'

import '../inventario/Inventario.css'
import './Horarios.css'

const SEMANAS_ADELANTE = 8

function diaSiguiente(texto) {
  const [anio, mes, dia] = texto.split('-').map(Number)
  return new Date(anio, mes - 1, dia + 1)
}

// Próxima fecha que no esté cancelada, con las cancelaciones que se saltaron.
function siguienteEntrenamiento(horario, sesiones, hoy) {
  const canceladas = []
  let desde = hoy

  for (let i = 0; i < SEMANAS_ADELANTE; i += 1) {
    const fecha = proximaFecha(horario, desde)
    if (!fecha) break

    const sesion = sesiones.find((s) => s.horario_id === horario.id && s.fecha === fecha)
    if (sesion?.estado !== 'cancelada') return { fecha, canceladas }

    canceladas.push(sesion)
    desde = diaSiguiente(fecha)
  }

  return { fecha: null, canceladas }
}

function MisHorarios({ profile }) {
  const esProfesor = profile?.rol === 'profesor'
  const sinArquero = profile?.rol === 'usuario' && !profile?.arquero_id

  const [hoy] = useState(() => new Date())
  const [horarios, setHorarios] = useState([])
  const [sesiones, setSesiones] = useState([])
  const [arquero, setArquero] = useState(null)
  const [cargando, setCargando] = useState(!sinArquero)
  const [error, setError] = useState('')

  useEffect(() => {
    if (sinArquero) return undefined

    let vigente = true

    async function cargar() {
      const hoyTexto = fechaLocal(hoy)
      const [horariosData, arqueroData] = await Promise.all([
        listarHorarios(),
        esProfesor ? null : obtenerMiArquero(profile.arquero_id),
      ])

      const vigentes = horariosData.filter(
        (h) => !h.vigente_hasta || h.vigente_hasta >= hoyTexto
      )
      const hasta = fechaLocal(
        new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + SEMANAS_ADELANTE * 7)
      )
      const sesionesData = await listarSesiones(vigentes.map((h) => h.id), hoyTexto, hasta)

      if (!vigente) return
      setHorarios(vigentes)
      setArquero(arqueroData)
      setSesiones(sesionesData)
      setError('')
    }

    cargar()
      .catch((err) => {
        if (vigente) setError(err.message)
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })

    return () => {
      vigente = false
    }
  }, [esProfesor, sinArquero, profile?.arquero_id, hoy])

  const proximos = horarios
    .map((h) => ({ horario: h, ...siguienteEntrenamiento(h, sesiones, hoy) }))
    .filter((p) => p.fecha)
    .sort((a, b) => (
      a.fecha.localeCompare(b.fecha) || a.horario.hora_inicio.localeCompare(b.horario.hora_inicio)
    ))
  const proximo = proximos[0]
  const hoyTexto = fechaLocal(hoy)

  const detalle = (horario) => {
    const siguiente = proximos.find((p) => p.horario.id === horario.id)
    const canceladas = siguienteEntrenamiento(horario, sesiones, hoy).canceladas

    return (
      <>
        {canceladas.map((s) => (
          <div key={s.id} className="hor-sesion cancelada">
            {formatearFecha(s.fecha)} cancelado{s.motivo_cancelacion ? `: ${s.motivo_cancelacion}` : ''}
          </div>
        ))}
        {siguiente && (
          <div className="hor-sesion">
            Próximo: {siguiente.fecha === hoyTexto ? 'hoy' : formatearFecha(siguiente.fecha)}
          </div>
        )}
      </>
    )
  }

  let aviso = null
  if (sinArquero) {
    aviso = 'Su usuario no está vinculado a un arquero. Pida al administrador que lo vincule para ver sus horarios.'
  } else if (!esProfesor && arquero && !arquero.club_id) {
    aviso = 'Su registro de arquero no tiene club asignado. Pida al administrador que le asigne uno para ver sus horarios.'
  } else if (!esProfesor && arquero && arquero.estado !== 'activo') {
    aviso = 'Su registro de arquero está inactivo.'
  }

  return (
    <div className="inventario">
      <div className="welcome-section">
        <h2>Mis horarios</h2>
        <p>
          {esProfesor
            ? 'Los horarios que tiene asignados como profesor.'
            : `Horarios de entrenamiento${arquero?.clubes?.nombre ? ` de ${arquero.clubes.nombre}` : ' de su club'}${arquero?.categoria ? ` para la categoría ${arquero.categoria}` : ''}.`}
        </p>
      </div>

      <div className="dashboard-card">
        {cargando ? (
          <div className="inv-estado">Cargando horarios...</div>
        ) : error ? (
          <div className="inv-alerta error">{error}</div>
        ) : aviso ? (
          <div className="inv-alerta advertencia">{aviso}</div>
        ) : horarios.length === 0 ? (
          <div className="empty-state">
            <span>◷</span>
            <p>
              {esProfesor
                ? 'Todavía no tiene horarios asignados.'
                : 'Su club todavía no tiene horarios para su categoría.'}
            </p>
          </div>
        ) : (
          <>
            {proximo && (
              <div className="inv-alerta exito">
                Próximo entrenamiento:{' '}
                <strong>
                  {proximo.fecha === hoyTexto
                    ? 'hoy'
                    : `${nombreDia(proximo.horario.dia_semana).toLowerCase()} ${formatearFecha(proximo.fecha)}`}
                </strong>{' '}
                de {rangoHoras(proximo.horario)} en {proximo.horario.lugar || proximo.horario.club_nombre}.
              </div>
            )}

            {horarios.some((h) => !vigenteEn(h, hoyTexto)) && (
              <p className="inv-resumen-linea">Algunos horarios empiezan a regir más adelante.</p>
            )}

            <SemanaHorarios horarios={horarios} renderDetalle={detalle} />
          </>
        )}
      </div>
    </div>
  )
}

export default MisHorarios
