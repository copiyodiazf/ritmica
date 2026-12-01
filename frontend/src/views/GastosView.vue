<template>
  <div class="p-6 lg:p-8">
    <div class="flex items-end justify-between flex-wrap gap-4 mb-6">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Gastos</h1>
        <p class="font-body text-gray-500 mt-1">Los gastos del estudio que no salen de la caja diaria: alquiler, servicios, limpieza...</p>
      </div>
      <div class="flex gap-2 items-end flex-wrap">
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Mes</label>
          <select v-model.number="mes" class="input w-36" @change="cargar">
            <option v-for="m in 12" :key="m" :value="m">{{ MESES[m - 1] }}</option>
          </select>
        </div>
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Año</label>
          <select v-model.number="anio" class="input w-24" @change="cargar">
            <option v-for="a in anios" :key="a" :value="a">{{ a }}</option>
          </select>
        </div>
        <button @click="copiarFijos" :disabled="copiando" class="btn-secondary text-sm" :title="`Copia a ${MESES[mes - 1].toLowerCase()} los gastos marcados como fijos en ${MESES[mesAnterior.mes - 1].toLowerCase()}`">
          {{ copiando ? 'Trayendo...' : `↻ Traer fijos de ${MESES[mesAnterior.mes - 1].toLowerCase()}` }}
        </button>
        <button @click="abrirModal()" class="btn-primary">+ Nuevo gasto</button>
      </div>
    </div>

    <div v-if="aviso" class="card p-3 mb-4 font-body text-sm text-emerald-700 bg-emerald-50 border border-emerald-200">{{ aviso }}</div>
    <div v-if="error" class="card p-3 mb-4 font-body text-sm text-red-600">{{ error }}</div>

    <div v-if="cargando" class="text-center py-16 text-gray-400 font-body">Cargando...</div>
    <template v-else-if="datos">
      <!-- Los que se suman solos -->
      <div class="card p-5 mb-6">
        <p class="font-body text-xs font-semibold text-gray-400 uppercase tracking-wider mb-3">Se suman solos (no hace falta cargarlos)</p>
        <div class="grid sm:grid-cols-2 gap-4">
          <div class="flex items-start justify-between gap-3 p-3 rounded-xl bg-gray-50">
            <div>
              <p class="font-body text-sm font-semibold text-gray-800">💰 Sueldos de profesoras</p>
              <p class="font-body text-xs text-gray-500">Sale de Sueldos: 40% de las cuotas de su grupo (20% si es compartido), o su monto fijo.</p>
              <RouterLink v-if="resumen.gastos.sueldos_a_revisar.cantidad" to="/sueldos" class="block font-body text-xs text-amber-600 hover:underline mt-1">
                ⚠️ {{ resumen.gastos.sueldos_a_revisar.cantidad }} cuotas sin grupo todavía no suman: elegilo en Sueldos
              </RouterLink>
              <RouterLink v-else to="/sueldos" class="font-body text-xs text-ritmica-pink hover:underline">Ver el detalle →</RouterLink>
            </div>
            <p class="font-body text-sm font-semibold text-gray-800 tabular-nums whitespace-nowrap">${{ fmt(resumen.gastos.sueldos) }}</p>
          </div>
          <div class="flex items-start justify-between gap-3 p-3 rounded-xl bg-gray-50">
            <div>
              <p class="font-body text-sm font-semibold text-gray-800">🏧 Egresos de la caja diaria</p>
              <p class="font-body text-xs text-gray-500">Lo que se pagó de la caja en el mes. No lo cargues de nuevo acá: se contaría dos veces.</p>
              <RouterLink to="/caja" class="font-body text-xs text-ritmica-pink hover:underline">Ir a la caja →</RouterLink>
            </div>
            <p class="font-body text-sm font-semibold text-gray-800 tabular-nums whitespace-nowrap">${{ fmt(resumen.gastos.egresos_caja) }}</p>
          </div>
        </div>
      </div>

      <!-- Los cargados -->
      <div class="card overflow-hidden mb-6">
        <div v-if="!datos.gastos.length" class="text-center py-12 text-gray-400 font-body text-sm">
          No hay gastos cargados en {{ MESES[mes - 1].toLowerCase() }}.
          <span v-if="mesAnteriorTieneFijos">Podés traer los fijos del mes anterior con el botón de arriba.</span>
        </div>
        <table v-else class="w-full">
          <thead>
            <tr class="border-b border-gray-100">
              <th class="text-left px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Fecha</th>
              <th class="text-left px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Categoría</th>
              <th class="text-left px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider hidden md:table-cell">Descripción</th>
              <th class="text-center px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider hidden sm:table-cell">Medio</th>
              <th class="text-right px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Monto</th>
              <th class="text-center px-5 py-3 font-body text-xs text-gray-400 uppercase tracking-wider">Acciones</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="g in datos.gastos" :key="g.id" class="border-b border-gray-50 hover:bg-gray-50">
              <td class="px-5 py-3 font-body text-xs text-gray-500 whitespace-nowrap">{{ fechaCorta(g.fecha) }}</td>
              <td class="px-5 py-3 font-body text-sm text-gray-800">
                {{ g.categoria }}
                <span v-if="g.fijo" class="ml-1 text-[10px] font-semibold bg-ritmica-pink/10 text-ritmica-pink px-1.5 py-0.5 rounded-full" title="Se repite todos los meses">FIJO</span>
              </td>
              <td class="px-5 py-3 font-body text-sm text-gray-500 hidden md:table-cell">{{ g.descripcion || '—' }}</td>
              <td class="px-5 py-3 font-body text-xs text-gray-500 text-center capitalize hidden sm:table-cell">{{ MEDIOS[g.medio_pago] || g.medio_pago }}</td>
              <td class="px-5 py-3 font-body text-sm font-semibold text-gray-800 text-right tabular-nums">${{ fmt(g.monto) }}</td>
              <td class="px-5 py-3 text-center whitespace-nowrap">
                <button @click="abrirModal(g)" class="p-1.5 rounded-lg hover:bg-gray-100 text-gray-400 hover:text-gray-700 text-sm">✏️</button>
                <button @click="eliminar(g)" class="p-1.5 rounded-lg hover:bg-red-50 text-red-400 hover:text-red-600 text-sm">🗑️</button>
              </td>
            </tr>
          </tbody>
          <tfoot>
            <tr class="bg-gray-50">
              <td colspan="4" class="px-5 py-3 font-body text-sm font-semibold text-gray-700">Gastos cargados ({{ datos.gastos.length }})</td>
              <td class="px-5 py-3 font-body text-sm font-bold text-gray-800 text-right tabular-nums">${{ fmt(resumen.gastos.cargados_total) }}</td>
              <td></td>
            </tr>
          </tfoot>
        </table>
      </div>

      <!-- Total del mes -->
      <div class="card p-5 flex flex-wrap items-center justify-between gap-4">
        <div class="font-body text-sm text-gray-600">
          Total de gastos de {{ MESES[mes - 1].toLowerCase() }}:
          <span class="text-xs text-gray-400">sueldos + caja + cargados</span>
        </div>
        <div class="flex items-center gap-6">
          <p class="font-display text-2xl font-bold text-ritmica-dark tabular-nums">${{ fmt(resumen.gastos.total) }}</p>
          <RouterLink to="/dashboard" class="font-body text-xs text-ritmica-pink hover:underline">Ver el cuadro financiero →</RouterLink>
        </div>
      </div>
    </template>

    <!-- Modal alta / edición -->
    <div v-if="modal" class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
      <div class="bg-white rounded-2xl w-full max-w-md p-6">
        <div class="flex justify-between items-center mb-5">
          <h2 class="font-display text-lg font-bold text-ritmica-dark">{{ editando ? 'Editar gasto' : 'Nuevo gasto' }}</h2>
          <button @click="modal = false" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
        </div>
        <div class="space-y-4">
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Fecha *</label>
              <input v-model="form.fecha" type="date" class="input" />
            </div>
            <div>
              <label class="block font-body text-xs text-gray-500 mb-1">Monto $ *</label>
              <input v-model.number="form.monto" type="number" min="0" step="100" class="input" />
            </div>
          </div>
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Categoría *</label>
            <input v-model="form.categoria" list="categorias-gasto" class="input" placeholder="Elegí una o escribí otra" />
            <datalist id="categorias-gasto">
              <option v-for="c in datos?.categorias || []" :key="c" :value="c" />
            </datalist>
          </div>
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Descripción</label>
            <input v-model="form.descripcion" type="text" class="input" placeholder="Opcional: a quién, de qué..." />
          </div>
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Medio de pago</label>
            <select v-model="form.medio_pago" class="input">
              <option v-for="(nombre, valor) in MEDIOS" :key="valor" :value="valor">{{ nombre }}</option>
            </select>
          </div>
          <label class="flex items-start gap-2 cursor-pointer">
            <input type="checkbox" v-model="form.fijo" class="accent-ritmica-pink mt-0.5" />
            <span class="font-body text-sm text-gray-700">
              Se repite todos los meses
              <span class="block text-xs text-gray-400">Como el alquiler o internet: el mes que viene se trae con "Traer fijos".</span>
            </span>
          </label>
        </div>
        <p v-if="errorModal" class="text-red-500 text-sm font-body mt-3">{{ errorModal }}</p>
        <div class="flex gap-3 mt-6">
          <button @click="modal = false" class="btn-secondary flex-1">Cancelar</button>
          <button @click="guardar" :disabled="guardando" class="btn-primary flex-1">{{ guardando ? 'Guardando...' : (editando ? 'Actualizar' : 'Guardar') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { hoyLocal } from '../utils/fechas.js'

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
const MEDIOS = { transferencia: 'Transferencia', efectivo: 'Efectivo', debito: 'Débito automático', tarjeta: 'Tarjeta', mercadopago: 'MercadoPago' }

const ahora = new Date()
const mes   = ref(ahora.getMonth() + 1)
const anio  = ref(ahora.getFullYear())
const anios = Array.from({ length: 4 }, (_, i) => ahora.getFullYear() - i)

const datos      = ref(null)
const cargando   = ref(true)
const error      = ref('')
const aviso      = ref('')
const copiando   = ref(false)
const modal      = ref(false)
const editando   = ref(null)
const guardando  = ref(false)
const errorModal = ref('')
const form       = ref({})
const mesAnteriorTieneFijos = ref(false)

const resumen = computed(() => datos.value?.resumen)
const mesAnterior = computed(() => mes.value === 1 ? { mes: 12, anio: anio.value - 1 } : { mes: mes.value - 1, anio: anio.value })

function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('es-AR') }
function fechaCorta(f) { const [a, m, d] = String(f).slice(0, 10).split('-'); return `${d}/${m}/${a}` }
function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

// Fecha que se propone: hoy si se está mirando el mes actual; si no, el 1º de ese mes
function fechaPropuesta() {
  const hoy = hoyLocal()
  const actual = `${anio.value}-${String(mes.value).padStart(2, '0')}`
  return hoy.startsWith(actual) ? hoy : `${actual}-01`
}

async function cargar() {
  cargando.value = true
  error.value = ''
  try {
    const params = { mes: mes.value, anio: anio.value }
    const { data } = await axios.get('/api/gastos', { params, headers: headers() })
    datos.value = data
    if (!data.gastos.length) {
      const ant = await axios.get('/api/gastos', { params: mesAnterior.value, headers: headers() })
      mesAnteriorTieneFijos.value = ant.data.gastos.some(g => g.fijo)
    }
  } catch (err) {
    error.value = err.response?.data?.error || 'No se pudieron cargar los gastos'
  } finally {
    cargando.value = false
  }
}

function abrirModal(g = null) {
  editando.value = g
  errorModal.value = ''
  form.value = g
    ? { fecha: String(g.fecha).slice(0, 10), monto: Number(g.monto), categoria: g.categoria, descripcion: g.descripcion || '', medio_pago: g.medio_pago || 'transferencia', fijo: !!g.fijo }
    : { fecha: fechaPropuesta(), monto: null, categoria: '', descripcion: '', medio_pago: 'transferencia', fijo: false }
  modal.value = true
}

async function guardar() {
  errorModal.value = ''
  if (!form.value.fecha || !form.value.categoria?.trim() || !(form.value.monto > 0)) {
    errorModal.value = 'Fecha, categoría y monto son obligatorios'
    return
  }
  guardando.value = true
  try {
    if (editando.value) await axios.put(`/api/gastos/${editando.value.id}`, form.value, { headers: headers() })
    else await axios.post('/api/gastos', form.value, { headers: headers() })
    modal.value = false
    await cargar()
  } catch (err) {
    errorModal.value = err.response?.data?.error || 'No se pudo guardar el gasto'
  } finally {
    guardando.value = false
  }
}

async function eliminar(g) {
  if (!confirm(`¿Eliminar el gasto de ${g.categoria} por $${fmt(g.monto)}?`)) return
  try {
    await axios.delete(`/api/gastos/${g.id}`, { headers: headers() })
    await cargar()
  } catch (err) {
    error.value = err.response?.data?.error || 'No se pudo eliminar el gasto'
  }
}

async function copiarFijos() {
  copiando.value = true
  aviso.value = ''
  error.value = ''
  try {
    const { data } = await axios.post('/api/gastos/copiar-fijos', { mes: mes.value, anio: anio.value }, { headers: headers() })
    const ant = MESES[mesAnterior.value.mes - 1].toLowerCase()
    aviso.value = data.copiados
      ? `Se trajeron ${data.copiados} gastos fijos de ${ant}. Revisá los montos por si cambiaron.`
      : data.fijos_del_mes_anterior
        ? `Los gastos fijos de ${ant} ya estaban traídos.`
        : `En ${ant} no hay gastos marcados como fijos.`
    setTimeout(() => { aviso.value = '' }, 6000)
    await cargar()
  } catch (err) {
    error.value = err.response?.data?.error || 'No se pudieron traer los gastos fijos'
  } finally {
    copiando.value = false
  }
}

onMounted(cargar)
</script>
