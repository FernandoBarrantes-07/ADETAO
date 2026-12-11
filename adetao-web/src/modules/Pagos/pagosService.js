import { supabase } from '../../lib/supabase'

export async function listarArqueros() {
  const { data, error } = await supabase
    .from('arqueros')
    .select('id, nombre, identificacion')
    .order('nombre')

  if (error) throw error

  return data || []
}

export async function registrarPago(form, perfilId) {
  const pago = {
    arquero_id: Number(form.arquero_id),
    concepto: form.concepto.trim(),
    monto: Number(form.monto),
    fecha_pago: form.fecha_pago,
    periodo: form.periodo.trim() || null,
    metodo_pago: form.metodo_pago.trim() || null,
    referencia: form.referencia.trim() || null,
    observaciones: form.observaciones.trim() || null,
    registrado_por: perfilId || null,
  }

  const { error } = await supabase
    .from('pagos')
    .insert(pago)

  if (error) throw error
}