<template>
  <div class="p-6 lg:p-8">

    <!-- Header -->
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Grupos</h1>
        <p class="font-body text-gray-500 mt-1">{{ actividadesFiltradas.length }} grupos activos</p>
      </div>
      <button @click="abrirModal()" class="btn-primary">+ Nuevo grupo</button>
    </div>

    <!-- Filtro por sede -->
    <div class="flex gap-2 mb-6 flex-wrap">
      <button
        v-for="s in [{ id:'', nombre:'Todos' }, ...sedes]" :key="s.id"
        @click="filtroSede = s.id"
        class="px-4 py-2 rounded-xl font-body text-sm transition-colors"
        :class="filtroSede === s.id
          ? 'bg-ritmica-pink text-white'
          : 'bg-white border border-gray-200 text-gray-600 hover:border-ritmica-pink'"
      >{{ s.nombre }}</button>
    </div>

    <!-- Cards -->
    <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      <div
        v-for="a in actividadesFiltradas" :key="a.id"
        class="card p-5 flex flex-col gap-3"
        :class="!a.activo ? 'opacity-50' : ''"
      >
        <!-- Nombre + monto -->
        <div class="flex items-start justify-between">
          <div>
            <p class="font-body font-bold text-gray-900">{{ a.nombre }}</p>
            <p class="font-body text-xs text-ritmica-pink mt-0.5">{{ a.sede?.nombre }}</p>
          </div>
          <span class="font-mono text-sm font-bold text-gray-900 whitespace-nowrap ml-2">${{ fmt(a.mensualidad) }}</span>
        </div>

        <!-- Profesoras -->
        <div class="space-y-1">
          <div v-if="a.profesora" class="flex items-center gap-2">
            <span class="text-xs bg-ritmica-rose text-ritmica-pink px-2 py-0.5 rounded-full font-body font-semibold">Prof. 1</span>
            <span class="font-body text-xs text-gray-700">{{ a.profesora.apellido }}, {{ a.profesora.nombre }}</span>
          </div>
          <div v-if="a.profesora2" class="flex items-center gap-2">
            <span class="text-xs bg-blue-50 text-blue-500 px-2 py-0.5 rounded-full font-body font-semibold">Prof. 2</span>
            <span class="font-body text-xs text-gray-700">{{ a.profesora2.apellido }}, {{ a.profesora2.nombre }}</span>
          </div>
          <p v-if="!a.profesora && !a.profesora2" class="font-body text-xs text-gray-300 italic">Sin profesora asignada</p>
        </div>

        <!-- Horarios -->
        <div v-if="a.horarios?.length" class="flex flex-wrap gap-1">
          <span
            v-for="(h, i) in a.horarios" :key="i"
            class="text-xs bg-gray-100 text-gray-600 px-2 py-0.5 rounded-full font-body"
          >{{ h.dia }} {{ h.hora_inicio }}–{{ h.hora_fin }}</span>
        </div>

        <!-- Footer -->
        <div class="flex justify-between items-center pt-2 border-t border-gray-100 mt-auto">
          <span class="font-body text-xs text-gray-400">Cap. {{ a.capacidad }}</span>
          <div class="flex gap-1">
            <button @click="abrirModal(a)" class="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 text-sm" title="Editar">✏️</button>
            <!-- Antes era un 🔒 sin confirmación: se tocaba sin querer y el grupo desaparecía -->
            <button v-if="puedeGestionar" @click="darDeBaja(a)" class="px-2 py-1 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-500 text-xs font-body" title="Dar de baja el grupo">Dar de baja</button>
          </div>
        </div>
      </div>

      <div v-if="!actividadesFiltradas.length" class="col-span-full text-center py-16 text-gray-400 font-body">
        No hay grupos para mostrar.
      </div>
    </div>

    <!-- Grupos dados de baja: se ven y se reactivan. Antes desaparecían y no había vuelta atrás. -->
    <div v-if="puedeGestionar && dadosDeBaja.length" class="mt-10">
      <button @click="verBajas = !verBajas" class="flex items-center gap-2 font-body text-sm font-semibold text-gray-600 hover:text-ritmica-pink">
        <span>{{ verBajas ? '▾' : '▸' }}</span>
        Grupos dados de baja ({{ dadosDeBaja.length }})
      </button>
      <template v-if="verBajas">
        <p class="font-body text-xs text-gray-400 mt-1 mb-4">
          No se borró nada: sus alumnas y sus pagos siguen cargados. Al reactivar un grupo vuelve a aparecer en todas las listas y su profesora vuelve a ver a sus alumnas.
        </p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div v-for="a in dadosDeBaja" :key="a.id" class="card p-5 flex flex-col gap-2 border border-dashed border-gray-300">
            <div>
              <p class="font-body font-bold text-gray-700">{{ a.nombre }}</p>
              <p class="font-body text-xs text-gray-400 mt-0.5">
                {{ a.sede?.nombre }}<span v-if="a.profesora"> · {{ a.profesora.apellido }}, {{ a.profesora.nombre }}</span>
              </p>
            </div>
            <p class="font-body text-xs text-gray-500">
              {{ a.alumnas }} {{ a.alumnas === 1 ? 'alumna inscripta' : 'alumnas inscriptas' }}<span v-if="a.ultima_cuota"> · última cuota cobrada el {{ fechaCorta(a.ultima_cuota) }}</span>
            </p>
            <button @click="reactivar(a)" :disabled="reactivando === a.id" class="btn-primary text-xs py-1.5 px-4 mt-1 self-start">
              {{ reactivando === a.id ? 'Reactivando...' : 'Reactivar' }}
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Modal crear/editar -->
    <div v-if="modal" class="fixed inset-0 bg-black/60 z-50 flex items-start justify-center p-4 overflow-y-auto">
      <div class="bg-white rounded-2xl w-full max-w-lg my-4">
        <div class="flex justify-between items-center p-6 border-b border-gray-100">
          <h2 class="font-display text-xl font-bold text-ritmica-dark">{{ editando ? 'Editar grupo' : 'Nuevo grupo' }}</h2>
          <button @click="modal = false" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>

        <div class="p-6 space-y-4">

          <!-- Nombre -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Nombre *</label>
            <input v-model="form.nombre" type="text" placeholder="Ej: Rítmica Grupo 3A" class="input" />
          </div>

          <!-- Sede + Mensualidad -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Sede *</label>
              <select v-model.number="form.sede_id" class="input">
                <option value="">Seleccionar...</option>
                <option v-for="s in sedes" :key="s.id" :value="s.id">{{ s.nombre }}</option>
              </select>
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Mensualidad $</label>
              <input v-model.number="form.mensualidad" type="number" min="0" step="100" class="input" />
            </div>
          </div>

          <!-- Profesoras -->
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Profesora principal</label>
              <select v-model.number="form.profesora_id" class="input">
                <option :value="null">Sin asignar</option>
                <option v-for="p in profesoras" :key="p.id" :value="p.id">{{ p.apellido }}, {{ p.nombre }}</option>
              </select>
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Segunda profesora</label>
              <select v-model.number="form.profesora_id_2" class="input">
                <option :value="null">Sin asignar</option>
                <option v-for="p in profesoras" :key="p.id" :value="p.id">{{ p.apellido }}, {{ p.nombre }}</option>
              </select>
            </div>
          </div>

          <!-- Capacidad -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Capacidad</label>
            <input v-model.number="form.capacidad" type="number" min="1" class="input" />
          </div>

          <!-- Horarios -->
          <div>
            <div class="flex justify-between items-center mb-2">
              <label class="font-body text-xs text-gray-500">Horarios</label>
              <button @click="agregarHorario" class="text-ritmica-pink text-xs font-body hover:underline">+ Agregar horario</button>
            </div>
            <div v-for="(h, i) in form.horarios" :key="i" class="flex gap-2 mb-2 items-center">
              <select v-model="h.dia" class="input flex-1">
                <option v-for="d in dias" :key="d" :value="d">{{ d }}</option>
              </select>
              <input v-model="h.hora_inicio" type="time" class="input w-28" />
              <input v-model="h.hora_fin"    type="time" class="input w-28" />
              <button @click="form.horarios.splice(i, 1)" class="text-red-400 hover:text-red-600 text-sm flex-shrink-0">✕</button>
            </div>
            <p v-if="!form.horarios.length" class="font-body text-xs text-gray-300 italic">Sin horarios cargados</p>
          </div>
        </div>

        <p v-if="error" class="text-red-500 text-sm font-body px-6 pb-2">{{ error }}</p>

        <div class="flex gap-3 p-6 pt-0">
          <button @click="modal = false" class="btn-secondary flex-1">Cancelar</button>
          <button @click="guardar" :disabled="guardando" class="btn-primary flex-1">
            {{ guardando ? 'Guardando...' : (editando ? 'Actualizar' : 'Crear') }}
          </button>
        </div>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'

const actividades = ref([])
const sedes       = ref([])
const profesoras  = ref([])
const modal       = ref(false)
const editando    = ref(null)
const guardando   = ref(false)
const error       = ref('')
const filtroSede  = ref('')
const dadosDeBaja = ref([])
const verBajas    = ref(true)
const reactivando = ref(null)

// Dar de baja y reactivar es de administración y recepción (como en el servidor)
const puedeGestionar = ['admin', 'recepcion'].includes(localStorage.getItem('ritmica_rol'))

const dias = ['Lunes','Martes','Miércoles','Jueves','Viernes','Sábado','Domingo']

const formVacio = () => ({ nombre:'', sede_id:'', profesora_id: null, profesora_id_2: null, mensualidad: 0, capacidad: 20, horarios: [] })
const form = ref(formVacio())

function fmt(n) { return Number(n || 0).toLocaleString('es-AR') }
function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

const actividadesFiltradas = computed(() =>
  actividades.value.filter(a => !filtroSede.value || a.sede_id == filtroSede.value)
)

async function cargar() {
  const [ac, se, pr] = await Promise.all([
    axios.get('/api/actividades', { headers: headers() }),
    axios.get('/api/sedes',       { headers: headers() }),
    axios.get('/api/profesoras',  { headers: headers() }),
  ])
  actividades.value = ac.data
  sedes.value       = se.data.filter(s => s.activo)
  profesoras.value  = pr.data.filter(p => p.activo)
  if (puedeGestionar) {
    try {
      const { data } = await axios.get('/api/actividades/dados-de-baja', { headers: headers() })
      dadosDeBaja.value = data
    } catch {}
  }
}

function fechaCorta(f) { const [a, m, d] = String(f).slice(0, 10).split('-'); return `${d}/${m}/${a}` }

function agregarHorario() {
  form.value.horarios.push({ dia: 'Lunes', hora_inicio: '09:00', hora_fin: '10:00' })
}

function abrirModal(a = null) {
  editando.value = a
  error.value    = ''
  form.value = a
    ? {
        nombre:        a.nombre,
        sede_id:       a.sede_id,
        profesora_id:  a.profesora_id   || null,
        profesora_id_2:a.profesora_id_2 || null,
        mensualidad:   Number(a.mensualidad || 0),
        capacidad:     a.capacidad,
        // Copia de la lista (si llegara otra cosa, vacía: antes un texto acá hacía
        // fallar "+ Agregar horario" sin aviso)
        horarios:      Array.isArray(a.horarios) ? a.horarios.map(h => ({ ...h })) : [],
      }
    : formVacio()
  modal.value = true
}

async function guardar() {
  error.value = ''
  if (!form.value.nombre.trim() || !form.value.sede_id) {
    error.value = 'Nombre y sede son obligatorios'
    return
  }
  guardando.value = true
  try {
    if (editando.value) {
      await axios.put(`/api/actividades/${editando.value.id}`, form.value, { headers: headers() })
    } else {
      await axios.post('/api/actividades', form.value, { headers: headers() })
    }
    modal.value = false
    await cargar()
  } catch (err) {
    error.value = err.response?.data?.error || 'Error al guardar'
  } finally {
    guardando.value = false
  }
}

async function darDeBaja(a) {
  const ok = confirm(
    `¿Dar de baja el grupo «${a.nombre}»?\n\n` +
    'No se borra nada: sus alumnas y sus pagos quedan cargados. El grupo deja de aparecer en las listas y su profesora deja de ver a esas alumnas.\n\n' +
    'Se puede volver a activar desde «Grupos dados de baja», al final de esta pantalla.'
  )
  if (!ok) return
  try {
    await axios.put(`/api/actividades/${a.id}`, { activo: false }, { headers: headers() })
    await cargar()
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo dar de baja el grupo')
  }
}

async function reactivar(a) {
  reactivando.value = a.id
  try {
    await axios.put(`/api/actividades/${a.id}`, { activo: true }, { headers: headers() })
    await cargar()
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo reactivar el grupo')
  } finally {
    reactivando.value = null
  }
}

onMounted(cargar)
</script>
