// Textos de la auditoría en lenguaje sencillo para la dueña de la finca.
// Las fechas llegan del backend en UTC (ISO con "Z") y se muestran en hora de Colombia.
import { formatMoney, numberFormatter } from './dashboardFormat.js'

export const AUDIT_TIMEZONE = 'America/Bogota'

const dayKeyFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: AUDIT_TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit',
})
const timeFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: AUDIT_TIMEZONE, hour: 'numeric', minute: '2-digit', hour12: true,
})
const longDayFormatter = new Intl.DateTimeFormat('es-CO', {
  timeZone: AUDIT_TIMEZONE, weekday: 'long', day: 'numeric', month: 'long', year: 'numeric',
})

// auditoria.fecha se guarda en UTC. Si la fecha llega sin zona (backend anterior:
// "2026-12-01T16:45:00.000000"), se interpreta como UTC y no como hora local.
function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  let text = String(value).trim()
  const sinZona = /^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)
  if (sinZona) {
    // JavaScript solo acepta hasta milisegundos.
    text = `${text.replace(' ', 'T').replace(/(\.\d{3})\d+$/, '$1')}Z`
  }
  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

const capitalize = (text) => (text ? text.charAt(0).toUpperCase() + text.slice(1) : text)

/** Día en hora de Colombia como 'YYYY-MM-DD'. */
export function colombiaDayKey(value = new Date()) {
  const date = toDate(value)
  return date ? dayKeyFormatter.format(date) : ''
}

/** Suma días a una fecha 'YYYY-MM-DD' sin depender de la zona del navegador. */
export function addDaysToKey(key, days) {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10)
}

/** Hora en Colombia, p. ej. "11:25 a. m.". */
export function formatAuditTime(value) {
  const date = toDate(value)
  return date ? timeFormatter.format(date) : '--'
}

/** "Lunes, 1 de diciembre de 2026, 11:25 a. m." */
export function formatAuditDateTime(value) {
  const date = toDate(value)
  if (!date) return 'Fecha no disponible'
  return `${capitalize(longDayFormatter.format(date))}, ${timeFormatter.format(date)}`
}

/** Título de un día del historial: "Hoy", "Ayer" o "Lunes, 30 de noviembre de 2026". */
export function dayHeading(dayKey, now = new Date()) {
  const today = colombiaDayKey(now)
  if (dayKey === today) return 'Hoy'
  if (dayKey === addDaysToKey(today, -1)) return 'Ayer'
  const [y, m, d] = dayKey.split('-').map(Number)
  // Mediodía UTC: el mismo día calendario en Colombia.
  return capitalize(longDayFormatter.format(new Date(Date.UTC(y, m - 1, d, 17))))
}

/** Rango de fechas (en días de Colombia) para los botones rápidos de periodo. */
export function periodRange(period, now = new Date()) {
  const today = colombiaDayKey(now)
  switch (period) {
    case 'hoy': return { fechaDesde: today, fechaHasta: today }
    case '7dias': return { fechaDesde: addDaysToKey(today, -6), fechaHasta: today }
    case 'mes': return { fechaDesde: `${today.slice(0, 8)}01`, fechaHasta: today }
    default: return { fechaDesde: '', fechaHasta: '' }
  }
}

// ---------- Tipos de acción ----------

export const ACTION_INFO = {
  CREACION: { label: 'Registros nuevos', short: 'Nuevo', icon: '➕', tone: 'create' },
  ACTUALIZACION: { label: 'Modificaciones', short: 'Modificado', icon: '✏️', tone: 'update' },
  DESACTIVACION: { label: 'Anulaciones', short: 'Anulado', icon: '🚫', tone: 'cancel' },
  REACTIVACION: { label: 'Reanudados', short: 'Reanudado', icon: '↩️', tone: 'restore' },
  ELIMINACION_FISICA: { label: 'Eliminaciones', short: 'Eliminado', icon: '🗑️', tone: 'delete' },
  CAMBIO_ESTADO_REGISTRO: { label: 'Cambios de estado', short: 'Cambio de estado', icon: '🔄', tone: 'update' },
  CAMBIO_CREDENCIAL: { label: 'Cambios de contraseña', short: 'Contraseña', icon: '🔑', tone: 'key' },
  RESTABLECIMIENTO_SOLICITADO: { label: 'Recuperaciones de contraseña', short: 'Recuperación', icon: '📧', tone: 'key' },
  CONSULTA_REPORTE: { label: 'Reportes consultados', short: 'Reporte', icon: '📊', tone: 'report' },
  EXPORTACION: { label: 'Reportes descargados', short: 'Descarga', icon: '⬇️', tone: 'report' },
}

export const actionInfo = (accion) => ACTION_INFO[accion] || { label: accion, short: accion, icon: '•', tone: 'update' }

// Áreas del sistema (columna "modulo" de la auditoría).
export const AREA_LABELS = {
  COSTOS: 'Costos',
  COSECHAS: 'Cosechas',
  CULTIVOS: 'Cultivos y etapas',
  FINCAS: 'Fincas',
  USUARIOS: 'Usuarios',
  COSTEO: 'Configuración',
  REPORTES: 'Reportes',
}

// ---------- Frases ----------

// Cómo se nombra cada tipo de registro en una frase.
const ENTITY_NOUN = {
  costo: 'un costo',
  cosecha: 'una cosecha',
  cultivo: 'el cultivo',
  etapa_cultivo: 'la etapa',
  finca: 'la finca',
  usuario: 'la cuenta de',
  usuario_finca: 'una finca asignada',
  usuario_cultivo: 'un cultivo asignado',
  usuario_modulo: 'el acceso al módulo',
  usuario_modulos: 'el acceso al módulo',
  etapas: 'la etapa del catálogo',
  tipos_cultivo: 'el tipo de cultivo',
  estado_cultivo: 'el estado de cultivo',
  categoria_costo: 'la categoría de costo',
  subcategoria_costo: 'la subcategoría de costo',
  estado_pago: 'el estado de pago',
  tipo_precio: 'el tipo de precio',
  unidades_medidas: 'la unidad de medida',
  etapas_tipo_cultivo: 'las etapas de un tipo de cultivo',
  prorrateo_costos_generales: 'la distribución de costos generales',
  conversion_unidades_cultivo: 'una conversión de unidades',
  pago_mano_obra: 'un pago de mano de obra',
  costo_insumo_detalle: 'un consumo de inventario',
  reportes: 'el reporte',
}

// Registros que se "anulan" (los demás se archivan o desactivan).
const ANULABLES = new Set(['costo', 'cosecha', 'etapa_cultivo', 'pago_mano_obra'])
const ARCHIVABLES = new Set(['cultivo', 'finca'])

function verbFor(accion, entidad) {
  switch (accion) {
    case 'CREACION':
      if (entidad === 'usuario') return 'creó'
      if (entidad === 'usuario_finca' || entidad === 'usuario_cultivo') return 'asignó'
      if (entidad === 'usuario_modulo' || entidad === 'usuario_modulos') return 'dio'
      if (['costo', 'cosecha', 'pago_mano_obra', 'costo_insumo_detalle'].includes(entidad)) return 'registró'
      return entidad === 'etapa_cultivo' ? 'agregó' : 'creó'
    case 'ACTUALIZACION': return 'modificó'
    case 'DESACTIVACION':
      if (ANULABLES.has(entidad)) return 'anuló'
      if (ARCHIVABLES.has(entidad)) return 'archivó'
      return 'desactivó'
    case 'REACTIVACION':
      if (ANULABLES.has(entidad) || ARCHIVABLES.has(entidad)) return 'reanudó'
      return 'reactivó'
    case 'ELIMINACION_FISICA':
      if (entidad === 'usuario_finca' || entidad === 'usuario_cultivo') return 'quitó'
      if (entidad === 'usuario_modulo' || entidad === 'usuario_modulos') return 'quitó'
      return 'eliminó'
    case 'CAMBIO_ESTADO_REGISTRO': return 'cambió el estado de'
    default: return 'modificó'
  }
}

const quote = (text) => `“${text}”`

/** Detalle corto que acompaña la frase: valor, cantidad, porcentaje... */
export function referenceExtra(event) {
  const ref = event.referencia || {}
  const parts = []
  if (event.entidad === 'cosecha' && ref.cantidad != null) {
    parts.push(`${numberFormatter.format(ref.cantidad)}${ref.unidad ? ` ${ref.unidad.toLowerCase()}` : ''}`)
  }
  if (event.entidad === 'costo_insumo_detalle' && ref.cantidad != null) {
    parts.push(`${numberFormatter.format(ref.cantidad)}${ref.unidad ? ` ${ref.unidad}` : ''}`)
  }
  if (ref.valor != null) parts.push(formatMoney(ref.valor))
  if (ref.porcentaje != null) parts.push(`${numberFormatter.format(ref.porcentaje)}%`)
  return parts.join(' · ')
}

/**
 * Frase del evento sin el nombre de la persona, p. ej.
 * "anuló un costo de Jornales" o "asignó a Ana Pérez a la finca Monterey".
 */
export function describeAuditAction(event) {
  const { accion, entidad } = event
  const ref = event.referencia || {}
  const cultivo = event.cultivo ? ` del cultivo ${quote(event.cultivo)}` : ''

  switch (accion) {
    case 'CAMBIO_CREDENCIAL':
      if (ref.persona && ref.persona === event.usuario) return 'cambió su contraseña o un dato de acceso'
      return ref.persona ? `cambió la contraseña o un dato de acceso de ${ref.persona}` : 'cambió una contraseña o un dato de acceso'
    case 'RESTABLECIMIENTO_SOLICITADO':
      return 'pidió un código para recuperar la contraseña'
    case 'CONSULTA_REPORTE':
      return `consultó el reporte${ref.nombre ? ` ${quote(ref.nombre)}` : ''}`
    case 'EXPORTACION':
      return `descargó el reporte${ref.nombre ? ` ${quote(ref.nombre)}` : ''}${ref.formato ? ` en ${String(ref.formato).toUpperCase()}` : ''}`
    default:
      break
  }

  const verb = verbFor(accion, entidad)
  switch (entidad) {
    case 'usuario_finca': {
      const persona = ref.persona || 'un usuario'
      const finca = ref.finca ? ` la finca ${quote(ref.finca)}` : ' una finca'
      return accion === 'ELIMINACION_FISICA'
        ? `quitó a ${persona} de${finca}`
        : accion === 'CREACION' ? `asignó a ${persona} a${finca}` : `${verb} la asignación de ${persona} a${finca}`
    }
    case 'usuario_cultivo': {
      const persona = ref.persona || 'un usuario'
      const destino = event.cultivo ? ` el cultivo ${quote(event.cultivo)}` : ' un cultivo'
      return accion === 'ELIMINACION_FISICA'
        ? `quitó a ${persona} de${destino}`
        : accion === 'CREACION' ? `asignó a ${persona} a${destino}` : `${verb} la asignación de ${persona} a${destino}`
    }
    case 'usuario_modulo':
    case 'usuario_modulos':
      return `${verb} ${ref.persona ? `a ${ref.persona} ` : ''}acceso al módulo${ref.nombre ? ` ${quote(ref.nombre)}` : ''}`
    case 'usuario':
      return `${verb} la cuenta de ${ref.persona || 'un usuario'}`
    case 'pago_mano_obra':
      return `${verb} un pago de mano de obra${ref.persona ? ` a ${ref.persona}` : ''}${cultivo}`
    case 'costo': {
      const nombre = ref.nombre ? ` de ${ref.nombre}` : ''
      const donde = event.cultivo ? ` en ${quote(event.cultivo)}` : ' (costo general)'
      return `${verb} un costo${nombre}${donde}`
    }
    case 'cosecha':
      return `${verb} una cosecha${event.cultivo ? ` en ${quote(event.cultivo)}` : ''}`
    case 'etapa_cultivo':
      return `${verb} la etapa${ref.nombre ? ` ${quote(ref.nombre)}` : ''}${cultivo}`
    case 'cultivo':
      return `${verb} el cultivo${event.cultivo || ref.nombre ? ` ${quote(event.cultivo || ref.nombre)}` : ''}`
    case 'costo_insumo_detalle':
      return `${verb} un consumo de inventario${event.cultivo ? ` en ${quote(event.cultivo)}` : ''}`
    default: {
      const noun = ENTITY_NOUN[entidad] || 'un registro'
      return `${verb} ${noun}${ref.nombre ? ` ${quote(ref.nombre)}` : ''}`
    }
  }
}

// Cuando varias filas son parte de una misma acción (misma persona, mismo
// instante), se muestra primero la más importante.
const ENTITY_PRIORITY = [
  'cultivo', 'costo', 'cosecha', 'etapa_cultivo', 'usuario', 'finca', 'pago_mano_obra',
  'usuario_cultivo', 'usuario_finca', 'prorrateo_costos_generales',
]
const priorityOf = (event) => {
  const index = ENTITY_PRIORITY.indexOf(event.entidad)
  return index === -1 ? ENTITY_PRIORITY.length : index
}

/**
 * Agrupa los eventos por día (hora de Colombia) y, dentro de cada día, junta
 * los que ocurrieron en la misma operación (misma persona y mismo instante).
 * Devuelve [{ key, heading, groups: [{ main, related: [] }] }] en el mismo orden.
 */
export function groupAuditEvents(events, now = new Date()) {
  const days = []
  let currentDay = null
  let lastGroup = null
  for (const event of events || []) {
    const key = colombiaDayKey(event.fecha) || 'sin-fecha'
    if (!currentDay || currentDay.key !== key) {
      currentDay = { key, heading: key === 'sin-fecha' ? 'Sin fecha' : dayHeading(key, now), groups: [] }
      days.push(currentDay)
      lastGroup = null
    }
    const sameOperation = lastGroup
      && lastGroup.fecha === event.fecha
      && lastGroup.usuarioId === event.usuarioId
    if (sameOperation) {
      lastGroup.items.push(event)
    } else {
      lastGroup = { fecha: event.fecha, usuarioId: event.usuarioId, items: [event] }
      currentDay.groups.push(lastGroup)
    }
  }
  for (const day of days) {
    day.groups = day.groups.map(({ items }) => {
      const sorted = [...items].sort((a, b) => priorityOf(a) - priorityOf(b))
      return { main: sorted[0], related: sorted.slice(1) }
    })
  }
  return days
}

// ---------- Detalle: qué cambió ----------

export const FIELD_LABELS = {
  id_usuario: 'Usuario',
  usuario_id: 'Usuario',
  id_trabajador: 'Trabajador',
  creado_por: 'Registrado por',
  idcultivo: 'Cultivo',
  idfinca: 'Finca',
  idtipocultivo: 'Tipo de cultivo',
  idetapa: 'Etapa',
  idetapacultivo: 'Etapa del cultivo',
  idetapa_cultivo: 'Etapa del cultivo',
  idcategoria: 'Categoría',
  idsubcategoria: 'Subcategoría',
  idestadocultivo: 'Estado',
  idestado_pago: 'Estado de pago',
  idunidadmedida: 'Unidad de medida',
  idtipoprecio: 'Tipo de precio',
  idtipo_precio: 'Tipo de precio',
  id_roles: 'Rol',
  idmodulo: 'Módulo',
  nombre: 'Nombre',
  nombre_etapa: 'Etapa',
  primer_nombre: 'Primer nombre',
  segundo_nombre: 'Segundo nombre',
  primer_apellido: 'Primer apellido',
  segundo_apellido: 'Segundo apellido',
  telefono: 'Teléfono',
  correo: 'Correo',
  email: 'Correo',
  correo_recuperacion: 'Correo de recuperación',
  identificacion: 'Identificación',
  cargo: 'Cargo',
  descripcion: 'Descripción',
  valor: 'Valor',
  fecha: 'Fecha',
  fecha_inicio: 'Fecha de inicio',
  fecha_final: 'Fecha final',
  fecha_cosecha: 'Fecha de cosecha',
  cantidad_cosechada: 'Cantidad cosechada',
  precio_unitario: 'Precio por unidad',
  estado_registro: 'Estado del registro',
  porcentaje: 'Porcentaje',
  orden: 'Orden',
  factor_a_unidad_base: 'Equivalencia',
  es_unidad_base: 'Unidad principal',
  cantidad_utilizada: 'Cantidad usada',
  unidad_medida: 'Unidad',
  costo_unitario_aplicado: 'Costo por unidad',
  subtotal: 'Subtotal',
  id_kardex: 'Salida de inventario',
  codigo_contable: 'Código contable',
  incluir_costo_unitario: 'Cuenta en el costo por unidad',
  tipoReporte: 'Reporte',
  formato: 'Formato',
  numeroFilas: 'Filas descargadas',
  fechaInicio: 'Fecha inicial',
  fechaFin: 'Fecha final',
}

const RELATED_FIELD_MAP = {
  id_usuario: 'usuarios',
  usuario_id: 'usuarios',
  id_trabajador: 'usuarios',
  creado_por: 'usuarios',
  idcultivo: 'cultivos',
  idfinca: 'fincas',
  idtipocultivo: 'tiposCultivo',
  idetapa: 'etapas',
  idetapacultivo: 'etapasCultivo',
  idetapa_cultivo: 'etapasCultivo',
  idcategoria: 'categorias',
  idsubcategoria: 'subcategorias',
  idestadocultivo: 'estadosCultivo',
  idestado_pago: 'estadosPago',
  idunidadmedida: 'unidades',
  idtipoprecio: 'tiposPrecio',
  id_roles: 'roles',
  idmodulo: 'modulos',
}

const MONEY_FIELDS = new Set(['valor', 'precio_unitario', 'subtotal', 'costo_unitario_aplicado'])
const DATE_FIELDS = new Set(['fecha', 'fecha_inicio', 'fecha_final', 'fecha_cosecha', 'fechaInicio', 'fechaFin'])
const HIDDEN_FIELDS = new Set([
  'password', 'password_hash', 'contraseña', 'contrasena', 'refresh_token', 'refresh_token_hash',
  'token', 'token_hash', 'access_token', 'secret', 'code', 'created_at', 'updated_at', 'foto_perfil',
])

/** Campos que se muestran al dueño: sin claves internas ni datos sensibles. */
export function isVisibleField(field) {
  if (HIDDEN_FIELDS.has(String(field).toLowerCase())) return false
  if (FIELD_LABELS[field]) return true
  // Identificadores internos (idcosto, id_usuario_finca...) no le dicen nada al usuario.
  return !/^id/i.test(field)
}

export function fieldLabel(field) {
  return FIELD_LABELS[field] || capitalize(String(field).replace(/_/g, ' '))
}

function formatDateOnly(value) {
  const text = String(value)
  const match = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (!match) return text
  const [, y, m, d] = match
  return capitalize(new Intl.DateTimeFormat('es-CO', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })
    .format(new Date(Date.UTC(Number(y), Number(m) - 1, Number(d)))))
}

/** Valor legible de un campo: nombres en vez de números, dinero, fechas y Sí/No. */
export function formatFieldValue(field, value, related) {
  if (value === null || value === undefined || value === '') return '—'
  const relatedTable = RELATED_FIELD_MAP[field]
  if (relatedTable) {
    const name = related?.[relatedTable]?.[String(value)]
    return name || `Registro #${value}`
  }
  if (field === 'estado_registro') {
    return Number(value) === 1 || String(value).toUpperCase() === 'ACTIVO' ? 'Activo' : 'Anulado / inactivo'
  }
  if (MONEY_FIELDS.has(field) && Number.isFinite(Number(value))) return formatMoney(value)
  if (field === 'porcentaje' && Number.isFinite(Number(value))) return `${numberFormatter.format(Number(value))}%`
  if (DATE_FIELDS.has(field)) return formatDateOnly(value)
  if (typeof value === 'boolean') return value ? 'Sí' : 'No'
  if (typeof value === 'number') return numberFormatter.format(value)
  if (typeof value === 'object') {
    return Object.entries(value)
      .filter(([, v]) => v !== null && v !== '' && v !== undefined)
      .map(([k, v]) => `${fieldLabel(k)}: ${formatFieldValue(k, v, related)}`)
      .join(' · ') || '—'
  }
  return String(value)
}

/**
 * Filas de la tabla "qué cambió". En una creación solo hay valores nuevos y en
 * una eliminación solo anteriores; en una modificación, solo lo que cambió.
 */
export function changeRows(event) {
  const before = event.valoresAnteriores || {}
  const after = event.valoresNuevos || {}
  const fields = event.columnasModificadas?.length
    ? event.columnasModificadas
    : [...new Set([...Object.keys(before), ...Object.keys(after)])]
  return fields
    .filter(isVisibleField)
    .map((field) => ({
      field,
      label: fieldLabel(field),
      antes: formatFieldValue(field, before[field], event.relacionados),
      despues: formatFieldValue(field, after[field], event.relacionados),
    }))
    .filter((row) => !(row.antes === '—' && row.despues === '—'))
}
