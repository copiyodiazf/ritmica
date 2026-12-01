import { Router } from 'express'
import jwt from 'jsonwebtoken'
import Usuario from '../models/Usuario.js'
import { requireAuth } from '../middleware/auth.js'

const router = Router()

router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body
    if (!email || !password) return res.status(400).json({ error: 'Email y contraseña requeridos' })

    const user = await Usuario.findOne({ where: { email: email.toLowerCase().trim(), activo: true } })
    if (!user) return res.status(401).json({ error: 'Credenciales incorrectas' })

    const ok = await user.checkPassword(password)
    if (!ok) return res.status(401).json({ error: 'Credenciales incorrectas' })

    const token = jwt.sign(
      { id: user.id, nombre: user.nombre, email: user.email, rol: user.rol, profesora_id: user.profesora_id },
      process.env.JWT_SECRET,
      { expiresIn: '8h' }
    )
    res.json({ token, nombre: user.nombre, rol: user.rol, ve_estadisticas: user.ve_estadisticas })
  } catch (err) {
    res.status(500).json({ error: err.message })
  }
})

// GET /api/auth/yo — el usuario de la sesión, leído de la base. La pantalla lo
// pide al abrir para que el menú refleje un cambio de rol o de permisos sin
// tener que volver a iniciar sesión.
router.get('/yo', requireAuth, (req, res) => {
  const { nombre, rol, ve_estadisticas } = req.user
  res.json({ nombre, rol, ve_estadisticas })
})

export default router
