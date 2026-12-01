<template>
  <div class="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-4">
    <div class="bg-white rounded-2xl w-full max-w-md flex flex-col max-h-[90vh]">
      <!-- Header -->
      <div class="flex justify-between items-center px-6 pt-6 pb-4 border-b border-gray-100 flex-shrink-0">
        <h2 class="font-display text-lg font-bold text-ritmica-dark">Registrar pago</h2>
        <button @click="emit('cerrar')" class="text-gray-400 hover:text-gray-700 text-xl">✕</button>
      </div>

      <!-- Mensaje éxito -->
      <div v-if="pagoExito" class="mx-6 mt-4 px-4 py-3 bg-green-50 border border-green-200 rounded-xl flex items-center gap-2 flex-shrink-0">
        <span class="text-green-600 text-lg">✓</span>
        <span class="font-body text-sm text-green-700 font-semibold">Pago registrado correctamente</span>
      </div>

      <!-- Cuerpo scrolleable -->
      <div class="overflow-y-auto flex-1 px-6 py-4 space-y-4">

        <!-- Alumna fija o búsqueda -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Alumna *</label>
          <div v-if="props.alumna" class="px-3 py-2 bg-ritmica-pink/5 rounded-lg">
            <span class="font-body text-sm font-semibold text-ritmica-pink">{{ props.alumna.apellido }}, {{ props.alumna.nombre }}</span>
            <div class="flex flex-wrap gap-1 mt-0.5">
              <span v-for="act in props.alumna.actividades" :key="act.id" class="text-xs bg-ritmica-pink/10 text-ritmica-pink px-2 py-0.5 rounded-full font-body">{{ act.nombre }}</span>
            </div>
          </div>
          <div v-else>
            <input
              v-model="busqueda"
              type="text"
              class="input"
              placeholder="Buscar por nombre o apellido..."
              @focus="mostrarSugerencias = true"
              autocomplete="off"
            />
            <div v-if="mostrarSugerencias && sugerencias.length" class="relative">
              <ul class="absolute z-10 w-full bg-white border border-gray-200 rounded-xl shadow-lg mt-1 max-h-48 overflow-y-auto">
                <li
                  v-for="a in sugerencias" :key="a.id"
                  @mousedown.prevent="elegirAlumna(a)"
                  class="px-4 py-2.5 hover:bg-ritmica-pink/5 cursor-pointer flex items-center gap-3"
                >
                  <div class="w-7 h-7 rounded-full bg-ritmica-rose flex items-center justify-center flex-shrink-0 overflow-hidden">
                    <img v-if="miniatura(a.foto)" :src="miniatura(a.foto)" class="w-full h-full object-cover" />
                    <span v-else class="text-ritmica-pink text-xs font-bold">{{ a.nombre[0] }}{{ a.apellido[0] }}</span>
                  </div>
                  <div>
                    <p class="font-body text-sm text-gray-800">{{ a.apellido }}, {{ a.nombre }}</p>
                    <p class="font-body text-xs text-gray-400">{{ a.actividades?.map(x => x.nombre).join(', ') }}</p>
                  </div>
                </li>
              </ul>
            </div>
            <div v-if="elegida" class="mt-2 flex items-center justify-between px-3 py-2 bg-ritmica-pink/5 rounded-lg">
              <span class="font-body text-sm font-semibold text-ritmica-pink">{{ elegida.apellido }}, {{ elegida.nombre }}</span>
              <button @click="elegida = null; busqueda = ''" class="text-gray-400 hover:text-gray-600 text-xs">✕</button>
            </div>
          </div>
        </div>

        <!-- Fecha de pago -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Fecha de pago</label>
          <input v-model="form.fecha_pago" type="date" class="input" />
        </div>

        <!-- Cuota correspondiente a -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Cuota correspondiente a</label>
          <select v-model="form.actividad_id" class="input">
            <option :value="null">— Sin especificar —</option>
            <option v-for="op in opcionesGrupo" :key="op.id" :value="op.id">{{ op.nombre }}</option>
          </select>
          <p v-if="!form.actividad_id && alumnaActual" class="font-body text-xs text-amber-600 mt-1">
            Sin el grupo, Sueldos no sabe a qué profesora le corresponde si la alumna está en más de uno.
          </p>
        </div>

        <!-- Tipo -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Tipo de pago</label>
          <div class="flex gap-4">
            <label class="flex items-center gap-2 font-body text-sm cursor-pointer">
              <input type="radio" v-model="form.tipo" value="cuota" class="accent-ritmica-pink" /> Cuota mensual
            </label>
            <label class="flex items-center gap-2 font-body text-sm cursor-pointer">
              <input type="radio" v-model="form.tipo" value="inscripcion" class="accent-ritmica-pink" /> Inscripción
            </label>
          </div>
        </div>

        <!-- Mes y Año -->
        <div class="grid grid-cols-2 gap-3">
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Mes</label>
            <select v-model.number="form.mes" class="input">
              <option v-for="m in 12" :key="m" :value="m">{{ nombreMes(m) }}</option>
            </select>
          </div>
          <div>
            <label class="block font-body text-xs text-gray-500 mb-1">Año</label>
            <input v-model.number="form.anio" type="number" class="input" />
          </div>
        </div>

        <!-- Monto -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Monto $</label>
          <input v-model.number="form.monto" type="number" min="0" step="100" class="input" />
          <!-- Referencia contra la cuota configurada en el grupo -->
          <p v-if="montoDifiere" class="font-body text-xs text-amber-600 mt-1">
            ⚠️ No coincide con la cuota del grupo, que es ${{ fmt(mensualidadGrupo) }}.
            <button type="button" @click="form.monto = mensualidadGrupo" class="underline hover:no-underline">Usar esa</button>
          </p>
          <p v-else-if="mensualidadGrupo > 0" class="font-body text-xs text-gray-400 mt-1">
            Cuota del grupo: ${{ fmt(mensualidadGrupo) }}
          </p>
          <p v-else-if="form.actividad_id" class="font-body text-xs text-gray-400 mt-1">
            Este grupo no tiene cuota configurada. Se puede cargar en Grupos.
          </p>
        </div>

        <!-- Medio de pago -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Medio de pago</label>
          <select v-model="form.medio_pago" class="input">
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="mercadopago">MercadoPago</option>
          </select>
        </div>

        <!-- Observación -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Observación</label>
          <input v-model="form.observacion" type="text" class="input" placeholder="Opcional..." />
        </div>

        <!-- Comprobante -->
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Comprobante (imagen o PDF)</label>
          <div
            class="border-2 border-dashed border-gray-200 rounded-xl p-4 text-center cursor-pointer hover:border-ritmica-pink/40 transition-colors"
            @click="inputComprobante.click()"
          >
            <input ref="inputComprobante" type="file" accept="image/*,application/pdf" class="hidden" @change="onComprobante" />
            <div v-if="archivo">
              <img v-if="preview" :src="preview" class="max-h-28 mx-auto rounded-lg object-contain" />
              <p v-else class="font-body text-sm text-gray-600">📄 {{ archivo.name }}</p>
              <p class="font-body text-xs text-gray-400 mt-2">Toca para cambiar</p>
            </div>
            <div v-else class="py-1">
              <p class="font-body text-sm text-gray-400">📎 Adjuntar comprobante</p>
              <p class="font-body text-xs text-gray-300 mt-0.5">Foto o PDF, hasta 10 MB</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Footer -->
      <div class="px-6 pb-6 pt-4 border-t border-gray-100 flex-shrink-0">
        <p v-if="error" class="text-red-500 text-sm font-body mb-3">{{ error }}</p>
        <div class="flex gap-3">
          <button @click="emit('cerrar')" class="btn-secondary flex-1">Cerrar</button>
          <button @click="confirmar" :disabled="guardando" class="btn-primary flex-1">
            {{ guardando ? 'Guardando...' : 'Registrar pago' }}
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
// El mismo formulario de pago para Alumnas, Pagos, la ficha de la alumna y el
// perfil de la profesora. Eran cuatro copias que se habían separado: dos no
// guardaban el grupo (y Sueldos no sabía a quién liquidar), una no tenía
// comprobante y solo una proponía la cuota del grupo.
import { ref, computed, watch, onMounted } from 'vue'
import axios from 'axios'
import { hoyLocal } from '../utils/fechas.js'
import { miniatura, achicarImagen } from '../utils/archivos.js'

const props = defineProps({
  // Alumna fija (con sus `actividades`). Si no viene, se busca en `alumnas`.
  alumna:  { type: Object, default: null },
  alumnas: { type: Array, default: () => [] },
})
const emit = defineEmits(['cerrar', 'registrado'])

const MESES = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
function nombreMes(m) { return MESES[m - 1] }
function fmt(n) { return Number(n || 0).toLocaleString('es-AR') }
function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

const catalogo   = ref([])
const busqueda   = ref('')
const mostrarSugerencias = ref(false)
const elegida    = ref(null)
const archivo    = ref(null)
const preview    = ref('')
const inputComprobante = ref(null)
const guardando  = ref(false)
const error      = ref('')
const pagoExito  = ref(false)

const hoy = new Date()
const form = ref({
  tipo: 'cuota', mes: hoy.getMonth() + 1, anio: hoy.getFullYear(), monto: 0,
  medio_pago: 'efectivo', fecha_pago: hoyLocal(), observacion: '',
  actividad_id: props.alumna?.actividades?.[0]?.id || null,
})

const alumnaActual = computed(() => props.alumna || elegida.value)

const sugerencias = computed(() => {
  const q = busqueda.value.toLowerCase().trim()
  if (!q || elegida.value) return []
  return props.alumnas.filter(a =>
    a.nombre.toLowerCase().includes(q) || a.apellido.toLowerCase().includes(q)
  ).slice(0, 8)
})

function elegirAlumna(a) {
  elegida.value = a
  busqueda.value = `${a.apellido}, ${a.nombre}`
  mostrarSugerencias.value = false
  form.value.actividad_id = a.actividades?.[0]?.id || null
}

// Los grupos de la alumna, más Danza Fusión (abierta a todas)
const danzaFusion = computed(() => catalogo.value.find(a => /danza fusi/i.test(a.nombre)) || null)
const opcionesGrupo = computed(() => {
  const opciones = (alumnaActual.value?.actividades || []).map(a => ({ id: a.id, nombre: a.nombre }))
  const df = danzaFusion.value
  if (df && !opciones.find(o => o.id === df.id)) opciones.push({ id: df.id, nombre: 'Danza Fusión' })
  return opciones
})

// ── Cuota del grupo ───────────────────────────────────────────────────────────
// La mensualidad se configura en Grupos: viene precargada al elegir el grupo y
// se avisa si lo que se carga no coincide.
const mensualidadGrupo = computed(() => {
  const act = catalogo.value.find(a => a.id === Number(form.value.actividad_id))
  return Number(act?.mensualidad || 0)
})

const montoDifiere = computed(() =>
  form.value.tipo === 'cuota' &&
  mensualidadGrupo.value > 0 &&
  Number(form.value.monto) > 0 &&
  Number(form.value.monto) !== mensualidadGrupo.value
)

// Solo para cuota mensual: la inscripción tiene otro precio y no hay que pisarlo.
function proponerMensualidad() {
  if (form.value.tipo !== 'cuota') return
  if (mensualidadGrupo.value > 0) form.value.monto = mensualidadGrupo.value
}
watch(() => [form.value.actividad_id, form.value.tipo], proponerMensualidad)

function onComprobante(e) {
  const file = e.target.files[0]
  if (!file) return
  archivo.value = file
  preview.value = file.type.startsWith('image/') ? URL.createObjectURL(file) : ''
}

async function enviar(confirmarDuplicado) {
  const fd = new FormData()
  const datos = { ...form.value, alumna_id: alumnaActual.value.id }
  for (const [k, v] of Object.entries(datos)) {
    if (v !== null && v !== undefined && v !== '') fd.append(k, v)
  }
  if (confirmarDuplicado) fd.append('confirmar_duplicado', '1')
  if (archivo.value) fd.append('comprobante', await achicarImagen(archivo.value))
  const { data } = await axios.post('/api/cuotas', fd, { headers: headers() })
  return data
}

async function confirmar() {
  error.value = ''
  pagoExito.value = false
  if (!alumnaActual.value) { error.value = 'Seleccioná una alumna'; return }
  if (!form.value.monto)   { error.value = 'El monto es obligatorio'; return }
  guardando.value = true
  try {
    let cuota
    try {
      cuota = await enviar(false)
    } catch (err) {
      // Ya hay un pago de lo mismo: se pregunta antes de cargarlo otra vez
      if (err.response?.status !== 409 || !err.response.data?.duplicado) throw err
      if (!confirm(`${err.response.data.error}\n\n¿Registrarlo igual?`)) return
      cuota = await enviar(true)
    }
    emit('registrado', cuota)

    if (props.alumna) {
      emit('cerrar')
      return
    }
    // Búsqueda libre: queda abierto para el siguiente pago, con mes/año/monto
    pagoExito.value = true
    elegida.value = null
    busqueda.value = ''
    archivo.value = null
    preview.value = ''
    form.value.observacion = ''
    form.value.actividad_id = null
    setTimeout(() => { pagoExito.value = false }, 4000)
  } catch (err) {
    error.value = err.response?.data?.error || 'Error al guardar'
  } finally {
    guardando.value = false
  }
}

onMounted(async () => {
  try {
    const { data } = await axios.get('/api/actividades', { headers: headers() })
    catalogo.value = data
    proponerMensualidad()
  } catch (e) {
    console.error('No se pudieron cargar los grupos:', e?.response?.data?.error || e.message)
  }
})
</script>
