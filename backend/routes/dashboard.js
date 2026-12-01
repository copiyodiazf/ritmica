import { Router } from 'express'
import { Op } from 'sequelize'
import Alumna from '../models/Alumna.js'
import Cuota from '../models/Cuota.js'
import Egreso from '../models/Egreso.js'
import Actividad from '../models/Actividad.js'
import AlumnaActividad from '../models/AlumnaActividad.js'
import Profesora from '../models/Profesora.js'
import Sede from '../models/Sede.js'
import { requireEstadisticas } from '../middleware/auth.js'
import { hoyArgentina, partesDeHoy, partesDeFecha, ultimosMeses } from '../utils/fechas.js'
import { liquidarMes } from '../utils/liquidacion.js'
import { resumenDelMes } from '../utils/finanzas.js'

const router = Router()

// El panel muestra la recaudación del estudio: solo lo ve quien tiene el permiso
// de estadísticas (Eugenia, la directora), no cualquier administrador.
router.use(requireEstadisticas)

// Mes pedido (?mes=&anio=) o el actual de Argentina
function periodoDe(req) {
  const mes = Number(req.query.mes), anio = Number(req.query.anio)
  return mes >= 1 && mes <= 12 && anio >= 2000 ? { mes, anio } : partesDeHoy()
}

router.get('/', async (req, res) => {
  try {
    const { anio, mes, dia } = partesDeHoy()
    const hoyStr = hoyArgentina()

    const [totalActivas, totalVisitas, cuotasMes, egresosMes, pagadas] = await Promise.all([
      Alumna.count({ where: { activo: true, estado: 'activa' } }),
      Alumna.count({ where: { activo: true, estado: 'visita' } }),
      Cuota.sum('monto', { where: { mes, anio } }),
      Egreso.sum('monto', { where: {
        fecha: { [Op.between]: [`${anio}-${String(mes).padStart(2,'0')}-01`, hoyStr] }
      } }),
      Cuota.count({ where: { mes, anio } }),
    ])

    // Alumnas que cumplen hoy
    const alumnas = await Alumna.findAll({
      where: { activo: true, fecha_nacimiento: { [Op.not]: null } },
      attributes: ['id','nombre','apellido','fecha_nacimiento'],
    })
    const cumpleaniosHoy = alumnas.filter(a => {
      const fn = partesDeFecha(a.fecha_nacimiento)
      return fn && fn.mes === mes && fn.dia === dia
    })

    res.json({
      totalActivas,
      totalVisitas,
      cuotasMes:  Number(cuotasMes  || 0),
      egresosMes: Number(egresosMes || 0),
      pagadasMes: pagadas,
      cumpleaniosHoy,
    })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/dashboard/mes?mes=&anio= — el cuadro financiero y las estadísticas del mes
router.get('/mes', async (req, res) => {
  try {
    const { mes, anio } = periodoDe(req)
    const liq = await liquidarMes(mes, anio)
    const [cuadro, sedes, profesoras, inscripciones, activas, pagadas] = await Promise.all([
      resumenDelMes(mes, anio, liq),
      Sede.findAll({ attributes: ['id', 'nombre'] }),
      Profesora.findAll({ attributes: ['id', 'nombre', 'apellido', 'activo'] }),
      AlumnaActividad.findAll({ attributes: ['alumna_id', 'actividad_id'] }),
      Alumna.findAll({ where: { activo: true, estado: 'activa' }, attributes: ['id'] }),
      Cuota.findAll({ where: { mes, anio, tipo: 'cuota' }, attributes: ['alumna_id'] }),
    ])
    const sedeNombre = new Map(sedes.map(s => [s.id, s.nombre]))
    const profeNombre = new Map(profesoras.map(p => [p.id, `${p.nombre} ${p.apellido}`]))
    const gruposActivos = liq.actividades.filter(a => a.activo)
    const actPorId = new Map(liq.actividades.map(a => [a.id, a]))
    const idsActivas = new Set(activas.map(a => a.id))

    // ── Cobros del mes por grupo y por sede ────────────────────────────────────
    const porGrupo = new Map(), porSede = new Map()
    const sinGrupo = { total: 0, cantidad: 0 }
    for (const { cuota, actividad } of liq.cuotasConGrupo) {
      const monto = Number(cuota.monto)
      if (!actividad) { sinGrupo.total += monto; sinGrupo.cantidad++; continue }
      const g = porGrupo.get(actividad.id) || { id: actividad.id, nombre: actividad.nombre, sede: sedeNombre.get(actividad.sede_id) || '—', total: 0, cantidad: 0 }
      g.total += monto; g.cantidad++
      porGrupo.set(actividad.id, g)
      const s = porSede.get(actividad.sede_id) || { id: actividad.sede_id, nombre: sedeNombre.get(actividad.sede_id) || 'Sin sede', total: 0, cantidad: 0 }
      s.total += monto; s.cantidad++
      porSede.set(actividad.sede_id, s)
    }
    const porTotal = (a, b) => b.total - a.total

    // ── Grupos activos de cada alumna activa ───────────────────────────────────
    const gruposDe = new Map()
    for (const i of inscripciones) {
      const act = actPorId.get(i.actividad_id)
      if (!act?.activo || !idsActivas.has(i.alumna_id)) continue
      if (!gruposDe.has(i.alumna_id)) gruposDe.set(i.alumna_id, [])
      gruposDe.get(i.alumna_id).push(act)
    }

    // ── Lo que falta cobrar ────────────────────────────────────────────────────
    // Alumnas activas sin la cuota mensual de ese mes (como "Cuotas pendientes").
    // El importe se estima con la cuota del grupo; si está en varios, con la más
    // alta. Un grupo sin cuota cargada en Grupos no suma importe: se avisa.
    const pagaron = new Set(pagadas.map(c => c.alumna_id))
    const faltaPorGrupo = new Map()
    let deben = 0, montoEstimado = 0, sinCuotaCargada = 0, sinGrupoDeben = 0
    for (const id of idsActivas) {
      if (pagaron.has(id)) continue
      deben++
      const grupos = gruposDe.get(id) || []
      if (!grupos.length) { sinGrupoDeben++; continue }
      const g = grupos.reduce((max, a) => Number(a.mensualidad || 0) > Number(max.mensualidad || 0) ? a : max, grupos[0])
      const cuota = Number(g.mensualidad || 0)
      if (!cuota) sinCuotaCargada++
      montoEstimado += cuota
      const f = faltaPorGrupo.get(g.id) || { id: g.id, nombre: g.nombre, mensualidad: cuota, alumnas: 0, monto: 0 }
      f.alumnas++; f.monto += cuota
      faltaPorGrupo.set(g.id, f)
    }

    // ── Alumnas por grupo, sede y profesora ────────────────────────────────────
    const enGrupo = new Map(), enSede = new Map(), deProfe = new Map()
    for (const [alumnaId, grupos] of gruposDe) {
      for (const a of grupos) {
        if (!enGrupo.has(a.id)) enGrupo.set(a.id, new Set())
        enGrupo.get(a.id).add(alumnaId)
        if (!enSede.has(a.sede_id)) enSede.set(a.sede_id, new Set())
        enSede.get(a.sede_id).add(alumnaId)
        for (const pid of [a.profesora_id, a.profesora_id_2].filter(Boolean)) {
          if (!deProfe.has(pid)) deProfe.set(pid, { alumnas: new Set(), grupos: new Set() })
          deProfe.get(pid).alumnas.add(alumnaId)
          deProfe.get(pid).grupos.add(a.id)
        }
      }
    }

    res.json({
      mes, anio,
      cuadro,
      cobros: {
        por_grupo: [...porGrupo.values()].sort(porTotal),
        por_sede: [...porSede.values()].sort(porTotal),
        sin_grupo: sinGrupo,
      },
      falta_cobrar: {
        alumnas: deben,
        monto_estimado: montoEstimado,
        sin_cuota_cargada: sinCuotaCargada,
        sin_grupo: sinGrupoDeben,
        por_grupo: [...faltaPorGrupo.values()].sort((a, b) => b.alumnas - a.alumnas),
      },
      alumnas: {
        total: idsActivas.size,
        por_grupo: gruposActivos.map(a => ({
          id: a.id, nombre: a.nombre,
          sede: sedeNombre.get(a.sede_id) || '—',
          profesoras: [a.profesora_id, a.profesora_id_2].filter(Boolean).map(pid => profeNombre.get(pid)).filter(Boolean),
          alumnas: enGrupo.get(a.id)?.size || 0,
          capacidad: a.capacidad || null,
        })).sort((x, y) => y.alumnas - x.alumnas),
        por_sede: [...enSede.entries()].map(([id, set]) => ({ id, nombre: sedeNombre.get(id) || 'Sin sede', alumnas: set.size }))
          .sort((x, y) => y.alumnas - x.alumnas),
        por_profesora: [...deProfe.entries()]
          .filter(([pid]) => profesoras.find(p => p.id === pid)?.activo)
          .map(([pid, d]) => ({ id: pid, nombre: profeNombre.get(pid), alumnas: d.alumnas.size, grupos: d.grupos.size }))
          .sort((x, y) => y.alumnas - x.alumnas),
      },
    })
  } catch (err) {
    console.error('dashboard/mes:', err.message)
    res.status(500).json({ error: err.message })
  }
})

// GET /api/dashboard/evolucion?mes=&anio=&meses=6 — ingresos, gastos y
// resultado de los meses que terminan en el pedido
router.get('/evolucion', async (req, res) => {
  try {
    const { mes, anio } = periodoDe(req)
    const n = Math.min(Math.max(Number(req.query.meses) || 6, 1), 12)
    const meses = []
    for (let i = n - 1; i >= 0; i--) {
      const indice = anio * 12 + (mes - 1) - i
      meses.push({ anio: Math.floor(indice / 12), mes: (indice % 12) + 1 })
    }
    // De a uno: cada mes es varias consultas y la base es chica
    const resultado = []
    for (const m of meses) {
      const r = await resumenDelMes(m.mes, m.anio)
      resultado.push({
        mes: m.mes, anio: m.anio,
        ingresos: r.ingresos.total, gastos: r.gastos.total, neto: r.neto,
        sueldos: r.gastos.sueldos, egresos_caja: r.gastos.egresos_caja, cargados: r.gastos.cargados_total,
      })
    }
    res.json(resultado)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Evolución de ingresos últimos 6 meses (la usaba la pantalla anterior)
router.get('/ingresos-mensuales', async (req, res) => {
  try {
    const result = await Promise.all(ultimosMeses(6).map(async ({ mes, anio }) => {
      const total = await Cuota.sum('monto', { where: { mes, anio } })
      return { mes, anio, total: Number(total || 0) }
    }))
    res.json(result)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
