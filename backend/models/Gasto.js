import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Gastos del estudio que no salen de la caja diaria: alquiler, servicios,
// limpieza, mantenimiento, publicidad... Los carga la dirección desde Gastos.
//
// No son los egresos de la caja (models/Egreso.js), ni los sueldos de las
// profesoras: esos dos se suman solos al cuadro financiero, y cargarlos acá
// también los contaría dos veces.
const Gasto = sequelize.define('Gasto', {
  id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  fecha:       { type: DataTypes.DATEONLY, allowNull: false },
  categoria:   { type: DataTypes.STRING(100), allowNull: false },
  descripcion: { type: DataTypes.TEXT },
  monto:       { type: DataTypes.DECIMAL(12,2), allowNull: false },
  medio_pago:  { type: DataTypes.ENUM('efectivo','transferencia','tarjeta','mercadopago','debito'), defaultValue: 'transferencia' },
  // Se repite todos los meses (alquiler, internet): se puede traer del mes anterior
  fijo:        { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false },
  // De qué gasto fijo se copió, para no traerlo dos veces al mismo mes
  copiado_de:  { type: DataTypes.INTEGER },
  creado_por:  { type: DataTypes.INTEGER },
}, { tableName: 'gastos', timestamps: true, createdAt: 'creado_en', updatedAt: false })

export default Gasto
