import { Router } from 'express'
import Cuota from '../models/Cuota.js'
import Egreso from '../models/Egreso.js'
import Alumna from '../models/Alumna.js'
import { requireGestion } from '../middleware/auth.js'
import { hoyArgentina, esFechaValida } from '../utils/fechas.js'

const router = Router()

// La caja es de administración y recepción. Antes cualquier usuario con sesión
// —también una profesora— veía lo cobrado del día en todo el estudio y podía
// cargar o borrar egresos.
router.use(requireGestion)

const CAMPOS = ['categoria', 'descripcion', 'monto', 'fecha', 'medio_pago']
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) if (body[c] !== undefined) limpio[c] = body[c]
  return limpio
}

function errorEnEgreso(d, completo) {
  if ((completo || d.categoria !== undefined) && !d.categoria?.trim()) return 'La categoría es obligatoria.'
  if ((completo || d.monto !== undefined) && !(Number(d.monto) > 0)) return 'El monto tiene que ser mayor a cero.'
  if ((completo || d.fecha !== undefined) && !esFechaValida(d.fecha)) return 'La fecha no es válida.'
  return null
}

// Resumen del día
router.get('/resumen', async (req, res) => {
  try {
    const fecha = req.query.fecha || hoyArgentina()
    const [cuotas, egresos] = await Promise.all([
      Cuota.findAll({
        where: { fecha_pago: fecha },
        include: [{ model: Alumna, as: 'alumna', attributes: ['id','nombre','apellido'] }],
      }),
      Egreso.findAll({ where: { fecha } }),
    ])
    const totalCuotas  = cuotas.reduce((s,c) => s + Number(c.monto), 0)
    const totalEgresos = egresos.reduce((s,e) => s + Number(e.monto), 0)
    res.json({ fecha, cuotas, egresos, totalCuotas, totalEgresos, saldo: totalCuotas - totalEgresos })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// Registrar egreso
router.post('/egresos', async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    const error = errorEnEgreso(datos, true)
    if (error) return res.status(400).json({ error })
    const e = await Egreso.create(datos)
    res.json(e)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.put('/egresos/:id', async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    const error = errorEnEgreso(datos, false)
    if (error) return res.status(400).json({ error })
    await Egreso.update(datos, { where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.delete('/egresos/:id', async (req, res) => {
  try {
    await Egreso.destroy({ where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
