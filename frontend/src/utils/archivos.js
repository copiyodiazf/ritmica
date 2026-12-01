import axios from 'axios'

// Comprobantes y fotos están en Cloudinary: la dirección guardada ya es la
// completa (https://res.cloudinary.com/...). Antes una foto apuntaba a /fotos/...
// del sitio de la pantalla y nunca se veía.
export function urlArchivo(ruta) {
  return ruta?.startsWith('https://') ? ruta : null
}

// Abre el comprobante de un pago. Una imagen se abre directo; un PDF necesita un
// enlace firmado que da el servidor (Cloudinary no entrega PDF por la dirección
// directa en esta cuenta).
export async function abrirComprobante(cuota) {
  const url = urlArchivo(cuota.comprobante)
  if (!url) return
  if (!/\.pdf$/i.test(url)) { window.open(url, '_blank', 'noopener'); return }
  // La pestaña se abre ya: abierta después de esperar al servidor, el navegador
  // la toma como ventana emergente y la bloquea.
  const pestania = window.open('', '_blank')
  try {
    const { data } = await axios.get(`/api/cuotas/${cuota.id}/comprobante`, {
      headers: { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` },
    })
    if (pestania) pestania.location = data.url
    else window.location.href = data.url
  } catch (err) {
    pestania?.close()
    alert(err.response?.data?.error || 'No se pudo abrir el comprobante')
  }
}

// Miniatura cuadrada para las fotos de los listados: Cloudinary la arma y la
// guarda. Sin esto, abrir Alumnas bajaba cada foto entera, y eso consume la
// cuota mensual de Cloudinary (la comparten varios sistemas).
export function miniatura(ruta, lado = 96) {
  const url = urlArchivo(ruta)
  if (!url || !url.includes('/image/upload/')) return url
  return url.replace('/image/upload/', `/image/upload/c_fill,w_${lado},h_${lado},f_auto,q_auto/`)
}

// Las direcciones viejas (/comprobantes/..., /fotos/...) eran archivos en el
// disco del servidor, que se borra en cada deploy: ya no existen.
export function archivoPerdido(ruta) {
  return !!ruta && !ruta.startsWith('https://')
}

// Achica la foto antes de subirla: una foto de celular pesa 3 a 5 MB y para
// leer un comprobante alcanza con 1600 px. Si no se puede (un PDF, un formato
// que el navegador no abre), se sube como está.
export function achicarImagen(file, { lado = 1600, calidad = 0.8 } = {}) {
  if (!file?.type?.startsWith('image/') || file.type === 'image/gif') return Promise.resolve(file)
  return new Promise((resolve) => {
    const url = URL.createObjectURL(file)
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      const escala = Math.min(1, lado / Math.max(img.naturalWidth, img.naturalHeight))
      if (escala === 1 && file.size < 600 * 1024) return resolve(file)
      const canvas = document.createElement('canvas')
      canvas.width  = Math.round(img.naturalWidth * escala)
      canvas.height = Math.round(img.naturalHeight * escala)
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height)
      canvas.toBlob((blob) => {
        if (!blob || blob.size >= file.size) return resolve(file)
        const nombre = (file.name || 'imagen').replace(/\.[^.]+$/, '') + '.jpg'
        resolve(new File([blob], nombre, { type: 'image/jpeg' }))
      }, 'image/jpeg', calidad)
    }
    img.onerror = () => { URL.revokeObjectURL(url); resolve(file) }
    img.src = url
  })
}
