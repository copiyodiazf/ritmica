<template>
  <div class="p-6 lg:p-8">
    <div class="flex items-center justify-between mb-6 flex-wrap gap-3">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Profesoras</h1>
        <p class="font-body text-gray-500 mt-1">Equipo docente</p>
      </div>
      <button @click="abrirModal()" class="btn-primary">+ Nueva profesora</button>
    </div>

    <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
      <div
        v-for="p in profesoras" :key="p.id"
        class="card p-5 flex flex-col gap-3 cursor-pointer hover:shadow-md transition-shadow"
        :class="!p.activo ? 'opacity-50' : ''"
        @click="$router.push(`/profesoras/${p.id}`)"
      >
        <div class="flex items-center gap-3">
          <div class="w-12 h-12 rounded-full bg-ritmica-pink/10 flex items-center justify-center flex-shrink-0">
            <span class="text-ritmica-pink font-bold font-body text-lg">{{ p.abreviatura || p.nombre[0] }}</span>
          </div>
          <div class="min-w-0">
            <p class="font-body text-sm font-bold text-gray-900 truncate">{{ p.apellido }}, {{ p.nombre }}</p>
            <p v-if="p.telefono" class="font-body text-xs text-gray-400 truncate">{{ p.telefono }}</p>
          </div>
        </div>
        <div class="flex justify-between items-center pt-2 border-t border-gray-100">
          <span class="flex items-center gap-1">
            <span :class="p.activo ? 'badge-activa' : 'badge-baja'">{{ p.activo ? 'Activa' : 'Inactiva' }}</span>
            <span v-if="p.forma_pago === 'no_cobra'" class="text-[10px] font-semibold bg-gray-100 text-gray-500 px-1.5 py-0.5 rounded-full" title="No se le liquida en Sueldos">NO COBRA</span>
            <span v-else-if="p.forma_pago === 'monto_fijo'" class="text-[10px] font-semibold bg-blue-50 text-blue-600 px-1.5 py-0.5 rounded-full" title="Cobra un monto fijo en vez del porcentaje">${{ fmt(p.monto_fijo) }} {{ POR[p.frecuencia_pago] }}</span>
          </span>
          <div class="flex gap-1" @click.stop>
            <button @click="abrirModal(p)" title="Editar" class="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 text-sm transition-colors">✏️</button>
            <!-- Antes era un 🔒 que la daba de baja sin preguntar y desaparecía con sus grupos a cargo -->
            <button v-if="esAdmin" @click="abrirEliminar(p)" title="Eliminar profesora" class="p-1.5 rounded-lg hover:bg-red-50 text-gray-400 hover:text-red-600 text-sm transition-colors">🗑️</button>
          </div>
        </div>
      </div>
      <div v-if="!profesoras.length && !cargando" class="text-gray-400 font-body text-sm col-span-full text-center py-12">
        No hay profesoras cargadas.
      </div>
    </div>

    <!-- Profesoras dadas de baja: se ven y se reactivan -->
    <div v-if="puedeGestionar && dadas.length" class="mt-10">
      <button @click="verBajas = !verBajas" class="flex items-center gap-2 font-body text-sm font-semibold text-gray-600 hover:text-ritmica-pink">
        <span>{{ verBajas ? '▾' : '▸' }}</span>
        Profesoras dadas de baja ({{ dadas.length }})
      </button>
      <template v-if="verBajas">
        <p class="font-body text-xs text-gray-400 mt-1 mb-4">
          No se borró nada: lo que cobraron sigue en Sueldos. Al reactivar una profesora vuelve a aparecer en las listas; sus grupos no vuelven solos (se le asignan desde Grupos) y su usuario para entrar se reactiva desde Usuarios.
        </p>
        <div class="grid sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          <div v-for="p in dadas" :key="p.id" class="card p-5 flex flex-col gap-2 border border-dashed border-gray-300">
            <div>
              <p class="font-body text-sm font-bold text-gray-700">{{ p.apellido }}, {{ p.nombre }}</p>
              <p v-if="p.telefono" class="font-body text-xs text-gray-400">{{ p.telefono }}</p>
            </div>
            <p v-if="p.grupos_a_cargo.length" class="font-body text-xs text-amber-700 bg-amber-50 rounded-lg px-2 py-1.5">
              Todavía figura a cargo de {{ p.grupos_a_cargo.map(g => g.nombre).join(', ') }}.
              Si sigue trabajando, reactivala; si se fue, reactivala y eliminala eligiendo quién se queda con sus grupos.
            </p>
            <button @click="reactivar(p)" :disabled="reactivando === p.id" class="btn-primary text-xs py-1.5 px-4 mt-1 self-start">
              {{ reactivando === p.id ? 'Reactivando...' : 'Reactivar' }}
            </button>
          </div>
        </div>
      </template>
    </div>

    <!-- Eliminar: elegir quién se queda con cada grupo y desde qué mes -->
    <div v-if="elim" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-lg p-6 max-h-[90vh] overflow-y-auto">
        <div class="flex justify-between items-center mb-3">
          <h2 class="font-display text-lg font-bold text-ritmica-dark">Eliminar a {{ elim.profesora.nombre }} {{ elim.profesora.apellido }}</h2>
          <button @click="elim = null" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>
        <p class="font-body text-sm text-gray-600">
          Deja de aparecer en Profesoras y su usuario ya no puede entrar. No se borra nada de lo cargado: lo que cobró sigue a su nombre en Sueldos.
        </p>

        <template v-if="elim.grupos.length">
          <p class="font-body text-sm font-semibold text-gray-800 mt-5 mb-2">¿Quién se hace cargo de {{ elim.grupos.length === 1 ? 'su grupo' : 'sus grupos' }}?</p>
          <div class="space-y-3">
            <div v-for="g in elim.grupos" :key="g.id" class="border border-gray-200 rounded-xl p-3">
              <p class="font-body text-sm font-bold text-gray-800">{{ g.nombre }}</p>
              <p class="font-body text-xs text-gray-400 mb-2">
                <span v-if="g.sede">{{ g.sede }} · </span>{{ g.alumnas }} {{ g.alumnas === 1 ? 'alumna' : 'alumnas' }}
                <span v-if="g.otra"> · compartido con {{ g.otra.nombre }} {{ g.otra.apellido }}<span v-if="!g.otra.activo"> (dada de baja)</span></span>
              </p>
              <select v-model="elegidos[g.id]" class="input">
                <option value="">Elegí…</option>
                <option v-if="g.otra" value="sola">Que quede solo con {{ g.otra.nombre }} {{ g.otra.apellido }}</option>
                <option v-for="p in candidatas(g)" :key="p.id" :value="String(p.id)">{{ p.apellido }}, {{ p.nombre }}</option>
              </select>
            </div>
          </div>
          <div class="mt-4">
            <label class="block font-body text-xs text-gray-500 mb-1">Desde qué mes</label>
            <input v-model="elimDesde" type="month" :min="desdeMin" :max="desdeMax" class="input" />
            <p v-if="elimDesde" class="font-body text-xs text-gray-400 mt-1">
              Lo cobrado de {{ textoMes(anterior(elimDesde)) }} para atrás queda para {{ elim.profesora.nombre }}; desde {{ textoMes(elimDesde) }}, para quien elijas.
            </p>
          </div>
        </template>
        <p v-else class="font-body text-sm text-gray-500 mt-4">No tiene grupos a cargo.</p>

        <p v-if="elimError" class="text-red-500 text-sm font-body mt-3">{{ elimError }}</p>
        <div class="flex gap-3 mt-6">
          <button @click="elim = null" class="btn-secondary flex-1">Cancelar</button>
          <button @click="eliminar" :disabled="eliminando || !listoParaEliminar" class="flex-1 rounded-xl px-4 py-2 font-body text-sm font-semibold text-white bg-red-600 hover:bg-red-700 disabled:opacity-40 disabled:cursor-not-allowed">
            {{ eliminando ? 'Eliminando...' : 'Eliminar' }}
          </button>
        </div>
      </div>
    </div>

    <!-- Modal -->
    <div v-if="modal" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-md p-6">
        <div class="flex justify-between items-center mb-5">
          <h2 class="font-display text-lg font-bold text-ritmica-dark">{{ editando ? 'Editar profesora' : 'Nueva profesora' }}</h2>
          <button @click="cerrarModal" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Nombre *</label>
              <input v-model="form.nombre" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Apellido *</label>
              <input v-model="form.apellido" type="text" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Abreviatura</label>
              <input v-model="form.abreviatura" type="text" maxlength="10" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Teléfono</label>
              <input v-model="form.telefono" type="tel" class="input" />
            </div>
          </div>
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Email</label>
            <input v-model="form.email" type="email" class="input" />
          </div>
          <!-- Cómo se le paga: lo define administración (y "no cobra", solo la dirección) -->
          <div v-if="puedeDefinirPago" class="border-t border-gray-100 pt-4">
            <p class="font-body text-xs text-gray-500 mb-2">¿Cómo se le paga?</p>
            <div class="space-y-2">
              <label class="flex items-start gap-2 cursor-pointer">
                <input type="radio" value="porcentaje" v-model="form.forma_pago" class="accent-ritmica-pink mt-0.5" />
                <span class="font-body text-sm text-gray-700">
                  Porcentaje de las cuotas
                  <span class="block text-xs text-gray-400">40 % de lo que pagan las alumnas de su grupo (20 % si lo comparte).</span>
                </span>
              </label>
              <label class="flex items-start gap-2 cursor-pointer">
                <input type="radio" value="monto_fijo" v-model="form.forma_pago" class="accent-ritmica-pink mt-0.5" />
                <span class="font-body text-sm text-gray-700">
                  Monto fijo
                  <span class="block text-xs text-gray-400">Un importe que no depende de las cuotas.</span>
                </span>
              </label>
              <div v-if="form.forma_pago === 'monto_fijo'" class="grid grid-cols-2 gap-3 pl-6">
                <div>
                  <label class="block font-body text-xs text-gray-500 mb-1">Monto $ *</label>
                  <input v-model.number="form.monto_fijo" type="number" min="0" step="1000" class="input" />
                </div>
                <div>
                  <label class="block font-body text-xs text-gray-500 mb-1">Se paga *</label>
                  <select v-model="form.frecuencia_pago" class="input">
                    <option value="mensual">Mensual</option>
                    <option value="quincenal">Quincenal</option>
                    <option value="semanal">Semanal</option>
                  </select>
                </div>
                <p v-if="form.frecuencia_pago !== 'mensual' && form.monto_fijo > 0" class="col-span-2 font-body text-xs text-gray-400 -mt-1">
                  En Sueldos: {{ form.frecuencia_pago === 'quincenal' ? '2 quincenas por mes' : 'una vez por cada semana del mes (4 o 5)' }}.
                </p>
              </div>
              <label v-if="veEstadisticas" class="flex items-start gap-2 cursor-pointer">
                <input type="radio" value="no_cobra" v-model="form.forma_pago" class="accent-ritmica-pink mt-0.5" />
                <span class="font-body text-sm text-gray-700">
                  No cobra
                  <span class="block text-xs text-gray-400">No figura en Sueldos y lo de sus grupos queda para el estudio (como la dueña).</span>
                </span>
              </label>
            </div>
          </div>
        </div>
        <p v-if="error" class="text-red-500 text-sm font-body mt-3">{{ error }}</p>
        <div class="flex gap-3 mt-6">
          <button @click="cerrarModal" class="btn-secondary flex-1">Cancelar</button>
          <button @click="guardar" :disabled="guardando" class="btn-primary flex-1">{{ guardando ? 'Guardando...' : (editando ? 'Actualizar' : 'Crear') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'

const profesoras = ref([])
const cargando   = ref(true)
const modal      = ref(false)
const editando   = ref(null)
const guardando  = ref(false)
const error      = ref('')
const PAGO_VACIO = { forma_pago: 'porcentaje', monto_fijo: null, frecuencia_pago: 'mensual' }
const form = ref({ nombre:'', apellido:'', abreviatura:'', telefono:'', email:'', ...PAGO_VACIO })
const veEstadisticas = localStorage.getItem('ritmica_estadisticas') === '1'
// Cómo se le paga lo cambian administración y la dirección (como en el servidor)
const puedeDefinirPago = veEstadisticas || localStorage.getItem('ritmica_rol') === 'admin'
const POR = { mensual: 'por mes', quincenal: 'por quincena', semanal: 'por semana' }
// Eliminar es de administración; ver y reactivar las dadas de baja, también de recepción (como en el servidor)
const esAdmin = localStorage.getItem('ritmica_rol') === 'admin'
const puedeGestionar = ['admin', 'recepcion'].includes(localStorage.getItem('ritmica_rol'))
const dadas       = ref([])
const verBajas    = ref(true)
const reactivando = ref(null)
const elim        = ref(null)   // { profesora, grupos, hoy } mientras está abierto el formulario de Eliminar
const elegidos    = ref({})     // actividad_id → id de profesora o 'sola'
const elimDesde   = ref('')     // 'AAAA-MM'
const elimError   = ref('')
const eliminando  = ref(false)

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']
const aTexto = ({ anio, mes }) => `${anio}-${String(mes).padStart(2, '0')}`
const deTexto = t => { const [anio, mes] = String(t).split('-').map(Number); return { anio, mes } }
const sumarMeses = ({ anio, mes }, n) => { const t = anio * 12 + (mes - 1) + n; return { anio: Math.floor(t / 12), mes: (t % 12) + 1 } }
function anterior(t) { return aTexto(sumarMeses(deTexto(t), -1)) }
function textoMes(t) { const { anio, mes } = deTexto(t); return `${MESES[mes - 1]} de ${anio}` }

function fmt(n) { return Number(n || 0).toLocaleString('es-AR') }

function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

async function cargar() {
  cargando.value = true
  const { data } = await axios.get('/api/profesoras', { headers: headers() })
  profesoras.value = data
  cargando.value = false
  if (puedeGestionar) {
    try {
      const r = await axios.get('/api/profesoras/dadas-de-baja', { headers: headers() })
      dadas.value = r.data
    } catch {}
  }
}

// ── Eliminar ────────────────────────────────────────────────────────────────
// Los meses posibles: del último año al que viene, y nunca antes de un cambio
// anterior de alguno de sus grupos (lo controla también el servidor).
const desdeMin = computed(() => {
  if (!elim.value) return ''
  const opciones = [sumarMeses(elim.value.hoy, -12), ...elim.value.grupos.map(g => g.desde_minimo).filter(Boolean)]
  return aTexto(opciones.sort((a, b) => (b.anio * 12 + b.mes) - (a.anio * 12 + a.mes))[0])
})
const desdeMax = computed(() => (elim.value ? aTexto(sumarMeses(elim.value.hoy, 1)) : ''))
const listoParaEliminar = computed(() =>
  !!elim.value && (!elim.value.grupos.length || (!!elimDesde.value && elim.value.grupos.every(g => elegidos.value[g.id])))
)
// Para un grupo: cualquier profesora activa menos la que se va y la que ya está en el grupo
function candidatas(g) {
  return profesoras.value.filter(p => p.id !== elim.value.profesora.id && p.id !== g.otra?.id)
}

async function abrirEliminar(p) {
  elimError.value = ''
  try {
    const { data } = await axios.get(`/api/profesoras/${p.id}/para-eliminar`, { headers: headers() })
    elegidos.value = Object.fromEntries(data.grupos.map(g => [g.id, '']))
    elim.value = data
    const hoy = aTexto(data.hoy)
    elimDesde.value = hoy < desdeMin.value ? desdeMin.value : hoy
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo abrir')
  }
}

async function eliminar() {
  elimError.value = ''
  const e = elim.value
  if (!confirm(`¿Eliminar a ${e.profesora.nombre} ${e.profesora.apellido}?`)) return
  eliminando.value = true
  try {
    const { data } = await axios.post(`/api/profesoras/${e.profesora.id}/eliminar`, {
      desde: elimDesde.value,
      grupos: e.grupos.map(g => ({ actividad_id: g.id, reemplazo: elegidos.value[g.id] })),
    }, { headers: headers() })
    elim.value = null
    await cargar()
    alert(`${e.profesora.nombre} ${e.profesora.apellido} quedó eliminada.`
      + (data.grupos ? `\n${data.grupos === 1 ? 'Su grupo pasó' : `Sus ${data.grupos} grupos pasaron`} a quien elegiste desde ${textoMes(elimDesde.value)}.` : '')
      + (data.usuarios ? '\nSu usuario para entrar al sistema quedó desactivado.' : ''))
  } catch (err) {
    elimError.value = err.response?.data?.error || 'No se pudo eliminar'
  } finally {
    eliminando.value = false
  }
}

async function reactivar(p) {
  if (!confirm(`¿Reactivar a ${p.nombre} ${p.apellido}?`)) return
  reactivando.value = p.id
  try {
    await axios.put(`/api/profesoras/${p.id}`, { activo: true }, { headers: headers() })
    await cargar()
  } catch (err) {
    alert(err.response?.data?.error || 'No se pudo reactivar')
  } finally {
    reactivando.value = null
  }
}

function abrirModal(p = null) {
  editando.value = p; error.value = ''
  form.value = p
    ? {
        nombre: p.nombre, apellido: p.apellido, abreviatura: p.abreviatura||'', telefono: p.telefono||'', email: p.email||'',
        forma_pago: p.forma_pago || 'porcentaje',
        monto_fijo: p.monto_fijo != null ? Number(p.monto_fijo) : null,
        frecuencia_pago: p.frecuencia_pago || 'mensual',
      }
    : { nombre:'', apellido:'', abreviatura:'', telefono:'', email:'', ...PAGO_VACIO }
  modal.value = true
}
function cerrarModal() { modal.value = false; editando.value = null }

async function guardar() {
  error.value = ''
  if (!form.value.nombre || !form.value.apellido) { error.value = 'Nombre y apellido son obligatorios'; return }
  if (form.value.forma_pago === 'monto_fijo' && !(form.value.monto_fijo > 0)) { error.value = 'Escribí el monto fijo que se le paga'; return }
  guardando.value = true
  try {
    if (editando.value) await axios.put(`/api/profesoras/${editando.value.id}`, form.value, { headers: headers() })
    else await axios.post('/api/profesoras', form.value, { headers: headers() })
    cerrarModal(); await cargar()
  } catch (err) { error.value = err.response?.data?.error || 'Error' }
  finally { guardando.value = false }
}

onMounted(cargar)
</script>
