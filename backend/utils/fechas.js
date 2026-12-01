// El servidor de Render corre en hora UTC. `new Date().toISOString()` da la
// fecha de Londres: después de las 21 h de Argentina ya es "mañana", y el último
// día del mes a la noche ya es el mes siguiente. Por eso la caja del día salía
// vacía a la noche y el resumen del mes cambiaba de mes antes de tiempo.
// Todo lo que pregunte "qué día es hoy" pasa por acá.

const ZONA = 'America/Argentina/Buenos_Aires'

// 'AAAA-MM-DD' de hoy en Argentina
export function hoyArgentina() {
  return new Intl.DateTimeFormat('en-CA', { timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit' })
    .format(new Date())
}

// { anio, mes, dia } de hoy en Argentina, como números
export function partesDeHoy() {
  const [anio, mes, dia] = hoyArgentina().split('-').map(Number)
  return { anio, mes, dia }
}

// Lee 'AAAA-MM-DD' sin pasar por Date: `new Date('2015-03-10')` es la medianoche
// UTC, que en Argentina todavía es el día 9, y el cumpleaños salía corrido.
export function partesDeFecha(fecha) {
  if (!fecha) return null
  const [anio, mes, dia] = String(fecha).slice(0, 10).split('-').map(Number)
  if (!anio || !mes || !dia) return null
  return { anio, mes, dia }
}

// Cuántos días faltan para el próximo cumpleaños (0 = hoy). Cuenta en días
// reales, también de diciembre a enero: antes se aproximaba con meses de 30
// días y quien cumplía el 2 de enero no aparecía el 28 de diciembre.
export function diasHastaCumpleanios(fechaNacimiento) {
  const nac = partesDeFecha(fechaNacimiento)
  if (!nac) return null
  const hoy = partesDeHoy()
  const base = Date.UTC(hoy.anio, hoy.mes - 1, hoy.dia)
  let proximo = Date.UTC(hoy.anio, nac.mes - 1, nac.dia)
  if (proximo < base) proximo = Date.UTC(hoy.anio + 1, nac.mes - 1, nac.dia)
  return Math.round((proximo - base) / 86400000)
}

// Los últimos `n` meses terminando en el actual, del más viejo al más nuevo.
// Sin `setMonth`: un 31 de octubre, `setMonth(8)` daba 1 de octubre y se
// salteaba septiembre.
export function ultimosMeses(n) {
  const { anio, mes } = partesDeHoy()
  const lista = []
  for (let i = n - 1; i >= 0; i--) {
    const indice = anio * 12 + (mes - 1) - i
    lista.push({ anio: Math.floor(indice / 12), mes: (indice % 12) + 1 })
  }
  return lista
}

export function esFechaValida(fecha) {
  const p = partesDeFecha(fecha)
  if (!p) return false
  const d = new Date(Date.UTC(p.anio, p.mes - 1, p.dia))
  return d.getUTCFullYear() === p.anio && d.getUTCMonth() === p.mes - 1 && d.getUTCDate() === p.dia
}
