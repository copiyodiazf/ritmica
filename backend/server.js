import express from 'express'
import cors from 'cors'
import rateLimit from 'express-rate-limit'
import dotenv from 'dotenv'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
dotenv.config()

if (!process.env.JWT_SECRET) {
  console.error('✗ JWT_SECRET no definido.')
  process.exit(1)
}

import { sequelize } from './database.js'

// Modelos (importar en orden para respetar FK)
import './models/Usuario.js'
import './models/Sede.js'
import './models/Profesora.js'
import './models/Actividad.js'
import './models/Alumna.js'
import './models/AlumnaActividad.js'
import './models/Cuota.js'
import './models/Egreso.js'
import './models/Gasto.js'
import './models/GrupoProfesHistorial.js'
import Usuario from './models/Usuario.js'

// Rutas
import authRouter        from './routes/auth.js'
import sedesRouter       from './routes/sedes.js'
import profesorasRouter  from './routes/profesoras.js'
import actividadesRouter from './routes/actividades.js'
import alumnasRouter     from './routes/alumnas.js'
import cuotasRouter      from './routes/cuotas.js'
import cajaRouter        from './routes/caja.js'
import dashboardRouter   from './routes/dashboard.js'
import usuariosRouter    from './routes/usuarios.js'
import sueldosRouter     from './routes/sueldos.js'
import gastosRouter      from './routes/gastos.js'
import { MAX_MB, cloudinaryConfigurado } from './utils/archivos.js'

const app  = express()
const PORT = process.env.PORT || 3001

const allowedOrigins = process.env.ALLOWED_ORIGINS && process.env.ALLOWED_ORIGINS !== '*'
  ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim())
  : true

app.set('trust proxy', 1)
app.use(cors({ origin: allowedOrigins, credentials: true }))
app.use(express.json())

// Comprobantes y fotos van a Cloudinary (ver utils/archivos.js). Antes se
// servían desde public/ en el disco de Render, que se borra en cada deploy.

app.use('/api', rateLimit({
  windowMs: 60 * 1000, max: 200,
  standardHeaders: true, legacyHeaders: false,
  message: { error: 'Demasiadas peticiones. Intentá en un minuto.' },
}))

// API
app.use('/api/auth',        authRouter)
app.use('/api/sedes',       sedesRouter)
app.use('/api/profesoras',  profesorasRouter)
app.use('/api/actividades', actividadesRouter)
app.use('/api/alumnas',     alumnasRouter)
app.use('/api/cuotas',      cuotasRouter)
app.use('/api/caja',        cajaRouter)
app.use('/api/dashboard',   dashboardRouter)
app.use('/api/usuarios',    usuariosRouter)
app.use('/api/sueldos',     sueldosRouter)
app.use('/api/gastos',      gastosRouter)

app.get('/api/health', (req, res) => res.json({ status: 'ok', app: 'Santiago Rítmica API 🎀' }))
app.get('/ping', (req, res) => res.send('pong'))

// La página (frontend/dist), si está armada: así Rítmica es UN servicio de
// Render, con la página y la API en la misma dirección, como el Sistema de
// Compras (diciembre de 2026: la cuenta de Render tiene un tope de servicios).
// La página llama a /api de su misma dirección. Sin la carpeta (en desarrollo,
// o con la página en otro lado) el servidor contesta solo la API, como antes.
const PAGINA = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'frontend', 'dist')
if (fs.existsSync(path.join(PAGINA, 'index.html'))) {
  // Los archivos con código en el nombre se guardan en el navegador; index.html
  // no, para que después de publicar nadie siga con la versión vieja.
  app.use(express.static(PAGINA, {
    index: false,
    maxAge: '7d',
    setHeaders: (res, archivo) => { if (archivo.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache') },
  }))
  // Cualquier dirección que no sea de la API es una pantalla de la página (/pagos, F5).
  app.get(/^\/(?!api(\/|$)).*/, (req, res) => {
    res.setHeader('Cache-Control', 'no-cache')
    res.sendFile(path.join(PAGINA, 'index.html'))
  })
  console.log('🖥  Sirve también la página (frontend/dist)')
}

// Errores que no atendió ninguna ruta (un archivo muy pesado, un JSON mal
// armado): se contestan en JSON, que es lo que la pantalla sabe mostrar.
app.use((err, req, res, next) => {
  if (err?.code === 'LIMIT_FILE_SIZE') return res.status(400).json({ error: `El archivo pesa más de ${MAX_MB} MB.` })
  if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Los datos enviados no se pueden leer.' })
  console.error('Error no atendido:', err)
  res.status(500).json({ error: err?.message || 'Error del servidor' })
})

// Red de seguridad: Express 4 no atrapa los errores de las rutas async, y en
// Node un error así sin atender cierra el proceso. Varias rutas no tenían
// try/catch: un corte con la base tiraba el servidor entero.
process.on('unhandledRejection', (err) => {
  console.error('Promesa rechazada sin atender:', err)
})


// Solo cambios de ESTRUCTURA. Nada de tocar datos acá.
//
// Antes esta función también reasignaba profesoras, sedes, nombres de grupos y
// borraba filas de alumna_actividades. Como corre en cada arranque del servidor,
// pisaba en silencio todo lo que se cambiaba desde el panel: cada reinicio de
// Render devolvía los datos a los valores fijos del código. Esos arreglos eran
// de una sola vez y ya están aplicados en la base, así que se sacaron.
//
// Si hace falta corregir datos, se hace una vez con un script y no se deja acá.
async function migrar() {
  const colsMigrations = [
    { tabla: 'cuotas',      col: 'tipo',           sql: "ALTER TABLE cuotas ADD COLUMN tipo ENUM('cuota','inscripcion') NOT NULL DEFAULT 'cuota' AFTER anio" },
    { tabla: 'alumnas',     col: 'direccion',      sql: "ALTER TABLE alumnas ADD COLUMN direccion VARCHAR(255) NULL AFTER apellido" },
    { tabla: 'actividades', col: 'profesora_id_2', sql: "ALTER TABLE actividades ADD COLUMN profesora_id_2 INT NULL AFTER profesora_id" },
    { tabla: 'cuotas',      col: 'comprobante',    sql: "ALTER TABLE cuotas ADD COLUMN comprobante VARCHAR(500) NULL" },
    { tabla: 'cuotas',      col: 'actividad_id',   sql: "ALTER TABLE cuotas ADD COLUMN actividad_id INT NULL" },
    // Para poder borrar el archivo en Cloudinary cuando se borra el pago o se
    // reemplaza el comprobante (la dirección sola no alcanza).
    { tabla: 'cuotas',      col: 'comprobante_public_id',     sql: "ALTER TABLE cuotas ADD COLUMN comprobante_public_id VARCHAR(255) NULL" },
    { tabla: 'cuotas',      col: 'comprobante_resource_type', sql: "ALTER TABLE cuotas ADD COLUMN comprobante_resource_type VARCHAR(20) NULL" },
    { tabla: 'alumnas',     col: 'foto_public_id',            sql: "ALTER TABLE alumnas ADD COLUMN foto_public_id VARCHAR(255) NULL" },
    // El Dashboard es de Eugenia (la directora). El permiso se le da UNA vez, al
    // crear la columna; después lo maneja ella desde Usuarios.
    { tabla: 'usuarios',    col: 've_estadisticas',
      sql: "ALTER TABLE usuarios ADD COLUMN ve_estadisticas TINYINT(1) NOT NULL DEFAULT 0",
      despues: "UPDATE usuarios SET ve_estadisticas = 1 WHERE email = 'directora@ritmica.com' OR (nombre LIKE '%Eugenia%' AND nombre LIKE '%Molina%')" },
    // Eugenia es la dueña: no se le liquida porcentaje (lo definió José). Se
    // marca UNA vez, al crear la columna; después se cambia desde Profesoras.
    { tabla: 'profesoras',  col: 'cobra_porcentaje',
      sql: "ALTER TABLE profesoras ADD COLUMN cobra_porcentaje TINYINT(1) NOT NULL DEFAULT 1",
      despues: "UPDATE profesoras SET cobra_porcentaje = 0 WHERE nombre LIKE '%Eugenia%' AND apellido LIKE '%Molina%'" },
    // Monto fijo en vez de porcentaje (pedido de José, 11/11/2026). La que no
    // cobraba (cobra_porcentaje = 0) pasa a forma_pago 'no_cobra'.
    { tabla: 'profesoras',  col: 'forma_pago',
      sql: "ALTER TABLE profesoras ADD COLUMN forma_pago ENUM('porcentaje','monto_fijo','no_cobra') NOT NULL DEFAULT 'porcentaje'",
      despues: "UPDATE profesoras SET forma_pago = 'no_cobra' WHERE cobra_porcentaje = 0" },
    { tabla: 'profesoras',  col: 'monto_fijo',      sql: "ALTER TABLE profesoras ADD COLUMN monto_fijo DECIMAL(12,2) NULL" },
    { tabla: 'profesoras',  col: 'frecuencia_pago', sql: "ALTER TABLE profesoras ADD COLUMN frecuencia_pago ENUM('mensual','quincenal','semanal') NULL" },
  ]
  for (const m of colsMigrations) {
    const [[existe]] = await sequelize.query(`SHOW COLUMNS FROM ${m.tabla} LIKE '${m.col}'`)
    if (!existe) {
      await sequelize.query(m.sql)
      console.log(`✓ Migración columna: ${m.tabla}.${m.col}`)
      if (m.despues) {
        const [r] = await sequelize.query(m.despues)
        console.log(`  ${r.affectedRows ?? 0} fila(s) actualizada(s)`)
      }
    }
  }
}


async function start() {
  try {
    await sequelize.authenticate()
    console.log('✓ MySQL conectado')
    await sequelize.sync()
    console.log('✓ Tablas sincronizadas')

    await migrar()

    if (!cloudinaryConfigurado()) {
      console.warn('⚠ Faltan CLOUDINARY_CLOUD_NAME / CLOUDINARY_API_KEY / CLOUDINARY_API_SECRET: no se van a poder adjuntar comprobantes ni fotos.')
    }

    // Crear el admin solo si no existe Y si la contraseña viene por variable de
    // entorno. Antes estaba escrita en el código ('(la de fábrica)'), o sea que quedaba
    // en el repositorio y en todo el historial de git.
    const existe = await Usuario.findOne({ where: { email: 'admin@ritmica.com' } })
    if (!existe) {
      if (process.env.ADMIN_PASSWORD) {
        const hash = await Usuario.hashPassword(process.env.ADMIN_PASSWORD)
        await Usuario.create({ nombre: 'Administrador', email: 'admin@ritmica.com', password: hash, rol: 'admin' })
        console.log('✓ Usuario admin creado con la contraseña de ADMIN_PASSWORD')
      } else {
        console.warn('⚠ No hay usuario admin y ADMIN_PASSWORD no está definida: no se creó ninguno.')
      }
    }

    app.listen(PORT, () => console.log(`🎀 Santiago Rítmica API en http://localhost:${PORT}`))
  } catch (err) {
    console.error('✗ Error al iniciar:', err.message)
    process.exit(1)
  }
}

// Heartbeat DB
setInterval(async () => {
  try { await sequelize.query('SELECT 1') } catch {}
}, 4 * 60 * 1000)

start()
