import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Profesora from '../models/Profesora.js'
import Actividad from '../models/Actividad.js'
import Sede from '../models/Sede.js'
import Usuario from '../models/Usuario.js'
import GrupoProfesHistorial from '../models/GrupoProfesHistorial.js'
import { requireAuth, requireGestion, requireAdmin } from '../middleware/auth.js'
import { leerHorarios } from '../utils/horarios.js'
import { pagoNuevo, rechazoPago } from '../utils/pagoProfesoras.js'
import { partesDeHoy } from '../utils/fechas.js'
import { clave, leerMes, mesAnterior, mesSiguiente, mesTexto, ultimoCambio } from '../utils/profesDelMes.js'

const router = Router()

const CAMPOS = ['nombre', 'apellido', 'abreviatura', 'telefono', 'email', 'activo']
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) if (body[c] !== undefined) limpio[c] = body[c]
  return limpio
}

// La forma de pago (porcentaje, monto fijo o no cobra) decide qué liquida
// Sueldos y qué gasto ve el cuadro financiero: ver utils/pagoProfesoras.js,
// también para quién la puede cambiar.

router.get('/', requireAuth, async (req, res) => {
  try {
    const profesoras = await Profesora.findAll({ where: { activo: true }, order: [['apellido', 'ASC'], ['nombre', 'ASC']] })
    res.json(profesoras)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    if (!datos.nombre?.trim() || !datos.apellido?.trim()) return res.status(400).json({ error: 'Nombre y apellido son obligatorios.' })
    const pago = pagoNuevo(req.body)
    if (pago?.error) return res.status(400).json({ error: pago.error })
    const rechazo = rechazoPago(req.user, pago)
    if (rechazo) return res.status(403).json({ error: rechazo })
    const p = await Profesora.create({ ...datos, ...(pago || {}) })
    res.json(p)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ── Dar de baja = Eliminar, eligiendo quién se queda con sus grupos ──────────
// Antes el 🔒 de Profesoras la daba de baja sin preguntar: desaparecía de la
// pantalla (no había dónde verla ni cómo volver atrás) y sus grupos quedaban a
// cargo de una profesora que ya no estaba (01/12/2026: así desaparecieron Paula
// y Carolina Pallares). Ahora se elimina desde un formulario que pide, grupo por
// grupo, quién se hace cargo y desde qué mes; lo cobrado antes sigue siendo de
// ella en Sueldos (grupo_profes_historial).

const grupoDe = (g, id) => ({ esPrincipal: g.profesora_id === id, otra: g.profesora_id === id ? g.profesora_id_2 : g.profesora_id })

// GET /api/profesoras/dadas-de-baja — para verlas y reactivarlas. Dice si
// todavía figura a cargo de algún grupo activo (las del 🔒 viejo).
router.get('/dadas-de-baja', requireGestion, async (req, res) => {
  try {
    const profes = await Profesora.findAll({ where: { activo: false }, order: [['apellido', 'ASC'], ['nombre', 'ASC']] })
    if (!profes.length) return res.json([])
    const ids = profes.map(p => p.id)
    const grupos = await Actividad.findAll({
      where: { activo: true, [Op.or]: [{ profesora_id: { [Op.in]: ids } }, { profesora_id_2: { [Op.in]: ids } }] },
      attributes: ['id', 'nombre', 'profesora_id', 'profesora_id_2'], order: [['nombre', 'ASC']],
    })
    res.json(profes.map(p => ({
      ...p.toJSON(),
      grupos_a_cargo: grupos.filter(g => g.profesora_id === p.id || g.profesora_id_2 === p.id).map(g => ({ id: g.id, nombre: g.nombre })),
    })))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/profesoras/:id/para-eliminar — sus grupos activos, con quién los
// comparte, y desde qué mes se puede hacer el cambio.
router.get('/:id/para-eliminar', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const profe = await Profesora.findByPk(id)
    if (!profe) return res.status(404).json({ error: 'Profesora no encontrada' })
    const grupos = await Actividad.findAll({
      where: { activo: true, [Op.or]: [{ profesora_id: id }, { profesora_id_2: id }] },
      include: [{ model: Sede, as: 'sede', attributes: ['nombre'] }],
      order: [['nombre', 'ASC']],
    })
    const otrasIds = [...new Set(grupos.map(g => grupoDe(g, id).otra).filter(Boolean))]
    const otras = otrasIds.length ? await Profesora.findAll({ where: { id: { [Op.in]: otrasIds } }, attributes: ['id', 'nombre', 'apellido', 'activo'] }) : []
    const [conteos] = grupos.length ? await sequelize.query(`
      SELECT aa.actividad_id, COUNT(*) AS alumnas
      FROM alumna_actividades aa JOIN alumnas a ON a.id = aa.alumna_id
      WHERE aa.actividad_id IN (?) AND a.activo = 1
      GROUP BY aa.actividad_id`, { replacements: [grupos.map(g => g.id)] }) : [[]]
    const alumnasDe = new Map(conteos.map(c => [c.actividad_id, Number(c.alumnas)]))
    const lista = []
    for (const g of grupos) {
      const { otra } = grupoDe(g, id)
      const o = otras.find(x => x.id === otra)
      const ultimo = await ultimoCambio(g.id)
      lista.push({
        id: g.id, nombre: g.nombre, sede: g.sede?.nombre || null, alumnas: alumnasDe.get(g.id) || 0,
        otra: o ? { id: o.id, nombre: o.nombre, apellido: o.apellido, activo: !!o.activo } : null,
        // El cambio no puede empezar antes de un cambio anterior de ese grupo
        desde_minimo: ultimo ? mesSiguiente(ultimo) : null,
      })
    }
    res.json({ profesora: { id: profe.id, nombre: profe.nombre, apellido: profe.apellido, activo: !!profe.activo }, grupos: lista, hoy: partesDeHoy() })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/profesoras/:id/eliminar
// { desde: 'AAAA-MM', grupos: [{ actividad_id, reemplazo: <id de profesora> | 'sola' }] }
// 'sola' = el grupo compartido queda solo con la otra profesora.
// No se borra nada: la profesora queda dada de baja (se puede reactivar), su
// usuario para entrar se desactiva, y sus grupos pasan a la elegida desde ese
// mes. Lo cobrado hasta el mes anterior sigue liquidándose a ella.
router.post('/:id/eliminar', requireAdmin, async (req, res) => {
  try {
    const id = Number(req.params.id)
    const profe = await Profesora.findByPk(id)
    if (!profe) return res.status(404).json({ error: 'Profesora no encontrada' })
    if (!profe.activo) return res.status(400).json({ error: 'Esa profesora ya está dada de baja.' })

    const desde = leerMes(req.body?.desde)
    if (!desde) return res.status(400).json({ error: 'Elegí desde qué mes se hace cargo la nueva profesora.' })
    const hoy = partesDeHoy()
    if (clave(desde) > clave(mesSiguiente(hoy)) || clave(desde) < clave({ anio: hoy.anio - 1, mes: hoy.mes })) {
      return res.status(400).json({ error: 'El mes tiene que ser de este último año (o el que viene).' })
    }
    const hasta = mesAnterior(desde)

    const grupos = await Actividad.findAll({ where: { activo: true, [Op.or]: [{ profesora_id: id }, { profesora_id_2: id }] } })
    const elegido = new Map((Array.isArray(req.body?.grupos) ? req.body.grupos : []).map(g => [Number(g.actividad_id), g.reemplazo]))
    const activas = new Map((await Profesora.findAll({ where: { activo: true }, attributes: ['id', 'nombre', 'apellido'] })).map(p => [p.id, p]))

    const cambios = []
    for (const g of grupos) {
      const { esPrincipal, otra } = grupoDe(g, id)
      const r = elegido.get(g.id)
      if (r === undefined || r === null || r === '') return res.status(400).json({ error: `Elegí quién se hace cargo de «${g.nombre}».` })
      let nueva = null
      if (r === 'sola') {
        if (!otra) return res.status(400).json({ error: `«${g.nombre}» no es compartido: elegí una profesora.` })
      } else {
        nueva = Number(r)
        if (nueva === id || !activas.has(nueva)) return res.status(400).json({ error: `La profesora elegida para «${g.nombre}» no está activa.` })
        if (nueva === otra) return res.status(400).json({ error: `${activas.get(nueva).nombre} ya está en «${g.nombre}»: elegí que quede solo con ella.` })
      }
      const ultimo = await ultimoCambio(g.id)
      if (ultimo && clave(hasta) < clave(ultimo)) {
        return res.status(400).json({ error: `«${g.nombre}» ya cambió de profesora en ${mesTexto(mesSiguiente(ultimo))}: el cambio tiene que ser desde ese mes en adelante.` })
      }
      const despues = esPrincipal
        ? (nueva ? { profesora_id: nueva, profesora_id_2: g.profesora_id_2 } : { profesora_id: otra, profesora_id_2: null })
        : { profesora_id: g.profesora_id, profesora_id_2: nueva }
      cambios.push({ g, despues })
    }

    let usuarios = 0
    await sequelize.transaction(async (transaction) => {
      for (const { g, despues } of cambios) {
        await GrupoProfesHistorial.create({
          actividad_id: g.id, profesora_id: g.profesora_id, profesora_id_2: g.profesora_id_2,
          hasta_anio: hasta.anio, hasta_mes: hasta.mes,
          motivo: `Se eliminó a ${profe.nombre} ${profe.apellido}`, creado_por: req.user.id,
        }, { transaction })
        await g.update(despues, { transaction })
      }
      await profe.update({ activo: false }, { transaction })
      const [n] = await Usuario.update({ activo: false }, { where: { profesora_id: id, rol: 'profesora', activo: true }, transaction })
      usuarios = n
    })
    console.log(`🗑 Profesora eliminada: #${id} ${profe.nombre} ${profe.apellido} · ${cambios.length} grupo(s) cambiados desde ${desde.mes}/${desde.anio} · ${usuarios} usuario(s) desactivado(s)`)
    res.json({ ok: true, grupos: cambios.length, usuarios, desde })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/profesoras/:id — perfil con grupos y alumnas
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const id = Number(req.params.id)
    // Una profesora solo ve su propio perfil (con las alumnas de cada grupo)
    if (req.user.rol === 'profesora' && req.user.profesora_id !== id)
      return res.status(403).json({ error: 'Acceso denegado' })

    const profe = await Profesora.findByPk(id)
    if (!profe) return res.status(404).json({ error: 'No encontrada' })

    const [grupos] = await sequelize.query(`
      SELECT
        act.id,
        act.nombre,
        act.horarios,
        act.mensualidad,
        act.profesora_id,
        act.profesora_id_2,
        s.nombre AS sede_nombre,
        p2.nombre AS profe2_nombre,
        p2.apellido AS profe2_apellido
      FROM actividades act
      LEFT JOIN sedes s ON s.id = act.sede_id
      LEFT JOIN profesoras p2 ON p2.id = act.profesora_id_2
      WHERE act.activo = 1
        AND (act.profesora_id = ? OR act.profesora_id_2 = ?)
      ORDER BY act.nombre ASC
    `, { replacements: [id, id] })

    const gruposConAlumnas = await Promise.all(grupos.map(async (g) => {
      const [alumnas] = await sequelize.query(`
        SELECT a.id, a.nombre, a.apellido, a.estado, a.foto
        FROM alumnas a
        JOIN alumna_actividades aa ON aa.alumna_id = a.id
        WHERE aa.actividad_id = ? AND a.activo = 1
        ORDER BY a.apellido ASC, a.nombre ASC
      `, { replacements: [g.id] })

      return {
        id: g.id,
        nombre: g.nombre,
        // Consulta directa: el texto de la base no pasa por el modelo
        horarios: leerHorarios(g.horarios),
        mensualidad: g.mensualidad,
        sede: g.sede_nombre,
        compartido: g.profesora_id_2 != null,
        profe2: g.profesora_id_2 ? { nombre: g.profe2_nombre, apellido: g.profe2_apellido } : null,
        alumnas,
      }
    }))

    res.json({ ...profe.toJSON(), grupos: gruposConAlumnas })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.put('/:id', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    if (datos.nombre !== undefined && !datos.nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio.' })
    const profe = await Profesora.findByPk(req.params.id)
    if (!profe) return res.status(404).json({ error: 'Profesora no encontrada' })
    // Darla de baja es Eliminar (POST /:id/eliminar): ahí se elige quién se queda
    // con sus grupos. Por acá solo se reactiva.
    if (datos.activo !== undefined && !datos.activo && profe.activo) {
      return res.status(400).json({ error: 'Para dar de baja a una profesora usá «Eliminar»: ahí elegís quién se queda con sus grupos.' })
    }
    const pago = pagoNuevo(req.body, profe)
    if (pago?.error) return res.status(400).json({ error: pago.error })
    const rechazo = rechazoPago(req.user, pago, profe)
    if (rechazo) return res.status(403).json({ error: rechazo })
    await profe.update({ ...datos, ...(pago || {}) })
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

export default router
