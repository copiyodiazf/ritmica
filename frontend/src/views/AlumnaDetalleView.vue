<template>
  <div class="p-6 lg:p-8">
    <div class="flex items-center gap-3 mb-6">
      <RouterLink to="/alumnas" class="text-gray-400 hover:text-ritmica-pink transition-colors">← Volver</RouterLink>
    </div>

    <div v-if="cargando" class="text-center py-16 text-gray-400 font-body">Cargando...</div>
    <div v-else-if="errorCarga" class="text-center py-16 text-gray-400 font-body">{{ errorCarga }}</div>
    <template v-else-if="alumna">
      <!-- Header -->
      <div class="card p-6 mb-6 flex flex-col sm:flex-row gap-6 items-start">
        <!-- Foto -->
        <div class="relative flex-shrink-0">
          <div class="w-24 h-24 rounded-2xl overflow-hidden bg-ritmica-rose flex items-center justify-center">
            <img v-if="urlArchivo(alumna.foto)" :src="urlArchivo(alumna.foto)" class="w-full h-full object-cover" />
            <span v-else class="text-ritmica-pink text-3xl font-bold font-body">{{ iniciales }}</span>
          </div>
          <label v-if="!soloLectura" class="absolute -bottom-2 -right-2 bg-ritmica-pink text-white text-xs rounded-full w-7 h-7 flex items-center justify-center cursor-pointer hover:bg-ritmica-pink-dark transition-colors">
            {{ subiendoFoto ? '…' : '📷' }}
            <input type="file" accept="image/*" class="hidden" @change="subirFoto" />
          </label>
        </div>

        <!-- Info -->
        <div class="flex-1 min-w-0">
          <div class="flex items-start justify-between flex-wrap gap-2">
            <div>
              <h1 class="font-display text-2xl font-bold text-ritmica-dark">{{ alumna.apellido }}, {{ alumna.nombre }}</h1>
              <p v-if="alumna.apodo" class="font-body text-sm text-gray-400">"{{ alumna.apodo }}"</p>
            </div>
            <span :class="badgeEstado(alumna.estado)">{{ alumna.estado }}</span>
          </div>
          <div class="flex flex-wrap gap-4 mt-3 text-sm font-body text-gray-500">
            <span v-if="alumna.fecha_nacimiento">🎂 {{ edad(alumna.fecha_nacimiento) }} años ({{ alumna.fecha_nacimiento }})</span>
            <span v-if="alumna.telefono">📱 {{ alumna.telefono }}</span>
            <span v-if="alumna.correo">✉️ {{ alumna.correo }}</span>
          </div>
          <div class="flex flex-wrap gap-1 mt-3">
            <span v-for="act in alumna.actividades" :key="act.id" class="text-xs bg-ritmica-pink/10 text-ritmica-pink px-2.5 py-1 rounded-full font-body">
              {{ act.nombre }}
            </span>
          </div>
          <p v-if="errorFoto" class="text-red-500 text-xs font-body mt-2">{{ errorFoto }}</p>
        </div>
      </div>

      <!-- Tabs -->
      <div class="flex gap-1 mb-6 border-b border-gray-200">
        <button
          v-for="tab in tabs" :key="tab.id"
          @click="tabActivo = tab.id"
          class="px-4 py-2 font-body text-sm transition-colors border-b-2 -mb-px"
          :class="tabActivo === tab.id ? 'border-ritmica-pink text-ritmica-pink font-semibold' : 'border-transparent text-gray-500'"
        >{{ tab.label }}</button>
      </div>

      <!-- Tab: Datos personales -->
      <template v-if="tabActivo === 'datos'">
        <div class="card p-6 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div v-for="campo in camposPersonales" :key="campo.key">
            <p class="font-body text-xs text-gray-400 mb-0.5">{{ campo.label }}</p>
            <p class="font-body text-sm text-gray-800">{{ campo.format ? campo.format(alumna[campo.key]) : (alumna[campo.key] || '—') }}</p>
          </div>
          <div v-if="alumna.observacion" class="sm:col-span-2 lg:col-span-3">
            <p class="font-body text-xs text-gray-400 mb-0.5">Observaciones</p>
            <p class="font-body text-sm text-gray-800">{{ alumna.observacion }}</p>
          </div>
          <div v-if="alumna.comentarios" class="sm:col-span-2 lg:col-span-3">
            <p class="font-body text-xs text-gray-400 mb-0.5">Comentarios</p>
            <p class="font-body text-sm text-gray-800">{{ alumna.comentarios }}</p>
          </div>
        </div>
      </template>

      <!-- Tab: Pagos -->
      <template v-if="tabActivo === 'pagos'">
        <div class="flex justify-between items-center mb-4">
          <p class="font-body text-sm text-gray-500">Historial de cuotas</p>
          <button v-if="!soloLectura" @click="modalPago = true" class="btn-primary text-xs py-1.5 px-4">+ Registrar cuota</button>
        </div>
        <div class="card overflow-hidden">
          <div v-if="!cuotas.length" class="text-center py-8 text-gray-400 font-body text-sm">Sin pagos registrados.</div>
          <table v-else class="w-full">
            <thead>
              <tr class="border-b border-gray-100">
                <th class="text-left px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Período</th>
                <th class="text-right px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Monto</th>
                <th class="text-center px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Medio</th>
                <th class="text-center px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Fecha</th>
                <th class="text-center px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Comprobante</th>
                <th v-if="puedeBorrar" class="text-center px-6 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Acción</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="c in cuotas" :key="c.id" class="border-b border-gray-50 hover:bg-gray-50">
                <td class="px-6 py-3 font-body text-sm font-semibold">
                  <span v-if="c.tipo === 'inscripcion'" class="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold">Inscripción {{ c.anio }}</span>
                  <span v-else>{{ nombreMes(c.mes) }} {{ c.anio }}</span>
                </td>
                <td class="px-6 py-3 font-body text-sm text-right font-mono">${{ fmt(c.monto) }}</td>
                <td class="px-6 py-3 font-body text-xs text-center capitalize text-gray-500">{{ c.medio_pago }}</td>
                <td class="px-6 py-3 font-body text-xs text-center text-gray-500">{{ c.fecha_pago }}</td>
                <td class="px-6 py-3 font-body text-xs text-center">
                  <button v-if="urlArchivo(c.comprobante)" @click="abrirComprobante(c)" class="text-ritmica-pink hover:underline">📎 Ver</button>
                  <span v-else-if="archivoPerdido(c.comprobante)" class="text-amber-600" title="Se guardaba en el disco del servidor, que se borra en cada actualización. Se puede volver a adjuntar desde Pagos.">⚠️ Se perdió</span>
                  <span v-else class="text-gray-300">—</span>
                </td>
                <td v-if="puedeBorrar" class="px-6 py-3 text-center">
                  <button @click="eliminarCuota(c)" class="text-red-400 hover:text-red-600 text-sm">🗑️</button>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </template>
    </template>

    <!-- Modal pago -->
    <ModalPago
      v-if="modalPago"
      :alumna="alumna"
      @cerrar="modalPago = false"
      @registrado="cargarCuotas"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import axios from 'axios'
import { edad } from '../utils/fechas.js'
import { urlArchivo, archivoPerdido, achicarImagen, abrirComprobante } from '../utils/archivos.js'
import ModalPago from '../components/ModalPago.vue'

const route    = useRoute()
const alumna   = ref(null)
const cuotas   = ref([])
const cargando = ref(true)
const errorCarga = ref('')
const tabActivo= ref('datos')
const modalPago    = ref(false)
const subiendoFoto = ref(false)
const errorFoto    = ref('')

const rol = localStorage.getItem('ritmica_rol')
const soloLectura = rol === 'lectura'
// Borrar pagos es de administración y recepción (el servidor no deja a nadie más)
const puedeBorrar = ['admin', 'recepcion'].includes(rol)

const tabs = [
  { id:'datos', label:'Datos personales' },
  { id:'pagos', label:'Pagos' },
]

const CANAL_LABEL = { redes_sociales:'Redes sociales', presencial:'Presencial', flyers:'Flyers / Afiches', recomendacion:'Recomendación', otros:'Otros' }

const camposPersonales = [
  { key:'documento',               label:'Documento' },
  { key:'fecha_nacimiento',        label:'Fecha de nacimiento' },
  { key:'fecha_ingreso',           label:'Fecha de ingreso' },
  { key:'telefono',                label:'Celular' },
  { key:'telefono_fijo',           label:'Teléfono fijo' },
  { key:'correo',                  label:'Correo' },
  { key:'contacto_emergencia',     label:'Contacto emergencia' },
  { key:'telefono_emergencia',     label:'Tel. emergencia' },
  { key:'obra_social',             label:'Obra social' },
  { key:'vencimiento_certificado', label:'Vto. certificado médico' },
  { key:'canal_captacion',         label:'Canal de captación', format: v => CANAL_LABEL[v] || v },
]

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
function nombreMes(m) { return MESES[m-1] }
function fmt(n) { return Number(n||0).toLocaleString('es-AR') }
function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

const iniciales = computed(() => alumna.value ? `${alumna.value.nombre[0]}${alumna.value.apellido[0]}`.toUpperCase() : '' )

function badgeEstado(e) {
  const m = { activa:'badge-activa', visita:'badge-visita', baja:'badge-baja', suspendida:'badge-suspendida' }
  return m[e] || 'badge-activa'
}

async function cargarCuotas() {
  const { data } = await axios.get('/api/cuotas', { params: { alumna_id: route.params.id }, headers: headers() })
  cuotas.value = data
}

async function cargar() {
  try {
    const { data } = await axios.get(`/api/alumnas/${route.params.id}`, { headers: headers() })
    alumna.value = data
    await cargarCuotas()
  } catch (err) {
    errorCarga.value = err.response?.data?.error || 'No se pudo cargar la alumna'
  } finally {
    cargando.value = false
  }
}

async function subirFoto(e) {
  const file = e.target.files[0]
  if (!file) return
  errorFoto.value = ''
  subiendoFoto.value = true
  try {
    const fd = new FormData()
    fd.append('foto', await achicarImagen(file, { lado: 600 }))
    const { data } = await axios.post(`/api/alumnas/${route.params.id}/foto`, fd, { headers: headers() })
    alumna.value.foto = data.url
  } catch (err) {
    errorFoto.value = err.response?.data?.error || 'No se pudo subir la foto'
  } finally {
    subiendoFoto.value = false
  }
}

async function eliminarCuota(c) {
  if (!confirm('¿Eliminar este pago?')) return
  try {
    await axios.delete(`/api/cuotas/${c.id}`, { headers: headers() })
    cuotas.value = cuotas.value.filter(x => x.id !== c.id)
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo eliminar el pago')
  }
}

onMounted(cargar)
</script>
