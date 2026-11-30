import { Fragment, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import '../styles/admin-dashboard.css'
import '../styles/admin-rentabilidad.css'
import KpiTile from './KpiTile.jsx'
import { fetchRentabilidadForFinca } from '../services/dashboardService.js'
import { computeDelta, estadoClass, estadoLabel, formatCompactMoney, formatMoney, formatPct, numberFormatter } from '../utils/dashboardFormat.js'
import {
  ESTADO_FILTERS,
  applyProrrateo,
  buildInsights,
  filterByEstado,
  rentabilidadToCsv,
  sortCultivos,
} from '../utils/rentabilidadAnalysis.js'

const PRORRATEO_KEY = 'rentabilidad.prorratear'
const readPrefs = () => {
  try { return localStorage.getItem(PRORRATEO_KEY) === '1' } catch { return false }
}

const COLUMNS = [
  { key: 'nombre', label: 'Cultivo', align: 'left' },
  { key: 'estado', label: 'Estado', align: 'left', sortable: false },
  { key: 'ingresos', label: 'Ingresos' },
  { key: 'costo', label: 'Costos' },
  { key: 'ganancia', label: 'Ganancia' },
  { key: 'margen', label: 'Margen' },
  { key: 'roi', label: 'ROI' },
  { key: 'unitario', label: 'Costo vs precio / unidad', sortable: false },
  { key: 'pendiente', label: 'Por pagar' },
]

const INSIGHT_ICON = { bad: '🔻', good: '🏆', neutral: '💡' }

const toneOf = (value) => (value > 0 ? 'is-positive' : value < 0 ? 'is-negative' : '')

function slug(text) {
  return String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '').toLowerCase()
}

export default function AdminRentabilidad({
  fincaId,
  fincaNombre,
  month,
  year,
  monthOptions,
  yearOptions,
  onMonthChange,
  onYearChange,
  onClearFilters,
  onOpenCultivo,
  refreshKey,
}) {
  const [data, setData] = useState(null)
  const [isLoading, setIsLoading] = useState(false)
  const [error, setError] = useState(null)
  const [reloadTick, setReloadTick] = useState(0)
  const [prorratear, setProrratear] = useState(readPrefs)
  const [estadoFilter, setEstadoFilter] = useState('todos')
  const [sort, setSort] = useState({ key: 'ganancia', dir: 'desc' })
  const [expandedId, setExpandedId] = useState(null)
  const requestRef = useRef(0)

  useEffect(() => {
    const requestId = ++requestRef.current
    const numericId = Number(fincaId)
    if (!Number.isInteger(numericId) || numericId <= 0) return
    // eslint-disable-next-line react-hooks/set-state-in-effect -- marca de carga mientras llega la petición
    setIsLoading(true)
    setError(null)
    fetchRentabilidadForFinca(numericId, { month, year })
      .then((result) => {
        if (requestId === requestRef.current) setData(result)
      })
      .catch((err) => {
        if (requestId === requestRef.current) setError(err.message || 'No se pudo cargar el análisis de rentabilidad.')
      })
      .finally(() => {
        if (requestId === requestRef.current) setIsLoading(false)
      })
  }, [fincaId, month, year, refreshKey, reloadTick])

  const toggleProrrateo = () => {
    setProrratear((prev) => {
      const next = !prev
      try { localStorage.setItem(PRORRATEO_KEY, next ? '1' : '0') } catch { /* sin almacenamiento */ }
      return next
    })
  }

  const allRows = useMemo(
    () => applyProrrateo(data?.cultivos || [], data?.summary?.costosGenerales || 0, prorratear),
    [data, prorratear],
  )
  const rows = useMemo(
    () => sortCultivos(filterByEstado(allRows, estadoFilter), sort.key, sort.dir),
    [allRows, estadoFilter, sort],
  )
  const insights = useMemo(() => buildInsights(data, allRows, formatMoney), [data, allRows])
  const categorias = useMemo(() => data?.categorias || [], [data])
  const categoriaIndex = useMemo(() => new Map(categorias.map((c, i) => [c, i])), [categorias])

  const totals = useMemo(() => rows.reduce((acc, r) => ({
    ingresos: acc.ingresos + r.ingresos,
    costo: acc.costo + r.costoTotal,
    general: acc.general + r.costoGeneral,
    ganancia: acc.ganancia + r.gananciaEfectiva,
    pendiente: acc.pendiente + r.pendiente,
  }), { ingresos: 0, costo: 0, general: 0, ganancia: 0, pendiente: 0 }), [rows])

  const handleSort = (key) => {
    setSort((prev) => ({ key, dir: prev.key === key && prev.dir === 'desc' ? 'asc' : 'desc' }))
  }

  const exportCsv = useCallback(() => {
    const csv = rentabilidadToCsv(rows, categorias, prorratear)
    const blob = new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `rentabilidad_${slug(fincaNombre || 'finca')}_${slug(data?.period?.label || 'historial')}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    URL.revokeObjectURL(url)
  }, [rows, categorias, prorratear, fincaNombre, data])

  const summary = data?.summary
  const previous = data?.previous
  const compareCaption = previous ? `vs ${previous.label}` : null
  const isFiltered = Boolean(month || year)

  // Escala de la gráfica de ganancia: eje en cero, negativos a la izquierda.
  const gananciaChart = useMemo(() => {
    const items = sortCultivos(allRows.filter((r) => r.ingresos > 0 || r.costoTotal > 0), 'ganancia', 'desc')
    const maxPos = Math.max(0, ...items.map((r) => r.gananciaEfectiva))
    const maxNeg = Math.max(0, ...items.map((r) => -r.gananciaEfectiva))
    const span = maxPos + maxNeg || 1
    return { items, zero: (maxNeg / span) * 100, span }
  }, [allRows])

  const estructura = useMemo(
    () => sortCultivos(allRows.filter((r) => r.costoTotal > 0), 'costo', 'desc'),
    [allRows],
  )

  return (
    <div className={`dash rent${isLoading && data ? ' dash--refreshing' : ''}`} aria-busy={isLoading}>
      <div className="dash-toolbar">
        <div className="dash-toolbar__title">
          <p className="dash-eyebrow">Análisis de rentabilidad</p>
          <h2>{fincaNombre ? `Finca ${fincaNombre}` : 'Finca seleccionada'}</h2>
          <p className="dash-toolbar__period">
            {data?.period?.label || 'Todo el historial'}
            {previous ? <span> · comparado con {previous.label}</span> : null}
          </p>
        </div>
        <div className="dash-filters">
          <label className="dash-field">
            <span>Mes</span>
            <select value={month} onChange={(e) => onMonthChange(e.target.value)}>
              {monthOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          <label className="dash-field">
            <span>Año</span>
            <select value={year} onChange={(e) => onYearChange(e.target.value)}>
              {yearOptions.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          </label>
          {isFiltered ? (
            <button type="button" className="dash-btn dash-btn--ghost" onClick={onClearFilters}>Quitar filtros</button>
          ) : null}
          <button type="button" className="dash-btn" onClick={() => setReloadTick((t) => t + 1)} disabled={isLoading}>
            <span aria-hidden="true" className={isLoading ? 'dash-spin' : ''}>↻</span> Actualizar
          </button>
          <button type="button" className="dash-btn dash-btn--solid" onClick={exportCsv} disabled={!data || rows.length === 0}>
            ⬇ Exportar CSV
          </button>
        </div>
      </div>

      {error ? <div className="dash-banner dash-banner--error" role="alert">{error}</div> : null}
      {isLoading && !data ? <div className="dash-skeleton"><div className="dash-skel dash-skel--card" /></div> : null}

      {summary ? (
        <>
          <section className="dash-kpis" aria-label="Resumen de rentabilidad">
            <KpiTile
              label="Ingresos"
              icon="🧺"
              value={formatMoney(summary.ingresos)}
              delta={computeDelta(summary.ingresos, previous?.ingresos, true)}
              deltaCaption={compareCaption}
              foot="Ventas de cosechas del periodo"
            />
            <KpiTile
              label="Costos totales"
              icon="💸"
              value={formatMoney(summary.costosTotales)}
              delta={computeDelta(summary.costosTotales, previous?.costos, false)}
              deltaCaption={compareCaption}
              foot={`${formatCompactMoney(summary.costosCultivos)} de cultivos · ${formatCompactMoney(summary.costosGenerales)} generales`}
            />
            <KpiTile
              label="Ganancia neta"
              icon="📈"
              tone={summary.gananciaNeta < 0 ? 'negative' : 'positive'}
              value={formatMoney(summary.gananciaNeta)}
              delta={computeDelta(summary.gananciaNeta, previous?.gananciaNeta, true)}
              deltaCaption={compareCaption}
              foot={`Antes de costos generales: ${formatCompactMoney(summary.gananciaBruta)}`}
            />
            <KpiTile
              label="Margen neto"
              icon="％"
              value={formatPct(summary.margenNeto)}
              foot={summary.ingresos > 0
                ? `De cada $100 vendidos quedan $${Math.round(summary.margenNeto)}${previous?.margenNeto != null ? ` · antes ${formatPct(previous.margenNeto)}` : ''}`
                : 'Sin ventas para calcular margen'}
            />
            <KpiTile
              label="Retorno (ROI)"
              icon="🔁"
              value={formatPct(summary.roi)}
              foot={summary.roi != null
                ? `Cada $1 invertido devolvió $${numberFormatter.format(+(1 + summary.roi / 100).toFixed(2))}`
                : 'Sin costos registrados'}
            />
            <KpiTile
              label="Cultivos rentables"
              icon="🌱"
              tone={summary.cultivosConPerdida > 0 ? 'warning' : null}
              value={`${summary.cultivosConGanancia} de ${summary.totalCultivos}`}
              foot={[
                summary.cultivosConPerdida ? `${summary.cultivosConPerdida} con pérdida` : null,
                summary.cultivosSinIngresos ? `${summary.cultivosSinIngresos} sin ventas aún` : null,
              ].filter(Boolean).join(' · ') || 'Todos con ganancia'}
            />
          </section>

          {insights.length > 0 ? (
            <section className="dash-card rent-insights" aria-label="Lectura rápida">
              <header className="dash-card__head">
                <div>
                  <h3>Lectura rápida</h3>
                  <p className="dash-card__sub">Lo más importante de {data.period.label.toLowerCase()}{prorratear ? ', con costos generales repartidos' : ''}</p>
                </div>
              </header>
              <ul>
                {insights.map((item, i) => (
                  <li key={i} className={`rent-insight rent-insight--${item.tone}`}>
                    <span aria-hidden="true">{INSIGHT_ICON[item.tone]}</span>
                    <div className="rent-insight__body">
                      <p>{item.text}</p>
                      {item.cultivoId && onOpenCultivo ? (
                        <button type="button" className="dash-link" onClick={() => onOpenCultivo(item.cultivoId)}>Ver cultivo →</button>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          <section className="dash-grid dash-grid--split">
            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Ganancia por cultivo</h3>
                  <p className="dash-card__sub">Ingresos menos costos{prorratear ? ' (incluye generales repartidos)' : ' directos'}</p>
                </div>
                <ul className="dash-legend">
                  <li><span className="rent-swatch rent-swatch--pos" />Ganancia</li>
                  <li><span className="rent-swatch rent-swatch--neg" />Pérdida</li>
                </ul>
              </header>
              {gananciaChart.items.length === 0 ? (
                <div className="dash-empty"><p>Sin costos ni ventas en el periodo.</p></div>
              ) : (
                <ul className="rent-div">
                  {gananciaChart.items.map((r) => {
                    const width = (Math.abs(r.gananciaEfectiva) / gananciaChart.span) * 100
                    const positive = r.gananciaEfectiva >= 0
                    const left = positive ? gananciaChart.zero : gananciaChart.zero - width
                    return (
                      <li key={r.id} title={`${r.nombre}: ${formatMoney(r.gananciaEfectiva)}`}>
                        <span className="rent-div__name">{r.nombre}</span>
                        <div className="rent-div__track">
                          {gananciaChart.zero > 0 ? <span className="rent-div__zero" style={{ left: `${gananciaChart.zero}%` }} /> : null}
                          <span
                            className={`rent-div__bar ${positive ? 'is-pos' : 'is-neg'}`}
                            style={{ left: `${left}%`, width: `${Math.max(width, 0.6)}%` }}
                          />
                        </div>
                        <span className={`rent-div__value ${toneOf(r.gananciaEfectiva)}`}>{formatCompactMoney(r.gananciaEfectiva)}</span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </article>

            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>¿En qué gasta cada cultivo?</h3>
                  <p className="dash-card__sub">Distribución de sus costos por categoría</p>
                </div>
              </header>
              {estructura.length === 0 ? (
                <div className="dash-empty"><p>Sin costos registrados en el periodo.</p></div>
              ) : (
                <>
                  <ul className="dash-legend rent-legend">
                    {categorias.map((cat, i) => (
                      <li key={cat}><span className={`rent-dot rent-cat-${Math.min(i, 7)}`} />{cat}</li>
                    ))}
                    {prorratear ? <li><span className="rent-dot rent-cat-general" />General asignado</li> : null}
                  </ul>
                  <ul className="rent-stack">
                    {estructura.map((r) => {
                      const segments = [
                        ...r.costosPorCategoria.filter((c) => c.total > 0).map((c) => ({ key: c.categoria, total: c.total, cls: `rent-cat-${Math.min(categoriaIndex.get(c.categoria) ?? 7, 7)}` })),
                        ...(r.costoGeneral > 0 ? [{ key: 'General asignado', total: r.costoGeneral, cls: 'rent-cat-general' }] : []),
                      ]
                      return (
                        <li key={r.id}>
                          <div className="rent-stack__head">
                            <span>{r.nombre}</span>
                            <span>{formatCompactMoney(r.costoTotal)}</span>
                          </div>
                          <div className="rent-stack__bar">
                            {segments.map((s) => {
                              const share = (s.total / r.costoTotal) * 100
                              return (
                                <span
                                  key={s.key}
                                  className={`rent-stack__seg ${s.cls}`}
                                  style={{ flexGrow: s.total }}
                                  title={`${s.key}: ${formatMoney(s.total)} (${Math.round(share)}%)`}
                                >
                                  {share >= 14 ? `${Math.round(share)}%` : ''}
                                </span>
                              )
                            })}
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </>
              )}
            </article>
          </section>

          <section className="dash-card">
            <header className="dash-card__head">
              <div>
                <h3>Detalle por cultivo</h3>
                <p className="dash-card__sub">Haz clic en una fila para ver el desglose · clic en los títulos para ordenar</p>
              </div>
              <div className="dash-card__actions">
                <div className="rent-chips" role="group" aria-label="Filtrar por estado">
                  {ESTADO_FILTERS.map((f) => (
                    <button
                      key={f.value}
                      type="button"
                      className={`rent-chip${estadoFilter === f.value ? ' is-active' : ''}`}
                      aria-pressed={estadoFilter === f.value}
                      onClick={() => setEstadoFilter(f.value)}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <label className="rent-toggle" title="Reparte los costos generales de la finca entre los cultivos según sus costos directos">
                  <input type="checkbox" checked={prorratear} onChange={toggleProrrateo} disabled={!summary.costosGenerales} />
                  <span className="rent-toggle__track" aria-hidden="true" />
                  Repartir costos generales{summary.costosGenerales ? ` (${formatCompactMoney(summary.costosGenerales)})` : ''}
                </label>
              </div>
            </header>

            {rows.length === 0 ? (
              <div className="dash-empty"><p>No hay cultivos con este filtro.</p></div>
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table rent-table">
                  <thead>
                    <tr>
                      {COLUMNS.map((col) => {
                        const active = sort.key === col.key
                        const sortable = col.sortable !== false
                        return (
                          <th
                            key={col.key}
                            className={col.align === 'left' ? '' : 'num'}
                            aria-sort={active ? (sort.dir === 'asc' ? 'ascending' : 'descending') : undefined}
                          >
                            {sortable ? (
                              <button type="button" className={`rent-sort${active ? ' is-active' : ''}`} onClick={() => handleSort(col.key)}>
                                {col.label}
                                <span aria-hidden="true">{active ? (sort.dir === 'asc' ? ' ▲' : ' ▼') : ' ↕'}</span>
                              </button>
                            ) : col.label}
                          </th>
                        )
                      })}
                      <th aria-label="Expandir" />
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((r) => {
                      const open = expandedId === r.id
                      const unitTone = r.costoUnitarioEfectivo != null && r.precioPromedio != null
                        ? (r.precioPromedio >= r.costoUnitarioEfectivo ? 'is-positive' : 'is-negative')
                        : ''
                      return (
                        <Fragment key={r.id}>
                          <tr
                            className={`is-clickable${open ? ' is-open' : ''}`}
                            onClick={() => setExpandedId(open ? null : r.id)}
                            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setExpandedId(open ? null : r.id) } }}
                            tabIndex={0}
                            aria-expanded={open}
                          >
                            <td>
                              <div className="dash-cultivo">
                                <strong>{r.nombre}</strong>
                                <small>{[r.tipo, r.dias != null ? `${r.dias} días` : null].filter(Boolean).join(' · ')}</small>
                              </div>
                            </td>
                            <td><span className={estadoClass(r.estado)}>{estadoLabel(r.estado)}</span></td>
                            <td className="num">{formatMoney(r.ingresos)}</td>
                            <td className="num">
                              {formatMoney(r.costoTotal)}
                              {r.costoGeneral > 0 ? <small className="rent-sub">incl. {formatCompactMoney(r.costoGeneral)} generales</small> : null}
                            </td>
                            <td className={`num ${toneOf(r.gananciaEfectiva)}`}>{formatMoney(r.gananciaEfectiva)}</td>
                            <td className="num">{formatPct(r.margenEfectivo)}</td>
                            <td className="num">{formatPct(r.roiEfectivo)}</td>
                            <td className={`num ${unitTone}`}>
                              {r.costoUnitarioEfectivo != null
                                ? <>{formatMoney(r.costoUnitarioEfectivo)} / {formatMoney(r.precioPromedio)}<small className="rent-sub">por {r.unidad.toLowerCase()}</small></>
                                : <span className="rent-muted">{r.produccion.length > 1 ? 'Varias unidades' : '—'}</span>}
                            </td>
                            <td className={`num ${r.pendiente > 0 ? 'rent-warn' : ''}`}>{r.pendiente > 0 ? formatMoney(r.pendiente) : '—'}</td>
                            <td className="rent-chevron" aria-hidden="true">{open ? '▴' : '▾'}</td>
                          </tr>
                          {open ? (
                            <tr className="rent-detail-row">
                              <td colSpan={COLUMNS.length + 1}>
                                <CultivoDetalle cultivo={r} categoriaIndex={categoriaIndex} onOpenCultivo={onOpenCultivo} />
                              </td>
                            </tr>
                          ) : null}
                        </Fragment>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={2}>Total ({rows.length} cultivo{rows.length === 1 ? '' : 's'})</td>
                      <td className="num">{formatMoney(totals.ingresos)}</td>
                      <td className="num">{formatMoney(totals.costo)}</td>
                      <td className={`num ${toneOf(totals.ganancia)}`}>{formatMoney(totals.ganancia)}</td>
                      <td className="num">{formatPct(totals.ingresos > 0 ? (totals.ganancia / totals.ingresos) * 100 : null)}</td>
                      <td className="num">{formatPct(totals.costo > 0 ? (totals.ganancia / totals.costo) * 100 : null)}</td>
                      <td />
                      <td className="num">{totals.pendiente > 0 ? formatMoney(totals.pendiente) : '—'}</td>
                      <td />
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
            {!prorratear && summary.costosGenerales > 0 ? (
              <p className="rent-note">
                Los totales de la tabla no incluyen {formatMoney(summary.costosGenerales)} de costos generales de la finca.
                Activa “Repartir costos generales” para ver la rentabilidad real de cada cultivo.
              </p>
            ) : null}
          </section>

          <section className="dash-grid dash-grid--split">
            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Costos por etapa</h3>
                  <p className="dash-card__sub">Todos los cultivos de la finca</p>
                </div>
              </header>
              <BarList items={(data.costosPorEtapa || []).map((e) => ({ label: e.etapa, total: e.total, muted: e.etapa === 'Sin etapa asociada' }))} empty="Sin costos de cultivos en el periodo." />
            </article>
            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Costos generales de la finca</h3>
                  <p className="dash-card__sub">Gastos no asociados a un cultivo · {formatMoney(summary.costosGenerales)}</p>
                </div>
              </header>
              <BarList items={(data.costosGeneralesPorCategoria || []).map((c) => ({ label: c.categoria, total: c.total }))} empty="No hay costos generales en el periodo." />
            </article>
          </section>
        </>
      ) : null}
    </div>
  )
}

function BarList({ items, empty }) {
  if (!items.length) return <div className="dash-empty"><p>{empty}</p></div>
  const total = items.reduce((acc, i) => acc + i.total, 0)
  const max = Math.max(...items.map((i) => i.total), 1)
  return (
    <ul className="dash-bars">
      {items.map((i) => (
        <li key={i.label} title={`${i.label}: ${formatMoney(i.total)}`}>
          <div className="dash-bars__row">
            <span className={`dash-bars__name${i.muted ? ' rent-muted' : ''}`}>{i.label}</span>
            <span className="dash-bars__value">{formatCompactMoney(i.total)} <em>{total > 0 ? Math.round((i.total / total) * 100) : 0}%</em></span>
          </div>
          <div className="dash-bars__track">
            <div className={`dash-bars__fill${i.muted ? ' rent-fill-muted' : ''}`} style={{ width: `${Math.max((i.total / max) * 100, 1.5)}%` }} />
          </div>
        </li>
      ))}
    </ul>
  )
}

function CultivoDetalle({ cultivo, categoriaIndex, onOpenCultivo }) {
  const categorias = cultivo.costosPorCategoria.filter((c) => c.total > 0)
  return (
    <div className="rent-detail">
      <div className="rent-detail__block">
        <h4>Costos por categoría</h4>
        {categorias.length === 0 && !cultivo.costoGeneral ? <p className="rent-muted">Sin costos en el periodo.</p> : (
          <ul className="rent-kv">
            {categorias.map((c) => (
              <li key={c.categoria}>
                <span><span className={`rent-dot rent-cat-${Math.min(categoriaIndex.get(c.categoria) ?? 7, 7)}`} />{c.categoria}</span>
                <strong>{formatMoney(c.total)}</strong>
              </li>
            ))}
            {cultivo.costoGeneral > 0 ? (
              <li><span><span className="rent-dot rent-cat-general" />General asignado</span><strong>{formatMoney(cultivo.costoGeneral)}</strong></li>
            ) : null}
          </ul>
        )}
      </div>
      <div className="rent-detail__block">
        <h4>Costos por etapa</h4>
        {cultivo.costosPorEtapa.length === 0 ? <p className="rent-muted">Sin costos en el periodo.</p> : (
          <ul className="rent-kv">
            {cultivo.costosPorEtapa.map((e) => (
              <li key={e.etapa}><span className={e.etapa === 'Sin etapa asociada' ? 'rent-muted' : ''}>{e.etapa}</span><strong>{formatMoney(e.total)}</strong></li>
            ))}
          </ul>
        )}
      </div>
      <div className="rent-detail__block">
        <h4>Producción y ventas</h4>
        {cultivo.produccion.length === 0 ? <p className="rent-muted">Sin cosechas en el periodo.</p> : (
          <ul className="rent-kv">
            {cultivo.produccion.map((p) => (
              <li key={p.unidad}>
                <span>{numberFormatter.format(p.cantidad)} {p.unidad.toLowerCase()}</span>
                <strong>{formatMoney(p.ingresos)}<small className="rent-sub">{formatMoney(p.cantidad > 0 ? p.ingresos / p.cantidad : 0)} c/u</small></strong>
              </li>
            ))}
          </ul>
        )}
        <p className="rent-detail__meta">
          {cultivo.fechaInicio} → {cultivo.fechaFinal === '--' ? 'en curso' : cultivo.fechaFinal}
        </p>
        {onOpenCultivo ? (
          <button type="button" className="dash-btn dash-btn--outline" onClick={() => onOpenCultivo(cultivo.id)}>Abrir cultivo →</button>
        ) : null}
      </div>
    </div>
  )
}
