import { useEffect, useState } from 'react'

import Modal from '../inventario/Modal'
import { nombreDia, rangoHoras } from './constantes'
import { asignarProfesores, listarProfesores } from './horariosService'

function AsignarProfesores({ horario, onGuardado, onCerrar }) {
  const actuales = horario.profesores.map((p) => p.id)

  const [profesores, setProfesores] = useState([])
  const [elegidos, setElegidos] = useState(actuales)
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    let vigente = true

    listarProfesores()
      .then((data) => {
        if (vigente) setProfesores(data)
      })
      .catch((err) => {
        if (vigente) setError(err.message)
      })
      .finally(() => {
        if (vigente) setCargando(false)
      })

    return () => {
      vigente = false
    }
  }, [])

  // Asignados que ya no son profesores activos: se muestran para poder quitarlos.
  const fueraDeLista = horario.profesores.filter(
    (asignado) => !profesores.some((p) => p.id === asignado.id)
  )

  const alternar = (id) => {
    setElegidos((lista) => (lista.includes(id) ? lista.filter((x) => x !== id) : [...lista, id]))
  }

  const cerrar = () => {
    if (!guardando) onCerrar()
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setGuardando(true)

    try {
      await asignarProfesores(horario.id, actuales, elegidos)
      onGuardado('Profesores actualizados.')
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }

  const opcion = (persona, nota) => (
    <label key={persona.id} className={elegidos.includes(persona.id) ? 'elegida' : ''}>
      <input
        type="checkbox"
        checked={elegidos.includes(persona.id)}
        onChange={() => alternar(persona.id)}
      />
      <span>
        <strong>{persona.nombre}</strong>
        {nota && <small>{nota}</small>}
      </span>
    </label>
  )

  return (
    <Modal titulo="Profesores del horario" onCerrar={cerrar}>
      <form className="inv-form" onSubmit={guardar}>
        <p>
          {nombreDia(horario.dia_semana)} {rangoHoras(horario)} · {horario.club_nombre}
          {horario.categoria_nombre ? ` · ${horario.categoria_nombre}` : ''}
        </p>

        {cargando ? (
          <div className="inv-estado">Cargando profesores...</div>
        ) : (
          <div className="hor-profesores">
            {profesores.length === 0 && fueraDeLista.length === 0 && (
              <div className="inv-alerta advertencia">
                No hay usuarios activos con rol profesor.
              </div>
            )}
            {profesores.map((p) => opcion(p, p.correo))}
            {fueraDeLista.map((p) => opcion(p, 'Ya no es un profesor activo'))}
          </div>
        )}

        <small>Un profesor no puede tener dos horarios que se crucen el mismo día.</small>

        {error && <div className="inv-alerta error">{error}</div>}

        <div className="inv-form-acciones">
          <button type="button" className="inv-btn" onClick={cerrar} disabled={guardando}>
            Cancelar
          </button>
          <button type="submit" className="inv-btn inv-btn-primario" disabled={guardando || cargando}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default AsignarProfesores
