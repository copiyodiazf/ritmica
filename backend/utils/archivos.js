import multer from 'multer'
import { v2 as cloudinary } from 'cloudinary'
import dotenv from 'dotenv'
dotenv.config()

// Comprobantes de pago y fotos de alumnas van a Cloudinary, la misma cuenta que
// usan los otros sistemas (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY,
// CLOUDINARY_API_SECRET).
//
// Antes se guardaban en el disco del servidor de Render, que se borra en cada
// deploy y en cada reinicio: los comprobantes desaparecían y la cuota quedaba
// apuntando a un archivo que ya no existía (en mayo había 168). Guardarlos en
// la base tampoco iba: el plan gratis de Aiven tiene 1 GB, y unos 250
// comprobantes por mes lo llenaban en un año.
//
// El nombre en Cloudinary es al azar (sin el nombre del archivo original): la
// dirección no se puede adivinar, y el sistema solo se la da a quien puede ver
// a esa alumna.
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key:    process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

export function cloudinaryConfigurado() {
  return Boolean(process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET)
}

// Lo que se acepta subir. Sin SVG ni HTML: podrían llevar código.
const TIPOS_PERMITIDOS = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif', 'application/pdf']

export const MAX_MB = 10

// En memoria: el archivo va directo a Cloudinary, no al disco.
export const subida = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_MB * 1024 * 1024 },
})

export function validarArchivo(file) {
  if (!file) return null
  if (!TIPOS_PERMITIDOS.includes(file.mimetype)) {
    return 'El comprobante tiene que ser una imagen (JPG, PNG, WEBP) o un PDF.'
  }
  return null
}

// Error de configuración: se contesta con su mensaje y su código
export class ArchivoError extends Error {
  constructor(mensaje, status = 503) {
    super(mensaje)
    this.status = status
  }
}

// Sube el archivo. Se llama ANTES de abrir la transacción: si después la base
// falla, se borra con `borrarArchivo` (así no queda un archivo suelto ni un
// pago apuntando a nada).
export function subirArchivo(file, carpeta) {
  if (!cloudinaryConfigurado()) {
    return Promise.reject(new ArchivoError('No se pudo guardar el archivo: falta configurar Cloudinary en el servidor.'))
  }
  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      { folder: `ritmica/${carpeta}`, resource_type: 'auto' },
      (err, r) => {
        if (err) return reject(new ArchivoError(`No se pudo subir el archivo: ${err.message}`, 502))
        resolve({ url: r.secure_url, public_id: r.public_id, resource_type: r.resource_type })
      }
    )
    stream.end(file.buffer)
  })
}

// Borra un archivo de Cloudinary. Se llama DESPUÉS del commit (o para deshacer
// una subida si la base falló). Si falla, no frena nada: solo queda anotado.
export async function borrarArchivo(public_id, resource_type = 'image') {
  if (!public_id) return
  try {
    await cloudinary.uploader.destroy(public_id, { resource_type: resource_type || 'image', invalidate: true })
  } catch (err) {
    console.error('⚠️ No se pudo borrar el archivo en Cloudinary:', err.message)
  }
}

// Dirección para abrir un comprobante. Las imágenes se abren con su dirección
// de siempre. Los PDF no: la cuenta de Cloudinary (gratis) no entrega PDF por la
// dirección directa —contesta 401, tampoco subiéndolos como "raw"—, así que se
// pide un enlace de descarga firmado por la API, que vale unos minutos.
export function urlParaVer({ url, public_id, resource_type }) {
  if (!url) return null
  if (!public_id || !/\.pdf$/i.test(url)) return url
  return cloudinary.utils.private_download_url(public_id, 'pdf', {
    resource_type: resource_type || 'image',
    type: 'upload',
    expires_at: Math.floor(Date.now() / 1000) + 10 * 60,
  })
}

export function responderSiErrorDeArchivo(res, err) {
  if (err instanceof ArchivoError) {
    res.status(err.status).json({ error: err.message })
    return true
  }
  return false
}
