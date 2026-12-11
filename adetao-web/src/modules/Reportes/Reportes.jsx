
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import logoADETAO from "../../assets/ADETAO LOGO.png";
import { listarHorarios, listarSesiones } from "../horarios/horariosService";
import "./Reportes.css";

const TIPOS_REPORTES = [
  { value: "arqueros", label: "Reporte de arqueros" },
  { value: "pagos", label: "Reporte de pagos" },
  { value: "inventario", label: "Reporte de inventario" },
  { value: "horarios", label: "Reporte de horarios y clases" },
];

const columnas = {
  arqueros: [
    { key: "nombre", label: "Nombre" },
    { key: "identificacion", label: "Identificación" },
    { key: "club", label: "Club" },
    { key: "tipo_arco", label: "Tipo de arco" },
    { key: "categoria", label: "Categoría" },
    { key: "estado_pago", label: "Estado de pago" },
    { key: "estado", label: "Estado" },
  ],
  pagos: [
    { key: "fecha_pago", label: "Fecha" },
    { key: "arquero", label: "Arquero" },
    { key: "concepto", label: "Concepto" },
    { key: "periodo", label: "Periodo" },
    { key: "metodo_pago", label: "Método" },
    { key: "monto", label: "Monto (₡)" },
  ],
  inventario: [
    { key: "nombre", label: "Artículo" },
    { key: "codigo", label: "Código" },
    { key: "tipo", label: "Tipo" },
    { key: "cantidad", label: "Cantidad" },
    { key: "cantidad_disponible", label: "Disponible" },
    { key: "estado", label: "Estado" },
    { key: "ubicacion", label: "Ubicación" },
  ],
  horarios: [
    { key: "club", label: "Club" },
    { key: "categoria", label: "Categoría" },
    { key: "dia", label: "Día" },
    { key: "hora", label: "Horario" },
    { key: "lugar", label: "Lugar" },
    { key: "profesores", label: "Profesor(es)" },
    { key: "fecha_sesion", label: "Fecha de clase" },
    { key: "estado_sesion", label: "Estado de clase" },
  ],
};

const formatearFecha = (fecha) => {
  if (!fecha) return "-";
  return new Date(`${fecha}T00:00:00`).toLocaleDateString("es-CR");
};

const formatearMonto = (monto) =>
  Number(monto || 0).toLocaleString("es-CR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

const nombreDia = (dia) => {
  if (typeof dia === "string" && Number.isNaN(Number(dia))) return dia;

  const dias = [
    "Domingo",
    "Lunes",
    "Martes",
    "Miércoles",
    "Jueves",
    "Viernes",
    "Sábado",
  ];

  return dias[Number(dia)] || "-";
};

const obtenerLogo = () =>
  new Promise((resolve) => {
    const imagen = new Image();
    imagen.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = imagen.naturalWidth;
      canvas.height = imagen.naturalHeight;
      canvas.getContext("2d").drawImage(imagen, 0, 0);
      resolve(canvas.toDataURL("image/png"));
    };
    imagen.onerror = () => resolve(null);
    imagen.src = logoADETAO;
  });

function Reportes() {
  const [tipoReporte, setTipoReporte] = useState("arqueros");
  const [datos, setDatos] = useState([]);
  const [fechaInicio, setFechaInicio] = useState("");
  const [fechaFin, setFechaFin] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    consultarReporte();
  }, [tipoReporte]);

  const consultarReporte = async () => {
    setLoading(true);
    setError("");

    try {
      let resultado = [];

      switch (tipoReporte) {
        case "arqueros": {
          const { data, error } = await supabase
            .from("arqueros")
            .select(`
              id,
              nombre,
              identificacion,
              categoria,
              estado_pago,
              estado,
              clubes(nombre),
              tipos_arco(nombre)
            `)
            .order("nombre");

          if (error) throw error;

          resultado = (data || []).map((a) => ({
            ...a,
            club: a.clubes?.nombre || "Sin club",
            tipo_arco: a.tipos_arco?.nombre || "Sin asignar",
          }));
          break;
        }

        case "pagos": {
          let query = supabase
            .from("pagos")
            .select(`
              id,
              fecha_pago,
              concepto,
              monto,
              periodo,
              metodo_pago,
              referencia,
              arqueros(nombre, identificacion)
            `)
            .order("fecha_pago", { ascending: false });

          if (fechaInicio) query = query.gte("fecha_pago", fechaInicio);
          if (fechaFin) query = query.lte("fecha_pago", fechaFin);

          const { data, error } = await query;
          if (error) throw error;

          resultado = (data || []).map((p) => ({
            ...p,
            fecha_pago: formatearFecha(p.fecha_pago),
            arquero: p.arqueros?.nombre || "Sin arquero",
            monto: formatearMonto(p.monto),
            monto_numero: Number(p.monto || 0),
          }));
          break;
        }

        case "inventario": {
          const { data, error } = await supabase
            .from("inventario")
            .select(`
              id,
              nombre,
              codigo,
              tipo,
              cantidad,
              cantidad_disponible,
              estado,
              ubicacion
            `)
            .order("nombre");

          if (error) throw error;
          resultado = data || [];
          break;
        }

        case "horarios": {
          const horarios = await listarHorarios({
            incluirInactivos: true,
          });

          let sesiones = [];

          // Las sesiones se consultan cuando se indica un periodo.
          if (fechaInicio || fechaFin) {
            const desde = fechaInicio || fechaFin;
            const hasta = fechaFin || fechaInicio;
            const ids = horarios.map((h) => h.id);

            sesiones = await listarSesiones(ids, desde, hasta);
          }

          resultado = horarios.flatMap((h) => {
            const profesores = (h.profesores || [])
              .map((p) => p.nombre)
              .filter(Boolean)
              .join(", ") || "Sin asignar";

            const base = {
              id: h.id,
              club: h.club_nombre || "Sin club",
              categoria: h.categoria_nombre || h.categoria || "General",
              dia: nombreDia(h.dia_semana),
              hora: `${h.hora_inicio || "-"} - ${h.hora_fin || "-"}`,
              lugar: h.lugar || "Sin especificar",
              profesores,
              estado_horario: h.estado || "-",
            };

            const sesionesHorario = sesiones.filter(
              (s) => s.horario_id === h.id
            );

            if (sesionesHorario.length === 0) {
              return [{
                ...base,
                fecha_sesion: "Sin sesión registrada en el periodo",
                estado_sesion: base.estado_horario,
                motivo: "",
              }];
            }

            return sesionesHorario.map((s) => ({
              ...base,
              id: `${h.id}-${s.id}`,
              fecha_sesion: formatearFecha(s.fecha),
              estado_sesion: s.estado || "-",
              motivo: s.motivo_cancelacion || "",
            }));
          });

          break;
        }

        default:
          resultado = [];
      }

      setDatos(resultado);
    } catch (err) {
      console.error("Error al generar reporte:", err);
      setError(err.message || "No se pudo consultar el reporte.");
      setDatos([]);
    } finally {
      setLoading(false);
    }
  };

  const limpiarFiltros = () => {
    setFechaInicio("");
    setFechaFin("");
    consultarReporteConFechas("", "");
  };

  const consultarReporteConFechas = async (desde, hasta) => {
    setLoading(true);
    setError("");

    try {
      let resultado = [];

      if (tipoReporte === "pagos") {
        let query = supabase
          .from("pagos")
          .select(`
            id, fecha_pago, concepto, monto, periodo, metodo_pago,
            referencia, arqueros(nombre, identificacion)
          `)
          .order("fecha_pago", { ascending: false });

        if (desde) query = query.gte("fecha_pago", desde);
        if (hasta) query = query.lte("fecha_pago", hasta);

        const { data, error } = await query;
        if (error) throw error;

        resultado = (data || []).map((p) => ({
          ...p,
          fecha_pago: formatearFecha(p.fecha_pago),
          arquero: p.arqueros?.nombre || "Sin arquero",
          monto: formatearMonto(p.monto),
          monto_numero: Number(p.monto || 0),
        }));
      } else if (tipoReporte === "horarios") {
        const horarios = await listarHorarios({ incluirInactivos: true });
        let sesiones = [];

        if (desde || hasta) {
          sesiones = await listarSesiones(
            horarios.map((h) => h.id),
            desde || hasta,
            hasta || desde
          );
        }

        resultado = horarios.flatMap((h) => {
          const profesores = (h.profesores || [])
            .map((p) => p.nombre)
            .filter(Boolean)
            .join(", ") || "Sin asignar";

          const base = {
            club: h.club_nombre || "Sin club",
            categoria: h.categoria_nombre || h.categoria || "General",
            dia: nombreDia(h.dia_semana),
            hora: `${h.hora_inicio || "-"} - ${h.hora_fin || "-"}`,
            lugar: h.lugar || "Sin especificar",
            profesores,
            estado_horario: h.estado || "-",
          };

          const relacionadas = sesiones.filter(
            (s) => s.horario_id === h.id
          );

          if (!relacionadas.length) {
            return [{
              ...base,
              id: h.id,
              fecha_sesion: "Sin sesión registrada en el periodo",
              estado_sesion: base.estado_horario,
              motivo: "",
            }];
          }

          return relacionadas.map((s) => ({
            ...base,
            id: `${h.id}-${s.id}`,
            fecha_sesion: formatearFecha(s.fecha),
            estado_sesion: s.estado || "-",
            motivo: s.motivo_cancelacion || "",
          }));
        });
      }

      setDatos(resultado);
    } catch (err) {
      console.error("Error al consultar reporte:", err);
      setError(err.message || "No se pudo consultar el reporte.");
      setDatos([]);
    } finally {
      setLoading(false);
    }
  };

  const generarPDF = async () => {
    if (!datos.length) return;

    const doc = new jsPDF({
      orientation: "landscape",
      unit: "mm",
      format: "a4",
    });

    const reporteActual = TIPOS_REPORTES.find(
      (r) => r.value === tipoReporte
    );

    const encabezados = columnas[tipoReporte].map((c) => c.label);
    const filas = datos.map((fila) =>
      columnas[tipoReporte].map((columna) => fila[columna.key] ?? "-")
    );

    const logo = await obtenerLogo();

    if (logo) {
      doc.addImage(logo, "PNG", 14, 8, 23, 18, undefined, "FAST");
    }

    doc.setTextColor(35, 35, 35);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(17);
    doc.text("ADETAO", 42, 16);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(11);
    doc.text(reporteActual.label, 42, 23);

    doc.setFontSize(8);
    doc.setTextColor(100, 100, 100);
    doc.text(
      `Generado: ${new Date().toLocaleDateString("es-CR")}`,
      42,
      29
    );

    if (fechaInicio || fechaFin) {
      doc.text(
        `Periodo: ${fechaInicio || fechaFin} - ${fechaFin || fechaInicio}`,
        42,
        34
      );
    }

    autoTable(doc, {
      startY: 40,
      head: [encabezados],
      body: filas,
      theme: "grid",
      styles: {
        font: "helvetica",
        fontSize: 8,
        cellPadding: 2.5,
        overflow: "linebreak",
        textColor: [45, 45, 45],
        lineColor: [225, 225, 225],
      },
      headStyles: {
        fillColor: [167, 25, 35],
        textColor: [255, 255, 255],
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [247, 247, 247],
      },
      margin: { left: 14, right: 14, bottom: 17 },
      didDrawPage: () => {
        const paginas = doc.internal.getNumberOfPages();
        const pagina = doc.internal.getCurrentPageInfo().pageNumber;
        const alto = doc.internal.pageSize.height;
        const ancho = doc.internal.pageSize.width;

        doc.setDrawColor(220, 220, 220);
        doc.line(14, alto - 13, ancho - 14, alto - 13);
        doc.setFontSize(8);
        doc.setTextColor(120, 120, 120);
        doc.text("ADETAO | Asociación de Arqueros de Alajuela", 14, alto - 7);
        doc.text(`Página ${pagina} de ${paginas}`, ancho - 14, alto - 7, {
          align: "right",
        });
      },
    });

    if (tipoReporte === "pagos") {
      const total = datos.reduce(
        (suma, pago) => suma + pago.monto_numero,
        0
      );

      doc.setFont("helvetica", "bold");
      doc.setFontSize(10);
      doc.setTextColor(35, 35, 35);
      doc.text(
        `Total de pagos: ${formatearMonto(total)} colones`,
        14,
        doc.lastAutoTable.finalY + 8
      );
    }

    doc.save(`ADETAO_Reporte_${tipoReporte}.pdf`);
  };

  const columnasActuales = columnas[tipoReporte];

  return (
    <main className="reportes-container">
      <header className="reportes-header">
        <div>
          <span className="reportes-eyebrow">ADETAO / ADMINISTRACIÓN</span>
          <h1>Centro de reportes</h1>
          <p>Consulta información y genera documentos administrativos.</p>
        </div>

        <button
          className="btn-pdf"
          onClick={generarPDF}
          disabled={loading || datos.length === 0}
        >
          <i className="fas fa-file-pdf" />
          Exportar PDF
        </button>
      </header>

      <section className="reportes-panel">
        <div className="reportes-panel-titulo">
          <div>
            <span>CONSULTAS</span>
            <h2>Configurar reporte</h2>
          </div>
        </div>

        <div className="reportes-filtros">
          <div className="filtro-grupo filtro-tipo">
            <label htmlFor="tipo-reporte">Tipo de reporte</label>
            <select
              id="tipo-reporte"
              value={tipoReporte}
              onChange={(e) => setTipoReporte(e.target.value)}
            >
              {TIPOS_REPORTES.map((tipo) => (
                <option key={tipo.value} value={tipo.value}>
                  {tipo.label}
                </option>
              ))}
            </select>
          </div>

          {(tipoReporte === "pagos" || tipoReporte === "horarios") && (
            <>
              <div className="filtro-grupo">
                <label htmlFor="fecha-inicio">Fecha inicial</label>
                <input
                  id="fecha-inicio"
                  type="date"
                  value={fechaInicio}
                  max={fechaFin || undefined}
                  onChange={(e) => setFechaInicio(e.target.value)}
                />
              </div>

              <div className="filtro-grupo">
                <label htmlFor="fecha-fin">Fecha final</label>
                <input
                  id="fecha-fin"
                  type="date"
                  value={fechaFin}
                  min={fechaInicio || undefined}
                  onChange={(e) => setFechaFin(e.target.value)}
                />
              </div>
            </>
          )}

          <div className="reportes-acciones">
            <button
              className="btn-consultar"
              onClick={consultarReporte}
              disabled={loading}
            >
              <i className="fas fa-search" />
              Consultar
            </button>

            {(fechaInicio || fechaFin) && (
              <button
                className="btn-limpiar"
                onClick={limpiarFiltros}
                disabled={loading}
              >
                Limpiar
              </button>
            )}
          </div>
        </div>
      </section>

      <section className="reportes-resultados">
        <div className="resultados-header">
          <div>
            <span>RESULTADOS</span>
            <h2>
              {TIPOS_REPORTES.find((r) => r.value === tipoReporte)?.label}
            </h2>
          </div>
          <div className="resultados-conteo">
            <strong>{datos.length}</strong>
            <span>registros</span>
          </div>
        </div>

        {error && <div className="reportes-error">{error}</div>}

        {loading ? (
          <div className="reportes-mensaje">Cargando información...</div>
        ) : datos.length === 0 ? (
          <div className="reportes-mensaje">
            No se encontraron registros para este reporte.
          </div>
        ) : (
          <div className="reportes-tabla-wrapper">
            <table className="reportes-tabla">
              <thead>
                <tr>
                  {columnasActuales.map((columna) => (
                    <th key={columna.key}>{columna.label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {datos.map((fila, index) => (
                  <tr key={`${fila.id}-${index}`}>
                    {columnasActuales.map((columna) => (
                      <td key={columna.key}>
                        {fila[columna.key] ?? "-"}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}

export default Reportes;
