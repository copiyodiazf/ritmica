<template>
  <div class="p-6 lg:p-8">
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Pagos</h1>
        <p class="font-body text-gray-500 mt-1">Historial de cuotas</p>
      </div>
    </div>

    <!-- Tabs -->
    <div class="flex gap-2 mb-6 border-b border-gray-200">
      <button
        v-for="tab in tabs" :key="tab.id"
        @click="tabActivo = tab.id"
        class="px-4 py-2 font-body text-sm transition-colors border-b-2 -mb-px"
        :class="tabActivo === tab.id ? 'border-ritmica-pink text-ritmica-pink font-semibold' : 'border-transparent text-gray-500 hover:text-gray-700'"
      >{{ tab.label }}</button>
    </div>

    <!-- Tab: Listado de pagos -->
    <template v-if="tabActivo === 'listado'">

      <!-- Panel de filtros -->
      <div class="card mb-4 p-4">
        <p class="font-body text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Filtros</p>

        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">

          <!-- Modo fecha -->
          <div class="sm:col-span-2 lg:col-span-3">
            <div class="flex gap-4 items-center mb-3">
              <label class="flex items-center gap-2 font-body text-sm text-gray-600 cursor-pointer">
                <input type="radio" v-model="modoFecha" value="periodo" class="accent-ritmica-pink" />
                Por período (mes/año)
              </label>
              <label class="flex items-center gap-2 font-body text-sm text-gray-600 cursor-pointer">
                <input type="radio" v-model="modoFecha" value="rango" class="accent-ritmica-pink" />
                Por rango de fechas
              </label>
            </div>
          </div>

          <!-- Período -->
          <template v-if="modoFecha === 'periodo'">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Mes</label>
              <select v-model.number="filtroMes" class="input">
                <option :value="null">Todos los meses</option>
                <option v-for="m in 12" :key="m" :value="m">{{ nombreMes(m) }}</option>
              </select>
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Año</label>
              <select v-model.number="filtroAnio" class="input">
                <option :value="null">Todos los años</option>
                <option v-for="a in anios" :key="a" :value="a">{{ a }}</option>
              </select>
            </div>
          </template>

          <!-- Rango de fechas -->
          <template v-else>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Desde</label>
              <input type="date" v-model="filtroDesde" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Hasta</label>
              <input type="date" v-model="filtroHasta" class="input" />
            </div>
          </template>

          <!-- Grupo -->
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Grupo</label>
            <select v-model="filtroActividad" class="input">
              <option value="">Todos los grupos</option>
              <option v-for="act in actividades" :key="act.id" :value="act.id">{{ act.nombre }}</option>
            </select>
          </div>

          <!-- Profesora (solo admin/recepcion) -->
          <div v-if="!esProfe">
            <label class="block font-body text-xs text-gray-500 mb-1">Profesora</label>
            <select v-model="filtroProfe" class="input">
              <option value="">Todas las profesoras</option>
              <option v-for="p in profesoras" :key="p.id" :value="p.id">{{ p.apellido }}, {{ p.nombre }}</option>
            </select>
          </div>

        </div>

        <div class="flex gap-2 mt-4">
          <button @click="cargarCuotas" class="btn-primary">Filtrar</button>
          <button @click="limpiarFiltros" class="btn-secondary">Limpiar</button>
          <button @click="exportarPDF" :disabled="exportando || !cuotas.length" class="btn-secondary flex items-center gap-2 text-sm ml-auto">
            <span>📄</span> {{ exportando ? 'Generando...' : 'Exportar PDF' }}
          </button>
        </div>
      </div>

      <!-- Tabla -->
      <div class="card overflow-hidden">
        <div v-if="cargando" class="text-center py-12 text-gray-400 font-body">Cargando...</div>
        <div v-else-if="!cuotas.length" class="text-center py-12 text-gray-400 font-body">No hay pagos para el período seleccionado.</div>
        <table v-else class="w-full">
          <thead>
            <tr class="border-b border-gray-100">
              <th class="text-left px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Alumna</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Período</th>
              <th class="text-right px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Monto</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider hidden md:table-cell">Medio</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider hidden md:table-cell">Fecha pago</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Comprobante</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="c in cuotas" :key="c.id" class="border-b border-gray-50 hover:bg-gray-50">
              <td class="px-6 py-3 font-body text-sm font-semibold text-gray-900">
                {{ c.alumna?.apellido }}, {{ c.alumna?.nombre }}
              </td>
              <td class="px-6 py-3 font-body text-sm text-gray-500 text-center">
                <span v-if="c.tipo === 'inscripcion'" class="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-semibold">Inscripción {{ c.anio }}</span>
                <span v-else>{{ nombreMes(c.mes) }} {{ c.anio }}</span>
              </td>
              <td class="px-6 py-3 font-body text-sm font-semibold text-gray-900 text-right font-mono">${{ fmt(c.monto) }}</td>
              <td class="px-6 py-3 font-body text-xs text-gray-500 text-center hidden md:table-cell capitalize">{{ c.medio_pago }}</td>
              <td class="px-6 py-3 font-body text-xs text-gray-500 text-center hidden md:table-cell">{{ c.fecha_pago }}</td>
              <td class="px-6 py-3 font-body text-xs text-center whitespace-nowrap">
                <span v-if="subiendo === c.id" class="text-gray-400">Subiendo...</span>
                <button v-else-if="urlArchivo(c.comprobante)" @click="abrirComprobante(c)" class="text-ritmica-pink hover:underline">📎 Ver</button>
                <template v-else>
                  <span v-if="archivoPerdido(c.comprobante)" class="text-amber-600" title="Se guardaba en el disco del servidor, que se borra en cada actualización">⚠️ Se perdió · </span>
                  <button @click="elegirComprobante(c)" class="text-gray-400 hover:text-ritmica-pink hover:underline">Adjuntar</button>
                </template>
              </td>
              <td class="px-6 py-3 text-center">
                <button v-if="!esProfe" @click="eliminar(c)" class="text-red-400 hover:text-red-600 text-sm p-1 rounded hover:bg-red-50">🗑️</button>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="bg-gray-50">
              <td colspan="2" class="px-6 py-3 font-body text-sm font-bold text-gray-700">Total ({{ cuotas.length }} registros)</td>
              <td class="px-6 py-3 font-body text-sm font-bold text-ritmica-pink text-right font-mono">${{ fmt(totalMes) }}</td>
              <td colspan="4"></td>
            </tr>
          </tfoot>
        </table>
      </div>
    </template>

    <!-- Tab: Deudoras -->
    <template v-if="tabActivo === 'vencidas'">
      <div class="card overflow-hidden">
        <div v-if="cargandoVenc" class="text-center py-12 text-gray-400 font-body">Cargando...</div>
        <div v-else-if="!vencidas.length" class="text-center py-12 text-gray-400 font-body">
          ¡Todas las alumnas están al día! 🎉
        </div>
        <table v-else class="w-full">
          <thead>
            <tr class="border-b border-gray-100">
              <th class="text-left px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Alumna</th>
              <th class="text-left px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider hidden sm:table-cell">Actividades</th>
              <th class="text-center px-6 py-4 font-body text-xs text-gray-400 uppercase tracking-wider">Acción</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="a in vencidas" :key="a.id" class="border-b border-gray-50 hover:bg-red-50">
              <td class="px-6 py-3 font-body text-sm font-semibold text-gray-900">{{ a.apellido }}, {{ a.nombre }}</td>
              <td class="px-6 py-3 hidden sm:table-cell">
                <div class="flex flex-wrap gap-1">
                  <span v-for="act in a.actividades" :key="act.id" class="text-xs bg-ritmica-pink/10 text-ritmica-pink px-2 py-0.5 rounded-full">{{ act.nombre }}</span>
                </div>
              </td>
              <td class="px-6 py-3 text-center">
                <button @click="pagarDesdeVencida(a)" class="btn-primary text-xs py-1.5 px-3">Cobrar</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </template>

    <!-- Modal pago -->
    <ModalPago
      v-if="modalPago"
      :alumna="alumnaSeleccionada"
      @cerrar="modalPago = false"
      @registrado="alRegistrar"
    />
    <input ref="inputComprobante" type="file" accept="image/*,application/pdf" class="hidden" @change="subirComprobante" />
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { exportarCuotasPDF } from '../utils/pdf.js'
import { urlArchivo, archivoPerdido, achicarImagen, abrirComprobante } from '../utils/archivos.js'
import ModalPago from '../components/ModalPago.vue'

const esProfe   = localStorage.getItem('ritmica_rol') === 'profesora'
const exportando = ref(false)

async function exportarPDF() {
  exportando.value = true
  try {
    await exportarCuotasPDF({ cuotas: cuotas.value, mes: filtroMes.value, anio: filtroAnio.value })
  } finally {
    exportando.value = false
  }
}

const tabs = [
  { id: 'listado',  label: 'Listado de pagos' },
  { id: 'vencidas', label: 'Cuotas pendientes' },
]
const tabActivo  = ref('listado')
const cuotas     = ref([])
const vencidas   = ref([])
const cargando   = ref(false)
const cargandoVenc = ref(false)
const modalPago  = ref(false)
const alumnaSeleccionada = ref(null)

// Datos para dropdowns
const actividades = ref([])
const profesoras  = ref([])

// Filtros
const modoFecha     = ref('periodo')
const hoy           = new Date()
const filtroMes     = ref(hoy.getMonth() + 1)
const filtroAnio    = ref(hoy.getFullYear())
const filtroDesde   = ref('')
const filtroHasta   = ref('')
const filtroActividad = ref('')
const filtroProfe   = ref('')
const anios = Array.from({ length: 5 }, (_, i) => hoy.getFullYear() - i)

const MESES_N = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
function nombreMes(m) { return MESES_N[m-1] }
function fmt(n) { return Number(n||0).toLocaleString('es-AR') }
function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

const totalMes = computed(() => cuotas.value.reduce((s,c) => s + Number(c.monto), 0))

function limpiarFiltros() {
  modoFecha.value    = 'periodo'
  filtroMes.value    = hoy.getMonth() + 1
  filtroAnio.value   = hoy.getFullYear()
  filtroDesde.value  = ''
  filtroHasta.value  = ''
  filtroActividad.value = ''
  filtroProfe.value  = ''
  cargarCuotas()
}

async function cargarCuotas() {
  cargando.value = true
  try {
    const params = {}
    if (modoFecha.value === 'rango') {
      if (filtroDesde.value) params.fecha_desde = filtroDesde.value
      if (filtroHasta.value) params.fecha_hasta = filtroHasta.value
    } else {
      if (filtroMes.value)  params.mes  = filtroMes.value
      if (filtroAnio.value) params.anio = filtroAnio.value
    }
    if (filtroActividad.value) params.actividad_id = filtroActividad.value
    if (filtroProfe.value && !esProfe) params.profesora_id = filtroProfe.value

    const { data } = await axios.get('/api/cuotas', { params, headers: headers() })
    cuotas.value = data
  } finally {
    cargando.value = false
  }
}

async function cargarActividades() {
  const { data } = await axios.get('/api/actividades', { headers: headers() })
  actividades.value = data.sort((a,b) => a.nombre.localeCompare(b.nombre))
}

async function cargarProfesoras() {
  if (esProfe) return
  const { data } = await axios.get('/api/profesoras', { headers: headers() })
  profesoras.value = data
}

async function cargarVencidas() {
  cargandoVenc.value = true
  try {
    const { data } = await axios.get('/api/cuotas/vencidas', { headers: headers() })
    vencidas.value = data.alumnas
  } finally {
    cargandoVenc.value = false
  }
}

async function eliminar(c) {
  if (!confirm(`¿Eliminar el pago de ${c.alumna?.nombre}?`)) return
  try {
    await axios.delete(`/api/cuotas/${c.id}`, { headers: headers() })
    await cargarCuotas()
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo eliminar el pago')
  }
}

function pagarDesdeVencida(a) {
  alumnaSeleccionada.value = a
  modalPago.value = true
}

function alRegistrar() {
  cargarVencidas()
  cargarCuotas()
}

// ── Comprobante de un pago ya cargado ─────────────────────────────────────────
// Para adjuntarlo después, o volver a adjuntar uno de los que se perdieron
// cuando se guardaban en el disco del servidor.
const inputComprobante = ref(null)
const cuotaComprobante = ref(null)
const subiendo = ref(null)

function elegirComprobante(c) {
  cuotaComprobante.value = c
  inputComprobante.value.value = ''
  inputComprobante.value.click()
}

async function subirComprobante(e) {
  const file = e.target.files[0]
  const c = cuotaComprobante.value
  if (!file || !c) return
  subiendo.value = c.id
  try {
    const fd = new FormData()
    fd.append('comprobante', await achicarImagen(file))
    const { data } = await axios.post(`/api/cuotas/${c.id}/comprobante`, fd, { headers: headers() })
    c.comprobante = data.url
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo subir el comprobante')
  } finally {
    subiendo.value = null
  }
}

async function cargarDanzaFusion() {
  try {
    const { data } = await axios.get('/api/actividades/danza-fusion', { headers: headers() })
    if (data && !actividades.value.find(a => a.id === data.id)) {
      actividades.value = [...actividades.value, data]
    }
  } catch (e) {
    console.error('Danza Fusión no disponible:', e?.response?.data?.error || e.message)
  }
}

onMounted(() => {
  cargarCuotas()
  cargarVencidas()
  cargarActividades()
  cargarProfesoras()
  cargarDanzaFusion()
})
</script>
