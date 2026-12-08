// Cálculos y textos de la sección Reportes del panel admin.
// Todo está pensado para una persona no técnica: palabras simples y cifras redondeadas.
import { addDaysToKey, colombiaDayKey } from './auditText.js'

export const REPORT_TYPES = [
  {
    id: 'rentabilidad',
    icon: '📈',
    title: 'Ganancias por cultivo',
    question: '¿Qué cultivos dejan ganancia y cuáles pérdida?',
  },
  {
    id: 'por-cultivo',
    icon: '🌱',
    title: 'Resumen de cada cultivo',
    question: 'Estado, inversión, cosecha y resultado de cada cultivo, etapa por etapa.',
  },
  {
    id: 'costos',
    icon: '💸',
    title: 'Gastos e ingresos',
    question: 'En qué se va la plata y cada movimiento, uno por uno.',
  },
  {
    id: 'produccion',
    icon: '🧺',
    title: 'Cosechas',
    question: 'Cuánto se cosechó, cuándo y a qué precio se vendió.',
  },
  {
    id: 'trabajador',
    icon: '👷',
    title: 'Trabajadores',
    question: 'Cuánto se ha pagado en mano de obra a cada trabajador.',
  },
]

export function reportTypeInfo(id) {
  return REPORT_TYPES.find((type) => type.id === id) || REPORT_TYPES[0]
}

export const REPORT_PERIODS = [
  { id: 'todo', label: 'Todo el tiempo' },
  { id: 'mes', label: 'Este mes' },
  { id: '3meses', label: 'Últimos 3 meses' },
  { id: 'anio', label: 'Este año' },
  { id: 'rango', label: 'Elegir fechas' },
]

/** Fechas (YYYY-MM-DD, día de Colombia) de cada periodo rápido. */
export function reportPeriodRange(period, now = new Date()) {
  const today = colombiaDayKey(now)
  const monthStart = `${today.slice(0, 8)}01`
  switch (period) {
    case 'mes':
      return { fechaInicio: monthStart, fechaFin: today }
    case '3meses': {
      const [y, m] = today.split('-').map(Number)
      const start = new Date(Date.UTC(y, m - 3, 1)).toISOString().slice(0, 10)
      return { fechaInicio: start, fechaFin: today }
    }
    case 'anio':
      return { fechaInicio: `${today.slice(0, 4)}-01-01`, fechaFin: today }
    case 'semana':
      return { fechaInicio: addDaysToKey(today, -6), fechaFin: today }
    default:
      return { fechaInicio: '', fechaFin: '' }
  }
}

// ---------- Formatos ----------

const moneyFormatter = new Intl.NumberFormat('es-CO', {
  style: 'currency',
  currency: 'COP',
  maximumFractionDigits: 0,
})
const numberFormatter = new Intl.NumberFormat('es-CO', { maximumFractionDigits: 1 })
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

export function toNumber(value) {
  const number = Number(value)
  return Number.isFinite(number) ? number : 0
}

export function formatMoney(value) {
  return moneyFormatter.format(Math.round(toNumber(value)))
}

/** Dinero con signo, para mostrar ganancias (+) y pérdidas (−). */
export function formatSignedMoney(value) {
  const number = Math.round(toNumber(value))
  if (number === 0) return formatMoney(0)
  return `${number > 0 ? '+' : '−'} ${formatMoney(Math.abs(number))}`
}

export function formatNumber(value) {
  return numberFormatter.format(toNumber(value))
}

export function formatPercent(ratio) {
  if (ratio == null || !Number.isFinite(Number(ratio))) return '—'
  return `${numberFormatter.format(Number(ratio) * 100)} %`
}

/** "6 dic 2026". Acepta 'YYYY-MM-DD' o fechas ISO; nunca corre el día por la zona horaria. */
export function formatReportDate(value) {
  if (!value) return '—'
  const key = String(value).slice(0, 10)
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) return String(value)
  const [y, m, d] = key.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

const SINGULAR_UNITS = {
  kilogramos: 'kilo',
  kilogramo: 'kilo',
  kg: 'kilo',
  bultos: 'bulto',
  libras: 'libra',
  toneladas: 'tonelada',
  gramos: 'gramo',
  unidades: 'unidad',
  litros: 'litro',
  mililitros: 'mililitro',
  arrobas: 'arroba',
  cargas: 'carga',
  racimos: 'racimo',
}

/** "Kilogramos" → "kilo", "Bultos" → "bulto". */
export function unitSingular(unit) {
  if (!unit) return 'unidad'
  const key = String(unit).trim().toLowerCase()
  if (SINGULAR_UNITS[key]) return SINGULAR_UNITS[key]
  return key.endsWith('s') ? key.slice(0, -1) : key
}

export function formatQuantity(value, unit) {
  return `${formatNumber(value)} ${unit || ''}`.trim()
}

/** 'gain' | 'loss' | 'none' (todavía no hay ventas ni gastos) | 'pending' (solo gastos, sin ventas). */
export function resultTone(ganancia, ingresos) {
  const profit = toNumber(ganancia)
  if (toNumber(ingresos) <= 0) return profit < 0 ? 'pending' : 'none'
  return profit >= 0 ? 'gain' : 'loss'
}

export function resultLabel(tone) {
  switch (tone) {
    case 'gain': return 'Con ganancia'
    case 'loss': return 'Con pérdida'
    case 'pending': return 'Aún sin ventas'
    default: return 'Sin movimientos'
  }
}

function capitalize(text) {
  const value = String(text || '').trim()
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : value
}

export function estadoLabel(estado) {
  return capitalize(String(estado || '').toLowerCase()) || 'Sin estado'
}

// ---------- Rentabilidad y resumen por cultivo ----------

// Orden natural del ciclo de un cultivo; las etapas desconocidas van antes de "sin etapa".
const STAGE_SEQUENCE = ['planificación', 'planificacion', 'preparación', 'preparacion', 'siembra', 'desarrollo', 'crecimiento', 'floración', 'floracion', 'maduración', 'maduracion', 'cosecha', 'postcosecha']

function stageOrder(stage) {
  if (stage.sinEtapa) return 1000
  const index = STAGE_SEQUENCE.indexOf(String(stage.etapa).trim().toLowerCase())
  return index === -1 ? 500 : index
}

/**
 * Las filas de rentabilidad / por cultivo vienen por cultivo y etapa.
 * Se agrupan por cultivo, con el detalle de sus etapas.
 */
export function groupCropRows(rows) {
  const crops = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = row.id ?? row.cultivo
    if (!crops.has(key)) {
      crops.set(key, {
        id: row.id,
        cultivo: row.cultivo || 'Sin nombre',
        tipo: row.tipo_cultivo || '',
        estado: row.estado || '',
        ingresos: 0,
        costos: 0,
        produccion: new Map(),
        etapas: [],
      })
    }
    const crop = crops.get(key)
    const ingresos = toNumber(row.total_ingresos)
    const costos = toNumber(row.total_costos)
    crop.ingresos += ingresos
    crop.costos += costos
    if (row.total_produccion != null && row.unidad_base) {
      crop.produccion.set(row.unidad_base, (crop.produccion.get(row.unidad_base) || 0) + toNumber(row.total_produccion))
    }
    crop.etapas.push({
      etapa: row.etapa || 'Gastos sin etapa',
      sinEtapa: !row.etapa,
      ingresos,
      costos,
      ganancia: ingresos - costos,
      produccion: row.total_produccion == null ? null : toNumber(row.total_produccion),
      unidad: row.unidad_base || null,
    })
  }

  return [...crops.values()].map((crop) => {
    const ganancia = crop.ingresos - crop.costos
    const units = [...crop.produccion.entries()]
    const [unidad, produccion] = units.length === 1 ? units[0] : [null, null]
    return {
      ...crop,
      ganancia,
      margen: crop.ingresos > 0 ? ganancia / crop.ingresos : null,
      tono: resultTone(ganancia, crop.ingresos),
      produccion: units.length === 1 ? produccion : null,
      unidad,
      produccionTexto: units.length === 0
        ? null
        : units.map(([unit, qty]) => formatQuantity(qty, unit)).join(' · '),
      // Todo lo invertido dividido entre lo cosechado.
      costoPorUnidad: units.length === 1 && produccion > 0 ? crop.costos / produccion : null,
      etapas: crop.etapas.sort((a, b) => stageOrder(a) - stageOrder(b)),
    }
  })
}

export function summarizeCrops(crops) {
  const list = Array.isArray(crops) ? crops : []
  const ingresos = list.reduce((sum, crop) => sum + crop.ingresos, 0)
  const costos = list.reduce((sum, crop) => sum + crop.costos, 0)
  const ganancia = ingresos - costos
  const conVentas = list.filter((crop) => crop.ingresos > 0)
  const byMargin = [...conVentas].sort((a, b) => b.margen - a.margen)
  const byProfit = [...list].sort((a, b) => a.ganancia - b.ganancia)
  return {
    cultivos: list.length,
    ingresos,
    costos,
    ganancia,
    margen: ingresos > 0 ? ganancia / ingresos : null,
    conGanancia: list.filter((crop) => crop.tono === 'gain').length,
    conPerdida: list.filter((crop) => crop.tono === 'loss').length,
    sinVentas: list.filter((crop) => crop.tono === 'pending' || crop.tono === 'none').length,
    mejor: byMargin[0] || null,
    peor: byProfit[0] && byProfit[0].ganancia < 0 ? byProfit[0] : null,
  }
}

function plural(count, singular, pluralText) {
  return `${count} ${count === 1 ? singular : pluralText}`
}

/** Conclusión en una o dos frases, para leer de un vistazo. */
export function profitSentence(summary) {
  if (!summary || summary.cultivos === 0) return ''
  const parts = []
  if (summary.ingresos <= 0) {
    parts.push(`Los cultivos llevan ${formatMoney(summary.costos)} invertidos y todavía no registran ventas.`)
  } else if (summary.ganancia >= 0) {
    const cents = Math.round(toNumber(summary.margen) * 100)
    parts.push(
      `Se vendieron ${formatMoney(summary.ingresos)} y se gastaron ${formatMoney(summary.costos)}: `
      + `quedó una ganancia de ${formatMoney(summary.ganancia)} (de cada $100 vendidos quedan $${cents}).`,
    )
  } else {
    parts.push(
      `Se vendieron ${formatMoney(summary.ingresos)} pero se gastaron ${formatMoney(summary.costos)}: `
      + `por ahora hay una pérdida de ${formatMoney(Math.abs(summary.ganancia))}.`,
    )
  }
  const counts = []
  if (summary.conGanancia) counts.push(plural(summary.conGanancia, 'cultivo con ganancia', 'cultivos con ganancia'))
  if (summary.conPerdida) counts.push(plural(summary.conPerdida, 'con pérdida', 'con pérdida'))
  if (summary.sinVentas) counts.push(plural(summary.sinVentas, 'todavía sin ventas', 'todavía sin ventas'))
  if (counts.length) parts.push(`${capitalize(counts.join(', '))}.`)
  if (summary.mejor && summary.mejor.margen > 0) {
    parts.push(`El que mejor va es ${summary.mejor.cultivo} (deja ${formatPercent(summary.mejor.margen)} de lo que vende).`)
  }
  return parts.join(' ')
}

// ---------- Gastos e ingresos ----------

/** Reparto de los gastos por categoría, con su porcentaje. */
export function categoryShares(byCategory) {
  const list = (Array.isArray(byCategory) ? byCategory : [])
    .map((item) => ({ categoria: item.categoria || 'Sin categoría', total: toNumber(item.costos) }))
    .filter((item) => item.total > 0)
  const total = list.reduce((sum, item) => sum + item.total, 0)
  return list
    .map((item) => ({ ...item, porcentaje: total > 0 ? item.total / total : 0 }))
    .sort((a, b) => b.total - a.total)
}

/**
 * Un gasto general repartido llega como una fila por cultivo. Para leerlo fácil
 * se muestra una sola vez, con el total y la lista de cultivos que lo comparten.
 */
export function costMovements(rows) {
  const list = []
  const shared = new Map()
  for (const item of rowsToMovements(rows)) {
    if (item.repartido == null) {
      list.push(item)
      continue
    }
    const key = [item.fecha, item.concepto, item.categoria, item.subcategoria].join('|')
    if (!shared.has(key)) {
      const merged = { ...item, cultivos: [], valor: 0 }
      shared.set(key, merged)
      list.push(merged)
    }
    const merged = shared.get(key)
    merged.valor += item.valor
    merged.cultivos.push(`${item.cultivo} (${formatNumber(item.repartido)} %)`)
  }
  for (const merged of shared.values()) {
    merged.cultivo = merged.cultivos.length === 1
      ? merged.cultivos[0]
      : `Gasto general repartido entre ${merged.cultivos.length} cultivos`
  }
  return list
}

function rowsToMovements(rows) {
  return (Array.isArray(rows) ? rows : []).map((row) => {
    const esIngreso = row.kind === 'income'
    const valor = esIngreso ? toNumber(row.ingreso) : toNumber(row.costo)
    return {
      id: row.rowId,
      esIngreso,
      fecha: row.fecha,
      cultivo: row.cultivo || 'Sin cultivo',
      etapa: row.etapa && row.etapa !== 'Sin etapa' ? row.etapa : '',
      categoria: row.categoria || '',
      subcategoria: row.subcategoria || '',
      concepto: row.concepto || (esIngreso ? 'Venta de cosecha' : 'Gasto'),
      detalle: esIngreso && row.cantidad != null
        ? `${formatQuantity(row.cantidad, row.unidad)} a ${formatMoney(row.valor_unitario)}`
        : '',
      repartido: row.origen === 'PRORRATEADO' ? toNumber(row.porcentaje_prorrateo) : null,
      valor,
    }
  })
}

export function filterMovements(movements, { kind = 'todos', search = '' } = {}) {
  const text = search.trim().toLowerCase()
  return movements.filter((item) => {
    if (kind === 'gastos' && item.esIngreso) return false
    if (kind === 'ingresos' && !item.esIngreso) return false
    if (!text) return true
    return [item.cultivo, item.etapa, item.categoria, item.subcategoria, item.concepto, ...(item.cultivos || [])]
      .some((value) => String(value || '').toLowerCase().includes(text))
  })
}

// ---------- Cosechas ----------

export function groupHarvests(rows) {
  const cosechas = (Array.isArray(rows) ? rows : [])
    .map((row) => ({
      cultivo: row.cultivo || 'Sin nombre',
      idCultivo: row.id_cultivo,
      etapa: row.etapa || '',
      fecha: row.fecha ? String(row.fecha).slice(0, 10) : '',
      cantidad: toNumber(row.cantidad),
      unidad: row.unidad || '',
      cantidadBase: row.cantidad_unidad_base == null ? null : toNumber(row.cantidad_unidad_base),
      unidadBase: row.unidad_base || null,
      precio: toNumber(row.precio_unitario),
      ingreso: row.ingreso != null ? toNumber(row.ingreso) : toNumber(row.cantidad) * toNumber(row.precio_unitario),
    }))
    .sort((a, b) => b.fecha.localeCompare(a.fecha))

  const byCrop = new Map()
  const totalsByUnit = new Map()
  for (const harvest of cosechas) {
    const key = harvest.idCultivo ?? harvest.cultivo
    if (!byCrop.has(key)) {
      byCrop.set(key, { cultivo: harvest.cultivo, cosechas: 0, ingresos: 0, unidades: new Map(), ultima: '' })
    }
    const crop = byCrop.get(key)
    crop.cosechas += 1
    crop.ingresos += harvest.ingreso
    crop.unidades.set(harvest.unidad, (crop.unidades.get(harvest.unidad) || 0) + harvest.cantidad)
    if (harvest.fecha > crop.ultima) crop.ultima = harvest.fecha
    const unit = harvest.unidadBase || harvest.unidad
    const qty = harvest.cantidadBase ?? harvest.cantidad
    totalsByUnit.set(unit, (totalsByUnit.get(unit) || 0) + qty)
  }

  const porCultivo = [...byCrop.values()]
    .map((crop) => {
      const units = [...crop.unidades.entries()]
      const single = units.length === 1 ? units[0] : null
      return {
        cultivo: crop.cultivo,
        cosechas: crop.cosechas,
        ingresos: crop.ingresos,
        ultima: crop.ultima,
        cantidadTexto: units.map(([unit, qty]) => formatQuantity(qty, unit)).join(' · '),
        precioPromedio: single && single[1] > 0 ? crop.ingresos / single[1] : null,
        unidad: single ? single[0] : null,
      }
    })
    .sort((a, b) => b.ingresos - a.ingresos)

  return {
    cosechas,
    porCultivo,
    totales: {
      cosechas: cosechas.length,
      ingresos: cosechas.reduce((sum, item) => sum + item.ingreso, 0),
      produccion: [...totalsByUnit.entries()].map(([unidad, cantidad]) => ({ unidad, cantidad })),
    },
  }
}

// ---------- Trabajadores ----------

export function groupWorkerPayments(rows) {
  const workers = new Map()
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = row.id ?? row.nombre
    if (!workers.has(key)) {
      workers.set(key, { id: row.id, nombre: row.nombre || 'Sin nombre', total: 0, cultivosAsignados: 0, detalle: [] })
    }
    const worker = workers.get(key)
    const total = toNumber(row.total_costos)
    worker.total += total
    worker.cultivosAsignados = Math.max(worker.cultivosAsignados, toNumber(row.cultivos_asignados))
    if (total > 0) {
      worker.detalle.push({ tipo: row.tipo_cultivo || 'Sin tipo', etapa: row.etapa || 'Sin etapa', total })
    }
  }
  return [...workers.values()]
    .map((worker) => ({ ...worker, detalle: worker.detalle.sort((a, b) => b.total - a.total) }))
    .sort((a, b) => b.total - a.total)
}
