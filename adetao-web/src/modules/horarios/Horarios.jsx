import { useEffect, useState } from 'react'

import Modal from '../inventario/Modal'
import AsignarProfesores from './AsignarProfesores'
import HorarioForm from './HorarioForm'
import SemanaHorarios from './SemanaHorarios'
import { nombreDia, rangoHoras } from './constantes'
import {
  cambiarEstadoHorario,
  listarCategorias,
  listarClubes,
  listarHorarios,
} from './horariosService'

import '../inventario/Inventario.css'
import './Horarios.css'

function profesoresDe(horarios) {
  const porId = new Map()
  horarios.forEach((h) => (h.profesores || []).forEach((p) => porId.set(p.id, p.nombre)))
  return [...porId].map(([id, nombre]) => ({ id, nombre })).sort((a, b) => a.nombre.localeCompare(b.nombre))
}

function Horarios({ profile }) {
  const esAdmin = profile?.rol === 'administrador'

  const [horarios, setHorarios] = useState([])
  const [clubes, setClubes] = useState([])
  const [categorias, setCategorias] = useState([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mostrarInactivos, setMostrarInactivos] = useState(false)
  const [filtroClub, setFiltroClub] = useState('')
  const [filtroCategoria, setFiltroCategoria] = useState('')
  const [filtroProfesor, setFiltroProfesor] = useState('')
  const [editando, setEditando] = useState(null)
  const [asignando, setAsignando] = useState(null)
  const [confirmacion, setConfirmacion] = useState(null)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState(null)
  const [version, setVersion] = useState(0)

  useEffect(() => {
    let vigente = true

    Promise.all([
      listarHorarios({ incluirInactivos: true }),
      listarClubes(),
      listarCategorias(),
    ])
      .then(([horariosData, clubesData, categoriasData]) => {
        if (!vigente) return
        setHorarios(horariosData)
        setClubes(clubesData)
        setCategorias(categoriasData)
        setError('')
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
  }, [version])

  const recargar = () => {
    setCargando(true)
    setVersion((v) => v + 1)
  }

  if (!esAdmin) {
    return (
      <div className="inventario">
        <div className="inv-alerta advertencia">Solo el administrador gestiona los horarios.</div>
      </div>
    )
  }

  const profesores = profesoresDe(horarios)

  const visibles = horarios.filter((h) => {
    if (!mostrarInactivos && h.estado !== 'activo') return false
    if (filtroClub && String(h.club_id) !== filtroClub) return false
    if (filtroCategoria === 'todas' && h.categoria_id) return false
    if (filtroCategoria && filtroCategoria !== 'todas' && String(h.categoria_id) !== filtroCategoria) return false
    if (filtroProfesor === 'sin' && h.profesores.length > 0) return false
    if (filtroProfesor && filtroProfesor !== 'sin' && !h.profesores.some((p) => p.id === filtroProfesor)) return false
    return true
  })

  const alGuardar = (texto) => {
    setEditando(null)
    setAsignando(null)
    setMensaje({ tipo: 'exito', texto })
    recargar()
  }

  const cambiarEstado = async (horario, estado) => {
    setGuardando(true)
    setMensaje(null)

    try {
      await cambiarEstadoHorario(horario.id, estado)
      setConfirmacion(null)
      setMensaje({
        tipo: 'exito',
        texto: estado === 'activo' ? 'Horario reactivado.' : 'Horario desactivado.',
      })
      recargar()
    } catch (err) {
      setConfirmacion(null)
      setMensaje({ tipo: 'error', texto: err.message })
    } finally {
      setGuardando(false)
    }
  }

  const acciones = (horario) => (
    <>
      <button type="button" className="inv-btn" onClick={() => setEditando(horario)}>
        Editar
      </button>
      <button type="button" className="inv-btn" onClick={() => setAsignando(horario)}>
        Profesores
      </button>
      {horario.estado === 'activo' ? (
        <button
          type="button"
          className="inv-btn inv-btn-peligro"
          onClick={() => setConfirmacion(horario)}
        >
          Desactivar
        </button>
      ) : (
        <button
          type="button"
          className="inv-btn"
          disabled={guardando}
          onClick={() => cambiarEstado(horario, 'activo')}
        >
          Reactivar
        </button>
      )}
    </>
  )

  return (
    <div className="inventario">
      <div className="welcome-section">
        <h2>Horarios</h2>
        <p>Horarios semanales de entrenamiento por club y los profesores que los dan.</p>
      </div>

      <div className="dashboard-card">
        <div className="inv-toolbar">
          <div className="inv-filtros">
            <select aria-label="Filtrar por club" value={filtroClub} onChange={(e) => setFiltroClub(e.target.value)}>
              <option value="">Todos los clubes</option>
              {clubes.map((club) => (
                <option key={club.id} value={club.id}>{club.nombre}</option>
              ))}
            </select>

            <select
              aria-label="Filtrar por categoría"
              value={filtroCategoria}
              onChange={(e) => setFiltroCategoria(e.target.value)}
            >
              <option value="">Cualquier categoría</option>
              <option value="todas">Solo "Todas las categorías"</option>
              {categorias.map((cat) => (
                <option key={cat.id} value={cat.id}>{cat.nombre}</option>
              ))}
            </select>

            <select
              aria-label="Filtrar por profesor"
              value={filtroProfesor}
              onChange={(e) => setFiltroProfesor(e.target.value)}
            >
              <option value="">Todos los profesores</option>
              <option value="sin">Sin profesor asignado</option>
              {profesores.map((p) => (
                <option key={p.id} value={p.id}>{p.nombre}</option>
              ))}
            </select>
          </div>

          <div className="inv-toolbar-acciones">
            <label className="inv-check">
              <input
                type="checkbox"
                checked={mostrarInactivos}
                onChange={(e) => setMostrarInactivos(e.target.checked)}
              />
              Mostrar inactivos
            </label>

            <button className="inv-btn inv-btn-primario" onClick={() => setEditando({})}>
              + Nuevo horario
            </button>
          </div>
        </div>

        {mensaje && <div className={`inv-alerta ${mensaje.tipo}`}>{mensaje.texto}</div>}

        {cargando && horarios.length === 0 ? (
          <div className="inv-estado">Cargando horarios...</div>
        ) : error ? (
          <div className="inv-alerta error">{error}</div>
        ) : horarios.length === 0 ? (
          <div className="empty-state">
            <span>◷</span>
            <p>Todavía no hay horarios registrados.</p>
          </div>
        ) : (
          <>
            {visibles.length === 0 && (
              <div className="inv-alerta advertencia">Ningún horario coincide con los filtros.</div>
            )}
            <SemanaHorarios horarios={visibles} renderAcciones={acciones} />
          </>
        )}
      </div>

      {editando && (
        <HorarioForm
          horario={editando.id ? editando : null}
          clubes={clubes}
          categorias={categorias}
          onGuardado={alGuardar}
          onCerrar={() => setEditando(null)}
        />
      )}

      {asignando && (
        <AsignarProfesores
          horario={asignando}
          onGuardado={alGuardar}
          onCerrar={() => setAsignando(null)}
        />
      )}

      {confirmacion && (
        <Modal titulo="Desactivar horario" onCerrar={() => !guardando && setConfirmacion(null)}>
          <div className="inv-form">
            <p>
              ¿Desactivar el horario del {nombreDia(confirmacion.dia_semana).toLowerCase()}{' '}
              {rangoHoras(confirmacion)} en "{confirmacion.club_nombre}"?
            </p>
            <div className="inv-alerta advertencia">
              Deja de aparecer para profesores y usuarios. Las sesiones ya registradas se conservan.
            </div>

            <div className="inv-form-acciones">
              <button type="button" className="inv-btn" onClick={() => setConfirmacion(null)} disabled={guardando}>
                Cancelar
              </button>
              <button
                type="button"
                className="inv-btn inv-btn-peligro-solido"
                disabled={guardando}
                onClick={() => cambiarEstado(confirmacion, 'inactivo')}
              >
                {guardando ? 'Desactivando...' : 'Desactivar'}
              </button>
            </div>
          </div>
        </Modal>
      )}
    </div>
  )
}

export default Horarios
