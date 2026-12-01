import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Cuota from '../models/Cuota.js'
import Alumna from '../models/Alumna.js'
import Actividad from '../models/Actividad.js'
import AlumnaActividad from '../models/AlumnaActividad.js'
import { requireAuth, requireGestion } from '../middleware/auth.js'
import { subida, validarArchivo, subirArchivo, borrarArchivo, responderSiErrorDeArchivo, urlParaVer } from '../utils/archivos.js'
import { alumnaIdsDeProfe, alumnaIdsDeActividad, actividadesPagablesPorProfe } from '../utils/grupos.js'
import { hoyArgentina, partesDeHoy, esFechaValida } from '../utils/fechas.js'

const router = Router()

const ALUMNA_INCLUDE = { model: Alumna, as: 'alumna', attributes: ['id','nombre','apellido','foto'] }

const MESES = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre']
const MEDIOS = ['efectivo','transferencia','tarjeta','mercadopago']

// Intersecta dos arrays de IDs (devuelve los que están en ambos)
function intersect(a, b) {
  const setB = new Set(b)
  return a.filter(x => setB.has(x))
}

// Deja pasar solo los campos que se pueden cargar o editar desde el panel.
// Sin esto, el cuerpo del request entraba entero a Sequelize y se podía mandar,
// por ejemplo, un `id` propio para pisar otra cuota.
const CAMPOS_EDITABLES = [
  'alumna_id','mes','anio','tipo','monto','fecha_pago',
  'medio_pago','recibo_nro','observacion','actividad_id',
]
const OPCIONALES = ['recibo_nro','observacion','actividad_id']

// El pago puede llegar como JSON o como formulario con el comprobante adjunto;
// en el formulario todo es texto, y un campo vacío llega como ''.
function soloCamposEditables(body) {
  const limpio = {}
  for (const campo of CAMPOS_EDITABLES) {
    let v = body[campo]
    if (v === undefined) continue
    if (OPCIONALES.includes(campo) && (v === '' || v === 'null')) v = null
    limpio[campo] = v
  }
  return limpio
}

// Revisa lo que se va a guardar. Con `completo` exige todo lo obligatorio (alta);
// sin él solo revisa lo que vino (edición).
function errorEnCuota(d, completo) {
  const falta = c => completo && (d[c] === undefined || d[c] === null || d[c] === '')
  if (falta('alumna_id')) return 'Falta la alumna.'
  if (falta('monto') || (d.monto !== undefined && !(Number(d.monto) > 0))) return 'El monto tiene que ser mayor a cero.'
  if (falta('mes') || (d.mes !== undefined && !(Number.isInteger(Number(d.mes)) && d.mes >= 1 && d.mes <= 12))) return 'El mes no es válido.'
  if (falta('anio') || (d.anio !== undefined && !(Number.isInteger(Number(d.anio)) && d.anio >= 2000 && d.anio <= 2100))) return 'El año no es válido.'
  if (falta('fecha_pago') || (d.fecha_pago !== undefined && !esFechaValida(d.fecha_pago))) return 'La fecha de pago no es válida.'
  if (d.tipo !== undefined && !['cuota','inscripcion'].includes(d.tipo)) return 'El tipo de pago no es válido.'
  if (d.medio_pago !== undefined && !MEDIOS.includes(d.medio_pago)) return 'El medio de pago no es válido.'
  return null
}

// Una profesora solo carga pagos de alumnas de sus grupos, y solo para sus
// grupos o Danza Fusión. Devuelve el mensaje de rechazo, o null.
async function rechazoParaProfe(req, alumna_id, actividad_id) {
  if (req.user.rol !== 'profesora') return null
  if (!req.user.profesora_id) return 'Tu usuario no está vinculado a una profesora.'
  const ids = await alumnaIdsDeProfe(req.user.profesora_id)
  if (!ids.includes(Number(alumna_id))) return 'La alumna no pertenece a tu grupo'
  if (actividad_id) {
    const permitidas = await actividadesPagablesPorProfe(req.user.profesora_id)
    if (!permitidas.includes(Number(actividad_id))) return 'Ese grupo no es tuyo: solo podés cargar pagos de tus grupos o de Danza Fusión.'
  }
  return null
}

function fechaLegible(f) {
  const [a, m, d] = String(f).slice(0, 10).split('-')
  return `${d}/${m}/${a}`
}

// ¿Ya hay un pago de lo mismo? Pasa al reintentar después de un error, o cuando
// dos personas cargan el mismo pago. No se prohíbe —una cuota se puede pagar en
// dos partes—, pero se avisa y hay que confirmarlo.
async function pagoParecido(d) {
  const where = { alumna_id: d.alumna_id, anio: d.anio, tipo: d.tipo || 'cuota' }
  if (where.tipo === 'cuota') where.mes = d.mes
  if (d.actividad_id) where[Op.or] = [{ actividad_id: d.actividad_id }, { actividad_id: null }]
  return Cuota.findOne({ where, order: [['fecha_pago', 'DESC'], ['id', 'DESC']] })
}

function avisoDeRepetido(previo) {
  const periodo = previo.tipo === 'inscripcion' ? `la inscripción ${previo.anio}` : `${MESES[previo.mes - 1]} ${previo.anio}`
  const monto = Number(previo.monto).toLocaleString('es-AR')
  return `Ya hay un pago de ${periodo} para esta alumna: $${monto} del ${fechaLegible(previo.fecha_pago)}, en ${previo.medio_pago}. ` +
    'Si es otro pago (por ejemplo, el resto de la cuota), confirmalo.'
}

// ── GET /api/cuotas ───────────────────────────────────────────────────────────
router.get('/', requireAuth, async (req, res) => {
  try {
    const { mes, anio, alumna_id, fecha_desde, fecha_hasta, actividad_id, profesora_id: profIdFiltro } = req.query
    const where = {}

    if (fecha_desde || fecha_hasta) {
      // Fechas como texto: fecha_pago es una fecha sin hora, y comparar contra
      // un Date metía la zona horaria en el medio.
      where.fecha_pago = { [Op.between]: [fecha_desde || '2000-01-01', fecha_hasta || hoyArgentina()] }
    } else {
      if (mes)  where.mes  = mes
      if (anio) where.anio = anio
    }

    if (alumna_id) where.alumna_id = alumna_id

    let idsRestringidos = null

    if (actividad_id) {
      idsRestringidos = await alumnaIdsDeActividad(actividad_id)
    }

    if (profIdFiltro && req.user.rol !== 'profesora') {
      const ids = await alumnaIdsDeProfe(Number(profIdFiltro))
      idsRestringidos = idsRestringidos !== null ? intersect(idsRestringidos, ids) : ids
    }

    if (req.user.rol === 'profesora') {
      if (!req.user.profesora_id) return res.json([])
      const misIds = await alumnaIdsDeProfe(req.user.profesora_id)
      if (!misIds.length) return res.json([])
      idsRestringidos = idsRestringidos !== null ? intersect(idsRestringidos, misIds) : misIds
    }

    if (idsRestringidos !== null) {
      if (!idsRestringidos.length) return res.json([])
      if (alumna_id) {
        if (!idsRestringidos.includes(Number(alumna_id))) return res.json([])
        where.alumna_id = alumna_id
      } else {
        where.alumna_id = { [Op.in]: idsRestringidos }
      }
    }

    const cuotas = await Cuota.findAll({ where, include: [ALUMNA_INCLUDE], order: [['fecha_pago','DESC']] })
    res.json(cuotas)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/cuotas/vencidas ──────────────────────────────────────────────────
router.get('/vencidas', requireAuth, async (req, res) => {
  try {
    const { mes, anio } = partesDeHoy()

    // Solo la cuota mensual cuenta como "al día": antes cualquier pago del mes
    // servía, y una alumna que solo había pagado la inscripción figuraba al día.
    const pagadas    = await Cuota.findAll({ where: { mes, anio, tipo: 'cuota' }, attributes: ['alumna_id'] })
    const idsPagadas = pagadas.map(c => c.alumna_id)

    const whereAlumna = {
      activo: true,
      estado: 'activa',
      ...(idsPagadas.length ? { id: { [Op.notIn]: idsPagadas } } : {}),
    }

    let includeActs = [{ model: Actividad, as: 'actividades', attributes: ['id','nombre'], through: { attributes: [] } }]

    if (req.user.rol === 'profesora') {
      if (!req.user.profesora_id) return res.json({ mes, anio, alumnas: [] })
      const misIds = await alumnaIdsDeProfe(req.user.profesora_id)
      if (!misIds.length) return res.json({ mes, anio, alumnas: [] })
      whereAlumna.id = idsPagadas.length
        ? { [Op.and]: [{ [Op.notIn]: idsPagadas }, { [Op.in]: misIds }] }
        : { [Op.in]: misIds }
      includeActs = [{
        model: Actividad, as: 'actividades', attributes: ['id','nombre'], through: { attributes: [] },
        where: { [Op.or]: [{ profesora_id: req.user.profesora_id }, { profesora_id_2: req.user.profesora_id }], activo: true },
      }]
    }

    const alumnas = await Alumna.findAll({
      where: whereAlumna,
      attributes: ['id','nombre','apellido','foto'],
      include: includeActs,
      order: [['apellido','ASC']],
    })
    res.json({ mes, anio, alumnas })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/cuotas ──────────────────────────────────────────────────────────
// El comprobante viaja en el mismo pedido que el pago. Antes eran dos pedidos:
// si el segundo fallaba, el pago ya estaba guardado pero la pantalla decía
// "Error al guardar", y al reintentar quedaba cargado dos veces.
router.post('/', requireAuth, subida.single('comprobante'), async (req, res) => {
  const datos = soloCamposEditables(req.body)
  if (!datos.tipo) datos.tipo = 'cuota'

  const error = errorEnCuota(datos, true) || validarArchivo(req.file)
  if (error) return res.status(400).json({ error })

  let subido = null
  try {
    const alumna = await Alumna.findByPk(datos.alumna_id, { attributes: ['id'] })
    if (!alumna) return res.status(400).json({ error: 'La alumna no existe.' })
    if (datos.actividad_id && !(await Actividad.findByPk(datos.actividad_id, { attributes: ['id'] })))
      return res.status(400).json({ error: 'El grupo no existe.' })

    const rechazo = await rechazoParaProfe(req, datos.alumna_id, datos.actividad_id)
    if (rechazo) return res.status(403).json({ error: rechazo })

    const confirmado = ['1', 'true', true].includes(req.body.confirmar_duplicado)
    if (!confirmado) {
      const previo = await pagoParecido(datos)
      if (previo) return res.status(409).json({ error: avisoDeRepetido(previo), duplicado: true })
    }

    // El archivo se sube antes de abrir la transacción; si la base falla, se borra.
    if (req.file) subido = await subirArchivo(req.file, 'comprobantes')
    if (subido) {
      datos.comprobante = subido.url
      datos.comprobante_public_id = subido.public_id
      datos.comprobante_resource_type = subido.resource_type
    }

    const cuota = await sequelize.transaction(async (transaction) => {
      const nueva = await Cuota.create(datos, { transaction })

      // Si la cuota es para una actividad en la que la alumna no está inscripta, inscribirla
      if (datos.actividad_id) {
        const ya = await AlumnaActividad.findOne({
          where: { alumna_id: datos.alumna_id, actividad_id: datos.actividad_id }, transaction,
        })
        if (!ya) {
          await AlumnaActividad.create({
            alumna_id:    datos.alumna_id,
            actividad_id: datos.actividad_id,
            fecha_inicio: datos.fecha_pago || hoyArgentina(),
          }, { transaction })
        }
      }
      return nueva
    })

    res.json(cuota)
  } catch (err) {
    if (subido) await borrarArchivo(subido.public_id, subido.resource_type)
    if (responderSiErrorDeArchivo(res, err)) return
    res.status(400).json({ error: err.message })
  }
})

// ── GET /api/cuotas/:id/comprobante ──────────────────────────────────────────
// La dirección para abrir el comprobante (un PDF necesita un enlace firmado:
// ver urlParaVer en utils/archivos.js).
router.get('/:id/comprobante', requireAuth, async (req, res) => {
  try {
    const cuota = await Cuota.findByPk(req.params.id)
    if (!cuota?.comprobante) return res.status(404).json({ error: 'El pago no tiene comprobante' })
    const rechazo = await rechazoParaProfe(req, cuota.alumna_id, null)
    if (rechazo) return res.status(403).json({ error: rechazo })
    if (!cuota.comprobante.startsWith('https://'))
      return res.status(410).json({ error: 'Este comprobante se perdió (se guardaba en el disco del servidor). Se puede volver a adjuntar.' })
    res.json({ url: urlParaVer({ url: cuota.comprobante, public_id: cuota.comprobante_public_id, resource_type: cuota.comprobante_resource_type }) })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/cuotas/:id/comprobante ─────────────────────────────────────────
// Para adjuntarlo después (o volver a adjuntar uno que se perdió).
router.post('/:id/comprobante', requireAuth, subida.single('comprobante'), async (req, res) => {
  let subido = null
  try {
    if (!req.file) return res.status(400).json({ error: 'No se recibió el archivo' })
    const error = validarArchivo(req.file)
    if (error) return res.status(400).json({ error })

    const cuota = await Cuota.findByPk(req.params.id)
    if (!cuota) return res.status(404).json({ error: 'Cuota no encontrada' })
    const rechazo = await rechazoParaProfe(req, cuota.alumna_id, null)
    if (rechazo) return res.status(403).json({ error: rechazo })

    const anterior = { public_id: cuota.comprobante_public_id, resource_type: cuota.comprobante_resource_type }
    subido = await subirArchivo(req.file, 'comprobantes')
    await cuota.update({
      comprobante: subido.url,
      comprobante_public_id: subido.public_id,
      comprobante_resource_type: subido.resource_type,
    })
    // El anterior se borra recién cuando el nuevo quedó guardado
    await borrarArchivo(anterior.public_id, anterior.resource_type)
    res.json({ url: subido.url })
  } catch (err) {
    if (subido) await borrarArchivo(subido.public_id, subido.resource_type)
    if (responderSiErrorDeArchivo(res, err)) return
    res.status(500).json({ error: err.message })
  }
})

// ── PUT /api/cuotas/:id ───────────────────────────────────────────────────────
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const cuota = await Cuota.findByPk(req.params.id)
    if (!cuota) return res.status(404).json({ error: 'Cuota no encontrada' })

    const datos = soloCamposEditables(req.body)
    const error = errorEnCuota(datos, false)
    if (error) return res.status(400).json({ error })
    if (datos.actividad_id && !(await Actividad.findByPk(datos.actividad_id, { attributes: ['id'] })))
      return res.status(400).json({ error: 'El grupo no existe.' })

    // Una profesora solo puede tocar cuotas de alumnas de sus grupos, igual que
    // en el POST. Antes acá no se validaba nada y podía editar cualquier cuota
    // del estudio, incluido el monto y a qué alumna pertenece.
    if (req.user.rol === 'profesora') {
      const rechazo = await rechazoParaProfe(req, cuota.alumna_id, datos.actividad_id)
        || (datos.alumna_id !== undefined && await rechazoParaProfe(req, datos.alumna_id, null))
      if (rechazo) return res.status(403).json({ error: rechazo })
    }

    await cuota.update(datos)
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ── DELETE /api/cuotas/:id (solo admin/recepcion) ─────────────────────────────
router.delete('/:id', requireGestion, async (req, res) => {
  try {
    const cuota = await Cuota.findByPk(req.params.id)
    if (!cuota) return res.json({ ok: true })
    await cuota.destroy()
    // Después de borrar el pago: si el borrado fallara, el comprobante seguiría ahí
    await borrarArchivo(cuota.comprobante_public_id, cuota.comprobante_resource_type)
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

export default router
