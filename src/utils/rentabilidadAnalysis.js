const pct = (num, den) => (den > 0 ? (num / den) * 100 : null)

/**
 * Agrega a cada cultivo los indicadores "efectivos" que muestra la tabla.
 * Con `prorratear`, los costos generales de la finca (sin cultivo) se reparten
 * entre los cultivos en proporción a sus costos directos (o en partes iguales
 * si ninguno tiene costos), para ver la rentabilidad real de cada uno.
 */
export function applyProrrateo(cultivos = [], costosGenerales = 0, prorratear = false) {
  const totalDirecto = cultivos.reduce((acc, c) => acc + (c.costo || 0), 0)
  return cultivos.map((c) => {
    let costoGeneral = 0
    if (prorratear && costosGenerales > 0 && cultivos.length > 0) {
      costoGeneral = totalDirecto > 0
        ? costosGenerales * ((c.costo || 0) / totalDirecto)
        : costosGenerales / cultivos.length
    }
    const costoTotal = (c.costo || 0) + costoGeneral
    const ganancia = (c.ingresos || 0) - costoTotal
    return {
      ...c,
      costoGeneral,
      costoTotal,
      gananciaEfectiva: ganancia,
      margenEfectivo: pct(ganancia, c.ingresos || 0),
      roiEfectivo: pct(ganancia, costoTotal),
      costoUnitarioEfectivo: c.costoUnitario != null && c.produccion?.[0]?.cantidad > 0
        ? costoTotal / c.produccion[0].cantidad
        : null,
    }
  })
}

const SORTERS = {
  nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
  ingresos: (a, b) => a.ingresos - b.ingresos,
  costo: (a, b) => a.costoTotal - b.costoTotal,
  ganancia: (a, b) => a.gananciaEfectiva - b.gananciaEfectiva,
  margen: (a, b) => (a.margenEfectivo ?? -Infinity) - (b.margenEfectivo ?? -Infinity),
  roi: (a, b) => (a.roiEfectivo ?? -Infinity) - (b.roiEfectivo ?? -Infinity),
  pendiente: (a, b) => a.pendiente - b.pendiente,
}

export function sortCultivos(rows, key = 'ganancia', direction = 'desc') {
  const sorter = SORTERS[key] || SORTERS.ganancia
  const sorted = [...rows].sort(sorter)
  return direction === 'desc' ? sorted.reverse() : sorted
}

export const ESTADO_FILTERS = [
  { value: 'todos', label: 'Todos' },
  { value: 'en proceso', label: 'En proceso' },
  { value: 'finalizado', label: 'Finalizados' },
  { value: 'otros', label: 'Pausados / otros' },
]

export function filterByEstado(rows, estado = 'todos') {
  if (estado === 'todos') return rows
  if (estado === 'otros') return rows.filter((c) => c.estado !== 'en proceso' && c.estado !== 'finalizado')
  return rows.filter((c) => c.estado === estado)
}

/**
 * Frases cortas que resumen qué está pasando, ordenadas por relevancia.
 * `money` formatea pesos (se inyecta para poder probar sin Intl de navegador).
 */
export function buildInsights(data, rows, money) {
  if (!data) return []
  const insights = []
  const { summary } = data
  const conIngresos = rows.filter((c) => c.ingresos > 0)

  const perdidas = conIngresos.filter((c) => c.gananciaEfectiva < 0).sort((a, b) => a.gananciaEfectiva - b.gananciaEfectiva)
  if (perdidas.length > 0) {
    const peor = perdidas[0]
    insights.push({
      tone: 'bad',
      text: `${peor.nombre} pierde ${money(Math.abs(peor.gananciaEfectiva))}: sus costos superan lo que vendió.`
        + (peor.costoUnitarioEfectivo != null && peor.precioPromedio != null
          ? ` Producir cuesta ${money(peor.costoUnitarioEfectivo)} por unidad (${peor.unidad.toLowerCase()}) y se vende a ${money(peor.precioPromedio)}.`
          : ''),
      cultivoId: peor.id,
    })
  }

  const mejores = conIngresos.filter((c) => c.gananciaEfectiva > 0).sort((a, b) => b.gananciaEfectiva - a.gananciaEfectiva)
  if (mejores.length > 0) {
    const mejor = mejores[0]
    const totalGanancia = mejores.reduce((acc, c) => acc + c.gananciaEfectiva, 0)
    const share = totalGanancia > 0 ? Math.round((mejor.gananciaEfectiva / totalGanancia) * 100) : 0
    insights.push({
      tone: 'good',
      text: `${mejor.nombre} es el más rentable: ${money(mejor.gananciaEfectiva)} de ganancia`
        + (mejores.length > 1 ? ` (${share}% de la ganancia de los cultivos rentables).` : '.'),
      cultivoId: mejor.id,
    })
  }

  const enInversion = rows.filter((c) => c.ingresos === 0 && c.costoTotal > 0)
  if (enInversion.length > 0) {
    const invertido = enInversion.reduce((acc, c) => acc + c.costoTotal, 0)
    insights.push({
      tone: 'neutral',
      text: `${enInversion.length === 1 ? enInversion[0].nombre + ' aún no tiene' : enInversion.length + ' cultivos aún no tienen'} ventas: llevan ${money(invertido)} invertidos.`,
    })
  }

  const categorias = new Map()
  rows.forEach((c) => (c.costosPorCategoria || []).forEach((cat) => {
    categorias.set(cat.categoria, (categorias.get(cat.categoria) || 0) + cat.total)
  }))
  const totalDirecto = [...categorias.values()].reduce((acc, v) => acc + v, 0)
  const top = [...categorias.entries()].sort((a, b) => b[1] - a[1])[0]
  if (top && totalDirecto > 0 && top[1] > 0) {
    insights.push({
      tone: 'neutral',
      text: `${top[0]} es el mayor rubro: ${Math.round((top[1] / totalDirecto) * 100)}% de los costos directos de los cultivos.`,
    })
  }

  if (summary.costosGenerales > 0 && summary.costosTotales > 0) {
    insights.push({
      tone: 'neutral',
      text: `Los costos generales de la finca (${money(summary.costosGenerales)}) son el ${Math.round((summary.costosGenerales / summary.costosTotales) * 100)}% del gasto total y reducen la ganancia de ${money(summary.gananciaBruta)} a ${money(summary.gananciaNeta)}.`,
    })
  }

  const etapaTop = (data.costosPorEtapa || []).find((e) => e.etapa !== 'Sin etapa asociada')
  if (etapaTop) {
    insights.push({ tone: 'neutral', text: `La etapa con más gasto es ${etapaTop.etapa} (${money(etapaTop.total)}).` })
  }

  return insights.slice(0, 5)
}

const csvCell = (value) => {
  if (value == null) return ''
  const text = typeof value === 'number' ? String(Math.round(value * 100) / 100) : String(value)
  return /[";\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

// CSV separado por ";" (lo abre bien Excel en configuración regional de Colombia).
export function rentabilidadToCsv(rows, categorias = [], prorratear = false) {
  const header = [
    'Cultivo', 'Tipo', 'Estado', 'Inicio', 'Fin', 'Días',
    'Ingresos', 'Costos directos', ...(prorratear ? ['Costos generales asignados', 'Costo total'] : []),
    ...categorias.map((c) => `Costo ${c}`),
    'Ganancia', 'Margen %', 'ROI %', 'Por pagar', 'Unidad', 'Costo unitario', 'Precio promedio',
  ]
  const lines = rows.map((c) => [
    c.nombre, c.tipo, c.estado, c.fechaInicio, c.fechaFinal, c.dias,
    c.ingresos, c.costo, ...(prorratear ? [c.costoGeneral, c.costoTotal] : []),
    ...categorias.map((cat) => c.costosPorCategoria?.find((x) => x.categoria === cat)?.total || 0),
    c.gananciaEfectiva, c.margenEfectivo, c.roiEfectivo, c.pendiente, c.unidad, c.costoUnitarioEfectivo, c.precioPromedio,
  ].map(csvCell).join(';'))
  return [header.map(csvCell).join(';'), ...lines].join('\n')
}
