// Cómo se le paga a cada profesora (pedido de José, 11/11/2026):
// - porcentaje: el 40 % de las cuotas de su grupo (20 % si lo comparte), como siempre;
// - monto_fijo: un importe por mes, por quincena o por semana, en vez del porcentaje;
// - no_cobra: no se le liquida (Eugenia, la dueña).
// Con monto fijo o sin cobrar, lo de sus grupos queda para el estudio; si el
// grupo es compartido, la otra profesora cobra su 20 % igual.

export const FORMAS = ['porcentaje', 'monto_fijo', 'no_cobra']
export const FRECUENCIAS = ['mensual', 'quincenal', 'semanal']

// Cuántas veces se paga el monto fijo en un mes: una por mes, dos quincenas, y
// por semana tantas como semanas empiezan en el mes (los lunes): 4 o 5.
export function vecesEnElMes(frecuencia, mes, anio) {
  if (frecuencia === 'quincenal') return 2
  if (frecuencia !== 'semanal') return 1
  const dias = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  let lunes = 0
  for (let d = 1; d <= dias; d++) if (new Date(Date.UTC(anio, mes - 1, d)).getUTCDay() === 1) lunes++
  return lunes
}

// Lo que se guarda a partir de lo que mandó la pantalla. Devuelve null si no se
// tocó la forma de pago, { error } si algo no va, o los campos a guardar.
// La pantalla anterior mandaba solo `cobra_porcentaje` (sí/no): se traduce.
export function pagoNuevo(body, actual = {}) {
  let forma = body.forma_pago
  if (forma === undefined && body.cobra_porcentaje !== undefined) {
    if (!body.cobra_porcentaje) forma = 'no_cobra'
    else forma = actual.forma_pago && actual.forma_pago !== 'no_cobra' ? actual.forma_pago : 'porcentaje'
  }
  if (forma === undefined) return null
  if (!FORMAS.includes(forma)) return { error: 'La forma de pago no es válida.' }

  if (forma !== 'monto_fijo') {
    return { forma_pago: forma, monto_fijo: null, frecuencia_pago: null, cobra_porcentaje: forma !== 'no_cobra' }
  }
  const monto = Number(body.monto_fijo ?? actual.monto_fijo)
  const frecuencia = body.frecuencia_pago ?? actual.frecuencia_pago
  if (!(monto > 0)) return { error: 'Escribí el monto fijo que se le paga.' }
  if (!FRECUENCIAS.includes(frecuencia)) return { error: 'Elegí si el monto fijo es mensual, quincenal o semanal.' }
  return { forma_pago: 'monto_fijo', monto_fijo: monto, frecuencia_pago: frecuencia, cobra_porcentaje: true }
}

// Quién puede cambiarla: lo de "no cobra" (la dueña) solo la dirección, como
// antes; pasar de porcentaje a monto fijo, o cambiar el monto, administración
// o la dirección. Recepción no: es lo que se le paga a cada una.
export function rechazoPago(user, nuevo, actual = {}) {
  if (!nuevo) return null
  const cambia = nuevo.forma_pago !== (actual.forma_pago || 'porcentaje')
    || Number(nuevo.monto_fijo || 0) !== Number(actual.monto_fijo || 0)
    || (nuevo.frecuencia_pago || null) !== (actual.frecuencia_pago || null)
  if (!cambia) return null
  if (nuevo.forma_pago === 'no_cobra' || actual.forma_pago === 'no_cobra') {
    return user.ve_estadisticas ? null : 'Si una profesora no cobra lo define la dirección.'
  }
  return user.rol === 'admin' || user.ve_estadisticas ? null : 'Cómo se le paga a una profesora lo define administración.'
}
