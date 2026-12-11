import { useEffect, useState } from 'react'
import { listarArqueros, registrarPago } from './pagosService'

import '../inventario/Inventario.css'
import './Pagos.css'

const fechaHoy = () => {
  const fecha = new Date()
  const local = new Date(fecha.getTime() - fecha.getTimezoneOffset() * 60000)
  return local.toISOString().slice(0, 10)
}

const formularioInicial = {
  arquero_id: '',
  concepto: '',
  monto: '',
  fecha_pago: fechaHoy(),
  periodo: '',
  metodo_pago: '',
  referencia: '',
  observaciones: '',
}

function Pagos({ profile }) {
  const [form, setForm] = useState(formularioInicial)
  const [arqueros, setArqueros] = useState([])
  const [cargando, setCargando] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    async function cargarArqueros() {
      try {
        const data = await listarArqueros()
        setArqueros(data)
      } catch (err) {
        setError('No se pudieron cargar los arqueros.')
      } finally {
        setCargando(false)
      }
    }

    cargarArqueros()
  }, [])

  const actualizarCampo = (e) => {
    const { name, value } = e.target

    setForm((actual) => ({
      ...actual,
      [name]: value,
    }))
  }

  const guardar = async (e) => {
    e.preventDefault()
    setError('')
    setMensaje('')

    if (!form.arquero_id || !form.concepto.trim() ||
        !form.monto || !form.fecha_pago) {
      setError('Complete todos los campos obligatorios.')
      return
    }

    if (!Number.isFinite(Number(form.monto)) || Number(form.monto) < 0) {
      setError('Ingrese un monto válido.')
      return
    }

    setGuardando(true)

    try {
      await registrarPago(form, profile?.id)

      setForm({
        ...formularioInicial,
        fecha_pago: fechaHoy(),
      })

      setMensaje('El pago se registró correctamente.')
    } catch (err) {
      setError(err.message || 'No se pudo registrar el pago.')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <div className="inventario pagos-module">
      <div className="welcome-section">
        <div>
          <h2>Registrar pago</h2>
          <p>Complete la información para registrar un pago de un arquero.</p>
        </div>
      </div>

      <div className="dashboard-card pagos-card">
        <form className="inv-form pagos-form" onSubmit={guardar}>
          <label>
            Arquero *
            <select
              name="arquero_id"
              value={form.arquero_id}
              onChange={actualizarCampo}
              required
              disabled={cargando}
            >
              <option value="">
                {cargando ? 'Cargando arqueros...' : 'Seleccione un arquero'}
              </option>

              {arqueros.map((arquero) => (
                <option key={arquero.id} value={arquero.id}>
                  {arquero.nombre}
                  {arquero.identificacion
                    ? ` — ${arquero.identificacion}`
                    : ''}
                </option>
              ))}
            </select>
          </label>

          <label>
            Concepto *
            <input
              type="text"
              name="concepto"
              value={form.concepto}
              onChange={actualizarCampo}
              placeholder="Ej. Cuota de afiliación"
              required
            />
          </label>

          <div className="pagos-grid">
            <label>
              Monto (₡) *
              <input
                type="number"
                name="monto"
                min="0"
                step="0.01"
                value={form.monto}
                onChange={actualizarCampo}
                placeholder="0.00"
                required
              />
            </label>

            <label>
              Fecha de pago *
              <input
                type="date"
                name="fecha_pago"
                value={form.fecha_pago}
                onChange={actualizarCampo}
                required
              />
            </label>
          </div>

          <div className="pagos-grid">
            <label>
              Periodo
              <input
                type="text"
                name="periodo"
                value={form.periodo}
                onChange={actualizarCampo}
                placeholder="Ej. Enero 2026"
              />
            </label>

            <label>
              Método de pago
              <input
                type="text"
                name="metodo_pago"
                value={form.metodo_pago}
                onChange={actualizarCampo}
                placeholder="Ej. Efectivo, transferencia"
              />
            </label>
          </div>

          <label>
            Referencia
            <input
              type="text"
              name="referencia"
              value={form.referencia}
              onChange={actualizarCampo}
              placeholder="Número de comprobante"
            />
          </label>

          <label>
            Observaciones
            <textarea
              name="observaciones"
              rows="4"
              value={form.observaciones}
              onChange={actualizarCampo}
              placeholder="Información adicional del pago"
            />
          </label>

          {error && <div className="inv-alerta error">{error}</div>}
          {mensaje && <div className="inv-alerta exito">{mensaje}</div>}

          <div className="inv-form-acciones">
            <button
              type="button"
              className="inv-btn"
              onClick={() => setForm({
                ...formularioInicial,
                fecha_pago: fechaHoy(),
              })}
              disabled={guardando}
            >
              Limpiar
            </button>

            <button
              type="submit"
              className="inv-btn inv-btn-primario"
              disabled={guardando || cargando}
            >
              {guardando ? 'Registrando...' : 'Registrar pago'}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}

export default Pagos