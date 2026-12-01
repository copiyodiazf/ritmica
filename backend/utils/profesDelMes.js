import GrupoProfesHistorial from '../models/GrupoProfesHistorial.js'

// Las profesoras de cada grupo EN UN MES dado (no las de hoy).
//
// Cuando se elimina una profesora, sus grupos pasan a otra desde un mes y en
// grupo_profes_historial queda quién los tenía hasta el mes anterior. Para un
// mes, vale el registro de ese grupo con el "hasta" más chico que todavía lo
// cubre; si no hay ninguno, las profesoras de hoy. Con dos cambios en el mismo
// mes gana el primero que se anotó (el segundo no llegó a estar a cargo).

export const clave = ({ anio, mes }) => Number(anio) * 100 + Number(mes)

export function mesAnterior({ anio, mes }) {
  return mes === 1 ? { anio: anio - 1, mes: 12 } : { anio, mes: mes - 1 }
}

export function mesSiguiente({ anio, mes }) {
  return mes === 12 ? { anio: anio + 1, mes: 1 } : { anio, mes: mes + 1 }
}

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
export const mesTexto = ({ anio, mes }) => `${MESES[mes - 1]} de ${anio}`

// 'AAAA-MM' (lo que manda un <input type="month">) o { anio, mes } → { anio, mes }, o null
export function leerMes(x) {
  const m = typeof x === 'string' ? x.match(/^(\d{4})-(\d{2})$/) : null
  const anio = m ? Number(m[1]) : Number(x?.anio)
  const mes = m ? Number(m[2]) : Number(x?.mes)
  if (!Number.isInteger(anio) || !Number.isInteger(mes) || mes < 1 || mes > 12 || anio < 2000 || anio > 2100) return null
  return { anio, mes }
}

// Devuelve los grupos como objetos comunes, con profesora_id / profesora_id_2
// las de ese mes. `actividades`: instancias del modelo o filas sueltas.
export async function conProfesDelMes(actividades, mes, anio) {
  const k = clave({ anio, mes })
  const filas = (await GrupoProfesHistorial.findAll({ raw: true }))
    .filter(h => clave({ anio: h.hasta_anio, mes: h.hasta_mes }) >= k)
    .sort((a, b) => clave({ anio: a.hasta_anio, mes: a.hasta_mes }) - clave({ anio: b.hasta_anio, mes: b.hasta_mes }) || a.id - b.id)
  const deEseMes = new Map()
  for (const h of filas) if (!deEseMes.has(h.actividad_id)) deEseMes.set(h.actividad_id, h)
  return actividades.map(a => {
    const g = typeof a.get === 'function' ? a.get({ plain: true }) : { ...a }
    const h = deEseMes.get(g.id)
    return h ? { ...g, profesora_id: h.profesora_id, profesora_id_2: h.profesora_id_2 } : g
  })
}

// El último mes ya cerrado de un grupo por un cambio anterior (o null): un
// cambio nuevo no puede empezar antes.
export async function ultimoCambio(actividad_id, { transaction } = {}) {
  const filas = await GrupoProfesHistorial.findAll({ where: { actividad_id }, raw: true, transaction })
  if (!filas.length) return null
  return filas.map(h => ({ anio: h.hasta_anio, mes: h.hasta_mes })).sort((a, b) => clave(b) - clave(a))[0]
}
