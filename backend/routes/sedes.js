import { Router } from 'express'
import Sede from '../models/Sede.js'
import { requireAuth, requireGestion } from '../middleware/auth.js'

const router = Router()

const CAMPOS = ['nombre', 'direccion', 'telefono', 'activo']
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) if (body[c] !== undefined) limpio[c] = body[c]
  return limpio
}

router.get('/', requireAuth, async (req, res) => {
  try {
    const sedes = await Sede.findAll({ order: [['nombre', 'ASC']] })
    res.json(sedes)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    if (!datos.nombre?.trim()) return res.status(400).json({ error: 'El nombre de la sede es obligatorio.' })
    const sede = await Sede.create(datos)
    res.json(sede)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.put('/:id', requireGestion, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    if (datos.nombre !== undefined && !datos.nombre?.trim()) return res.status(400).json({ error: 'El nombre de la sede es obligatorio.' })
    await Sede.update(datos, { where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

export default router
