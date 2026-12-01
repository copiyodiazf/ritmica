<template>
  <div class="p-6 lg:p-8">

    <!-- Header -->
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Alumnas</h1>
        <p class="font-body text-gray-500 mt-1">{{ alumnasFiltradas.length }} {{ esProfe ? 'en tus grupos' : 'alumnas' }}</p>
      </div>
      <div class="flex gap-2 flex-wrap">
        <button @click="exportarPDF" :disabled="exportando" class="btn-secondary flex items-center gap-2 text-sm">
          <span>📄</span> {{ exportando ? 'Generando...' : 'Exportar PDF' }}
        </button>
        <button v-if="!soloLectura" @click="abrirModalPagoGeneral" class="btn-secondary flex items-center gap-2 text-sm">
          <span>💳</span> Registrar pago
        </button>
        <button v-if="!soloLectura" @click="abrirModal()" class="btn-primary flex items-center gap-2">
          <span>+</span> Nueva alumna
        </button>
      </div>
    </div>

    <!-- Filtros -->
    <div class="flex flex-wrap gap-3 mb-6">
      <input v-model="busqueda" type="text" placeholder="Buscar por nombre o documento..." class="input max-w-xs" />
      <!-- Las de baja (las que ya no vienen) no se muestran salvo que se pidan -->
      <select v-model="filtroEstado" class="input w-52">
        <option value="">Sin las de baja</option>
        <option value="activa">Activa</option>
        <option value="visita">Visita</option>
        <option value="suspendida">Suspendida</option>
        <option value="baja">Baja (ya no vienen)</option>
        <option value="todas">Todas, también las de baja</option>
      </select>
      <select v-if="!esProfe || misGrupos.length > 1" v-model="filtroActividad" class="input w-52">
        <option value="">Todos los grupos</option>
        <option v-for="act in gruposParaElegir" :key="act.id" :value="act.id">{{ act.nombre }}</option>
      </select>
    </div>

    <!-- Tabla -->
    <div class="card overflow-hidden">
      <div v-if="cargando" class="text-center py-16 text-gray-400 font-body">Cargando...</div>
      <div v-else-if="!alumnasFiltradas.length" class="text-center py-16 text-gray-400 font-body">
        No se encontraron alumnas.
      </div>
      <div v-else class="overflow-x-auto">
        <table class="w-full">
          <thead>
            <tr class="border-b border-gray-100">
              <th class="text-left px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Alumna</th>
              <th class="text-left px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider hidden sm:table-cell">
                {{ esProfe ? 'Grupo' : 'Actividades' }}
              </th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Estado</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider hidden md:table-cell">Cuota</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="a in alumnasFiltradas"
              :key="a.id"
              class="border-b border-gray-50 hover:bg-gray-50 transition-colors"
            >
              <td class="px-6 py-4">
                <div class="flex items-center gap-3">
                  <div class="w-9 h-9 rounded-full overflow-hidden flex-shrink-0 bg-ritmica-rose flex items-center justify-center">
                    <img v-if="miniatura(a.foto)" :src="miniatura(a.foto)" class="w-full h-full object-cover" />
                    <span v-else class="text-ritmica-pink text-sm font-bold">{{ iniciales(a) }}</span>
                  </div>
                  <div>
                    <p class="font-body text-sm font-semibold text-gray-900">{{ a.apellido }}, {{ a.nombre }}</p>
                    <p v-if="a.fecha_nacimiento" class="font-body text-xs text-gray-400">{{ edad(a.fecha_nacimiento) }} años</p>
                  </div>
                </div>
              </td>
              <td class="px-6 py-4 hidden sm:table-cell">
                <div class="flex flex-wrap gap-1">
                  <span
                    v-for="act in a.actividades"
                    :key="act.id"
                    class="text-xs bg-ritmica-pink/10 text-ritmica-pink px-2 py-0.5 rounded-full font-body"
                  >{{ act.nombre }}</span>
                  <span v-if="!a.actividades?.length" class="text-xs text-gray-300 font-body">—</span>
                </div>
              </td>
              <td class="px-6 py-4 text-center">
                <span :class="badgeEstado(a.estado)">{{ a.estado }}</span>
              </td>
              <td class="px-6 py-4 text-center hidden md:table-cell">
                <span
                  class="text-xs font-body font-semibold px-2 py-1 rounded-full"
                  :class="cuotaPagada(a.id) ? 'bg-emerald-50 text-emerald-600' : 'bg-red-50 text-red-500'"
                >
                  {{ cuotaPagada(a.id) ? '✓ Al día' : '✗ Debe' }}
                </span>
              </td>
              <td class="px-6 py-4 text-center">
                <div class="flex items-center justify-center gap-1">
                  <RouterLink :to="`/alumnas/${a.id}`" class="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors text-sm">👁️</RouterLink>
                  <template v-if="!soloLectura">
                    <button @click="abrirModal(a)" class="p-2 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 transition-colors text-sm">✏️</button>
                    <button @click="registrarPago(a)" class="p-2 rounded-lg hover:bg-emerald-50 text-gray-400 hover:text-emerald-600 transition-colors text-sm">💳</button>
                    <button @click="abrirCambioGrupo(a)" class="p-2 rounded-lg hover:bg-blue-50 text-gray-400 hover:text-blue-600 transition-colors text-sm" title="Cambiar grupo">🔀</button>
                  </template>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <!-- ─── Modal crear/editar alumna ─────────────────────────────────────── -->
    <div v-if="modal" class="fixed inset-0 bg-black/60 z-50 flex items-start justify-center p-4 overflow-y-auto">
      <div class="bg-white rounded-2xl w-full max-w-2xl my-4">
        <div class="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 class="font-display text-xl font-bold text-ritmica-dark">
            {{ editando ? 'Editar alumna' : 'Nueva alumna' }}
          </h2>
          <button @click="cerrarModal" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>

        <div class="p-6 space-y-5">

          <!-- Grupo (solo profesora, solo al crear). Antes la alumna nueva quedaba
               en todos los grupos de la profesora. -->
          <div v-if="esProfe && !editando" class="flex items-center gap-3 bg-ritmica-rose border border-ritmica-pink/20 rounded-xl px-4 py-3">
            <span class="text-xl">🗓️</span>
            <div class="flex-1">
              <template v-if="misGrupos.length === 1">
                <p class="font-body text-sm font-semibold text-ritmica-dark">La alumna va a tu grupo</p>
                <p class="font-body text-xs text-gray-500">{{ misGrupos[0].nombre }}</p>
              </template>
              <template v-else>
                <label class="block font-body text-sm font-semibold text-ritmica-dark mb-1">¿En qué grupo va? *</label>
                <select v-model="grupoAlta" class="input">
                  <option value="">Elegí un grupo...</option>
                  <option v-for="act in misGrupos" :key="act.id" :value="act.id">{{ act.nombre }}</option>
                </select>
              </template>
            </div>
          </div>

          <!-- Datos personales -->
          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Nombre *</label>
              <input v-model="form.nombre" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Apellido *</label>
              <input v-model="form.apellido" type="text" class="input" />
            </div>
            <div class="col-span-2">
              <label class="block font-body text-xs text-gray-500 mb-1">Dirección</label>
              <input v-model="form.direccion" type="text" class="input" placeholder="Calle, número, barrio..." />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Apodo</label>
              <input v-model="form.apodo" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Estado</label>
              <select v-model="form.estado" class="input">
                <option value="activa">Activa</option>
                <option value="visita">Visita</option>
                <option value="baja">Baja</option>
                <option value="suspendida">Suspendida</option>
              </select>
              <p v-if="editando" class="font-body text-xs text-gray-400 mt-1">Si ya no viene, elegí "Baja": deja de aparecer en la lista y en las cuotas pendientes, y sus pagos quedan guardados.</p>
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Fecha de nacimiento</label>
              <input v-model="form.fecha_nacimiento" type="date" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Documento</label>
              <input v-model="form.documento" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Celular</label>
              <input v-model="form.telefono" type="tel" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Teléfono fijo</label>
              <input v-model="form.telefono_fijo" type="tel" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Correo</label>
              <input v-model="form.correo" type="email" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Fecha de ingreso</label>
              <input v-model="form.fecha_ingreso" type="date" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Contacto emergencia</label>
              <input v-model="form.contacto_emergencia" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Tel. emergencia</label>
              <input v-model="form.telefono_emergencia" type="tel" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Obra social</label>
              <input v-model="form.obra_social" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Vto. certificado médico</label>
              <input v-model="form.vencimiento_certificado" type="date" class="input" />
            </div>
            <div v-if="!esProfe" class="col-span-2">
              <label class="block font-body text-xs text-gray-500 mb-1">Canal de captación</label>
              <select v-model="form.canal_captacion" class="input">
                <option value="redes_sociales">Redes sociales</option>
                <option value="presencial">Presencial</option>
                <option value="flyers">Flyers / Afiches</option>
                <option value="recomendacion">Recomendación</option>
                <option value="otros">Otros</option>
              </select>
            </div>
          </div>

          <!-- Actividades (solo admin/recepcion) -->
          <div v-if="!esProfe">
            <label class="block font-body text-xs text-gray-500 mb-2">Actividades asignadas</label>
            <div class="grid grid-cols-2 gap-2 max-h-48 overflow-y-auto border border-gray-100 rounded-xl p-3">
              <label
                v-for="act in catalogo"
                :key="act.id"
                class="flex items-center gap-2 cursor-pointer p-2 rounded-lg hover:bg-ritmica-rose"
              >
                <input type="checkbox" :value="act.id" v-model="form.actividades" class="accent-ritmica-pink" />
                <span class="font-body text-sm text-gray-700">{{ act.nombre }}</span>
                <span class="font-body text-xs text-gray-400">· {{ act.sede?.nombre }}</span>
              </label>
            </div>
          </div>

          <div class="grid grid-cols-2 gap-4">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Observaciones</label>
              <textarea v-model="form.observacion" rows="2" class="input resize-none" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Comentarios</label>
              <textarea v-model="form.comentarios" rows="2" class="input resize-none" />
            </div>
          </div>
        </div>

        <p v-if="errorModal" class="text-red-500 text-sm font-body px-6 pb-2">{{ errorModal }}</p>

        <div class="flex gap-3 p-6 pt-0">
          <button @click="cerrarModal" class="btn-secondary flex-1">Cancelar</button>
          <button @click="guardar" :disabled="guardando" class="btn-primary flex-1">
            {{ guardando ? 'Guardando...' : (editando ? 'Actualizar' : 'Crear') }}
          </button>
        </div>
        <!-- Eliminar es para la que se cargó por error: con pagos, el servidor no lo deja y explica la baja -->
        <div v-if="editando && puedeEliminar" class="px-6 pb-6 -mt-2 text-center">
          <button @click="eliminarAlumna" class="font-body text-xs text-gray-400 hover:text-red-500 hover:underline">Eliminar alumna (solo si se cargó por error)</button>
        </div>
      </div>
    </div>

    <!-- ─── Modal pago ────────────────────────────────────────────────────── -->
    <ModalPago
      v-if="modalPago"
      :alumna="alumnaPago"
      :alumnas="alumnas"
      @cerrar="modalPago = false"
      @registrado="cargar"
    />

    <!-- ─── Modal cambiar grupo (solo profesoras) ────────────────────────────── -->
    <div v-if="modalCambioGrupo" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-sm p-6">
        <div class="flex justify-between items-center mb-4">
          <h2 class="font-display text-lg font-bold text-ritmica-dark">Cambiar grupo</h2>
          <button @click="modalCambioGrupo = false" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>
        <p class="font-body text-sm text-gray-600 mb-4">
          <span class="font-semibold">{{ alumnaParaCambio?.apellido }}, {{ alumnaParaCambio?.nombre }}</span><br/>
          <span class="text-xs text-gray-400">Grupo actual: {{ alumnaParaCambio?.actividades?.map(a => a.nombre).join(', ') || '—' }}</span>
        </p>
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Nuevo grupo</label>
          <select v-model="grupoDestino" class="input">
            <option value="">Seleccioná un grupo...</option>
            <option v-for="act in gruposParaElegir" :key="act.id" :value="act.id">{{ act.nombre }}</option>
          </select>
        </div>
        <p v-if="errorCambio" class="text-red-500 text-sm font-body mt-3">{{ errorCambio }}</p>
        <div class="flex gap-3 mt-5">
          <button @click="modalCambioGrupo = false" class="btn-secondary flex-1">Cancelar</button>
          <button @click="confirmarCambioGrupo" :disabled="!grupoDestino || guardandoCambio" class="btn-primary flex-1">
            {{ guardandoCambio ? 'Guardando...' : 'Confirmar' }}
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, watch, onMounted } from 'vue'
import axios from 'axios'
import { exportarAlumnasPDF } from '../utils/pdf.js'
import { edad } from '../utils/fechas.js'
import { miniatura } from '../utils/archivos.js'
import ModalPago from '../components/ModalPago.vue'

const rol    = localStorage.getItem('ritmica_rol') || ''
const esProfe = rol === 'profesora'
const soloLectura = rol === 'lectura'

const alumnas        = ref([])
const catalogo       = ref([])   // actividades (filtradas por backend si es profe)
const cuotasPagadas  = ref([])
const cargando        = ref(true)
const busqueda        = ref('')
const filtroEstado    = ref('')
const filtroActividad = ref('')
const modal          = ref(false)
const modalPago      = ref(false)
const alumnaPago     = ref(null)   // null = búsqueda libre en el modal de pago
const editando       = ref(null)
const guardando      = ref(false)
const errorModal     = ref('')
const exportando       = ref(false)
const modalCambioGrupo = ref(false)
const alumnaParaCambio = ref(null)
const grupoDestino     = ref('')
const errorCambio      = ref('')
const guardandoCambio  = ref(false)

// Los grupos de la profesora (el servidor marca `mia`). El catálogo de una
// profesora trae además Danza Fusión, para cobrarla, pero no es un grupo suyo:
// no va en el filtro, ni en el alta, ni en "Cambiar grupo".
const misGrupos = computed(() => catalogo.value.filter(a => a.mia !== false && a.activo !== false))
const gruposParaElegir = computed(() => esProfe ? misGrupos.value : catalogo.value)

async function exportarPDF() {
  exportando.value = true
  try {
    await exportarAlumnasPDF({
      alumnas: alumnasFiltradas.value,
      cuotasPagadas: cuotasPagadas.value,
      filtroEstado: filtroEstado.value,
    })
  } finally {
    exportando.value = false
  }
}

const formBase = () => ({
  nombre: '', apellido: '', apodo: '', estado: 'activa', direccion: '',
  fecha_nacimiento: '', documento: '', telefono: '', telefono_fijo: '',
  correo: '', fecha_ingreso: '', contacto_emergencia: '', telefono_emergencia: '',
  obra_social: '', vencimiento_certificado: '', canal_captacion: 'otros',
  observacion: '', comentarios: '', actividades: [],
})

const form = ref(formBase())

function headers()    { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }
function iniciales(a) { return `${a.nombre[0]}${a.apellido[0]}`.toUpperCase() }

function badgeEstado(e) {
  return { activa: 'badge-activa', visita: 'badge-visita', baja: 'badge-baja', suspendida: 'badge-suspendida' }[e] || 'badge-activa'
}

function cuotaPagada(id) { return cuotasPagadas.value.includes(id) }

const alumnasFiltradas = computed(() => {
  let list = alumnas.value
  if (!filtroEstado.value) list = list.filter(a => a.estado !== 'baja')
  else if (filtroEstado.value !== 'todas') list = list.filter(a => a.estado === filtroEstado.value)
  if (busqueda.value) {
    const q = busqueda.value.toLowerCase()
    list = list.filter(a =>
      a.nombre.toLowerCase().includes(q) ||
      a.apellido.toLowerCase().includes(q) ||
      (a.documento || '').includes(q)
    )
  }
  return list
})

async function cargar() {
  cargando.value = true
  try {
    const params = {}
    if (filtroActividad.value) params.actividad_id = filtroActividad.value
    const [al, act, venc] = await Promise.all([
      axios.get('/api/alumnas',         { headers: headers(), params }),
      axios.get('/api/actividades',     { headers: headers() }),
      axios.get('/api/cuotas/vencidas', { headers: headers() }),
    ])
    alumnas.value       = al.data
    catalogo.value      = act.data
    const idsBaja = venc.data.alumnas.map(a => a.id)
    cuotasPagadas.value = alumnas.value.filter(a => !idsBaja.includes(a.id)).map(a => a.id)
  } finally {
    cargando.value = false
  }
  // Garantiza que Danza Fusión exista en la DB; si no estaba en el catálogo, la agrega
  try {
    const { data } = await axios.get('/api/actividades/danza-fusion', { headers: headers() })
    if (data && !catalogo.value.find(a => a.id === data.id)) {
      catalogo.value = [...catalogo.value, { ...data, mia: !esProfe }]
    }
  } catch (e) {
    console.error('Danza Fusión no disponible:', e?.response?.data?.error || e.message)
  }
}

function abrirModal(a = null) {
  editando.value   = a
  errorModal.value = ''
  form.value = a ? {
    nombre: a.nombre, apellido: a.apellido, apodo: a.apodo || '',
    estado: a.estado, direccion: a.direccion || '',
    fecha_nacimiento: a.fecha_nacimiento || '',
    documento: a.documento || '', telefono: a.telefono || '',
    telefono_fijo: a.telefono_fijo || '', correo: a.correo || '',
    fecha_ingreso: a.fecha_ingreso || '',
    contacto_emergencia: a.contacto_emergencia || '',
    telefono_emergencia: a.telefono_emergencia || '',
    obra_social: a.obra_social || '',
    vencimiento_certificado: a.vencimiento_certificado || '',
    canal_captacion: a.canal_captacion || 'otros',
    observacion: a.observacion || '', comentarios: a.comentarios || '',
    actividades: a.actividades?.map(x => x.id) || [],
  } : formBase()
  // Profesora con un solo grupo: la alumna nueva va a ese, sin preguntar
  if (!a && esProfe && misGrupos.value.length === 1) form.value.actividades = [misGrupos.value[0].id]
  modal.value = true
}

function cerrarModal() { modal.value = false; editando.value = null }

// El <select> de la profesora elige un solo grupo; el servidor recibe la lista
const grupoAlta = computed({
  get: () => form.value.actividades[0] || '',
  set: (v) => { form.value.actividades = v ? [Number(v)] : [] },
})

async function guardar() {
  errorModal.value = ''
  if (!form.value.nombre.trim() || !form.value.apellido.trim()) {
    errorModal.value = 'Nombre y apellido son obligatorios'
    return
  }
  if (esProfe && !editando.value && !form.value.actividades.length) {
    errorModal.value = 'Elegí en qué grupo va la alumna'
    return
  }
  guardando.value = true
  try {
    if (editando.value) {
      await axios.put(`/api/alumnas/${editando.value.id}`, form.value, { headers: headers() })
    } else {
      await axios.post('/api/alumnas', form.value, { headers: headers() })
    }
    cerrarModal()
    await cargar()
  } catch (err) {
    errorModal.value = err.response?.data?.error || 'Error al guardar'
  } finally {
    guardando.value = false
  }
}

// Eliminar: administración y recepción (como en el servidor)
const puedeEliminar = ['admin', 'recepcion'].includes(rol)

async function eliminarAlumna() {
  const a = editando.value
  if (!confirm(`¿Eliminar a ${a.nombre} ${a.apellido}?\n\nEs solo para una alumna cargada por error o repetida. Si ya no viene, mejor dala de baja (Estado: Baja).`)) return
  try {
    await axios.delete(`/api/alumnas/${a.id}`, { headers: headers() })
    cerrarModal()
    await cargar()
  } catch (err) {
    // Con pagos no se elimina: el servidor explica cómo darla de baja
    errorModal.value = err.response?.data?.error || 'No se pudo eliminar la alumna'
  }
}

function registrarPago(a) {
  alumnaPago.value = a
  modalPago.value = true
}

function abrirModalPagoGeneral() {
  alumnaPago.value = null
  modalPago.value = true
}

function abrirCambioGrupo(a) {
  alumnaParaCambio.value = a
  grupoDestino.value = ''
  errorCambio.value = ''
  modalCambioGrupo.value = true
}

async function confirmarCambioGrupo() {
  errorCambio.value = ''
  guardandoCambio.value = true
  try {
    await axios.put(
      `/api/alumnas/${alumnaParaCambio.value.id}/cambiar-grupo`,
      { actividad_id_nueva: grupoDestino.value },
      { headers: headers() }
    )
    modalCambioGrupo.value = false
    await cargar()
  } catch (err) {
    errorCambio.value = err.response?.data?.error || 'Error al cambiar grupo'
  } finally {
    guardandoCambio.value = false
  }
}

watch(filtroActividad, cargar)

onMounted(cargar)
</script>
