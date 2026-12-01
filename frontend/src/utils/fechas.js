const pad = n => String(n).padStart(2, '0')

// 'AAAA-MM-DD' de hoy en la hora del navegador. `toISOString()` da la fecha de
// Londres: un pago cargado después de las 21 h quedaba con fecha de mañana, y
// el último día del mes a la noche caía en el mes siguiente.
export function hoyLocal() {
  const d = new Date()
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

// Edad cumplida. Antes se restaban solo los años: quien todavía no había
// cumplido este año figuraba con uno de más.
export function edad(fechaNacimiento) {
  if (!fechaNacimiento) return ''
  const [a, m, d] = String(fechaNacimiento).slice(0, 10).split('-').map(Number)
  const hoy = new Date()
  let anios = hoy.getFullYear() - a
  if (hoy.getMonth() + 1 < m || (hoy.getMonth() + 1 === m && hoy.getDate() < d)) anios--
  return anios
}
