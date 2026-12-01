import { Router } from 'express'
import { sequelize } from '../database.js'
import Profesora from '../models/Profesora.js'
import { requireAuth, requireGestion } from '../middleware/auth.js'
import { leerHorarios } from '../utils/horarios.js'
import { pagoNuevo, rechazoPago } from '../utils/pagoProfesoras.js'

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
