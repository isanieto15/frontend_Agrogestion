// Utilidades del panel del trabajador (sin dependencias de React para poder probarlas).

/**
 * ¿El registro lo creó este usuario? Los costos traen el autor en `creadoPor`
 * (id_usuario) y las cosechas/etapas en `creadoPor` (creado_por).
 * Un registro sin autor conocido no es de nadie: solo el administrador lo modifica.
 */
export function isOwnRecord(record, userId) {
  const owner = record?.creadoPor ?? record?.creado_por ?? null
  const me = Number(userId)
  return owner != null && owner !== '' && Number.isFinite(me) && me > 0 && Number(owner) === me
}

// Toma la parte de fecha (YYYY-MM-DD) tal como viene del servidor, sin desfase por zona horaria.
export function toLocalDate(value) {
  if (!value) return null
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : new Date(value.getFullYear(), value.getMonth(), value.getDate())
  }
  const text = String(value).trim()
  const iso = text.match(/^(\d{4})-(\d{2})-(\d{2})/)
  if (iso) return new Date(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]))
  const dmy = text.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/)
  if (dmy) return new Date(Number(dmy[3]), Number(dmy[2]) - 1, Number(dmy[1]))
  const parsed = new Date(text)
  return Number.isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate())
}

export function formatDateShort(value) {
  const date = toLocalDate(value)
  return date
    ? date.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
    : '—'
}

// Días completos desde la fecha hasta hoy (o hasta `today`).
export function daysSince(value, today = new Date()) {
  const date = toLocalDate(value)
  if (!date) return null
  const start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
  return Math.max(0, Math.round((start - date) / 86_400_000))
}

// Valores distintos de un campo, ordenados, para armar las opciones de un filtro.
export function uniqueOptions(list, key) {
  const values = new Set()
  for (const item of list || []) {
    const value = typeof key === 'function' ? key(item) : item?.[key]
    if (value != null && String(value).trim() !== '') values.add(String(value).trim())
  }
  return [...values].sort((a, b) => a.localeCompare(b, 'es'))
}

export function normalizeKey(value) {
  return String(value || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .replace(/[\s_]+/g, '-')
}

export const isActiveRecord = (record) =>
  String(record?.estado_registro ?? record?.estadoRegistro ?? '').trim().toUpperCase() === 'ACTIVO'

// Nombre corto del autor: "Tú" si es el usuario, su nombre si se conoce o "Sin registro".
export function authorLabel(record, userId) {
  if (isOwnRecord(record, userId)) return 'Tú'
  const name = record?.creadoPorNombre || record?.usuario
  return name && String(name).trim() ? String(name).trim() : 'Sin registro'
}
