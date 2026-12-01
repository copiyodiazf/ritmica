import jwt from 'jsonwebtoken'
import Usuario from '../models/Usuario.js'

// La sesión es un token de 8 horas, pero el rol, la profesora vinculada y si
// el usuario sigue activo se leen de la base en cada pedido. Antes salían del
// token: un usuario dado de baja seguía entrando hasta que el token vencía, y
// un cambio de rol no se notaba hasta volver a iniciar sesión.
export async function requireAuth(req, res, next) {
  const header = req.headers.authorization
  if (!header?.startsWith('Bearer ')) return res.status(401).json({ error: 'No autorizado' })
  let datos
  try {
    datos = jwt.verify(header.slice(7), process.env.JWT_SECRET)
  } catch {
    return res.status(401).json({ error: 'La sesión venció. Volvé a iniciar sesión.' })
  }
  try {
    const usuario = await Usuario.findByPk(datos.id, { attributes: ['id', 'nombre', 'email', 'rol', 'profesora_id', 'activo', 've_estadisticas'] })
    if (!usuario || !usuario.activo) return res.status(401).json({ error: 'Tu usuario está dado de baja.' })
    req.user = {
      id: usuario.id, nombre: usuario.nombre, email: usuario.email, rol: usuario.rol,
      profesora_id: usuario.profesora_id, ve_estadisticas: !!usuario.ve_estadisticas,
    }
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }

  // El rol "lectura" existía en el menú pero el servidor no lo miraba: podía
  // cargar y borrar igual que recepción. Acá se corta cualquier cambio.
  if (req.user.rol === 'lectura' && req.method !== 'GET') {
    return res.status(403).json({ error: 'Tu usuario es de solo lectura.' })
  }
  next()
}

// Deja pasar solo a los roles indicados (después de requireAuth).
export function requireRol(...roles) {
  return (req, res, next) => {
    requireAuth(req, res, () => {
      if (!roles.includes(req.user.rol)) return res.status(403).json({ error: 'Tu usuario no tiene permiso para esto.' })
      next()
    })
  }
}

export const requireAdmin = requireRol('admin')

// El Dashboard: solo quien tiene el permiso de ver estadísticas (Eugenia), sea
// cual sea su rol. Antes lo veía cualquier administrador o usuario de lectura.
export function requireEstadisticas(req, res, next) {
  requireAuth(req, res, () => {
    if (!req.user.ve_estadisticas) return res.status(403).json({ error: 'Las estadísticas del estudio solo las ve la dirección.' })
    next()
  })
}

// Administración y recepción: lo que no es de una profesora (grupos, sedes,
// caja, sueldos). Antes cualquier usuario con sesión podía, por ejemplo,
// cambiarle la mensualidad a un grupo o borrar egresos de la caja.
export const requireGestion = requireRol('admin', 'recepcion')
