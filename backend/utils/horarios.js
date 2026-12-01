// Los horarios de un grupo: [{ dia: 'Lunes', hora_inicio: '16:00', hora_fin: '17:00' }]
//
// En producción la columna `actividades.horarios` es LONGTEXT (la tabla vino de
// un volcado de MariaDB, donde JSON es texto), pero el modelo la declaraba JSON.
// El resultado: se guardaban bien, pero al leerlos llegaban como texto y la
// pantalla no los mostraba; "+ Agregar horario" fallaba sobre ese texto, y cada
// vez que se guardaba el grupo el texto se volvía a envolver entre comillas (el
// Grupo 1 tenía seis capas). Eugenia cargaba los horarios y "no aparecían".
//
// Ahora se guardan siempre como texto JSON limpio, y al leerlos se desenvuelven
// las capas que haya, así los ya guardados se leen bien sin tocar la base.

const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado', 'Domingo']

export function leerHorarios(valor) {
  let v = valor
  // Desenvolver: '"[...]"' → '[...]' → [...] (como mucho unas cuantas capas)
  for (let i = 0; i < 10 && typeof v === 'string'; i++) {
    try { v = JSON.parse(v) } catch { return [] }
  }
  if (!Array.isArray(v)) return []
  return v
    .filter(h => h && typeof h === 'object')
    .map(h => ({ dia: String(h.dia || ''), hora_inicio: String(h.hora_inicio || ''), hora_fin: String(h.hora_fin || '') }))
    .filter(h => h.dia)
}

// Lo que se guarda en la columna: texto JSON de la lista, o NULL si no hay
export function textoDeHorarios(valor) {
  if (valor == null || valor === '') return null
  return JSON.stringify(leerHorarios(valor))
}

export function errorEnHorarios(valor) {
  if (valor == null) return null
  const lista = leerHorarios(valor)
  for (const h of lista) {
    if (!DIAS.includes(h.dia)) return `"${h.dia}" no es un día de la semana.`
    if (!/^\d{2}:\d{2}$/.test(h.hora_inicio) || !/^\d{2}:\d{2}$/.test(h.hora_fin)) return `Falta la hora de inicio o de fin del ${h.dia.toLowerCase()}.`
    if (h.hora_fin <= h.hora_inicio) return `El horario del ${h.dia.toLowerCase()} termina antes de empezar.`
  }
  return null
}
