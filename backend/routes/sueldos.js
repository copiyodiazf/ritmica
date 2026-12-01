import { Router } from 'express'
import { requireGestion } from '../middleware/auth.js'
import { liquidarMes } from '../utils/liquidacion.js'

const router = Router()

// GET /api/sueldos?mes=X&anio=Y — la cuenta está en utils/liquidacion.js
router.get('/', requireGestion, async (req, res) => {
  try {
    const mes  = Number(req.query.mes)
    const anio = Number(req.query.anio)
    if (!mes || !anio) return res.status(400).json({ error: 'mes y anio son requeridos' })

    const { cuotasConGrupo, actividades, ...liquidacion } = await liquidarMes(mes, anio)
    res.json(liquidacion)
  } catch (err) {
    console.error('sueldos error:', err.message)
    res.status(500).json({ error: err.message })
  }
})

export default router
