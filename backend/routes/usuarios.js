import { Router } from 'express'
import Usuario from '../models/Usuario.js'
import Profesora from '../models/Profesora.js'
import { requireAdmin } from '../middleware/auth.js'

const router = Router()

const ROLES = ['admin', 'recepcion', 'lectura', 'profesora']

// GET /api/usuarios — lista todos los usuarios con info de su profesora si aplica
router.get('/', requireAdmin, async (req, res) => {
  try {
    const usuarios = await Usuario.findAll({
      attributes: { exclude: ['password'] },
      order: [['nombre', 'ASC']],
    })
    // Adjuntar nombre de profesora cuando corresponde
    const profesoras = await Profesora.findAll({ attributes: ['id', 'nombre', 'apellido'] })
    const profeMap = Object.fromEntries(profesoras.map(p => [p.id, p]))
    const data = usuarios.map(u => ({
      ...u.toJSON(),
      profesora: u.profesora_id ? profeMap[u.profesora_id] || null : null,
      es_yo: u.id === req.user.id,
    }))
    res.json(data)
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// POST /api/usuarios — crear usuario (si es profesora, vincular profesora_id)
router.post('/', requireAdmin, async (req, res) => {
  try {
    const { nombre, email, password, rol, profesora_id } = req.body
    if (!nombre?.trim() || !email?.trim()) return res.status(400).json({ error: 'Nombre y email son obligatorios' })
    if (!password) return res.status(400).json({ error: 'La contraseña es obligatoria' })
    if (!ROLES.includes(rol)) return res.status(400).json({ error: 'El rol no es válido' })
    if (rol === 'profesora' && !profesora_id) return res.status(400).json({ error: 'Elegí la profesora vinculada' })
    if (req.body.ve_estadisticas && !req.user.ve_estadisticas)
      return res.status(403).json({ error: 'Solo quien ve las estadísticas puede dar ese permiso.' })
    const hash = await Usuario.hashPassword(password)
    const u = await Usuario.create({
      nombre,
      email: email.toLowerCase().trim(),
      password: hash,
      rol,
      profesora_id: rol === 'profesora' ? profesora_id : null,
      ve_estadisticas: !!req.body.ve_estadisticas,
    })
    res.json({ id: u.id, nombre: u.nombre, email: u.email, rol: u.rol, profesora_id: u.profesora_id })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

// PUT /api/usuarios/:id — editar usuario
router.put('/:id', requireAdmin, async (req, res) => {
  try {
    const usuario = await Usuario.findByPk(req.params.id)
    if (!usuario) return res.status(404).json({ error: 'Usuario no encontrado' })

    // Al usuario que ve las estadísticas solo lo toca alguien que también las ve:
    // si no, cualquier administrador le cambiaba la contraseña y entraba como ella.
    if (usuario.ve_estadisticas && !req.user.ve_estadisticas)
      return res.status(403).json({ error: 'Este usuario solo lo puede modificar la dirección.' })

    const { nombre, email, password, rol, profesora_id, activo } = req.body
    const data = {}
    if (nombre !== undefined) data.nombre = nombre
    if (email !== undefined) data.email = String(email).toLowerCase().trim()
    if (activo !== undefined) data.activo = !!activo
    if (password) data.password = await Usuario.hashPassword(password)

    // El rol y la profesora vinculada se tocan solo si vienen. Antes, el botón
    // de activar/desactivar mandaba solo `activo`, y como no venía el rol se
    // borraba la profesora vinculada: al reactivarla no veía ninguna alumna.
    if (rol !== undefined) {
      if (!ROLES.includes(rol)) return res.status(400).json({ error: 'El rol no es válido' })
      data.rol = rol
      if (rol !== 'profesora') data.profesora_id = null
    }
    if ((data.rol ?? usuario.rol) === 'profesora' && profesora_id !== undefined) {
      if (!profesora_id) return res.status(400).json({ error: 'Elegí la profesora vinculada' })
      data.profesora_id = profesora_id
    }

    // El permiso de ver las estadísticas lo da o lo saca solo quien ya lo tiene:
    // si dependiera del rol, cualquier administrador se lo podría dar a sí mismo.
    if (req.body.ve_estadisticas !== undefined && !!req.body.ve_estadisticas !== !!usuario.ve_estadisticas) {
      if (!req.user.ve_estadisticas) return res.status(403).json({ error: 'Solo quien ve las estadísticas puede dar o quitar ese permiso.' })
      if (usuario.id === req.user.id) return res.status(400).json({ error: 'No podés quitarte el permiso de ver las estadísticas: nadie más podría devolvértelo.' })
      data.ve_estadisticas = !!req.body.ve_estadisticas
    }

    // Que nadie se deje afuera a sí mismo
    if (usuario.id === req.user.id && (data.activo === false || (data.rol && data.rol !== 'admin')))
      return res.status(400).json({ error: 'No podés desactivarte ni sacarte el rol de administrador a vos mismo.' })

    await usuario.update(data)
    res.json({ ok: true })
  } catch (err) {
    res.status(400).json({ error: err.message })
  }
})

export default router
