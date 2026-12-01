import { Router } from 'express'
import { Op } from 'sequelize'
import { sequelize } from '../database.js'
import Alumna from '../models/Alumna.js'
import Actividad from '../models/Actividad.js'
import Sede from '../models/Sede.js'
import Profesora from '../models/Profesora.js'
import Cuota from '../models/Cuota.js'
import { requireAuth, requireGestion } from '../middleware/auth.js'
import { subida, subirArchivo, borrarArchivo, responderSiErrorDeArchivo } from '../utils/archivos.js'
import { actividadesDeProfe, alumnaIdsDeProfe } from '../utils/grupos.js'
import { diasHastaCumpleanios } from '../utils/fechas.js'

const router = Router()

const INCLUDE = [
  {
    model: Actividad, as: 'actividades',
    through: { attributes: [] },
    include: [
      { model: Sede,     as: 'sede',     attributes: ['id','nombre'] },
      { model: Profesora,as: 'profesora',attributes: ['id','nombre','apellido'] },
    ],
  },
]

// Lo que se carga desde el formulario de la alumna. Antes el cuerpo entraba
// entero: se podía mandar `activo: false` (borrarla de todos los listados) o
// cambiar la foto por cualquier dirección.
const CAMPOS = [
  'nombre','apellido','direccion','apodo','fecha_nacimiento','genero','documento',
  'telefono','telefono_emergencia','contacto_emergencia','correo','obra_social',
  'certificado_medico','vencimiento_certificado','estado','nro_cliente','ocupacion',
  'telefono_fijo','fecha_ingreso','canal_captacion','observacion','comentarios',
]
function soloCampos(body) {
  const limpio = {}
  for (const c of CAMPOS) {
    if (body[c] === undefined) continue
    // Las fechas y los enum vacíos van como NULL: MySQL rechaza '' en una fecha
    limpio[c] = body[c] === '' ? null : body[c]
  }
  return limpio
}

// La profesora solo ve y toca alumnas de sus grupos
async function rechazoParaProfe(req, alumna_id) {
  if (req.user.rol !== 'profesora') return null
  if (!req.user.profesora_id) return 'Tu usuario no está vinculado a una profesora.'
  const ids = await alumnaIdsDeProfe(req.user.profesora_id)
  return ids.includes(Number(alumna_id)) ? null : 'La alumna no pertenece a tus grupos'
}

// ── GET /api/alumnas ──────────────────────────────────────────────────────────
router.get('/', requireAuth, async (req, res) => {
  try {
    const { q, estado, actividad_id } = req.query
    const where = { activo: true }
    if (estado) where.estado = estado
    if (q) where[Op.or] = [
      { nombre:   { [Op.like]: `%${q}%` } },
      { apellido: { [Op.like]: `%${q}%` } },
      { documento:{ [Op.like]: `%${q}%` } },
    ]

    // Profesora: solo ve alumnas de sus grupos, con filtro de actividad opcional
    if (req.user.rol === 'profesora') {
      if (!req.user.profesora_id) return res.json([])
      const misActs = await actividadesDeProfe(req.user.profesora_id)
      // El filtro por grupo tiene que ser uno de los suyos: antes con
      // ?actividad_id= se listaban las alumnas de cualquier grupo del estudio.
      if (actividad_id && !misActs.includes(Number(actividad_id))) return res.json([])
      const actWhere = actividad_id ? { id: actividad_id } : { id: { [Op.in]: misActs } }
      const include = [{ ...INCLUDE[0], where: actWhere, required: true }]
      const alumnas = await Alumna.findAll({ where, include, order: [['apellido','ASC'],['nombre','ASC']] })
      return res.json(alumnas)
    }

    let include = INCLUDE
    if (actividad_id) {
      include = [{ ...INCLUDE[0], where: { id: actividad_id }, required: true }]
    }

    const alumnas = await Alumna.findAll({ where, include, order: [['apellido','ASC'],['nombre','ASC']] })
    res.json(alumnas)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/alumnas/cumpleanios ──────────────────────────────────────────────
router.get('/cumpleanios', requireAuth, async (req, res) => {
  try {
    const where = { activo: true, estado: 'activa', fecha_nacimiento: { [Op.not]: null } }
    if (req.user.rol === 'profesora') where.id = { [Op.in]: await alumnaIdsDeProfe(req.user.profesora_id) }
    const alumnas = await Alumna.findAll({
      where,
      attributes: ['id','nombre','apellido','fecha_nacimiento'],
      order: [['apellido','ASC']],
    })
    const proximas = alumnas.filter(a => {
      const dias = diasHastaCumpleanios(a.fecha_nacimiento)
      return dias !== null && dias <= 7
    })
    res.json(proximas)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── GET /api/alumnas/:id ──────────────────────────────────────────────────────
router.get('/:id', requireAuth, async (req, res) => {
  try {
    const alumna = await Alumna.findByPk(req.params.id, { include: INCLUDE })
    if (!alumna) return res.status(404).json({ error: 'No encontrada' })

    // Antes una profesora sin profesora vinculada se salteaba este control y
    // veía la ficha de cualquier alumna.
    const rechazo = await rechazoParaProfe(req, alumna.id)
    if (rechazo) return res.status(403).json({ error: 'Acceso denegado' })

    res.json(alumna)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/alumnas ─────────────────────────────────────────────────────────
router.post('/', requireAuth, async (req, res) => {
  try {
    const datos = soloCampos(req.body)
    if (!datos.nombre?.trim() || !datos.apellido?.trim()) return res.status(400).json({ error: 'Nombre y apellido son obligatorios' })

    let actividades = Array.isArray(req.body.actividades) ? req.body.actividades.map(Number) : []

    // La profesora elige en cuál de sus grupos va. Antes se la asignaba a todos
    // los grupos de la profesora: con dos grupos, la alumna aparecía en los dos.
    if (req.user.rol === 'profesora') {
      if (!req.user.profesora_id) return res.status(403).json({ error: 'Tu usuario no está vinculado a una profesora.' })
      const misIds = await actividadesDeProfe(req.user.profesora_id)
      if (!misIds.length) return res.status(400).json({ error: 'No tenés grupos asignados.' })
      actividades = actividades.filter(id => misIds.includes(id))
      if (!actividades.length) {
        if (misIds.length > 1) return res.status(400).json({ error: 'Elegí en qué grupo va la alumna.' })
        actividades = misIds
      }
    }

    const alumna = await sequelize.transaction(async (transaction) => {
      const nueva = await Alumna.create(datos, { transaction })
      if (actividades.length) await nueva.setActividades(actividades, { transaction })
      return nueva
    })

    const full = await Alumna.findByPk(alumna.id, { include: INCLUDE })
    res.json(full)
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ── PUT /api/alumnas/:id ──────────────────────────────────────────────────────
router.put('/:id', requireAuth, async (req, res) => {
  try {
    const alumna = await Alumna.findByPk(req.params.id)
    if (!alumna) return res.status(404).json({ error: 'Alumna no encontrada' })

    // Antes una profesora podía editar cualquier alumna del estudio.
    const rechazo = await rechazoParaProfe(req, alumna.id)
    if (rechazo) return res.status(403).json({ error: rechazo })

    const datos = soloCampos(req.body)
    if (datos.nombre !== undefined && !datos.nombre?.trim()) return res.status(400).json({ error: 'El nombre es obligatorio' })
    if (datos.apellido !== undefined && !datos.apellido?.trim()) return res.status(400).json({ error: 'El apellido es obligatorio' })

    await sequelize.transaction(async (transaction) => {
      await alumna.update(datos, { transaction })
      // La profesora no cambia la asignación de grupos desde acá (usa "Cambiar grupo")
      if (req.user.rol !== 'profesora' && Array.isArray(req.body.actividades)) {
        await alumna.setActividades(req.body.actividades.map(Number), { transaction })
      }
    })

    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// ── PUT /api/alumnas/:id/cambiar-grupo ───────────────────────────────────────
router.put('/:id/cambiar-grupo', requireAuth, async (req, res) => {
  try {
    const { actividad_id_nueva } = req.body
    if (!actividad_id_nueva) return res.status(400).json({ error: 'Elegí el grupo nuevo' })

    const alumna = await Alumna.findByPk(req.params.id, { include: INCLUDE })
    if (!alumna) return res.status(404).json({ error: 'Alumna no encontrada' })

    const actNueva = await Actividad.findOne({ where: { id: actividad_id_nueva, activo: true } })
    if (!actNueva) return res.status(404).json({ error: 'Grupo destino no encontrado' })

    if (req.user.rol === 'profesora') {
      // Profesora: solo mueve alumnas entre sus propios grupos. Antes podía
      // pasarla al grupo de otra profesora, y con eso cambiaba los sueldos.
      if (!req.user.profesora_id) return res.status(403).json({ error: 'Sin acceso' })
      const misActIds = await actividadesDeProfe(req.user.profesora_id)
      const alumnaEnMiGrupo = alumna.actividades?.some(a => misActIds.includes(a.id))
      if (!alumnaEnMiGrupo) return res.status(403).json({ error: 'La alumna no pertenece a tus grupos' })
      if (!misActIds.includes(actNueva.id)) return res.status(403).json({ error: 'Solo podés pasarla a uno de tus grupos' })
      // Quitar de los grupos de esta profesora y poner en el nuevo
      const otras = alumna.actividades.filter(a => !misActIds.includes(a.id)).map(a => a.id)
      await alumna.setActividades([...otras, actNueva.id])
    } else {
      // Admin / recepcion: reemplaza TODOS los grupos por el nuevo
      await alumna.setActividades([actNueva.id])
    }

    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── DELETE /api/alumnas/:id ───────────────────────────────────────────────────
// Para la que se cargó por error o repetida. Una alumna con pagos no se elimina:
// se perdería su historial (y con él, lo que muestran Sueldos y la caja). La que
// ya no viene se da de baja (Estado: Baja), que la saca de las listas y de las
// cuotas pendientes sin perder nada. Eliminar también es reversible: la alumna
// queda en la base marcada como inactiva.
router.delete('/:id', requireGestion, async (req, res) => {
  try {
    const alumna = await Alumna.findByPk(req.params.id)
    if (!alumna || !alumna.activo) return res.status(404).json({ error: 'Alumna no encontrada' })
    const pagos = await Cuota.count({ where: { alumna_id: alumna.id } })
    if (pagos) {
      return res.status(409).json({
        error: `${alumna.nombre} ${alumna.apellido} tiene ${pagos} ${pagos === 1 ? 'pago registrado' : 'pagos registrados'}: si se elimina, se pierde su historial. ` +
          'Si ya no viene, dala de baja: en Estado elegí "Baja" y tocá Actualizar.',
        tiene_pagos: true,
      })
    }
    await alumna.update({ activo: false })
    res.json({ ok: true })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// ── POST /api/alumnas/:id/foto ────────────────────────────────────────────────
router.post('/:id/foto', requireAuth, subida.single('foto'), async (req, res) => {
  let nuevaFoto = null
  try {
    if (!req.file) return res.status(400).json({ error: 'No se recibió imagen' })
    if (!req.file.mimetype.startsWith('image/') || req.file.mimetype === 'image/svg+xml')
      return res.status(400).json({ error: 'La foto tiene que ser una imagen (JPG, PNG o WEBP).' })

    const alumna = await Alumna.findByPk(req.params.id)
    if (!alumna) return res.status(404).json({ error: 'Alumna no encontrada' })
    const rechazo = await rechazoParaProfe(req, alumna.id)
    if (rechazo) return res.status(403).json({ error: rechazo })

    const anterior = alumna.foto_public_id
    nuevaFoto = await subirArchivo(req.file, 'fotos')
    await alumna.update({ foto: nuevaFoto.url, foto_public_id: nuevaFoto.public_id })
    // La anterior se borra recién cuando la nueva quedó guardada
    await borrarArchivo(anterior, 'image')
    res.json({ url: nuevaFoto.url })
  } catch (err) {
    if (nuevaFoto) await borrarArchivo(nuevaFoto.public_id, nuevaFoto.resource_type)
    if (responderSiErrorDeArchivo(res, err)) return
    res.status(500).json({ error: err.message })
  }
})

export default router
