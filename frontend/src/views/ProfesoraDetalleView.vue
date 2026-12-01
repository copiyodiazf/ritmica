<template>
  <div class="p-6 lg:p-8">
    <div class="flex items-center gap-3 mb-6">
      <RouterLink to="/profesoras" class="text-gray-400 hover:text-ritmica-pink transition-colors">← Volver</RouterLink>
    </div>

    <div v-if="cargando" class="text-center py-16 text-gray-400 font-body">Cargando...</div>

    <template v-else-if="profe">
      <!-- Header -->
      <div class="card p-6 mb-6 flex flex-col sm:flex-row items-start sm:items-center gap-5">
        <div class="w-16 h-16 rounded-2xl bg-ritmica-pink/10 flex items-center justify-center flex-shrink-0">
          <span class="text-ritmica-pink font-bold font-body text-2xl">{{ profe.abreviatura || profe.nombre[0] }}</span>
        </div>
        <div class="flex-1 min-w-0">
          <h1 class="font-display text-2xl font-bold text-ritmica-dark">{{ profe.apellido }}, {{ profe.nombre }}</h1>
          <div class="flex flex-wrap gap-4 mt-1 text-sm font-body text-gray-500">
            <span v-if="profe.telefono">📱 {{ profe.telefono }}</span>
            <span v-if="profe.email">✉️ {{ profe.email }}</span>
          </div>
        </div>
        <div class="flex flex-col sm:items-end gap-2">
          <span :class="profe.activo ? 'badge-activa' : 'badge-baja'">{{ profe.activo ? 'Activa' : 'Inactiva' }}</span>
          <span class="font-body text-xs text-gray-400">{{ totalAlumnas }} alumnas · {{ profe.grupos.length }} grupos</span>
          <button v-if="!soloLectura" @click="modalPago = true" class="btn-primary text-sm py-1.5 px-4 mt-1">+ Registrar pago</button>
        </div>
      </div>

      <!-- Filtro de grupo (solo si tiene más de uno) -->
      <div v-if="profe.grupos.length > 1" class="mb-5 flex items-center gap-3">
        <label class="font-body text-sm text-gray-500 flex-shrink-0">Filtrar grupo:</label>
        <select v-model="grupoFiltro" class="input max-w-xs">
          <option value="">Todos los grupos</option>
          <option v-for="g in profe.grupos" :key="g.id" :value="g.id">
            {{ g.nombre }} {{ g.compartido ? '(compartido)' : '(exclusivo)' }}
          </option>
        </select>
      </div>

      <!-- Grupos -->
      <div v-if="!profe.grupos.length" class="text-center py-12 text-gray-400 font-body text-sm">
        No tiene grupos asignados.
      </div>

      <div v-for="grupo in gruposFiltrados" :key="grupo.id" class="card mb-4 overflow-hidden">
        <!-- Cabecera del grupo -->
        <div class="flex items-center justify-between px-5 py-4 border-b border-gray-100 bg-gray-50/60">
          <div>
            <div class="flex items-center gap-2">
              <h2 class="font-body font-semibold text-gray-800">{{ grupo.nombre }}</h2>
              <span
                class="text-xs px-2 py-0.5 rounded-full font-body font-medium"
                :class="grupo.compartido ? 'bg-amber-100 text-amber-700' : 'bg-ritmica-pink/10 text-ritmica-pink'"
              >
                {{ grupo.compartido ? 'Compartido' : 'Exclusivo' }}
              </span>
            </div>
            <div class="flex flex-wrap gap-3 mt-0.5 text-xs font-body text-gray-400">
              <span v-if="grupo.sede">📍 {{ grupo.sede }}</span>
              <span v-if="grupo.compartido && grupo.profe2">con {{ grupo.profe2.nombre }} {{ grupo.profe2.apellido }}</span>
              <span v-if="grupo.mensualidad">💰 ${{ fmt(grupo.mensualidad) }}</span>
            </div>
            <div v-if="grupo.horarios?.length" class="flex flex-wrap gap-2 mt-1">
              <span
                v-for="(h, i) in grupo.horarios" :key="i"
                class="text-xs bg-white border border-gray-200 text-gray-500 px-2 py-0.5 rounded-full font-body"
              >
                {{ h.dia }} {{ h.hora_inicio }}–{{ h.hora_fin }}
              </span>
            </div>
          </div>
          <span class="font-body text-sm text-gray-400 flex-shrink-0 ml-4">{{ grupo.alumnas.length }} alumnas</span>
        </div>

        <!-- Lista de alumnas -->
        <div v-if="!grupo.alumnas.length" class="px-5 py-4 text-sm text-gray-400 font-body">Sin alumnas en este grupo.</div>
        <ul v-else class="divide-y divide-gray-50">
          <li
            v-for="a in grupo.alumnas" :key="a.id"
            class="flex items-center gap-3 px-5 py-3 hover:bg-gray-50 transition-colors"
          >
            <div class="w-8 h-8 rounded-full bg-ritmica-rose flex items-center justify-center flex-shrink-0 overflow-hidden">
              <img v-if="miniatura(a.foto)" :src="miniatura(a.foto)" class="w-full h-full object-cover" />
              <span v-else class="text-ritmica-pink text-xs font-bold font-body">{{ a.nombre[0] }}{{ a.apellido[0] }}</span>
            </div>
            <RouterLink :to="`/alumnas/${a.id}`" class="flex-1 min-w-0 hover:text-ritmica-pink transition-colors">
              <span class="font-body text-sm text-gray-800">{{ a.apellido }}, {{ a.nombre }}</span>
            </RouterLink>
            <!-- Badge del grupo (visible cuando se muestran todos los grupos) -->
            <span v-if="!grupoFiltro" class="text-xs px-2 py-0.5 rounded-full font-body hidden sm:inline-block"
              :class="grupo.compartido ? 'bg-amber-100 text-amber-700' : 'bg-ritmica-pink/10 text-ritmica-pink'">
              {{ grupo.nombre }}
            </span>
            <span :class="badgeEstado(a.estado)" class="text-xs">{{ a.estado }}</span>
          </li>
        </ul>
      </div>
    </template>

    <div v-else class="text-center py-16 text-gray-400 font-body">Profesora no encontrada.</div>

    <!-- ── Modal Registrar Pago ──────────────────────────────────────────── -->
    <!-- Cada alumna lleva los grupos de esta profesora en los que está: así el
         pago queda con su grupo y Sueldos sabe a quién liquidarlo. Antes desde
         acá el pago se guardaba sin grupo. -->
    <ModalPago
      v-if="modalPago"
      :alumnas="alumnasConGrupos"
      @cerrar="modalPago = false"
    />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { useRoute } from 'vue-router'
import axios from 'axios'
import { miniatura } from '../utils/archivos.js'
import ModalPago from '../components/ModalPago.vue'

const route    = useRoute()
const profe    = ref(null)
const cargando = ref(true)
const grupoFiltro = ref('')
const modalPago   = ref(false)
const soloLectura = localStorage.getItem('ritmica_rol') === 'lectura'

function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }
function fmt(n) { return Number(n || 0).toLocaleString('es-AR') }
function badgeEstado(e) {
  const m = { activa: 'badge-activa', visita: 'badge-visita', baja: 'badge-baja', suspendida: 'badge-suspendida' }
  return m[e] || 'badge-activa'
}

const totalAlumnas = computed(() => {
  if (!profe.value) return 0
  const ids = new Set()
  profe.value.grupos.forEach(g => g.alumnas.forEach(a => ids.add(a.id)))
  return ids.size
})

const gruposFiltrados = computed(() => {
  if (!profe.value) return []
  if (!grupoFiltro.value) return profe.value.grupos
  return profe.value.grupos.filter(g => g.id === grupoFiltro.value)
})

// Todas las alumnas de todos los grupos (sin duplicados), con sus grupos de esta profesora
const alumnasConGrupos = computed(() => {
  if (!profe.value) return []
  const map = new Map()
  profe.value.grupos.forEach(g => g.alumnas.forEach(a => {
    if (!map.has(a.id)) map.set(a.id, { ...a, actividades: [] })
    map.get(a.id).actividades.push({ id: g.id, nombre: g.nombre })
  }))
  return [...map.values()]
})

async function cargar() {
  try {
    const { data } = await axios.get(`/api/profesoras/${route.params.id}`, { headers: headers() })
    profe.value = data
  } catch {
    profe.value = null
  } finally {
    cargando.value = false
  }
}

onMounted(cargar)
</script>
