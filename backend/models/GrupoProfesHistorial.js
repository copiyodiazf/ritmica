import { DataTypes } from 'sequelize'
import { sequelize } from '../database.js'

// Quién estuvo a cargo de cada grupo ANTES de un cambio de profesora, y hasta
// qué mes. Se escribe al eliminar una profesora (routes/profesoras.js): sus
// grupos pasan a otra desde un mes, y este registro guarda las de antes.
//
// Sueldos se calcula en el momento con las profesoras de cada grupo. Sin esto,
// al pasar el grupo de la que se va a otra, los meses que ya cobró la primera
// aparecían a nombre de la nueva (y ella con $0). Lo lee utils/profesDelMes.js.
const GrupoProfesHistorial = sequelize.define('GrupoProfesHistorial', {
  id:             { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
  actividad_id:   { type: DataTypes.INTEGER, allowNull: false },
  // Las profesoras que tenía el grupo hasta ese mes (inclusive)
  profesora_id:   { type: DataTypes.INTEGER },
  profesora_id_2: { type: DataTypes.INTEGER },
  hasta_anio:     { type: DataTypes.INTEGER, allowNull: false },
  hasta_mes:      { type: DataTypes.INTEGER, allowNull: false },
  motivo:         { type: DataTypes.STRING(255) },
  creado_por:     { type: DataTypes.INTEGER },
}, { tableName: 'grupo_profes_historial', timestamps: true, createdAt: 'creado_en', updatedAt: false })

export default GrupoProfesHistorial
