import { useState } from 'react'

import Modal from '../inventario/Modal'
import { DIAS, fechaLocal } from './constantes'
import { guardarHorario } from './horariosService'

function formInicial(horario) {
  if (!horario) {
    return {
      id: null,
      club_id: '',
      categoria_id: '',
      dia_semana: '1',
      hora_inicio: '',
      hora_fin: '',
      lugar: '',
      cupo: '',
      vigente_desde: fechaLocal(new Date()),
      vigente_hasta: '',
      observaciones: '',
    }
  }

  return {
    id: horario.id,
    club_id: String(horario.club_id),
    categoria_id: horario.categoria_id ? String(horario.categoria_id) : '',
    dia_semana: String(horario.dia_semana),
    hora_inicio: horario.hora_inicio.slice(0, 5),
    hora_fin: horario.hora_fin.slice(0, 5),
    lugar: horario.lugar || '',
    cupo: horario.cupo ? String(horario.cupo) : '',
    vigente_desde: horario.vigente_desde,
    vigente_hasta: horario.vigente_hasta || '',
    observaciones: horario.observaciones || '',
  }
}

function validar(form) {
  if (!form.club_id) return 'Elija el club.'
  if (!form.hora_inicio || !form.hora_fin) return 'Indique la hora de inicio y la de fin.'
  if (form.hora_fin <= form.hora_inicio) return 'La hora de fin debe ser posterior a la de inicio.'

  if (form.cupo !== '') {
    const cupo = Number(form.cupo)
    if (!Number.isInteger(cupo) || cupo <= 0) return 'El cupo debe ser un número entero mayor que 0.'
  }

  if (!form.vigente_desde) return 'Indique desde cuándo rige el horario.'
  if (form.vigente_hasta && form.vigente_hasta < form.vigente_desde) {
    return 'El fin de la vigencia no puede ser anterior a su inicio.'
  }

  return null
}

function HorarioForm({ horario, clubes, categorias, onGuardado, onCerrar }) {
  const [form, setForm] = useState(() => formInicial(horario))
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  const clubesOpciones = clubes.filter(
    (club) => club.estado === 'activo' || String(club.id) === String(horario?.club_id)
  )
  const categoriasOpciones = categorias.filter(
    (cat) => cat.estado === 'activo' || String(cat.id) === String(horario?.categoria_id)
  )
  const clubElegido = clubes.find((club) => String(club.id) === form.club_id)

  const cambiar = (campo) => (e) => setForm({ ...form, [campo]: e.target.value })

  const cerrar = () => {
    if (!guardando) onCerrar()
  }

  const guardar = async (e) => {
    e.preventDefault()

    const mensaje = validar(form)
    if (mensaje) {
      setError(mensaje)
      return
    }

    setError('')
    setGuardando(true)

    try {
      await guardarHorario({
        ...form,
        lugar: form.lugar.trim() || clubElegido?.ubicacion || '',
      })
      onGuardado(form.id ? 'Horario actualizado.' : 'Horario creado.')
    } catch (err) {
      setError(err.message)
      setGuardando(false)
    }
  }

  return (
    <Modal titulo={form.id ? 'Editar horario' : 'Nuevo horario'} onCerrar={cerrar}>
      <form className="inv-form" onSubmit={guardar} noValidate>
        <div className="inv-form-grid">
          <label>
            Club *
            <select value={form.club_id} onChange={cambiar('club_id')} autoFocus>
              <option value="">Seleccionar club</option>
              {clubesOpciones.map((club) => (
                <option key={club.id} value={club.id}>
                  {club.nombre}
                  {club.estado === 'inactivo' ? ' (inactivo)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label>
            Categoría
            <select value={form.categoria_id} onChange={cambiar('categoria_id')}>
              <option value="">Todas las categorías</option>
              {categoriasOpciones.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.nombre}
                  {cat.estado === 'inactivo' ? ' (inactiva)' : ''}
                </option>
              ))}
            </select>
          </label>

          <label>
            Día *
            <select value={form.dia_semana} onChange={cambiar('dia_semana')}>
              {DIAS.map((dia) => (
                <option key={dia.valor} value={dia.valor}>{dia.nombre}</option>
              ))}
            </select>
          </label>

          <label>
            Cupo
            <input
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={form.cupo}
              placeholder="Sin límite"
              onChange={cambiar('cupo')}
            />
          </label>

          <label>
            Hora de inicio *
            <input type="time" value={form.hora_inicio} onChange={cambiar('hora_inicio')} />
          </label>

          <label>
            Hora de fin *
            <input type="time" value={form.hora_fin} onChange={cambiar('hora_fin')} />
          </label>

          <label className="inv-form-ancho">
            Lugar
            <input
              value={form.lugar}
              maxLength={150}
              placeholder={clubElegido?.ubicacion || 'Ubicación del club'}
              onChange={cambiar('lugar')}
            />
            <small>Si queda vacío se usa la ubicación del club.</small>
          </label>

          <label>
            Vigente desde *
            <input type="date" value={form.vigente_desde} onChange={cambiar('vigente_desde')} />
          </label>

          <label>
            Vigente hasta
            <input type="date" value={form.vigente_hasta} onChange={cambiar('vigente_hasta')} />
            <small>Vacío: sin fecha de fin.</small>
          </label>

          <label className="inv-form-ancho">
            Observaciones
            <textarea rows={2} value={form.observaciones} onChange={cambiar('observaciones')} />
          </label>
        </div>

        {error && <div className="inv-alerta error">{error}</div>}

        <div className="inv-form-acciones">
          <button type="button" className="inv-btn" onClick={cerrar} disabled={guardando}>
            Cancelar
          </button>
          <button type="submit" className="inv-btn inv-btn-primario" disabled={guardando}>
            {guardando ? 'Guardando...' : 'Guardar'}
          </button>
        </div>
      </form>
    </Modal>
  )
}

export default HorarioForm
