import { Op } from 'sequelize'
import Egreso from '../models/Egreso.js'
import Gasto from '../models/Gasto.js'
import { liquidarMes } from './liquidacion.js'

// El cuadro financiero de un mes: ingresos − gastos = resultado neto.
//
// - Ingresos: las cuotas e inscripciones DE ese mes (por el mes de la cuota,
//   aunque se hayan cobrado antes o después). Es el mismo criterio de Sueldos:
//   el sueldo de octubre sale de las cuotas de octubre, y así ingreso y sueldo
//   caen en el mismo mes.
// - Gastos, por su fecha:
//   · sueldos de las profesoras: se calculan solos (utils/liquidacion.js), no
//     se cargan; las cuotas "a revisar" no entran hasta que tengan grupo;
//   · egresos de la caja diaria: también se suman solos;
//   · los gastos cargados en Gastos (alquiler, servicios...).

export function rangoDelMes(mes, anio) {
  const ultimo = new Date(Date.UTC(anio, mes, 0)).getUTCDate()
  const mm = String(mes).padStart(2, '0')
  return [`${anio}-${mm}-01`, `${anio}-${mm}-${String(ultimo).padStart(2, '0')}`]
}

export async function resumenDelMes(mes, anio, liquidacion = null) {
  const rango = rangoDelMes(mes, anio)
  const [liq, egresosCaja, gastos] = await Promise.all([
    liquidacion || liquidarMes(mes, anio),
    Egreso.findAll({ where: { fecha: { [Op.between]: rango } }, attributes: ['monto'] }),
    Gasto.findAll({ where: { fecha: { [Op.between]: rango } }, attributes: ['categoria', 'monto'] }),
  ])

  let cuotas = 0, inscripciones = 0
  for (const { cuota } of liq.cuotasConGrupo) {
    if (cuota.tipo === 'inscripcion') inscripciones += Number(cuota.monto)
    else cuotas += Number(cuota.monto)
  }

  const porCategoria = new Map()
  for (const g of gastos) porCategoria.set(g.categoria, (porCategoria.get(g.categoria) || 0) + Number(g.monto))
  const cargados = [...porCategoria.entries()].map(([categoria, total]) => ({ categoria, total })).sort((a, b) => b.total - a.total)
  const cargadosTotal = cargados.reduce((s, c) => s + c.total, 0)
  const cajaTotal = egresosCaja.reduce((s, e) => s + Number(e.monto), 0)

  const totalIngresos = cuotas + inscripciones
  const totalGastos = liq.total_liquidado + cajaTotal + cargadosTotal
  return {
    mes, anio,
    ingresos: { cuotas, inscripciones, total: totalIngresos },
    gastos: {
      sueldos: liq.total_liquidado,
      sueldos_a_revisar: { cantidad: liq.a_revisar.length, monto: liq.a_revisar.reduce((s, c) => s + c.monto, 0) },
      egresos_caja: cajaTotal,
      cargados,
      cargados_total: cargadosTotal,
      total: totalGastos,
    },
    neto: totalIngresos - totalGastos,
  }
}
