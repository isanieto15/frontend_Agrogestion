import { useEffect, useMemo, useRef, useState } from 'react'
import { Chart, registerables } from 'chart.js'
import '../styles/admin-dashboard.css'
import { computeDelta, estadoClass, estadoLabel, formatCompactMoney, formatMoney, formatPct, numberFormatter } from '../utils/dashboardFormat.js'
import KpiTile from './KpiTile.jsx'

Chart.register(...registerables)

// Colores de serie validados (daltonismo y contraste) para cada modo.
const SERIES = {
  light: { ingresos: '#257de0', costos: '#f47230', grid: '#e7e7e7', axis: '#c2c2c2', ink: '#666666', surface: '#ffffff' },
  dark: { ingresos: '#338ced', costos: '#e76624', grid: '#2c3d33', axis: '#47574d', ink: '#b8c3b6', surface: '#1d2c23' },
}


const ALERT_META = {
  danger: { icon: '⛔', label: 'Crítico' },
  warning: { icon: '⚠️', label: 'Atención' },
  info: { icon: 'ℹ️', label: 'Aviso' },
  success: { icon: '✅', label: 'Positivo' },
}

const ACTIVITY_META = {
  cosecha: { icon: '🧺', label: 'Cosecha' },
  costo: { icon: '💸', label: 'Costo' },
  etapa: { icon: '🌿', label: 'Etapa' },
  cultivo: { icon: '🌱', label: 'Cultivo' },
}

function formatActivityDate(iso) {
  if (!iso) return ''
  const [y, m, d] = String(iso).slice(0, 10).split('-').map(Number)
  if (!y || !m || !d) return String(iso)
  return new Date(y, m - 1, d).toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
}

function useIsDarkMode() {
  const [dark, setDark] = useState(() => document.documentElement.classList.contains('dark-mode'))
  useEffect(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => setDark(root.classList.contains('dark-mode')))
    observer.observe(root, { attributes: true, attributeFilter: ['class'] })
    return () => observer.disconnect()
  }, [])
  return dark
}

function TrendChart({ trend, isDark }) {
  const canvasRef = useRef(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return undefined
    const colors = isDark ? SERIES.dark : SERIES.light
    const chart = new Chart(canvas, {
      type: 'line',
      data: {
        labels: trend.map((m) => m.label),
        datasets: [
          {
            label: 'Ingresos',
            data: trend.map((m) => m.ingresos),
            borderColor: colors.ingresos,
            backgroundColor: colors.ingresos,
            borderWidth: 2,
            cubicInterpolationMode: 'monotone',
            pointRadius: 3,
            pointHoverRadius: 6,
            pointBorderColor: colors.surface,
            pointBorderWidth: 2,
          },
          {
            label: 'Costos',
            data: trend.map((m) => m.costos),
            borderColor: colors.costos,
            backgroundColor: colors.costos,
            borderWidth: 2,
            cubicInterpolationMode: 'monotone',
            pointRadius: 3,
            pointHoverRadius: 6,
            pointStyle: 'rectRot',
            pointBorderColor: colors.surface,
            pointBorderWidth: 2,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: 'index', intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            padding: 10,
            usePointStyle: true,
            callbacks: {
              label: (ctx) => ` ${ctx.dataset.label}: ${formatMoney(ctx.parsed.y)}`,
              footer: (items) => {
                const month = trend[items[0]?.dataIndex]
                return month ? `Ganancia: ${formatMoney(month.ganancia)}` : ''
              },
            },
          },
        },
        scales: {
          x: {
            grid: { display: false },
            border: { color: colors.axis },
            ticks: { color: colors.ink, maxRotation: 0, autoSkipPadding: 8 },
          },
          y: {
            beginAtZero: true,
            grid: { color: colors.grid },
            border: { display: false },
            ticks: { color: colors.ink, maxTicksLimit: 5, callback: (v) => formatCompactMoney(v) },
          },
        },
      },
    })
    return () => chart.destroy()
  }, [trend, isDark])

  return <canvas ref={canvasRef} aria-label="Ingresos y costos por mes" role="img" />
}

export default function AdminDashboard({
  data,
  isLoading,
  error,
  fincaNombre,
  month,
  year,
  monthOptions,
  yearOptions,
  onMonthChange,
  onYearChange,
  onClearFilters,
  onRefresh,
  onOpenCultivo,
  onNavigate,
}) {
  const isDark = useIsDarkMode()
  const [showTrendTable, setShowTrendTable] = useState(false)
  const [cultivoSort, setCultivoSort] = useState('ganancia')

  const summary = data?.summary
  const previous = data?.previousSummary
  const period = data?.period
  const trend = useMemo(() => data?.monthlyTrend || [], [data])
  const categories = data?.costByCategory || []
  const subcategories = data?.topSubcategories || []
  const pending = data?.pendingPayments || { total: 0, count: 0, items: [] }
  const alerts = data?.alerts || []
  const activities = data?.recentActivities || []
  const cultivosPorEstado = data?.cultivosPorEstado || []

  const cultivos = useMemo(() => {
    const rows = [...(data?.cultivos || [])]
    const sorters = {
      ganancia: (a, b) => b.ganancia - a.ganancia,
      costo: (a, b) => b.costo - a.costo,
      margen: (a, b) => (b.margen ?? -Infinity) - (a.margen ?? -Infinity),
      nombre: (a, b) => a.nombre.localeCompare(b.nombre, 'es'),
    }
    return rows.sort(sorters[cultivoSort] || sorters.ganancia)
  }, [data, cultivoSort])

  const trendHasData = trend.some((m) => m.costos > 0 || m.ingresos > 0)
  const trendTotals = useMemo(() => trend.reduce(
    (acc, m) => ({ costos: acc.costos + m.costos, ingresos: acc.ingresos + m.ingresos }),
    { costos: 0, ingresos: 0 },
  ), [trend])
  const categoryTotal = categories.reduce((acc, c) => acc + c.total, 0)
  const maxCultivoValor = Math.max(1, ...cultivos.map((c) => Math.max(c.costo, c.ingresos)))
  const compareCaption = previous ? `vs ${previous.label}` : null
  const isFiltered = Boolean(month || year)

  const produccionTexto = summary?.produccion?.length
    ? summary.produccion.map((p) => `${numberFormatter.format(p.total)} ${p.unidad.toLowerCase()}`).join(' · ')
    : 'Sin cosechas en el periodo'

  return (
    <div className={`dash${isLoading && data ? ' dash--refreshing' : ''}`} aria-busy={isLoading}>
      {/* Encabezado + filtros: una sola fila que controla todo el tablero */}
      <div className="dash-toolbar">
        <div className="dash-toolbar__title">
          <p className="dash-eyebrow">Resumen del módulo de costos</p>
          <h2>{fincaNombre ? `Finca ${fincaNombre}` : 'Finca seleccionada'}</h2>
          <p className="dash-toolbar__period">
            {period?.label || 'Todo el historial'}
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
          <button type="button" className="dash-btn" onClick={onRefresh} disabled={isLoading} title="Volver a consultar los datos">
            <span aria-hidden="true" className={isLoading ? 'dash-spin' : ''}>↻</span> Actualizar
          </button>
        </div>
      </div>

      {error ? <div className="dash-banner dash-banner--error" role="alert">{error}</div> : null}
      {isLoading && !data ? <DashboardSkeleton /> : null}

      {data ? (
        <>
          {/* KPIs */}
          <section className="dash-kpis" aria-label="Indicadores principales">
            <KpiTile
              label="Costos"
              icon="💸"
              value={formatMoney(summary.costos)}
              delta={computeDelta(summary.costos, previous?.costos, false)}
              deltaCaption={compareCaption}
              foot={`${summary.numCostos} registros${summary.costosGenerales > 0 ? ` · ${formatCompactMoney(summary.costosGenerales)} generales de finca` : ''}`}
            />
            <KpiTile
              label="Ingresos"
              icon="🧺"
              value={formatMoney(summary.ingresos)}
              delta={computeDelta(summary.ingresos, previous?.ingresos, true)}
              deltaCaption={compareCaption}
              foot={`${summary.numCosechas} cosechas · ${produccionTexto}`}
            />
            <KpiTile
              label="Ganancia neta"
              icon="📈"
              tone={summary.ganancia < 0 ? 'negative' : 'positive'}
              value={formatMoney(summary.ganancia)}
              delta={computeDelta(summary.ganancia, previous?.ganancia, true)}
              deltaCaption={compareCaption}
              foot={summary.ingresos > 0 ? `Margen ${formatPct(summary.margen)}${previous?.margen != null ? ` (antes ${formatPct(previous.margen)})` : ''}` : 'Sin ingresos para calcular margen'}
            />
            <KpiTile
              label="Por pagar"
              icon="🧾"
              tone={pending.count > 0 ? 'warning' : null}
              value={formatMoney(pending.total)}
              foot={pending.count > 0 ? `${pending.count} costo${pending.count === 1 ? '' : 's'} pendiente${pending.count === 1 ? '' : 's'} · saldo actual` : 'Todo está pagado'}
            />
            <KpiTile
              label="Cultivos"
              icon="🌱"
              value={`${summary.cultivosActivos} ${summary.cultivosActivos === 1 ? 'activo' : 'activos'}`}
              foot={cultivosPorEstado.length
                ? cultivosPorEstado.map((e) => `${e.total} ${estadoLabel(e.estado).toLowerCase()}`).join(' · ')
                : 'Sin cultivos registrados'}
            />
          </section>

          {/* Tendencia + distribución */}
          <section className="dash-grid dash-grid--main">
            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Ingresos vs costos por mes</h3>
                  <p className="dash-card__sub">
                    {trend.length ? `${trend[0].label} – ${trend[trend.length - 1].label}` : ''}
                    {trendHasData ? ` · ganancia ${formatCompactMoney(trendTotals.ingresos - trendTotals.costos)}` : ''}
                  </p>
                </div>
                <div className="dash-card__actions">
                  <ul className="dash-legend" aria-label="Leyenda">
                    <li><span className="dash-swatch dash-swatch--ingresos" />Ingresos</li>
                    <li><span className="dash-swatch dash-swatch--costos" />Costos</li>
                  </ul>
                  <button type="button" className="dash-link" onClick={() => setShowTrendTable((v) => !v)}>
                    {showTrendTable ? 'Ver gráfica' : 'Ver tabla'}
                  </button>
                </div>
              </header>
              {!trendHasData ? (
                <EmptyState text="No hay costos ni cosechas en estos meses." />
              ) : showTrendTable ? (
                <div className="dash-table-wrap">
                  <table className="dash-table">
                    <thead><tr><th>Mes</th><th className="num">Ingresos</th><th className="num">Costos</th><th className="num">Ganancia</th></tr></thead>
                    <tbody>
                      {trend.map((m) => (
                        <tr key={m.periodo}>
                          <td>{m.label}</td>
                          <td className="num">{formatMoney(m.ingresos)}</td>
                          <td className="num">{formatMoney(m.costos)}</td>
                          <td className={`num ${m.ganancia < 0 ? 'is-negative' : ''}`}>{formatMoney(m.ganancia)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div className="dash-chart"><TrendChart trend={trend} isDark={isDark} /></div>
              )}
            </article>

            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>¿En qué se va el dinero?</h3>
                  <p className="dash-card__sub">Costos por categoría · {formatCompactMoney(categoryTotal)}</p>
                </div>
              </header>
              {categories.length === 0 ? (
                <EmptyState text="Sin costos registrados en el periodo." />
              ) : (
                <>
                  <ul className="dash-bars">
                    {categories.map((c) => {
                      const pct = categoryTotal > 0 ? (c.total / categoryTotal) * 100 : 0
                      return (
                        <li key={c.categoria} title={`${c.categoria}: ${formatMoney(c.total)} (${c.registros} registros)`}>
                          <div className="dash-bars__row">
                            <span className="dash-bars__name">{c.categoria}</span>
                            <span className="dash-bars__value">{formatCompactMoney(c.total)} <em>{Math.round(pct)}%</em></span>
                          </div>
                          <div className="dash-bars__track"><div className="dash-bars__fill" style={{ width: `${Math.max(pct, 1.5)}%` }} /></div>
                        </li>
                      )
                    })}
                  </ul>
                  {subcategories.length > 0 ? (
                    <div className="dash-sub">
                      <h4>Subcategorías con más gasto</h4>
                      <ol>
                        {subcategories.map((s) => (
                          <li key={`${s.categoria}-${s.subcategoria}`}>
                            <span>{s.subcategoria}<small>{s.categoria}</small></span>
                            <strong>{formatCompactMoney(s.total)}</strong>
                          </li>
                        ))}
                      </ol>
                    </div>
                  ) : null}
                </>
              )}
            </article>
          </section>

          {/* Alertas: lo que requiere acción */}
          {alerts.length > 0 ? (
            <section className="dash-card dash-alerts" aria-label="Alertas">
              <header className="dash-card__head">
                <div>
                  <h3>Requiere atención</h3>
                  <p className="dash-card__sub">{(() => {
                    const n = alerts.filter((a) => a.type === 'danger' || a.type === 'warning').length
                    if (n === 0) return 'Nada urgente; solo avisos informativos'
                    return n === 1 ? '1 asunto por revisar' : `${n} asuntos por revisar`
                  })()}</p>
                </div>
              </header>
              <ul className="dash-alert-list">
                {alerts.map((a, i) => {
                  const meta = ALERT_META[a.type] || ALERT_META.info
                  const clickable = Boolean(a.cultivoId && onOpenCultivo)
                  return (
                    <li key={`${a.title}-${i}`} className={`dash-alert dash-alert--${a.type}`}>
                      <span className="dash-alert__icon" aria-hidden="true">{meta.icon}</span>
                      <div className="dash-alert__body">
                        <span className="dash-alert__tag">{meta.label}</span>
                        <strong>{a.title}</strong>
                        <p>{a.message}</p>
                        {clickable ? (
                          <button type="button" className="dash-link" onClick={() => onOpenCultivo(a.cultivoId)}>Ver cultivo →</button>
                        ) : null}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ) : null}

          {/* Rentabilidad por cultivo */}
          <section className="dash-card">
            <header className="dash-card__head">
              <div>
                <h3>Rentabilidad por cultivo</h3>
                <p className="dash-card__sub">Costos e ingresos de {period?.label?.toLowerCase() || 'todo el historial'} · haz clic en un cultivo para ver su detalle</p>
              </div>
              <div className="dash-card__actions">
                <label className="dash-field dash-field--inline">
                  <span>Ordenar por</span>
                  <select value={cultivoSort} onChange={(e) => setCultivoSort(e.target.value)}>
                    <option value="ganancia">Ganancia</option>
                    <option value="costo">Costo</option>
                    <option value="margen">Margen</option>
                    <option value="nombre">Nombre</option>
                  </select>
                </label>
              </div>
            </header>
            {cultivos.length === 0 ? (
              <EmptyState text="Esta finca no tiene cultivos activos." action={onNavigate ? { label: 'Ir a cultivos', onClick: () => onNavigate('cultivos') } : null} />
            ) : (
              <div className="dash-table-wrap">
                <table className="dash-table dash-table--cultivos">
                  <thead>
                    <tr>
                      <th>Cultivo</th>
                      <th>Estado / etapa</th>
                      <th className="dash-col-bars">Ingresos vs costos</th>
                      <th className="num">Ganancia</th>
                      <th className="num">Margen</th>
                    </tr>
                  </thead>
                  <tbody>
                    {cultivos.map((c) => (
                      <tr
                        key={c.id}
                        className={onOpenCultivo ? 'is-clickable' : ''}
                        onClick={onOpenCultivo ? () => onOpenCultivo(c.id) : undefined}
                        onKeyDown={onOpenCultivo ? (e) => { if (e.key === 'Enter') onOpenCultivo(c.id) } : undefined}
                        tabIndex={onOpenCultivo ? 0 : undefined}
                      >
                        <td>
                          <div className="dash-cultivo">
                            <strong>{c.nombre}</strong>
                            <small>Desde {c.fechaInicio}{c.diasTranscurridos != null ? ` · ${c.diasTranscurridos} días` : ''}</small>
                          </div>
                        </td>
                        <td>
                          <span className={estadoClass(c.estado)}>{estadoLabel(c.estado)}</span>
                          <small className="dash-etapa">
                            {c.etapaActual
                              ? `Etapa: ${c.etapaActual}`
                              : c.estado === 'en proceso' ? '⚠️ Sin etapa en proceso' : ''}
                          </small>
                        </td>
                        <td className="dash-col-bars">
                          <div className="dash-pair" title={`Ingresos ${formatMoney(c.ingresos)} · Costos ${formatMoney(c.costo)}`}>
                            <div className="dash-pair__row">
                              <div className="dash-pair__bar dash-pair__bar--ingresos" style={{ width: `${(c.ingresos / maxCultivoValor) * 100}%` }} />
                              <span>{formatCompactMoney(c.ingresos)}</span>
                            </div>
                            <div className="dash-pair__row">
                              <div className="dash-pair__bar dash-pair__bar--costos" style={{ width: `${(c.costo / maxCultivoValor) * 100}%` }} />
                              <span>{formatCompactMoney(c.costo)}</span>
                            </div>
                          </div>
                        </td>
                        <td className={`num ${c.ganancia < 0 ? 'is-negative' : c.ganancia > 0 ? 'is-positive' : ''}`}>
                          {formatMoney(c.ganancia)}
                        </td>
                        <td className="num">{formatPct(c.margen)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          {/* Cuentas por pagar + actividad */}
          <section className="dash-grid dash-grid--split">
            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Cuentas por pagar</h3>
                  <p className="dash-card__sub">
                    {pending.count > 0 ? `${pending.count} ${pending.count === 1 ? 'pendiente' : 'pendientes'} ·${formatMoney(pending.total)} · las más antiguas primero` : 'Sin pagos pendientes'}
                  </p>
                </div>
                {onNavigate ? <button type="button" className="dash-link" onClick={() => onNavigate('costos')}>Ver costos →</button> : null}
              </header>
              {pending.items.length === 0 ? (
                <EmptyState text="Todos los costos registrados están pagados. 🎉" />
              ) : (
                <ul className="dash-list">
                  {pending.items.map((p) => (
                    <li key={p.id}>
                      <div>
                        <strong>{p.descripcion}</strong>
                        <small>{p.cultivo || 'General de finca'} · {p.subcategoria || 'Sin subcategoría'} · {p.fecha}</small>
                      </div>
                      <div className="dash-list__end">
                        <strong>{formatMoney(p.valor)}</strong>
                        <span className={`dash-age${p.dias > 30 ? ' dash-age--old' : ''}`}>{p.dias} días</span>
                      </div>
                    </li>
                  ))}
                  {pending.count > pending.items.length ? (
                    <li className="dash-list__more">y {pending.count - pending.items.length} más…</li>
                  ) : null}
                </ul>
              )}
            </article>

            <article className="dash-card">
              <header className="dash-card__head">
                <div>
                  <h3>Actividad reciente</h3>
                  <p className="dash-card__sub">Últimos movimientos de la finca</p>
                </div>
              </header>
              {activities.length === 0 ? (
                <EmptyState text="No hay movimientos en el periodo." />
              ) : (
                <ol className="dash-feed">
                  {activities.map((a, i) => {
                    const meta = ACTIVITY_META[a.type] || ACTIVITY_META.costo
                    return (
                      <li key={`${a.type}-${a.occurredAt}-${i}`} className={`dash-feed__item dash-feed__item--${a.type}`}>
                        <span className="dash-feed__icon" aria-label={meta.label}>{meta.icon}</span>
                        <div className="dash-feed__body">
                          <strong>{a.title}</strong>
                          <small>
                            {[a.cultivo || (a.type === 'costo' ? 'General de finca' : null), a.detalle].filter(Boolean).join(' · ')}
                          </small>
                        </div>
                        <div className="dash-feed__end">
                          {a.monto != null ? (
                            <strong className={a.type === 'cosecha' ? 'is-positive' : ''}>
                              {a.type === 'cosecha' ? '+' : a.type === 'costo' ? '−' : ''}{formatCompactMoney(a.monto)}
                            </strong>
                          ) : null}
                          <time dateTime={a.occurredAt}>{formatActivityDate(a.occurredAt)}</time>
                        </div>
                      </li>
                    )
                  })}
                </ol>
              )}
            </article>
          </section>
        </>
      ) : null}
    </div>
  )
}

function EmptyState({ text, action }) {
  return (
    <div className="dash-empty">
      <p>{text}</p>
      {action ? <button type="button" className="dash-btn dash-btn--ghost" onClick={action.onClick}>{action.label}</button> : null}
    </div>
  )
}

function DashboardSkeleton() {
  return (
    <div className="dash-skeleton" aria-hidden="true">
      <div className="dash-kpis">{Array.from({ length: 5 }, (_, i) => <div key={i} className="dash-skel dash-skel--kpi" />)}</div>
      <div className="dash-grid dash-grid--main">
        <div className="dash-skel dash-skel--card" />
        <div className="dash-skel dash-skel--card" />
      </div>
    </div>
  )
}
