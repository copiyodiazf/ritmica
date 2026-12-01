import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Gasto from '../models/Gasto.js'
import { requireEstadisticas } from '../middleware/auth.js'
import { esFechaValida, partesDeFecha } from '../utils/fechas.js'
import { rangoDelMes, resumenDelMes } from '../utils/finanzas.js'

const router = Router()

// Los gastos del estudio son de la dirección, como las estadísticas
router.use(requireEstadisticas)

const MEDIOS = ['efectivo', 'transferencia', 'tarjeta', 'mercadopago', 'debito']
// Para proponer al cargar; se puede escribir cualquier otra
const CATEGORIAS = [
  'Alquiler', 'Servicios (luz, agua, gas)', 'Internet y teléfono', 'Limpieza',
  'Mantenimiento y arreglos', 'Vestuario y materiales', 'Publicidad',
  'Impuestos y tasas', 'Seguros', 'Contador y honorarios', 'Torneos y viajes', 'Otros',
]

const CAMPOS = ['fecha', 'categoria', 'descripcion', 'monto', 'medio_pago', 'fijo']
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) if (body[c] !== undefined) limpio[c] = body[c] === '' && c !== 'descripcion' ? null : body[c]
  return limpio
}

function errorEnGasto(d, completo) {
  if ((completo || d.fecha !== undefined) && !esFechaValida(d.fecha)) return 'La fecha no es válida.'
  if ((completo || d.categoria !== undefined) && !String(d.categoria || '').trim()) return 'Elegí o escribí la categoría.'
  if ((completo || d.monto !== undefined) && !(Number(d.monto) > 0)) return 'El monto tiene que ser mayor a cero.'
  if (d.medio_pago != null && !MEDIOS.includes(d.medio_pago)) return 'El medio de pago no es válido.'
  return null
}

function mesYAnio(req) {
  const mes = Number(req.query.mes ?? req.body?.mes)
  const anio = Number(req.query.anio ?? req.body?.anio)
  return mes >= 1 && mes <= 12 && anio >= 2000 ? { mes, anio } : null
}

// GET /api/gastos?mes=&anio= — los cargados del mes y los que se suman solos
router.get('/', async (req, res) => {
  try {
    const periodo = mesYAnio(req)
    if (!periodo) return res.status(400).json({ error: 'Falta el mes y el año.' })
    const { mes, anio } = periodo
    const [gastos, resumen, usadas] = await Promise.all([
      Gasto.findAll({ where: { fecha: { [Op.between]: rangoDelMes(mes, anio) } }, order: [['fecha', 'ASC'], ['id', 'ASC']] }),
      resumenDelMes(mes, anio),
      Gasto.findAll({ attributes: [[sequelize.fn('DISTINCT', sequelize.col('categoria')), 'categoria']], raw: true }),
    ])
    const categorias = [...new Set([...CATEGORIAS, ...usadas.map(u => u.categoria)])]
    res.json({ mes, anio, gastos, resumen, categorias })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

router.post('/', async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    const error = errorEnGasto(datos, true)
    if (error) return res.status(400).json({ error })
    datos.categoria = datos.categoria.trim()
    const g = await Gasto.create({ ...datos, creado_por: req.user.id })
    res.json(g)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.put('/:id', async (req, res) => {
  try {
    const gasto = await Gasto.findByPk(req.params.id)
    if (!gasto) return res.status(404).json({ error: 'Gasto no encontrado' })
    const datos = soloCampos(req.body)
    const error = errorEnGasto(datos, false)
    if (error) return res.status(400).json({ error })
    if (datos.categoria) datos.categoria = datos.categoria.trim()
    await gasto.update(datos)
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

router.delete('/:id', async (req, res) => {
  try {
    await Gasto.destroy({ where: { id: req.params.id } })
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/gastos/copiar-fijos { mes, anio } — trae los gastos fijos del mes
// anterior (alquiler, internet...) para no cargarlos a mano todos los meses.
// No trae dos veces el mismo: cada copia recuerda de cuál salió.
router.post('/copiar-fijos', async (req, res) => {
  try {
    const periodo = mesYAnio(req)
    if (!periodo) return res.status(400).json({ error: 'Falta el mes y el año.' })
    const { mes, anio } = periodo
    const anterior = mes === 1 ? { mes: 12, anio: anio - 1 } : { mes: mes - 1, anio }

    const [fijos, yaCopiados] = await Promise.all([
      Gasto.findAll({ where: { fijo: true, fecha: { [Op.between]: rangoDelMes(anterior.mes, anterior.anio) } } }),
      Gasto.findAll({ where: { copiado_de: { [Op.not]: null }, fecha: { [Op.between]: rangoDelMes(mes, anio) } }, attributes: ['copiado_de'] }),
    ])
    const copiados = new Set(yaCopiados.map(g => g.copiado_de))
    const ultimoDia = Number(rangoDelMes(mes, anio)[1].slice(8))

    const nuevos = fijos.filter(f => !copiados.has(f.id)).map(f => {
      // El mismo día del mes; el 31 cae en el último día de un mes más corto
      const dia = Math.min(partesDeFecha(f.fecha).dia, ultimoDia)
      return {
        fecha: `${anio}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`,
        categoria: f.categoria, descripcion: f.descripcion, monto: f.monto,
        medio_pago: f.medio_pago, fijo: true, copiado_de: f.id, creado_por: req.user.id,
      }
    })
    if (nuevos.length) await Gasto.bulkCreate(nuevos)
    res.json({ copiados: nuevos.length, fijos_del_mes_anterior: fijos.length })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
