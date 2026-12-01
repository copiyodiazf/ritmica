<template>
  <div class="p-6 lg:p-8">
    <!-- Encabezado y mes (los filtros en una sola fila, arriba de todo) -->
    <div class="flex items-end justify-between flex-wrap gap-4 mb-8">
      <div>
        <h1 class="font-display text-3xl font-bold text-ritmica-dark">Dashboard</h1>
        <p class="font-body text-gray-500 mt-1">Resumen general · {{ fechaHoy }}</p>
      </div>
      <div class="flex gap-2 items-end">
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Mes</label>
          <select v-model.number="mes" class="input w-36" @change="cargarMes">
            <option v-for="m in 12" :key="m" :value="m">{{ MESES_LARGOS[m - 1] }}</option>
          </select>
        </div>
        <div>
          <label class="block font-body text-xs text-gray-500 mb-1">Año</label>
          <select v-model.number="anio" class="input w-24" @change="cargarMes">
            <option v-for="a in anios" :key="a" :value="a">{{ a }}</option>
          </select>
        </div>
      </div>
    </div>

    <div v-if="error" class="card p-4 text-red-500 font-body text-sm mb-6">{{ error }}</div>

    <!-- KPIs -->
    <div class="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
      <div class="card p-5">
        <p class="font-body text-xs text-gray-400 uppercase tracking-wider mb-1">Alumnas activas</p>
        <p class="font-display text-3xl font-bold text-ritmica-dark">{{ hoy.totalActivas }}</p>
        <p class="font-body text-xs text-gray-400 mt-1">{{ hoy.totalVisitas }} visitas</p>
      </div>
      <div class="card p-5">
        <p class="font-body text-xs text-gray-400 uppercase tracking-wider mb-1">Ingresos de {{ MESES_LARGOS[mes - 1].toLowerCase() }}</p>
        <p class="font-display text-2xl font-bold text-ritmica-dark">${{ fmt(cuadro?.ingresos.total) }}</p>
        <p class="font-body text-xs text-gray-400 mt-1">cuotas e inscripciones</p>
      </div>
      <div class="card p-5">
        <p class="font-body text-xs text-gray-400 uppercase tracking-wider mb-1">Gastos de {{ MESES_LARGOS[mes - 1].toLowerCase() }}</p>
        <p class="font-display text-2xl font-bold text-ritmica-dark">${{ fmt(cuadro?.gastos.total) }}</p>
        <p class="font-body text-xs text-gray-400 mt-1">sueldos, caja y gastos cargados</p>
      </div>
      <div class="card p-5">
        <p class="font-body text-xs text-gray-400 uppercase tracking-wider mb-1">Resultado neto</p>
        <p class="font-display text-2xl font-bold text-ritmica-dark">${{ fmt(cuadro?.neto) }}</p>
        <p v-if="cuadro" class="font-body text-xs mt-1 font-semibold" :class="cuadro.neto >= 0 ? 'text-emerald-600' : 'text-red-600'">
          {{ cuadro.neto >= 0 ? '▲ Ganancia' : '▼ Pérdida' }}
        </p>
      </div>
    </div>

    <div v-if="cargando" class="text-center py-10 text-gray-400 font-body">Calculando...</div>

    <template v-else-if="datos">
      <!-- Cuadro financiero + evolución -->
      <div class="grid lg:grid-cols-3 gap-6 mb-6">
        <div class="card p-6 min-w-0">
          <div class="flex items-center justify-between mb-4">
            <h2 class="font-display text-lg font-bold text-ritmica-dark">Cuadro financiero</h2>
            <RouterLink to="/gastos" class="font-body text-xs text-ritmica-pink hover:underline">Cargar gastos →</RouterLink>
          </div>
          <table class="w-full font-body text-sm cuadro">
            <tbody>
              <tr><td colspan="2" class="pt-1 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">Ingresos</td></tr>
              <tr><td class="py-1 text-gray-600">Cuotas</td><td class="py-1 text-right tabular-nums">${{ fmt(cuadro.ingresos.cuotas) }}</td></tr>
              <tr><td class="py-1 text-gray-600">Inscripciones</td><td class="py-1 text-right tabular-nums">${{ fmt(cuadro.ingresos.inscripciones) }}</td></tr>
              <tr class="border-t border-gray-100"><td class="py-1.5 font-semibold text-gray-800">Total ingresos</td><td class="py-1.5 text-right font-semibold tabular-nums">${{ fmt(cuadro.ingresos.total) }}</td></tr>

              <tr><td colspan="2" class="pt-4 pb-1 text-xs font-semibold text-gray-400 uppercase tracking-wider">Gastos</td></tr>
              <tr>
                <td class="py-1 text-gray-600">
                  Sueldos de profesoras <span class="text-xs text-gray-400">(automático)</span>
                  <RouterLink v-if="cuadro.gastos.sueldos_a_revisar.cantidad" to="/sueldos" class="block text-xs text-amber-600 hover:underline">
                    ⚠️ {{ cuadro.gastos.sueldos_a_revisar.cantidad }} cuotas sin grupo todavía no suman
                  </RouterLink>
                </td>
                <td class="py-1 text-right tabular-nums align-top">${{ fmt(cuadro.gastos.sueldos) }}</td>
              </tr>
              <tr>
                <td class="py-1 text-gray-600">Egresos de la caja diaria <span class="text-xs text-gray-400">(automático)</span></td>
                <td class="py-1 text-right tabular-nums">${{ fmt(cuadro.gastos.egresos_caja) }}</td>
              </tr>
              <tr v-for="c in cuadro.gastos.cargados" :key="c.categoria">
                <td class="py-1 text-gray-600">{{ c.categoria }}</td>
                <td class="py-1 text-right tabular-nums">${{ fmt(c.total) }}</td>
              </tr>
              <tr v-if="!cuadro.gastos.cargados.length">
                <td colspan="2" class="py-1 text-xs text-gray-400">Sin gastos cargados en el mes.</td>
              </tr>
              <tr class="border-t border-gray-100"><td class="py-1.5 font-semibold text-gray-800">Total gastos</td><td class="py-1.5 text-right font-semibold tabular-nums">${{ fmt(cuadro.gastos.total) }}</td></tr>

              <tr class="border-t-2 border-gray-200">
                <td class="pt-3 font-bold text-ritmica-dark">Resultado neto</td>
                <td class="pt-3 text-right font-bold tabular-nums" :class="cuadro.neto >= 0 ? 'text-ritmica-dark' : 'text-red-600'">${{ fmt(cuadro.neto) }}</td>
              </tr>
            </tbody>
          </table>
          <p class="font-body text-xs text-gray-400 mt-4">
            Los ingresos son las cuotas de ese mes, aunque se hayan cobrado en otro (como Sueldos). Los gastos van por su fecha.
          </p>
        </div>

        <!-- Evolución: ingresos y gastos por mes (dos series, una sola escala) -->
        <div class="card p-6 lg:col-span-2 min-w-0">
          <div class="flex items-center justify-between flex-wrap gap-2 mb-4">
            <h2 class="font-display text-lg font-bold text-ritmica-dark">Últimos 6 meses</h2>
            <div class="flex items-center gap-4 font-body text-xs text-gray-600">
              <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm" :style="{ background: COLOR_INGRESOS }"></span>Ingresos</span>
              <span class="flex items-center gap-1.5"><span class="w-3 h-3 rounded-sm" :style="{ background: COLOR_GASTOS }"></span>Gastos</span>
            </div>
          </div>

          <div class="relative" @mouseleave="mesHover = null">
            <div class="flex">
              <!-- Escala -->
              <div class="w-12 flex-shrink-0 flex flex-col justify-between text-right pr-2 font-body text-[11px] text-gray-400 tabular-nums" :style="{ height: ALTO + 'px' }">
                <span v-for="t in ticks.slice().reverse()" :key="t">{{ compacto(t) }}</span>
              </div>
              <!-- Columnas -->
              <div class="flex-1 relative" :style="{ height: ALTO + 'px' }">
                <div v-for="t in ticks" :key="'g' + t" class="absolute left-0 right-0 border-t border-gray-100" :style="{ bottom: (t / escalaMax * 100) + '%' }"></div>
                <!-- Cada mes ocupa el mismo ancho, así el nombre de abajo queda justo debajo -->
                <div class="absolute inset-0 flex items-end">
                  <div
                    v-for="(e, i) in evolucion" :key="`${e.anio}-${e.mes}`"
                    class="flex-1 h-full flex items-end justify-center gap-[2px] cursor-default"
                    :class="mesHover === i ? 'bg-gray-50' : ''"
                    @mouseenter="mesHover = i"
                  >
                    <div class="w-3 sm:w-5 rounded-t" :style="{ height: alto(e.ingresos), background: COLOR_INGRESOS }"></div>
                    <div class="w-3 sm:w-5 rounded-t" :style="{ height: alto(e.gastos), background: COLOR_GASTOS }"></div>
                  </div>
                </div>
              </div>
            </div>
            <div class="flex pl-12">
              <span v-for="e in evolucion" :key="'l' + e.mes + e.anio" class="flex-1 font-body text-xs text-gray-500 text-center">{{ MESES_CORTOS[e.mes - 1] }}</span>
            </div>
            <!-- Detalle al pasar el mouse -->
            <div v-if="mesHover !== null" class="absolute top-0 bg-white border border-gray-200 shadow-lg rounded-xl px-4 py-3 font-body text-xs pointer-events-none whitespace-nowrap z-10" :style="posicionDetalle(mesHover)">
              <p class="font-semibold text-gray-800 mb-1">{{ MESES_LARGOS[evolucion[mesHover].mes - 1] }} {{ evolucion[mesHover].anio }}</p>
              <p class="flex items-center gap-1.5 text-gray-600"><span class="w-2 h-2 rounded-sm" :style="{ background: COLOR_INGRESOS }"></span>Ingresos <span class="ml-auto pl-3 tabular-nums">${{ fmt(evolucion[mesHover].ingresos) }}</span></p>
              <p class="flex items-center gap-1.5 text-gray-600"><span class="w-2 h-2 rounded-sm" :style="{ background: COLOR_GASTOS }"></span>Gastos <span class="ml-auto pl-3 tabular-nums">${{ fmt(evolucion[mesHover].gastos) }}</span></p>
              <p class="text-gray-800 font-semibold mt-1">Neto <span class="float-right pl-3 tabular-nums">${{ fmt(evolucion[mesHover].neto) }}</span></p>
            </div>
          </div>

          <!-- La misma información en tabla -->
          <table class="w-full font-body text-xs mt-5">
            <thead>
              <tr class="text-gray-400 uppercase tracking-wider">
                <th class="text-left py-1 font-medium">Mes</th>
                <th class="text-right py-1 font-medium">Ingresos</th>
                <th class="text-right py-1 font-medium">Gastos</th>
                <th class="text-right py-1 font-medium">Neto</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="e in evolucion" :key="'t' + e.mes + e.anio" class="border-t border-gray-50">
                <td class="py-1 text-gray-600">{{ MESES_LARGOS[e.mes - 1] }} {{ e.anio }}</td>
                <td class="py-1 text-right tabular-nums text-gray-700">${{ fmt(e.ingresos) }}</td>
                <td class="py-1 text-right tabular-nums text-gray-700">${{ fmt(e.gastos) }}</td>
                <td class="py-1 text-right tabular-nums font-semibold" :class="e.neto >= 0 ? 'text-gray-800' : 'text-red-600'">${{ fmt(e.neto) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <!-- Cobros por grupo / por sede y lo que falta cobrar -->
      <div class="grid lg:grid-cols-3 gap-6 mb-6">
        <div class="card p-6 lg:col-span-2 min-w-0">
          <h2 class="font-display text-lg font-bold text-ritmica-dark mb-1">Cobros por grupo</h2>
          <p class="font-body text-xs text-gray-400 mb-4">Cuotas e inscripciones de {{ MESES_LARGOS[mes - 1].toLowerCase() }}</p>
          <div v-if="!datos.cobros.por_grupo.length" class="text-gray-400 font-body text-sm">Sin cobros en el mes.</div>
          <div v-else class="space-y-2">
            <div v-for="g in datos.cobros.por_grupo" :key="g.id" class="flex items-center gap-3 font-body text-sm" :title="`${g.nombre} · ${g.sede}: $${fmt(g.total)} en ${g.cantidad} pagos`">
              <span class="w-44 truncate text-gray-700 flex-shrink-0">{{ g.nombre }}</span>
              <div class="flex-1 flex items-center gap-2 min-w-0">
                <div class="h-3 rounded-r" :style="{ width: ancho(g.total, maxGrupo), background: COLOR_INGRESOS }"></div>
                <span class="text-xs text-gray-600 tabular-nums whitespace-nowrap">${{ fmt(g.total) }}</span>
              </div>
            </div>
            <p v-if="datos.cobros.sin_grupo.cantidad" class="font-body text-xs text-amber-600 pt-1">
              ⚠️ ${{ fmt(datos.cobros.sin_grupo.total) }} en {{ datos.cobros.sin_grupo.cantidad }} pagos sin grupo (se puede asignar en Sueldos)
            </p>
          </div>
        </div>

        <div class="space-y-6 min-w-0">
          <div class="card p-6">
            <h2 class="font-display text-lg font-bold text-ritmica-dark mb-4">Cobros por sede</h2>
            <div v-for="s in datos.cobros.por_sede" :key="s.id" class="flex justify-between font-body text-sm py-1 border-b border-gray-50 last:border-0">
              <span class="text-gray-700">{{ s.nombre }}</span>
              <span class="tabular-nums text-gray-800">${{ fmt(s.total) }} <span class="text-xs text-gray-400">· {{ pct(s.total, cuadro.ingresos.total) }}</span></span>
            </div>
            <p v-if="!datos.cobros.por_sede.length" class="text-gray-400 font-body text-sm">Sin cobros en el mes.</p>
          </div>

          <div class="card p-6">
            <h2 class="font-display text-lg font-bold text-ritmica-dark mb-1">Lo que falta cobrar</h2>
            <p class="font-body text-xs text-gray-400 mb-3">Alumnas activas sin la cuota de {{ MESES_LARGOS[mes - 1].toLowerCase() }}</p>
            <p class="font-display text-3xl font-bold text-ritmica-dark">{{ datos.falta_cobrar.alumnas }} <span class="font-body text-sm font-normal text-gray-500">alumnas</span></p>
            <p class="font-body text-sm text-gray-600 mt-1">Estimado: <span class="font-semibold tabular-nums">${{ fmt(datos.falta_cobrar.monto_estimado) }}</span></p>
            <p v-if="datos.falta_cobrar.sin_cuota_cargada" class="font-body text-xs text-amber-600 mt-2">
              ⚠️ {{ datos.falta_cobrar.sin_cuota_cargada }} están en grupos sin cuota cargada: no suman al estimado.
              <RouterLink to="/grupos" class="underline">Cargarla en Grupos</RouterLink>
            </p>
            <p v-if="datos.falta_cobrar.sin_grupo" class="font-body text-xs text-gray-400 mt-1">{{ datos.falta_cobrar.sin_grupo }} no están en ningún grupo.</p>
            <div v-if="datos.falta_cobrar.por_grupo.length" class="mt-3 border-t border-gray-100 pt-2 max-h-48 overflow-y-auto">
              <div v-for="g in datos.falta_cobrar.por_grupo" :key="g.id" class="flex justify-between font-body text-xs py-0.5">
                <span class="text-gray-600 truncate pr-2">{{ g.nombre }}</span>
                <span class="text-gray-700 tabular-nums whitespace-nowrap">{{ g.alumnas }}<span v-if="g.mensualidad"> · ${{ fmt(g.monto) }}</span></span>
              </div>
            </div>
            <RouterLink to="/pagos" class="inline-block font-body text-xs text-ritmica-pink hover:underline mt-3">Ver quiénes son →</RouterLink>
          </div>
        </div>
      </div>

      <!-- Alumnas por grupo, sede y profesora -->
      <div class="grid lg:grid-cols-3 gap-6 mb-6">
        <div class="card p-6 lg:col-span-2 min-w-0">
          <h2 class="font-display text-lg font-bold text-ritmica-dark mb-1">Alumnas por grupo</h2>
          <p class="font-body text-xs text-gray-400 mb-4">Activas hoy, contra el cupo de cada grupo</p>
          <div class="space-y-3">
            <div v-for="g in datos.alumnas.por_grupo" :key="g.id" class="font-body">
              <div class="flex justify-between gap-2 text-sm mb-1">
                <span class="text-gray-700 truncate min-w-0">
                  {{ g.nombre }}
                  <span class="text-xs text-gray-400">· {{ g.sede }}<span v-if="g.profesoras.length"> · {{ g.profesoras.join(' y ') }}</span></span>
                </span>
                <span class="text-xs tabular-nums whitespace-nowrap flex-shrink-0" :class="excede(g) ? 'text-amber-700 font-semibold' : 'text-gray-600'">
                  <span v-if="excede(g)">⚠️ </span>{{ g.alumnas }}<span v-if="g.capacidad"> / {{ g.capacidad }}</span>
                </span>
              </div>
              <!-- Medidor: el fondo es un tono claro del mismo color -->
              <div v-if="g.capacidad" class="h-2 rounded-full overflow-hidden" style="background:#FCE7F3">
                <div class="h-full rounded-full" :style="{ width: Math.min(100, g.alumnas / g.capacidad * 100) + '%', background: excede(g) ? '#D97706' : COLOR_INGRESOS }"></div>
              </div>
            </div>
          </div>
        </div>

        <div class="space-y-6 min-w-0">
          <div class="card p-6">
            <h2 class="font-display text-lg font-bold text-ritmica-dark mb-4">Por sede</h2>
            <div v-for="s in datos.alumnas.por_sede" :key="s.id" class="flex justify-between font-body text-sm py-1 border-b border-gray-50 last:border-0">
              <span class="text-gray-700">{{ s.nombre }}</span>
              <span class="tabular-nums text-gray-800">{{ s.alumnas }}</span>
            </div>
          </div>
          <div class="card p-6">
            <h2 class="font-display text-lg font-bold text-ritmica-dark mb-4">Por profesora</h2>
            <div v-for="p in datos.alumnas.por_profesora" :key="p.id" class="flex justify-between font-body text-sm py-1 border-b border-gray-50 last:border-0">
              <span class="text-gray-700 truncate pr-2">{{ p.nombre }}</span>
              <span class="tabular-nums text-gray-800 whitespace-nowrap">{{ p.alumnas }} <span class="text-xs text-gray-400">· {{ p.grupos }} {{ p.grupos === 1 ? 'grupo' : 'grupos' }}</span></span>
            </div>
            <p class="font-body text-xs text-gray-400 mt-2">Una alumna de un grupo compartido cuenta para las dos.</p>
          </div>
        </div>
      </div>
    </template>

    <div class="grid lg:grid-cols-3 gap-6">
      <!-- Cumpleaños -->
      <div class="card p-6">
        <h2 class="font-display text-lg font-bold text-ritmica-dark mb-4">🎂 Cumpleaños hoy</h2>
        <div v-if="!hoy.cumpleaniosHoy?.length" class="text-gray-400 font-body text-sm">
          Nadie cumple años hoy.
        </div>
        <div v-else class="space-y-2">
          <div
            v-for="a in hoy.cumpleaniosHoy"
            :key="a.id"
            class="flex items-center gap-3 p-3 bg-ritmica-rose rounded-xl"
          >
            <span class="text-2xl">🎀</span>
            <div>
              <p class="font-body text-sm font-semibold text-ritmica-dark">{{ a.nombre }} {{ a.apellido }}</p>
              <p class="font-body text-xs text-gray-400">{{ edad(a.fecha_nacimiento) }} años</p>
            </div>
          </div>
        </div>
      </div>

      <!-- Accesos rápidos -->
      <div class="card p-6 lg:col-span-2">
        <h2 class="font-display text-lg font-bold text-ritmica-dark mb-4">Accesos rápidos</h2>
        <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <RouterLink
            v-for="acc in accesos"
            :key="acc.to"
            :to="acc.to"
            class="flex flex-col items-center gap-2 p-4 rounded-2xl bg-ritmica-rose hover:bg-ritmica-pink/10 transition-colors group"
          >
            <span class="text-3xl">{{ acc.icon }}</span>
            <span class="font-body text-xs text-gray-600 group-hover:text-ritmica-pink text-center">{{ acc.label }}</span>
          </RouterLink>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import axios from 'axios'
import { edad } from '../utils/fechas.js'

// Colores de las dos series (validados para que se distingan también con
// daltonismo): el rosa de la marca para ingresos y un azul para gastos. El rojo
// queda para avisos, no para "gastos".
const COLOR_INGRESOS = '#E91E8C'
const COLOR_GASTOS   = '#2563EB'
const ALTO = 180

const MESES_LARGOS = ['Enero','Febrero','Marzo','Abril','Mayo','Junio','Julio','Agosto','Septiembre','Octubre','Noviembre','Diciembre']
const MESES_CORTOS = ['Ene','Feb','Mar','Abr','May','Jun','Jul','Ago','Sep','Oct','Nov','Dic']

const ahora = new Date()
const mes   = ref(ahora.getMonth() + 1)
const anio  = ref(ahora.getFullYear())
const anios = Array.from({ length: 4 }, (_, i) => ahora.getFullYear() - i)

const hoy        = ref({ totalActivas: 0, totalVisitas: 0, cumpleaniosHoy: [] })
const datos      = ref(null)
const evolucion  = ref([])
const cargando   = ref(true)
const error      = ref('')
const mesHover   = ref(null)

const cuadro = computed(() => datos.value?.cuadro || null)

const fechaHoy = ahora.toLocaleDateString('es-AR', { weekday:'long', day:'numeric', month:'long', year:'numeric' })

function fmt(n) { return Math.round(Number(n || 0)).toLocaleString('es-AR') }
const formatoCompacto = new Intl.NumberFormat('es-AR', { notation: 'compact', maximumFractionDigits: 1 })
function compacto(n) { return '$' + formatoCompacto.format(n) }
function pct(parte, total) { return total ? Math.round(parte / total * 100) + '%' : '—' }
function excede(g) { return g.capacidad && g.alumnas > g.capacidad }

// Escala del gráfico en pasos limpios (1, 2, 2,5 o 5 por potencia de diez), para
// que las marcas se lean: $2,5 M, $5 M... y no $2,3 M, $4,5 M.
const escala = computed(() => {
  const max = Math.max(...evolucion.value.flatMap(e => [e.ingresos, e.gastos]), 1)
  const bruto = max / 4
  const potencia = Math.pow(10, Math.floor(Math.log10(bruto)))
  const paso = [1, 2, 2.5, 5, 10].map(f => f * potencia).find(p => p >= bruto)
  return { paso, tope: Math.ceil(max / paso) * paso }
})
const escalaMax = computed(() => escala.value.tope)
const ticks = computed(() => Array.from({ length: Math.round(escala.value.tope / escala.value.paso) + 1 }, (_, i) => i * escala.value.paso))

// El detalle se abre al costado de la columna (a la derecha en la primera mitad,
// a la izquierda en la segunda), para no taparla
function posicionDetalle(i) {
  const n = evolucion.value.length
  return i < n / 2
    ? { left: `calc(3rem + ${(i + 1) / n} * (100% - 3rem))` }
    : { right: `calc(${(n - i) / n} * (100% - 3rem))` }
}
function alto(v) { return Math.max(0, v / escalaMax.value * 100) + '%' }

const maxGrupo = computed(() => Math.max(...(datos.value?.cobros.por_grupo || []).map(g => g.total), 1))
function ancho(v, max) { return Math.max(2, v / max * 100) * 0.8 + '%' }

const accesos = [
  { to: '/alumnas',  icon: '🩰', label: 'Alumnas' },
  { to: '/pagos',    icon: '💳', label: 'Registrar pago' },
  { to: '/caja',     icon: '🏧', label: 'Caja del día' },
  { to: '/gastos',   icon: '📒', label: 'Gastos' },
  { to: '/sueldos',  icon: '💰', label: 'Sueldos' },
  { to: '/grupos',   icon: '🗂️', label: 'Grupos' },
]

function headers() { return { Authorization: `Bearer ${localStorage.getItem('ritmica_token')}` } }

async function cargarMes() {
  cargando.value = true
  error.value = ''
  mesHover.value = null
  try {
    const params = { mes: mes.value, anio: anio.value }
    const [m, e] = await Promise.all([
      axios.get('/api/dashboard/mes',       { params, headers: headers() }),
      axios.get('/api/dashboard/evolucion', { params: { ...params, meses: 6 }, headers: headers() }),
    ])
    datos.value = m.data
    evolucion.value = e.data
  } catch (err) {
    error.value = err.response?.data?.error || 'No se pudieron cargar las estadísticas'
  } finally {
    cargando.value = false
  }
}

onMounted(async () => {
  cargarMes()
  try {
    const { data } = await axios.get('/api/dashboard', { headers: headers() })
    hoy.value = data
  } catch {}
})
</script>
