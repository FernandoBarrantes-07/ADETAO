import { useState } from 'react'

import {
  DIAS,
  diaIsoDeHoy,
  fechaLocal,
  formatearFecha,
  nombresProfesores,
  rangoHoras,
} from './constantes'

// Semana de lunes a domingo. En celular se ve un día a la vez con un selector.
function SemanaHorarios({ horarios, renderDetalle, renderAcciones, mostrarProfesores = true }) {
  const [diaMovil, setDiaMovil] = useState(diaIsoDeHoy)
  const [hoy] = useState(() => fechaLocal(new Date()))

  return (
    <div>
      <div className="inv-segmentado hor-selector-dia" aria-label="Día de la semana">
        {DIAS.map((dia) => {
          const cantidad = horarios.filter((h) => h.dia_semana === dia.valor).length
          return (
            <button
              key={dia.valor}
              type="button"
              className={diaMovil === dia.valor ? 'activo' : ''}
              aria-pressed={diaMovil === dia.valor}
              onClick={() => setDiaMovil(dia.valor)}
            >
              {dia.corto}
              <span className="hor-conteo">{cantidad || '–'}</span>
            </button>
          )
        })}
      </div>

      <div className="hor-semana">
        {DIAS.map((dia) => {
          const delDia = horarios.filter((h) => h.dia_semana === dia.valor)

          return (
            <section
              key={dia.valor}
              className={`hor-dia ${diaMovil === dia.valor ? 'seleccionado' : ''}`}
              aria-label={dia.nombre}
            >
              <h4>{dia.nombre}</h4>

              {delDia.length === 0 && <p className="hor-dia-vacio">Sin horarios</p>}

              {delDia.map((horario) => {
                const vencido = horario.vigente_hasta && horario.vigente_hasta < hoy
                const futuro = horario.vigente_desde > hoy
                const profesores = nombresProfesores(horario)

                return (
                  <article
                    key={horario.id}
                    className={`hor-tarjeta ${horario.estado === 'inactivo' || vencido ? 'inactivo' : ''}`}
                  >
                    <div className="hor-tarjeta-hora">{rangoHoras(horario)}</div>
                    <strong>{horario.club_nombre}</strong>
                    <span>{horario.categoria_nombre || 'Todas las categorías'}</span>
                    {horario.lugar && <span>{horario.lugar}</span>}
                    {horario.cupo && <span>Cupo: {horario.cupo}</span>}
                    {mostrarProfesores && (
                      <span>{profesores ? `Profesor: ${profesores}` : 'Sin profesor asignado'}</span>
                    )}

                    {(horario.estado === 'inactivo' || vencido || futuro) && (
                      <div className="hor-tarjeta-etiquetas">
                        {horario.estado === 'inactivo' && <span className="inv-badge">Inactivo</span>}
                        {vencido && (
                          <span className="inv-badge">Venció el {formatearFecha(horario.vigente_hasta)}</span>
                        )}
                        {futuro && (
                          <span className="inv-badge mantenimiento">
                            Desde {formatearFecha(horario.vigente_desde)}
                          </span>
                        )}
                      </div>
                    )}

                    {renderDetalle && renderDetalle(horario)}

                    {renderAcciones && (
                      <div className="hor-tarjeta-acciones">{renderAcciones(horario)}</div>
                    )}
                  </article>
                )
              })}
            </section>
          )
        })}
      </div>
    </div>
  )
}

export default SemanaHorarios
