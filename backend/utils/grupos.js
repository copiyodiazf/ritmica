import { Op } from 'sequelize'
import Alumna from '../models/Alumna.js'
import Actividad from '../models/Actividad.js'

// Qué le toca a cada profesora. Estaba copiado en alumnas.js y cuotas.js, y en
// cada copia se olvidaba un control distinto.

const DONDE_ES_PROFE = pid => ({ [Op.or]: [{ profesora_id: pid }, { profesora_id_2: pid }] })

// Grupos activos que da la profesora (como titular o como segunda)
export async function actividadesDeProfe(profesora_id) {
  if (!profesora_id) return []
  const acts = await Actividad.findAll({ where: { ...DONDE_ES_PROFE(profesora_id), activo: true }, attributes: ['id'] })
  return acts.map(a => a.id)
}

// Alumnas activas que están en alguno de esos grupos
export async function alumnaIdsDeProfe(profesora_id) {
  if (!profesora_id) return []
  const alumnas = await Alumna.findAll({
    where: { activo: true },
    include: [{
      model: Actividad, as: 'actividades', required: true, attributes: [],
      where: { ...DONDE_ES_PROFE(profesora_id), activo: true },
    }],
    attributes: ['id'],
  })
  return alumnas.map(a => a.id)
}

export async function alumnaEsDeProfe(alumna_id, profesora_id) {
  const ids = await alumnaIdsDeProfe(profesora_id)
  return ids.includes(Number(alumna_id))
}

// Alumnas activas de un grupo
export async function alumnaIdsDeActividad(actividad_id) {
  const alumnas = await Alumna.findAll({
    where: { activo: true },
    include: [{ model: Actividad, as: 'actividades', where: { id: actividad_id }, required: true, through: { attributes: [] }, attributes: [] }],
    attributes: ['id'],
  })
  return alumnas.map(a => a.id)
}

// Danza Fusión se ofrece a todas al registrar un pago (es la clase de los
// sábados, abierta a alumnas de cualquier grupo).
export async function idDanzaFusion() {
  const act = await Actividad.findOne({ where: { nombre: { [Op.like]: '%Danza Fusi%' } }, attributes: ['id'] })
  return act?.id || null
}

// Grupos a los que una profesora puede cargarle un pago: los suyos y Danza Fusión
export async function actividadesPagablesPorProfe(profesora_id) {
  const [suyas, df] = await Promise.all([actividadesDeProfe(profesora_id), idDanzaFusion()])
  return df ? [...new Set([...suyas, df])] : suyas
}
