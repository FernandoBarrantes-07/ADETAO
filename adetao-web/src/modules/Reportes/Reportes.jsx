
import { useEffect, useState } from "react";
import { supabase } from "../../lib/supabase";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import "./Reportes.css";

const TIPOS_REPORTES = [
  { value: "arqueros", label: "Reporte de arqueros" },
  { value: "pagos", label: "Reporte de pagos" },
  { value: "inventario", label: "Reporte de inventario" },
  { value: "asignaciones", label: "Reporte de asignaciones" },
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
  asignaciones: [
    { key: "fecha_asignacion", label: "Fecha" },
    { key: "arquero", label: "Arquero" },
    { key: "articulo", label: "Artículo" },
    { key: "cantidad", label: "Cantidad" },
    { key: "fecha_devolucion", label: "Devolución" },
    { key: "estado", label: "Estado" },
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

          if (fechaInicio) {
            query = query.gte("fecha_pago", fechaInicio);
          }

          if (fechaFin) {
            query = query.lte("fecha_pago", fechaFin);
          }

          const { data, error } = await query;

          if (error) throw error;

          resultado = (data || []).map((p) => ({
            ...p,
            fecha_pago: formatearFecha(p.fecha_pago),
            arquero: p.arqueros?.nombre || "Sin arquero",
            monto: formatearMonto(p.monto),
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

        case "asignaciones": {
          let queryInventario = supabase
            .from("asignaciones")
            .select(`
              id,
              cantidad,
              fecha_asignacion,
              fecha_devolucion,
              estado,
              arqueros(nombre),
              inventario(nombre)
            `)
            .order("fecha_asignacion", { ascending: false });

          let queryPiezas = supabase
            .from("asignaciones_piezas")
            .select(`
              id,
              cantidad,
              fecha_asignacion,
              fecha_devolucion,
              estado,
              arqueros(nombre),
              piezas(nombre)
            `)
            .order("fecha_asignacion", { ascending: false });

          if (fechaInicio) {
            queryInventario = queryInventario.gte(
              "fecha_asignacion",
              `${fechaInicio}T00:00:00`
            );
            queryPiezas = queryPiezas.gte(
              "fecha_asignacion",
              `${fechaInicio}T00:00:00`
            );
          }

          if (fechaFin) {
            queryInventario = queryInventario.lte(
              "fecha_asignacion",
              `${fechaFin}T23:59:59`
            );
            queryPiezas = queryPiezas.lte(
              "fecha_asignacion",
              `${fechaFin}T23:59:59`
            );
          }

          const [
            { data: asignaciones, error: errorInventario },
            { data: asignacionesPiezas, error: errorPiezas },
          ] = await Promise.all([queryInventario, queryPiezas]);

          if (errorInventario) throw errorInventario;
          if (errorPiezas) throw errorPiezas;

          const normalizar = (items, esPieza) =>
            (items || []).map((a) => ({
              ...a,
              fecha_asignacion: new Date(
                a.fecha_asignacion
              ).toLocaleDateString("es-CR"),
              fecha_devolucion: a.fecha_devolucion
                ? new Date(a.fecha_devolucion).toLocaleDateString("es-CR")
                : "Pendiente",
              arquero: a.arqueros?.nombre || "Sin arquero",
              articulo: esPieza
                ? a.piezas?.nombre || "Pieza"
                : a.inventario?.nombre || "Artículo",
              tipo_articulo: esPieza ? "Pieza" : "Inventario",
            }));

          resultado = [
            ...normalizar(asignaciones, false),
            ...normalizar(asignacionesPiezas, true),
          ].sort((a, b) => b.id - a.id);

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

  const generarPDF = () => {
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
      columnas[tipoReporte].map((columna) =>
        fila[columna.key] ?? "-"
      )
    );

    doc.setFont("helvetica", "bold");
    doc.setFontSize(18);
    doc.text("ADETAO", 14, 17);

    doc.setFontSize(12);
    doc.text(reporteActual.label, 14, 26);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(9);

    doc.text(
      `Fecha de generación: ${new Date().toLocaleDateString("es-CR")}`,
      14,
      33
    );

    if (fechaInicio || fechaFin) {
      doc.text(
        `Periodo: ${fechaInicio || "Inicio"} - ${fechaFin || "Actualidad"}`,
        14,
        39
      );
    }

    autoTable(doc, {
      startY: fechaInicio || fechaFin ? 45 : 39,
      head: [encabezados],
      body: filas,
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 3,
        overflow: "linebreak",
      },
      headStyles: {
        fillColor: [170, 25, 35],
        textColor: 255,
        fontStyle: "bold",
      },
      alternateRowStyles: {
        fillColor: [245, 245, 245],
      },
      margin: {
        left: 14,
        right: 14,
      },
    });

    if (tipoReporte === "pagos") {
      const total = datos.reduce(
        (suma, pago) =>
          suma + Number(String(pago.monto).replace(/\./g, "").replace(",", ".")),
        0
      );

      const y = doc.lastAutoTable.finalY + 10;

      doc.setFont("helvetica", "bold");
      doc.setFontSize(11);
      doc.text(
        `Total de pagos: ${formatearMonto(total)} colones`,
        14,
        y
      );
    }

    doc.save(`ADETAO_Reporte_${tipoReporte}.pdf`);
  };

  const limpiarFiltros = () => {
    setFechaInicio("");
    setFechaFin("");
  };

  const columnasActuales = columnas[tipoReporte];

  return (
    <div className="reportes-container">
      <div className="reportes-header">
        <div>
          <h1>Reportes</h1>
          <p>Consulta y genera reportes administrativos de ADETAO.</p>
        </div>

        <button
          className="btn-pdf"
          onClick={generarPDF}
          disabled={loading || datos.length === 0}
        >
          <i className="fas fa-file-pdf"></i>
          Exportar PDF
        </button>
      </div>

      <div className="reportes-panel">
        <div className="reportes-filtros">
          <div className="filtro-grupo">
            <label>Tipo de reporte</label>
            <select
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

          {(tipoReporte === "pagos" ||
            tipoReporte === "asignaciones") && (
            <>
              <div className="filtro-grupo">
                <label>Fecha inicial</label>
                <input
                  type="date"
                  value={fechaInicio}
                  max={fechaFin || undefined}
                  onChange={(e) => setFechaInicio(e.target.value)}
                />
              </div>

              <div className="filtro-grupo">
                <label>Fecha final</label>
                <input
                  type="date"
                  value={fechaFin}
                  min={fechaInicio || undefined}
                  onChange={(e) => setFechaFin(e.target.value)}
                />
              </div>
            </>
          )}

          <button
            className="btn-consultar"
            onClick={consultarReporte}
            disabled={loading}
          >
            Consultar
          </button>

          {(fechaInicio || fechaFin) && (
            <button
              className="btn-limpiar"
              onClick={() => {
                limpiarFiltros();
                setTimeout(consultarReporte, 0);
              }}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      </div>

      <div className="reportes-resultados">
        <div className="resultados-header">
          <h2>
            {TIPOS_REPORTES.find(
              (r) => r.value === tipoReporte
            )?.label}
          </h2>

          <span>{datos.length} registros encontrados</span>
        </div>

        {error && (
          <div className="reportes-error">
            {error}
          </div>
        )}

        {loading ? (
          <div className="reportes-mensaje">
            Cargando información...
          </div>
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
                    <th key={columna.key}>
                      {columna.label}
                    </th>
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
      </div>
    </div>
  );
}

export default Reportes;
