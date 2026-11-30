const copFormatter = new Intl.NumberFormat('es-CO', { style: 'currency', currency: 'COP', maximumFractionDigits: 0 })
export const numberFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 2 })

export const formatMoney = (value) => copFormatter.format(Number(value) || 0)

// Formato corto para ejes y listas: $850 mil, $9,8 M, $1,2 mil M.
export function formatCompactMoney(value) {
  const n = Number(value) || 0
  const abs = Math.abs(n)
  const sign = n < 0 ? '-' : ''
  if (abs >= 1e9) return `${sign}$${numberFormatter.format(+(abs / 1e9).toFixed(1))} mil M`
  if (abs >= 1e6) return `${sign}$${numberFormatter.format(+(abs / 1e6).toFixed(1))} M`
  if (abs >= 1e3) return `${sign}$${numberFormatter.format(Math.round(abs / 1e3))} mil`
  return `${sign}$${numberFormatter.format(abs)}`
}

const ESTADO_LABELS = {
  'en proceso': 'En proceso',
  'en pausa': 'En pausa',
  suspendido: 'Suspendido',
  finalizado: 'Finalizado',
  perdido: 'Perdido',
}
export const estadoLabel = (estado) => ESTADO_LABELS[estado] || (estado ? estado.charAt(0).toUpperCase() + estado.slice(1) : 'Sin estado')
export const estadoClass = (estado) => `dash-estado dash-estado--${String(estado || 'sin').replace(/\s+/g, '-')}`

export const formatPct =(value) => (value == null || !Number.isFinite(value) ? '—' : `${Math.round(value)}%`)

/**
 * Variación contra el periodo anterior. `goodWhenUp` indica si subir es bueno
 * (ingresos, ganancia) o malo (costos).
 */
export function computeDelta(current, previous, goodWhenUp = true) {
  if (previous == null || !Number.isFinite(previous)) return null
  if (previous === 0 && current === 0) return null
  const diff = current - previous
  if (diff === 0) return { text: 'Sin cambio', tone: 'neutral', arrow: '→' }
  const tone = (diff > 0) === goodWhenUp ? 'good' : 'bad'
  const arrow = diff > 0 ? '▲' : '▼'
  if (previous === 0) return { text: 'Nuevo', tone, arrow }
  const pct = Math.round((diff / Math.abs(previous)) * 100)
  return { text: `${Math.abs(pct)}%`, tone, arrow }
}
