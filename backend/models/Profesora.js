import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

const Profesora = sequelize.define('Profesora', {
  id:          { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  nombre:      { type: DataTypes.STRING(100), allowNull: false },
  apellido:    { type: DataTypes.STRING(100), allowNull: false },
  abreviatura: { type: DataTypes.STRING(10) },
  telefono:    { type: DataTypes.STRING(50) },
  email:       { type: DataTypes.STRING(150) },
  activo:      { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
  // Cómo se le paga (ver utils/pagoProfesoras.js): porcentaje de las cuotas,
  // monto fijo (mensual, quincenal o semanal) o no cobra (Eugenia, la dueña).
  forma_pago:      { type: DataTypes.ENUM('porcentaje', 'monto_fijo', 'no_cobra'), allowNull: false, defaultValue: 'porcentaje' },
  monto_fijo:      { type: DataTypes.DECIMAL(12, 2) },
  frecuencia_pago: { type: DataTypes.ENUM('mensual', 'quincenal', 'semanal') },
  // La forma anterior (solo "no cobra"): se mantiene igual a forma_pago para
  // que la pantalla de antes siga andando mientras se despliega la nueva.
  cobra_porcentaje: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: true },
}, { tableName: 'profesoras', timestamps: false })

export default Profesora
