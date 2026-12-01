import { Op } from 'sequelize'
import Cuota from '../models/Cuota.js'
import Alumna from '../models/Alumna.js'
import Actividad from '../models/Actividad.js'
import AlumnaActividad from '../models/AlumnaActividad.js'
import Profesora from '../models/Profesora.js'
import { vecesEnElMes } from './pagoProfesoras.js'
import { conProfesDelMes } from './profesDelMes.js'

// La liquidación de un mes, en un solo lugar: la leen Sueldos, el gasto
// automático de Gastos y el cuadro financiero del Dashboard. Si cada uno hiciera
// su cuenta, el sueldo de Sueldos y el gasto del cuadro terminarían distintos.
//
// Cada cuota se liquida UNA vez, a la profesora del grupo que paga:
// - grupo de una sola profesora: 40% para ella;
// - grupo compartido: 20% para cada una.
//
// Antes se tomaban todas las cuotas de una alumna si estaba en algún grupo de
// la profesora, sin mirar de qué grupo era la cuota. Una alumna de un grupo que
// además pagaba Danza Fusión dejaba las dos cuotas a las dos profesoras: en
// abril y mayo se liquidaban unos $84.000 por mes de más.
//
// El grupo sale de la cuota (`actividad_id`). Las cuotas viejas no lo tienen:
// si la alumna estaba en un solo grupo (o en varios de las mismas profesoras),
// se deduce; si no, la cuota queda "a revisar" y no se liquida hasta que alguien
// le elige el grupo. Un grupo en el que la alumna entró después de ese mes no
// cuenta: al pagar Danza Fusión se la inscribe, y eso no puede volver hacia
// atrás sobre sus cuotas de antes.
//
// Cada profesora tiene su forma de pago (`forma_pago`, utils/pagoProfesoras.js):
// - porcentaje: lo de arriba;
// - monto_fijo: cobra su monto (mensual, quincenal o semanal, pasado al mes) en
//   vez del porcentaje;
// - no_cobra: no se liquida (Eugenia, la dueña).
// En los dos últimos casos lo de sus grupos queda para el estudio; en un grupo
// compartido la otra profesora cobra su 20% igual.

const porcentajeDe = act => (act.profesora_id && act.profesora_id_2 ? 0.20 : 0.40)
const profesDe = act => [act.profesora_id, act.profesora_id_2].filter(Boolean)
const firma = act => profesDe(act).sort((a, b) => a - b).join('+')

function ultimoDiaDelMes(anio, mes) {
  const d = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  return `${anio}-${String(mes).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

export async function liquidarMes(mes, anio) {
  const [profesoras, gruposDeHoy, cuotas] = await Promise.all([
    Profesora.findAll({ attributes: ['id', 'nombre', 'apellido', 'activo', 'forma_pago', 'monto_fijo', 'frecuencia_pago'], order: [['apellido', 'ASC'], ['nombre', 'ASC']] }),
    // Todos los grupos, también los dados de baja: una cuota de un grupo que
    // se cerró después igual se le debe a su profesora.
    Actividad.findAll({ attributes: ['id', 'nombre', 'sede_id', 'profesora_id', 'profesora_id_2', 'activo', 'mensualidad', 'capacidad'] }),
    Cuota.findAll({
      where: { mes, anio },
      include: [{ model: Alumna, as: 'alumna', attributes: ['id', 'nombre', 'apellido'] }],
      order: [[{ model: Alumna, as: 'alumna' }, 'apellido', 'ASC'], [{ model: Alumna, as: 'alumna' }, 'nombre', 'ASC']],
    }),
  ])
  // Cada grupo con las profesoras que tenía ESE mes: si después pasó a otra (al
  // eliminar a una profesora), lo ya cobrado sigue siendo de la de antes.
  const actividades = await conProfesDelMes(gruposDeHoy, mes, anio)
  const actPorId = new Map(actividades.map(a => [a.id, a]))
  const profePorId = new Map(profesoras.map(p => [p.id, p]))

  // Grupos activos de cada alumna con cuotas sin grupo, para deducirlo
  const sinGrupo = cuotas.filter(c => !c.actividad_id).map(c => c.alumna_id)
  const inscripciones = sinGrupo.length
    ? await AlumnaActividad.findAll({ where: { alumna_id: { [Op.in]: [...new Set(sinGrupo)] } } })
    : []
  const finDelMes = ultimoDiaDelMes(anio, mes)
  const gruposPosibles = alumna_id => inscripciones
    .filter(i => i.alumna_id === alumna_id && (!i.fecha_inicio || i.fecha_inicio <= finDelMes))
    .map(i => actPorId.get(i.actividad_id))
    .filter(a => a && a.activo)

  const formaDe = pid => profePorId.get(pid)?.forma_pago || 'porcentaje'
  const porProfe = new Map()      // profesora_id -> { total_cuotas, sueldo, detalle }
  const sinPorcentaje = new Map() // las que no cobran: profesora_id -> total de cuotas de sus grupos
  const deSusGrupos = new Map()   // las de monto fijo: lo que cobraron sus grupos (para mostrar)
  const aRevisar = []
  const sinProfesora = []
  const cuotasConGrupo = []       // cada cuota con el grupo que se le asignó (o null)

  const fila = (c, extra = {}) => ({
    id: c.id,
    alumna: { id: c.alumna?.id, nombre: c.alumna?.nombre, apellido: c.alumna?.apellido },
    monto: Number(c.monto),
    tipo: c.tipo || 'cuota',
    medio_pago: c.medio_pago,
    fecha_pago: c.fecha_pago,
    ...extra,
  })

  for (const c of cuotas) {
    let act = c.actividad_id ? actPorId.get(c.actividad_id) : null
    let deducido = false

    if (!act) {
      const posibles = gruposPosibles(c.alumna_id)
      const firmas = new Set(posibles.map(firma))
      if (posibles.length && firmas.size === 1) {
        act = posibles[0]
        deducido = true
      } else {
        aRevisar.push(fila(c, { grupos_posibles: posibles.map(a => ({ id: a.id, nombre: a.nombre })) }))
        cuotasConGrupo.push({ cuota: c, actividad: null })
        continue
      }
    }
    cuotasConGrupo.push({ cuota: c, actividad: act })

    const profes = profesDe(act)
    if (!profes.length) {
      sinProfesora.push(fila(c, { grupo: act.nombre }))
      continue
    }
    const porcentaje = porcentajeDe(act)
    for (const pid of profes) {
      if (formaDe(pid) === 'no_cobra') {
        sinPorcentaje.set(pid, (sinPorcentaje.get(pid) || 0) + Number(c.monto))
        continue
      }
      if (formaDe(pid) === 'monto_fijo') {
        deSusGrupos.set(pid, (deSusGrupos.get(pid) || 0) + Number(c.monto))
        continue
      }
      if (!porProfe.has(pid)) porProfe.set(pid, { total_cuotas: 0, sueldo: 0, detalle: [] })
      const p = porProfe.get(pid)
      p.total_cuotas += Number(c.monto)
      p.sueldo += Number(c.monto) * porcentaje
      // Si el grupo se deduce de varios de las mismas profesoras, se muestra
      // el primero; el porcentaje es el mismo en todos.
      p.detalle.push(fila(c, { grupo: act.nombre, porcentaje, grupo_deducido: deducido }))
    }
  }

  // Alumnas por profesora (grupos activos), para el encabezado de cada una
  const [inscAct, activas] = await Promise.all([
    AlumnaActividad.findAll({ attributes: ['alumna_id', 'actividad_id'] }),
    Alumna.findAll({ where: { activo: true }, attributes: ['id'] }),
  ])
  const alumnasActivas = new Set(activas.map(a => a.id))
  const alumnasDe = new Map()
  for (const i of inscAct) {
    const act = actPorId.get(i.actividad_id)
    if (!act?.activo || !alumnasActivas.has(i.alumna_id)) continue
    for (const pid of profesDe(act)) {
      if (!alumnasDe.has(pid)) alumnasDe.set(pid, new Set())
      alumnasDe.get(pid).add(i.alumna_id)
    }
  }

  // Las profesoras activas que cobran, más las dadas de baja a porcentaje que
  // tengan algo que cobrar (el monto fijo es de las que siguen trabajando)
  const resultado = profesoras
    .filter(p => p.forma_pago !== 'no_cobra' && (p.activo || (p.forma_pago !== 'monto_fijo' && porProfe.has(p.id))))
    .map(p => {
      if (p.forma_pago === 'monto_fijo') {
        const veces = vecesEnElMes(p.frecuencia_pago, mes, anio)
        return {
          profesora: { id: p.id, nombre: p.nombre, apellido: p.apellido, activo: p.activo },
          alumnas_count: alumnasDe.get(p.id)?.size || 0,
          total_cuotas: deSusGrupos.get(p.id) || 0,
          sueldo: Math.round(Number(p.monto_fijo || 0) * veces),
          detalle: [],
          pago_fijo: { monto: Number(p.monto_fijo || 0), frecuencia: p.frecuencia_pago, veces },
        }
      }
      const datos = porProfe.get(p.id) || { total_cuotas: 0, sueldo: 0, detalle: [] }
      return {
        profesora: { id: p.id, nombre: p.nombre, apellido: p.apellido, activo: p.activo },
        alumnas_count: alumnasDe.get(p.id)?.size || 0,
        total_cuotas: datos.total_cuotas,
        sueldo: Math.round(datos.sueldo),
        detalle: datos.detalle,
      }
    })

  return {
    mes, anio,
    // Cada cuota una vez: antes la pantalla sumaba el total de cada profesora
    // y una cuota de un grupo compartido se contaba dos veces.
    total_cobrado: cuotas.reduce((s, c) => s + Number(c.monto), 0),
    total_liquidado: resultado.reduce((s, p) => s + p.sueldo, 0),
    profesoras: resultado,
    a_revisar: aRevisar,
    sin_profesora: sinProfesora,
    sin_porcentaje: [...sinPorcentaje.entries()].map(([pid, total]) => {
      const p = profePorId.get(pid)
      return { profesora: { id: p.id, nombre: p.nombre, apellido: p.apellido }, total_cuotas: total }
    }),
    cuotasConGrupo,
    actividades,
  }
}
