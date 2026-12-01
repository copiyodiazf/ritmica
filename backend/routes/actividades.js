import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Actividad from '../models/Actividad.js'
import Sede from '../models/Sede.js'
import Profesora from '../models/Profesora.js'
import { requireAuth, requireGestion } from '../middleware/auth.js'
import { errorEnHorarios } from '../utils/horarios.js'

const router = Router()

// Campos del formulario de Grupos. Antes el cuerpo entraba entero y cualquier
// usuario con sesión —también una profesora— podía crear grupos o cambiarles la
// mensualidad y la profesora.
const CAMPOS = ['nombre','descripcion','capacidad','sede_id','profesora_id','profesora_id_2','horarios','mensualidad','activo']
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) {
    if (body[c] === undefined) continue
    limpio[c] = body[c] === '' ? null : body[c]
  }
  return limpio
}

function errorEnGrupo(d, completo) {
  if ((completo || d.nombre !== undefined) && !d.nombre?.trim()) return 'El nombre del grupo es obligatorio.'
  if ((completo || d.sede_id !== undefined) && !d.sede_id) return 'Elegí la sede.'
  if (d.mensualidad != null && !(Number(d.mensualidad) >= 0)) return 'La mensualidad no puede ser negativa.'
  if (d.profesora_id && d.profesora_id_2 && Number(d.profesora_id) === Number(d.profesora_id_2))
    return 'La segunda profesora tiene que ser otra.'
  return errorEnHorarios(d.horarios)
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const { sede_id } = req.query
    const where = { activo: true }
    if (sede_id) where.sede_id = sede_id
    // Profesora ve sus grupos + siempre Danza Fusión (para poder registrar ese pago)
    const pid = req.user.profesora_id
    if (req.user.rol === 'profesora') {
      if (!pid) return res.json([])
      where[Op.or] = [
        { profesora_id: pid },
        { profesora_id_2: pid },
        { nombre: { [Op.like]: '%Danza Fusi%' } },
      ]
    }
    const list = await Actividad.findAll({
      where,
      include: [
        { model: Sede,     as: 'sede',     attributes: ['id','nombre'] },
        { model: Profesora,as: 'profesora',attributes: ['id','nombre','apellido','abreviatura'] },
      ],
      order: [['nombre', 'ASC']],
    })
    // `mia` le dice a la pantalla de la profesora cuáles son sus grupos, para
    // no ofrecerle Danza Fusión en el filtro, el alta o "Cambiar grupo".
    res.json(list.map(a => ({
      ...a.toJSON(),
      mia: req.user.rol === 'profesora' ? (a.profesora_id === pid || a.profesora_id_2 === pid) : true,
    })))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Devuelve Danza Fusión (la crea si no existe) — sin filtro de rol
router.get('/danza-fusion', requireAuth, async (req, res) => {
  try {
    // Buscar sin filtrar por activo para encontrarla aunque esté desactivada
    let act = await Actividad.findOne({ where: { nombre: { [Op.like]: '%Danza Fusi%' } } })
    if (act) {
      // Reactivar si estaba inactiva
      if (!act.activo) await act.update({ activo: true })
    } else {
      // Buscar a Eugenia por nombre para no depender del ID hardcodeado
      const eugenia = await Profesora.findOne({ where: { nombre: { [Op.like]: '%Eugenia%' } } })
      const ref     = await Actividad.findOne({ where: { activo: true }, attributes: ['sede_id'] })
      act = await Actividad.create({
        nombre:       'Danza Fusión',
        descripcion:  'Clase de sábados a cargo de Eugenia Molina',
        sede_id:      ref?.sede_id || 1,
        profesora_id: eugenia?.id || null,
        capacidad:    30,
        mensualidad:  0,
        activo:       true,
      })
    }
    res.json(act)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/actividades/dados-de-baja — los grupos desactivados, para poder
// verlos y reactivarlos. Antes, al darlo de baja (🔒, sin confirmación), el
// grupo desaparecía de la pantalla y no había forma de volver atrás: nada se
// borraba, pero parecía borrado, y su profesora dejaba de ver esas alumnas.
router.get('/dados-de-baja', requireGestion, async (req, res) => {
  try {
    const grupos = await Actividad.findAll({
      where: { activo: false },
      include: [
        { model: Sede,     as: 'sede',     attributes: ['id','nombre'] },
        { model: Profesora,as: 'profesora',attributes: ['id','nombre','apellido'] },
      ],
      order: [['nombre', 'ASC']],
    })
    if (!grupos.length) return res.json([])
    const ids = grupos.map(g => g.id)
    // Cuántas alumnas siguen inscriptas y cuándo se cobró la última cuota del
    // grupo: ayuda a reconocer el que se dio de baja sin querer (tiene alumnas
    // y cobros recientes) de uno que ya no se usa.
    const [conteos] = await sequelize.query(`
      SELECT aa.actividad_id, COUNT(DISTINCT a.id) AS alumnas
      FROM alumna_actividades aa
      JOIN alumnas a ON a.id = aa.alumna_id AND a.activo = 1
      WHERE aa.actividad_id IN (?)
      GROUP BY aa.actividad_id`, { replacements: [ids] })
    const [ultimas] = await sequelize.query(`
      SELECT actividad_id, MAX(fecha_pago) AS ultima_cuota
      FROM cuotas WHERE actividad_id IN (?)
      GROUP BY actividad_id`, { replacements: [ids] })
    const alumnasDe = new Map(conteos.map(c => [c.actividad_id, Number(c.alumnas)]))
    const ultimaDe = new Map(ultimas.map(u => [u.actividad_id, u.ultima_cuota]))
    res.json(grupos.map(g => ({
      ...g.toJSON(),
      alumnas: alumnasDe.get(g.id) || 0,
      ultima_cuota: ultimaDe.get(g.id) || null,
    })))
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    const error = errorEnGrupo(datos, true)
    if (error) return res.status(400).json({ error })
    const a = await Actividad.create(datos)
    res.json(a)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.put('/:id', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    const error = errorEnGrupo(datos, false)
    if (error) return res.status(400).json({ error })
    // Por la instancia, no con Actividad.update(): así los horarios pasan por el
    // setter del modelo y se guardan como texto JSON limpio
    const grupo = await Actividad.findByPk(req.params.id)
    if (!grupo) return res.status(404).json({ error: 'Grupo no encontrado' })
    await grupo.update(datos)
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

export default router
