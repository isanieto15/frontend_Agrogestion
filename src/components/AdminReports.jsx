import { Fragment, useEffect, useMemo, useState } from 'react'
import * as reportService from '../services/reportService'
import { getCropProductionSummary, getWorkerProductionSummary } from '../pages/admin/cropProductionSummary'
import {
  REPORT_PERIODS,
  REPORT_TYPES,
  categoryShares,
  costMovements,
  estadoLabel,
  filterMovements,
  formatMoney,
  formatNumber,
  formatPercent,
  formatQuantity,
  formatReportDate,
  formatSignedMoney,
  groupCropRows,
  groupHarvests,
  groupWorkerPayments,
  profitSentence,
  reportPeriodRange,
  reportTypeInfo,
  resultLabel,
  summarizeCrops,
  toNumber,
  unitSingular,
} from '../utils/reportText.js'
import '../styles/admin-reports.css'

const FETCHERS = {
  rentabilidad: reportService.fetchReportRentabilidad,
  'por-cultivo': reportService.fetchReportPorCultivo,
  costos: reportService.fetchReportCostos,
  produccion: reportService.fetchReportProduccion,
  trabajador: reportService.fetchReportTrabajador,
}

const EMPTY_FILTERS = {
  cultivoId: '',
  tipoCultivoId: '',
  etapaId: '',
  estadoId: '',
  categoriaId: '',
  subcategoriaId: '',
  usuarioId: '',
}

const EMPTY_OPTIONS = { cultivos: [], usuarios: [], estados: [], categorias: [], subcategorias: [], tiposCultivo: [], etapas: [] }

const PAGE = 40

// ---------- Piezas pequeñas ----------

function Stat({ label, value, hint, tone }) {
  return (
    <div className={`rep-stat ${tone ? `rep-tone-${tone}` : ''}`}>
      <span className="rep-stat__label">{label}</span>
      <strong className="rep-stat__value">{value}</strong>
      {hint ? <span className="rep-stat__hint">{hint}</span> : null}
    </div>
  )
}

function ResultBadge({ tone }) {
  return <span className={`rep-badge rep-tone-${tone}`}>{resultLabel(tone)}</span>
}

function Bar({ value, max, tone }) {
  const width = max > 0 && value !== 0 ? Math.max(2, Math.round((Math.abs(value) / max) * 100)) : 0
  return (
    <span className="rep-bar" aria-hidden="true">
      <span className={`rep-bar__fill rep-tone-${tone}`} style={{ width: `${width}%` }} />
    </span>
  )
}

function HowItWorks({ children }) {
  return (
    <details className="rep-help">
      <summary>ℹ️ ¿Cómo se calculan estas cifras?</summary>
      <div>{children}</div>
    </details>
  )
}

function Insight({ children }) {
  if (!children) return null
  return (
    <p className="rep-insight">
      <span aria-hidden="true">💡</span>
      <span>{children}</span>
    </p>
  )
}

function ConversionsNotice({ summary, onNavigateToConversions }) {
  if (!summary?.hasProductionSummary || !(summary.excludedHarvestCount > 0)) return null
  return (
    <div className="rep-notice">
      <p>
        <strong>Hay cosechas que no se pueden sumar todavía.</strong> {summary.excludedHarvestCount} cosecha(s) de{' '}
        {summary.excludedCropCount} cultivo(s) están en una unidad sin equivalencia (por ejemplo, bultos sin decir cuántos kilos tiene uno).
        {summary.pendingConversions.length > 0
          ? ` Falta: ${summary.pendingConversions.map((item) => `${item.cultivo} (${item.unidad})`).join(', ')}.`
          : ''}
      </p>
      {onNavigateToConversions ? (
        <button type="button" className="rep-btn" onClick={onNavigateToConversions}>Configurar equivalencias</button>
      ) : null}
    </div>
  )
}

// ---------- Vista: ganancias por cultivo ----------

function ProfitabilityView({ rows, detailed, onNavigateToConversions }) {
  const crops = useMemo(() => groupCropRows(rows).sort((a, b) => b.ganancia - a.ganancia), [rows])
  const summary = useMemo(() => summarizeCrops(crops), [crops])
  const production = useMemo(() => getCropProductionSummary(rows), [rows])
  const [open, setOpen] = useState(() => new Set())
  const max = Math.max(0, ...crops.map((crop) => Math.abs(crop.ganancia)))
  const toggle = (id) => setOpen((prev) => {
    const next = new Set(prev)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })

  return (
    <>
      <div className="rep-stats">
        <Stat label="Vendido" value={formatMoney(summary.ingresos)} hint="Ingresos por cosechas" />
        <Stat label="Gastado" value={formatMoney(summary.costos)} hint="Incluye la parte de gastos generales" />
        <Stat
          label={summary.ganancia >= 0 ? 'Ganancia' : 'Pérdida'}
          value={formatMoney(Math.abs(summary.ganancia))}
          hint="Vendido menos gastado"
          tone={summary.ganancia >= 0 ? 'gain' : 'loss'}
        />
        <Stat
          label="De cada $100 vendidos quedan"
          value={summary.margen == null ? '—' : `$${Math.round(summary.margen * 100)}`}
          hint={summary.margen == null ? 'Aún no hay ventas' : `Margen: ${formatPercent(summary.margen)}`}
          tone={summary.margen == null ? null : summary.margen >= 0 ? 'gain' : 'loss'}
        />
      </div>
      <Insight>{profitSentence(summary)}</Insight>
      {detailed ? <ConversionsNotice summary={production} onNavigateToConversions={onNavigateToConversions} /> : null}

      <div className="rep-card">
        <div className="rep-card__head">
          <h3>{detailed ? 'Cada cultivo' : 'Cultivos de mayor a menor ganancia'}</h3>
          <span className="rep-muted">Toque “Ver etapas” para ver en qué etapa se gastó y se vendió.</span>
        </div>
        <div className="rep-table-wrap">
          <table className="rep-table">
            <thead>
              <tr>
                <th>Cultivo</th>
                <th className="num">Vendido</th>
                <th className="num">Gastado</th>
                <th className="num">Resultado</th>
                <th className="num">{detailed ? 'Cosechado' : 'Margen'}</th>
                <th className="num">Costo por unidad</th>
                <th aria-label="Detalle" />
              </tr>
            </thead>
            <tbody>
              {crops.map((crop) => {
                const key = crop.id ?? crop.cultivo
                const isOpen = open.has(key)
                return (
                  <Fragment key={key}>
                    <tr className={isOpen ? 'is-open' : ''}>
                      <td data-label="Cultivo">
                        <strong className="rep-crop-name">{crop.cultivo}</strong>
                        <span className="rep-crop-meta">
                          {[crop.tipo, estadoLabel(crop.estado)].filter(Boolean).join(' · ')}
                        </span>
                        <ResultBadge tone={crop.tono} />
                      </td>
                      <td data-label="Vendido" className="num">{formatMoney(crop.ingresos)}</td>
                      <td data-label="Gastado" className="num">{formatMoney(crop.costos)}</td>
                      <td data-label="Resultado" className="num">
                        <span className={`rep-amount rep-tone-${crop.ganancia >= 0 ? 'gain' : 'loss'}`}>{formatSignedMoney(crop.ganancia)}</span>
                        <Bar value={crop.ganancia} max={max} tone={crop.ganancia >= 0 ? 'gain' : 'loss'} />
                      </td>
                      <td data-label={detailed ? 'Cosechado' : 'Margen'} className="num">
                        {detailed ? (crop.produccionTexto || '—') : formatPercent(crop.margen)}
                      </td>
                      <td data-label="Costo por unidad" className="num">
                        {crop.costoPorUnidad == null
                          ? <span className="rep-muted">—</span>
                          : `${formatMoney(crop.costoPorUnidad)} / ${unitSingular(crop.unidad)}`}
                      </td>
                      <td className="rep-actions">
                        <button type="button" className="rep-link" aria-expanded={isOpen} onClick={() => toggle(key)}>
                          {isOpen ? 'Ocultar' : 'Ver etapas'}
                        </button>
                      </td>
                    </tr>
                    {isOpen ? (
                      <tr className="rep-subrow">
                        <td colSpan={7}>
                          <table className="rep-mini">
                            <thead>
                              <tr><th>Etapa</th><th className="num">Vendido</th><th className="num">Gastado</th><th className="num">Resultado</th><th className="num">Cosechado</th></tr>
                            </thead>
                            <tbody>
                              {crop.etapas.map((etapa, index) => (
                                <tr key={`${etapa.etapa}-${index}`}>
                                  <td>
                                    {etapa.etapa}
                                    {etapa.sinEtapa ? <small className="rep-muted"> (incluye su parte de gastos generales)</small> : null}
                                  </td>
                                  <td className="num">{formatMoney(etapa.ingresos)}</td>
                                  <td className="num">{formatMoney(etapa.costos)}</td>
                                  <td className={`num rep-tone-text-${etapa.ganancia >= 0 ? 'gain' : 'loss'}`}>{formatSignedMoney(etapa.ganancia)}</td>
                                  <td className="num">{etapa.produccion == null ? '—' : formatQuantity(etapa.produccion, etapa.unidad)}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </td>
                      </tr>
                    ) : null}
                  </Fragment>
                )
              })}
            </tbody>
          </table>
        </div>
      </div>
      <HowItWorks>
        <ul>
          <li><strong>Resultado</strong> = lo vendido en cosechas menos todo lo gastado en el cultivo.</li>
          <li>Los <strong>gastos generales</strong> de la finca (luz, agua, sueldo del mayordomo…) se reparten entre los cultivos según los porcentajes configurados en el Dashboard.</li>
          <li><strong>Costo por unidad</strong> = todo lo gastado dividido entre todo lo cosechado. Si el precio de venta es mayor, el cultivo deja ganancia.</li>
          <li>Los costos y cosechas <strong>anulados</strong> no se cuentan.</li>
        </ul>
      </HowItWorks>
    </>
  )
}

// ---------- Vista: gastos e ingresos ----------

function CostsView({ rows, model }) {
  const totals = model?.totals || {}
  const ingresos = toNumber(totals.ingresos)
  const costos = toNumber(totals.costos)
  const ganancia = ingresos - costos
  const shares = useMemo(() => categoryShares(model?.groups?.byCategory), [model])
  const movements = useMemo(() => costMovements(rows), [rows])
  const [kind, setKind] = useState('todos')
  const [search, setSearch] = useState('')
  const [visible, setVisible] = useState(PAGE)
  const filtered = useMemo(() => filterMovements(movements, { kind, search }), [movements, kind, search])
  const byCrop = useMemo(
    () => (model?.groups?.byCrop || [])
      .map((item) => ({ cultivo: item.cultivo, costos: toNumber(item.costos) }))
      .filter((item) => item.costos > 0)
      .sort((a, b) => b.costos - a.costos)
      .slice(0, 8),
    [model],
  )
  const maxCrop = Math.max(0, ...byCrop.map((item) => item.costos))
  const top = shares[0]

  return (
    <>
      <div className="rep-stats">
        <Stat label="Ingresos" value={formatMoney(ingresos)} hint="Ventas de cosechas" />
        <Stat label="Gastos" value={formatMoney(costos)} hint={`${movements.filter((item) => !item.esIngreso).length} registros`} />
        <Stat label={ganancia >= 0 ? 'Ganancia' : 'Pérdida'} value={formatMoney(Math.abs(ganancia))} tone={ganancia >= 0 ? 'gain' : 'loss'} />
        <Stat label="Margen" value={ingresos > 0 ? formatPercent(ganancia / ingresos) : '—'} hint="Qué parte de lo vendido queda" />
      </div>
      {top ? (
        <Insight>
          Donde más se gasta es en <strong>{top.categoria}</strong>: {formatMoney(top.total)}, es decir{' '}
          {formatPercent(top.porcentaje)} de todos los gastos.
        </Insight>
      ) : null}

      <div className="rep-grid-2">
        <div className="rep-card">
          <div className="rep-card__head"><h3>¿En qué se gasta?</h3></div>
          <ul className="rep-bars">
            {shares.map((item) => (
              <li key={item.categoria}>
                <div className="rep-bars__row">
                  <span>{item.categoria}</span>
                  <strong>{formatMoney(item.total)}</strong>
                </div>
                <div className="rep-bars__track">
                  <span className="rep-bars__fill" style={{ width: `${Math.max(2, item.porcentaje * 100)}%` }} />
                </div>
                <small className="rep-muted">{formatPercent(item.porcentaje)} del total</small>
              </li>
            ))}
            {shares.length === 0 ? <li className="rep-muted">No hay gastos en este periodo.</li> : null}
          </ul>
        </div>
        <div className="rep-card">
          <div className="rep-card__head"><h3>Cultivos que más gastan</h3></div>
          <ul className="rep-bars">
            {byCrop.map((item) => (
              <li key={item.cultivo}>
                <div className="rep-bars__row">
                  <span>{item.cultivo}</span>
                  <strong>{formatMoney(item.costos)}</strong>
                </div>
                <div className="rep-bars__track">
                  <span className="rep-bars__fill rep-bars__fill--alt" style={{ width: `${maxCrop > 0 ? Math.max(2, (item.costos / maxCrop) * 100) : 0}%` }} />
                </div>
              </li>
            ))}
            {byCrop.length === 0 ? <li className="rep-muted">No hay gastos en este periodo.</li> : null}
          </ul>
        </div>
      </div>

      <div className="rep-card">
        <div className="rep-card__head">
          <h3>Todos los movimientos</h3>
          <span className="rep-muted">{filtered.length} de {movements.length}</span>
        </div>
        <div className="rep-toolbar">
          <div className="rep-segmented" role="group" aria-label="Tipo de movimiento">
            {[['todos', 'Todos'], ['gastos', 'Solo gastos'], ['ingresos', 'Solo ingresos']].map(([id, label]) => (
              <button key={id} type="button" className={kind === id ? 'is-active' : ''} aria-pressed={kind === id} onClick={() => { setKind(id); setVisible(PAGE) }}>
                {label}
              </button>
            ))}
          </div>
          <label className="rep-search">
            <span className="sr-only">Buscar</span>
            <input type="search" placeholder="Buscar por cultivo, concepto o categoría…" value={search} onChange={(e) => { setSearch(e.target.value); setVisible(PAGE) }} />
          </label>
        </div>
        <ul className="rep-moves">
          {filtered.slice(0, visible).map((item) => (
            <li key={item.id} className="rep-move">
              <span className={`rep-move__icon rep-tone-${item.esIngreso ? 'gain' : 'neutral'}`} aria-hidden="true">{item.esIngreso ? '🧺' : '💸'}</span>
              <div className="rep-move__body">
                <strong>{item.concepto}</strong>
                <span className="rep-muted">
                  {formatReportDate(item.fecha)} · {item.cultivo}{item.etapa ? ` · ${item.etapa}` : ''}
                </span>
                <span className="rep-move__tags">
                  {!item.esIngreso && item.categoria ? <span className="rep-tag">{item.subcategoria && item.subcategoria !== 'General' ? item.subcategoria : item.categoria}</span> : null}
                  {item.cultivos ? <span className="rep-tag rep-tag--info">Gasto general de la finca</span> : null}
                  {item.detalle ? <span className="rep-tag">{item.detalle}</span> : null}
                </span>
                {item.cultivos && item.cultivos.length > 1 ? (
                  <details className="rep-shared">
                    <summary>¿Cómo se repartió?</summary>
                    <span>{item.cultivos.join(' · ')}</span>
                  </details>
                ) : null}
              </div>
              <span className={`rep-move__value rep-tone-text-${item.esIngreso ? 'gain' : 'loss'}`}>
                {item.esIngreso ? '+' : '−'} {formatMoney(item.valor)}
              </span>
            </li>
          ))}
          {filtered.length === 0 ? <li className="rep-muted rep-move--empty">Ningún movimiento coincide con la búsqueda.</li> : null}
        </ul>
        {filtered.length > visible ? (
          <button type="button" className="rep-btn rep-btn--block" onClick={() => setVisible((value) => value + PAGE)}>
            Mostrar {Math.min(PAGE, filtered.length - visible)} más
          </button>
        ) : null}
      </div>
      <HowItWorks>
        <ul>
          <li>Los gastos generales de la finca (luz, agua, sueldo del mayordomo…) aparecen una sola vez con la etiqueta <em>“Gasto general de la finca”</em>; en <em>“¿Cómo se repartió?”</em> se ve qué parte le tocó a cada cultivo.</li>
          <li>Si la finca no tiene reparto configurado, esos gastos aparecen como <em>costos generales sin repartir</em>.</li>
          <li>Los registros anulados no aparecen ni se suman.</li>
        </ul>
      </HowItWorks>
    </>
  )
}

// ---------- Vista: cosechas ----------

function HarvestView({ rows }) {
  const { cosechas, porCultivo, totales } = useMemo(() => groupHarvests(rows), [rows])
  const [visible, setVisible] = useState(PAGE)
  const best = porCultivo[0]
  return (
    <>
      <div className="rep-stats">
        <Stat label="Cosechas registradas" value={formatNumber(totales.cosechas)} />
        <Stat
          label="Total cosechado"
          value={totales.produccion.length ? totales.produccion.map((item) => formatQuantity(item.cantidad, item.unidad)).join(' · ') : '—'}
        />
        <Stat label="Vendido" value={formatMoney(totales.ingresos)} tone="gain" />
        <Stat label="Cultivos que cosecharon" value={formatNumber(porCultivo.length)} />
      </div>
      {best ? (
        <Insight>
          El cultivo que más vendió fue <strong>{best.cultivo}</strong>: {formatMoney(best.ingresos)} en {best.cosechas} cosecha(s)
          {best.precioPromedio ? `, a un precio promedio de ${formatMoney(best.precioPromedio)} por ${unitSingular(best.unidad)}` : ''}.
        </Insight>
      ) : null}
      <div className="rep-card">
        <div className="rep-card__head"><h3>Por cultivo</h3></div>
        <div className="rep-table-wrap">
          <table className="rep-table">
            <thead>
              <tr>
                <th>Cultivo</th>
                <th className="num">Cosechas</th>
                <th className="num">Cantidad</th>
                <th className="num">Precio promedio</th>
                <th className="num">Vendido</th>
                <th className="num">Última cosecha</th>
              </tr>
            </thead>
            <tbody>
              {porCultivo.map((crop) => (
                <tr key={crop.cultivo}>
                  <td data-label="Cultivo"><strong className="rep-crop-name">{crop.cultivo}</strong></td>
                  <td data-label="Cosechas" className="num">{crop.cosechas}</td>
                  <td data-label="Cantidad" className="num">{crop.cantidadTexto}</td>
                  <td data-label="Precio promedio" className="num">
                    {crop.precioPromedio == null ? '—' : `${formatMoney(crop.precioPromedio)} / ${unitSingular(crop.unidad)}`}
                  </td>
                  <td data-label="Vendido" className="num"><strong>{formatMoney(crop.ingresos)}</strong></td>
                  <td data-label="Última cosecha" className="num">{formatReportDate(crop.ultima)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="rep-card">
        <div className="rep-card__head">
          <h3>Todas las cosechas</h3>
          <span className="rep-muted">De la más reciente a la más antigua</span>
        </div>
        <ul className="rep-moves">
          {cosechas.slice(0, visible).map((item, index) => (
            <li key={`${item.fecha}-${item.cultivo}-${index}`} className="rep-move">
              <span className="rep-move__icon rep-tone-gain" aria-hidden="true">🧺</span>
              <div className="rep-move__body">
                <strong>{item.cultivo}</strong>
                <span className="rep-muted">
                  {formatReportDate(item.fecha)}{item.etapa ? ` · ${item.etapa}` : ''} · {formatQuantity(item.cantidad, item.unidad)} a {formatMoney(item.precio)}
                  {item.cantidadBase != null && item.unidadBase && item.unidadBase !== item.unidad ? ` (= ${formatQuantity(item.cantidadBase, item.unidadBase)})` : ''}
                </span>
              </div>
              <span className="rep-move__value rep-tone-text-gain">+ {formatMoney(item.ingreso)}</span>
            </li>
          ))}
        </ul>
        {cosechas.length > visible ? (
          <button type="button" className="rep-btn rep-btn--block" onClick={() => setVisible((value) => value + PAGE)}>
            Mostrar {Math.min(PAGE, cosechas.length - visible)} más
          </button>
        ) : null}
      </div>
    </>
  )
}

// ---------- Vista: trabajadores ----------

function WorkersView({ rows, source, onNavigateToConversions }) {
  const workers = useMemo(() => groupWorkerPayments(rows), [rows])
  const [open, setOpen] = useState(null)

  if (source === 'asignaciones') {
    return (
      <>
        <Insight>Todavía no hay pagos de mano de obra asociados a trabajadores; se muestran sus asignaciones y lo que cada uno registró.</Insight>
        <div className="rep-workers">
          {rows.map((row) => {
            const production = getWorkerProductionSummary(row.production_summary)
            return (
              <article key={row.id ?? row.nombre} className="rep-card rep-worker">
                <h3>{row.nombre}</h3>
                <span className="rep-muted">{[row.rol, row.estado].filter(Boolean).join(' · ')}</span>
                <dl>
                  <div><dt>Fincas</dt><dd>{(row.fincas || []).join(', ') || '—'}</dd></div>
                  <div><dt>Cultivos asignados</dt><dd>{(row.cultivos || []).join(', ') || '—'}</dd></div>
                  <div><dt>Cosecha de sus cultivos</dt><dd>{production.productionValue}<small className="rep-muted"> (del equipo, no solo suya)</small></dd></div>
                  <div><dt>Costos que registró</dt><dd><strong>{formatMoney(row.costos_registrados)}</strong></dd></div>
                </dl>
                {production.excludedHarvestCount > 0 && onNavigateToConversions ? (
                  <button type="button" className="rep-link" onClick={onNavigateToConversions}>Faltan equivalencias de unidades</button>
                ) : null}
              </article>
            )
          })}
        </div>
      </>
    )
  }

  const total = workers.reduce((sum, worker) => sum + worker.total, 0)
  const max = Math.max(0, ...workers.map((worker) => worker.total))
  const top = workers[0]
  return (
    <>
      <div className="rep-stats">
        <Stat label="Total pagado en mano de obra" value={formatMoney(total)} />
        <Stat label="Trabajadores" value={formatNumber(workers.length)} />
        <Stat label="Promedio por trabajador" value={workers.length ? formatMoney(total / workers.length) : '—'} />
      </div>
      {top && top.total > 0 ? (
        <Insight>
          A quien más se le ha pagado es a <strong>{top.nombre}</strong>: {formatMoney(top.total)} ({formatPercent(total > 0 ? top.total / total : 0)} del total).
        </Insight>
      ) : null}
      <div className="rep-card">
        <div className="rep-card__head"><h3>Pagos por trabajador</h3></div>
        <ul className="rep-bars rep-bars--workers">
          {workers.map((worker) => {
            const key = worker.id ?? worker.nombre
            const isOpen = open === key
            return (
              <li key={key}>
                <div className="rep-bars__row">
                  <strong>{worker.nombre}</strong>
                  <strong>{formatMoney(worker.total)}</strong>
                </div>
                <div className="rep-bars__track">
                  <span className="rep-bars__fill" style={{ width: `${max > 0 ? Math.max(2, (worker.total / max) * 100) : 0}%` }} />
                </div>
                {worker.detalle.length ? (
                  <button type="button" className="rep-link" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : key)}>
                    {isOpen ? 'Ocultar detalle' : 'Ver en qué trabajó'}
                  </button>
                ) : null}
                {isOpen ? (
                  <table className="rep-mini">
                    <thead><tr><th>Tipo de cultivo</th><th>Etapa</th><th className="num">Pagado</th></tr></thead>
                    <tbody>
                      {worker.detalle.map((item, index) => (
                        <tr key={`${item.tipo}-${item.etapa}-${index}`}>
                          <td>{item.tipo}</td><td>{item.etapa}</td><td className="num">{formatMoney(item.total)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : null}
              </li>
            )
          })}
        </ul>
      </div>
      <HowItWorks>
        <p>Se suman los jornales, sueldos y bonificaciones registrados como pago a cada trabajador. Los pagos anulados no se cuentan.</p>
      </HowItWorks>
    </>
  )
}

// ---------- Sección completa ----------

export default function AdminReports({ fincaId, fincaNombre, onNavigateToConversions, notify }) {
  const [tipo, setTipo] = useState('rentabilidad')
  const [period, setPeriod] = useState('todo')
  const [range, setRange] = useState({ fechaInicio: '', fechaFin: '' })
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [options, setOptions] = useState(EMPTY_OPTIONS)
  // Respuesta del último reporte pedido; "key" identifica a qué combinación de filtros pertenece.
  const [response, setResponse] = useState({ key: null, data: [], model: null, fuente: null, error: '' })
  const [exporting, setExporting] = useState('')
  const [reloadKey, setReloadKey] = useState(0)

  const usaCategorias = tipo !== 'produccion'
  const dates = period === 'rango' ? range : reportPeriodRange(period)

  // Opciones de los filtros de la finca seleccionada.
  useEffect(() => {
    let active = true
    reportService.fetchReportFilters(fincaId).then((res) => {
      if (!active || !res?.success) return
      setOptions({ ...EMPTY_OPTIONS, ...res.data })
      setFilters((prev) => (
        prev.cultivoId && !(res.data?.cultivos || []).some((item) => String(item.id) === String(prev.cultivoId))
          ? { ...prev, cultivoId: '' }
          : prev
      ))
    })
    return () => { active = false }
  }, [fincaId])

  const requestFilters = useMemo(() => {
    const number = (value) => (value ? Number(value) : null)
    return {
      fincaId: number(fincaId),
      cultivoId: number(filters.cultivoId),
      tipoCultivoId: number(filters.tipoCultivoId),
      etapaId: number(filters.etapaId),
      estadoId: number(filters.estadoId),
      categoriaId: usaCategorias ? number(filters.categoriaId) : null,
      subcategoriaId: usaCategorias ? number(filters.subcategoriaId) : null,
      usuarioId: number(filters.usuarioId),
      fechaInicio: dates.fechaInicio || null,
      fechaFin: dates.fechaFin || null,
    }
  }, [fincaId, filters, usaCategorias, dates.fechaInicio, dates.fechaFin])

  // Se recarga solo al cambiar el reporte, la finca o cualquier filtro.
  const requestKey = useMemo(() => JSON.stringify({ tipo, requestFilters, reloadKey }), [tipo, requestFilters, reloadKey])
  useEffect(() => {
    let active = true
    const empty = { key: requestKey, data: [], model: null, fuente: null }
    FETCHERS[tipo](requestFilters)
      .then((res) => {
        if (!active) return
        if (!res?.success) {
          setResponse({ ...empty, error: res?.error || 'No se pudo cargar el reporte.' })
          return
        }
        setResponse({
          key: requestKey,
          data: Array.isArray(res.data) ? res.data : [],
          model: res.model || null,
          fuente: tipo === 'trabajador' ? (res.fuente || res.data?.[0]?.fuente || null) : null,
          error: '',
        })
      })
      .catch(() => {
        if (active) setResponse({ ...empty, error: 'No se pudo conectar con el servidor.' })
      })
    return () => { active = false }
  }, [tipo, requestFilters, requestKey])

  const loading = response.key !== requestKey
  const result = response
  const error = loading ? '' : response.error

  const setFilter = (key, value) => setFilters((prev) => ({
    ...prev,
    [key]: value,
    ...(key === 'categoriaId' ? { subcategoriaId: '' } : {}),
  }))

  const trabajadores = useMemo(() => {
    const workers = options.usuarios.filter((user) => /trabajador/i.test(user.rol || ''))
    return workers.length ? workers : options.usuarios
  }, [options.usuarios])

  const nameOf = (list, id) => list.find((item) => String(item.id) === String(id))?.nombre || ''
  const activeChips = [
    filters.cultivoId && { key: 'cultivoId', label: `Cultivo: ${nameOf(options.cultivos, filters.cultivoId)}` },
    filters.tipoCultivoId && { key: 'tipoCultivoId', label: `Tipo: ${nameOf(options.tiposCultivo, filters.tipoCultivoId)}` },
    filters.etapaId && { key: 'etapaId', label: `Etapa: ${nameOf(options.etapas, filters.etapaId)}` },
    filters.estadoId && { key: 'estadoId', label: `Estado: ${nameOf(options.estados, filters.estadoId)}` },
    usaCategorias && filters.categoriaId && { key: 'categoriaId', label: `Categoría: ${nameOf(options.categorias, filters.categoriaId)}` },
    usaCategorias && filters.subcategoriaId && { key: 'subcategoriaId', label: `Subcategoría: ${nameOf(options.subcategorias, filters.subcategoriaId)}` },
    filters.usuarioId && {
      key: 'usuarioId',
      label: `Trabajador: ${[nameOf(trabajadores, filters.usuarioId), trabajadores.find((u) => String(u.id) === String(filters.usuarioId))?.apellidos].filter(Boolean).join(' ')}`,
    },
  ].filter(Boolean)
  const moreCount = activeChips.filter((chip) => chip.key !== 'cultivoId').length

  const clearAll = () => {
    setFilters(EMPTY_FILTERS)
    setPeriod('todo')
    setRange({ fechaInicio: '', fechaFin: '' })
  }

  const exportFile = async (format) => {
    if (!fincaId) {
      notify?.('Elige una finca en la parte de arriba antes de descargar.', 'error')
      return
    }
    setExporting(format)
    try {
      await reportService.exportReportFile(tipo, format, requestFilters)
      notify?.('Reporte descargado.', 'success')
    } catch (exportError) {
      notify?.(exportError.message || 'No se pudo descargar el reporte.', 'error')
    } finally {
      setExporting('')
    }
  }

  const info = reportTypeInfo(tipo)
  const periodText = period === 'rango'
    ? (range.fechaInicio || range.fechaFin
      ? `del ${range.fechaInicio ? formatReportDate(range.fechaInicio) : 'inicio'} al ${range.fechaFin ? formatReportDate(range.fechaFin) : 'hoy'}`
      : 'todo el tiempo')
    : REPORT_PERIODS.find((item) => item.id === period)?.label.toLowerCase()
  const hasData = result.data.length > 0

  let content = null
  if (!loading && !error && hasData) {
    if (tipo === 'rentabilidad') content = <ProfitabilityView key="r" rows={result.data} />
    else if (tipo === 'por-cultivo') content = <ProfitabilityView key="c" rows={result.data} detailed onNavigateToConversions={onNavigateToConversions} />
    else if (tipo === 'costos') content = <CostsView rows={result.data} model={result.model} />
    else if (tipo === 'produccion') content = <HarvestView rows={result.data} />
    else content = <WorkersView rows={result.data} source={result.fuente} onNavigateToConversions={onNavigateToConversions} />
  }

  return (
    <div className="rep">
      <header className="rep-head">
        <div>
          <h2>Reportes</h2>
          <p>Elija qué quiere consultar. Las cifras se actualizan solas al cambiar el periodo o los filtros.</p>
        </div>
        <span className="rep-finca">🏡 {fincaNombre ? `Finca ${fincaNombre}` : 'Todas las fincas'}</span>
      </header>

      <nav className="rep-types" aria-label="Tipo de reporte">
        {REPORT_TYPES.map((type) => (
          <button
            key={type.id}
            type="button"
            className={`rep-type ${tipo === type.id ? 'is-active' : ''}`}
            aria-pressed={tipo === type.id}
            onClick={() => setTipo(type.id)}
          >
            <span className="rep-type__icon" aria-hidden="true">{type.icon}</span>
            <span className="rep-type__title">{type.title}</span>
            <span className="rep-type__text">{type.question}</span>
          </button>
        ))}
      </nav>

      <section className="rep-filters" aria-label="Filtros">
        <div className="rep-periods" role="group" aria-label="Periodo">
          <span className="rep-label">Periodo:</span>
          {REPORT_PERIODS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`rep-chip ${period === item.id ? 'is-active' : ''}`}
              aria-pressed={period === item.id}
              onClick={() => setPeriod(item.id)}
            >
              {item.label}
            </button>
          ))}
        </div>
        {period === 'rango' ? (
          <div className="rep-range">
            <label>Desde<input type="date" value={range.fechaInicio} max={range.fechaFin || undefined} onChange={(e) => setRange((prev) => ({ ...prev, fechaInicio: e.target.value }))} /></label>
            <label>Hasta<input type="date" value={range.fechaFin} min={range.fechaInicio || undefined} onChange={(e) => setRange((prev) => ({ ...prev, fechaFin: e.target.value }))} /></label>
          </div>
        ) : null}

        <div className="rep-filter-row">
          <label>
            Cultivo
            <select value={filters.cultivoId} onChange={(e) => setFilter('cultivoId', e.target.value)}>
              <option value="">Todos los cultivos</option>
              {options.cultivos.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
            </select>
          </label>
          <details className="rep-more">
            <summary>Más filtros{moreCount ? ` (${moreCount})` : ''}</summary>
            <div className="rep-more__body">
              <label>
                Tipo de cultivo
                <select value={filters.tipoCultivoId} onChange={(e) => setFilter('tipoCultivoId', e.target.value)}>
                  <option value="">Todos</option>
                  {options.tiposCultivo.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
              </label>
              <label>
                Estado del cultivo
                <select value={filters.estadoId} onChange={(e) => setFilter('estadoId', e.target.value)}>
                  <option value="">Todos</option>
                  {options.estados.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
              </label>
              <label>
                Etapa
                <select value={filters.etapaId} onChange={(e) => setFilter('etapaId', e.target.value)}>
                  <option value="">Todas</option>
                  {options.etapas.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                </select>
              </label>
              <label>
                Trabajador asignado
                <select value={filters.usuarioId} onChange={(e) => setFilter('usuarioId', e.target.value)}>
                  <option value="">Todos</option>
                  {trabajadores.map((item) => <option key={item.id} value={item.id}>{[item.nombre, item.apellidos].filter(Boolean).join(' ')}</option>)}
                </select>
              </label>
              {usaCategorias ? (
                <>
                  <label>
                    Categoría de gasto
                    <select value={filters.categoriaId} onChange={(e) => setFilter('categoriaId', e.target.value)}>
                      <option value="">Todas</option>
                      {options.categorias.map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                    </select>
                  </label>
                  <label>
                    Subcategoría
                    <select value={filters.subcategoriaId} disabled={!filters.categoriaId} onChange={(e) => setFilter('subcategoriaId', e.target.value)}>
                      <option value="">{filters.categoriaId ? 'Todas' : 'Elija primero la categoría'}</option>
                      {options.subcategorias
                        .filter((item) => String(item.categoriaId) === String(filters.categoriaId))
                        .map((item) => <option key={item.id} value={item.id}>{item.nombre}</option>)}
                    </select>
                  </label>
                </>
              ) : null}
            </div>
          </details>
        </div>

        {activeChips.length || period !== 'todo' ? (
          <div className="rep-active">
            {activeChips.map((chip) => (
              <button key={chip.key} type="button" className="rep-active__chip" onClick={() => setFilter(chip.key, '')} title="Quitar este filtro">
                {chip.label} <span aria-hidden="true">✕</span>
              </button>
            ))}
            <button type="button" className="rep-link" onClick={clearAll}>Quitar todos los filtros</button>
          </div>
        ) : null}
      </section>

      <section className="rep-result" aria-live="polite" aria-busy={loading}>
        <div className="rep-result__head">
          <div>
            <h3><span aria-hidden="true">{info.icon}</span> {info.title}</h3>
            <p className="rep-muted">{info.question} Periodo: {periodText}.</p>
          </div>
          <div className="rep-download">
            <span className="rep-label">Descargar:</span>
            <button type="button" className="rep-btn" disabled={!hasData || loading || Boolean(exporting)} onClick={() => exportFile('pdf')}>
              {exporting === 'pdf' ? 'Generando…' : '📄 PDF'}
            </button>
            <button type="button" className="rep-btn" disabled={!hasData || loading || Boolean(exporting)} onClick={() => exportFile('xlsx')}>
              {exporting === 'xlsx' ? 'Generando…' : '📊 Excel'}
            </button>
            <button type="button" className="rep-btn" disabled={!hasData || loading || Boolean(exporting)} onClick={() => exportFile('csv')} title="Archivo de texto para otros programas">
              {exporting === 'csv' ? 'Generando…' : 'CSV'}
            </button>
          </div>
        </div>

        {loading ? (
          <div className="rep-loading"><span className="rep-spinner" aria-hidden="true" /> Calculando el reporte…</div>
        ) : error ? (
          <div className="rep-error">
            <p>{error}</p>
            <button type="button" className="rep-btn" onClick={() => setReloadKey((value) => value + 1)}>Intentar de nuevo</button>
          </div>
        ) : !hasData ? (
          <div className="rep-empty">
            <span aria-hidden="true">🔍</span>
            <p><strong>No hay datos para mostrar.</strong></p>
            <p className="rep-muted">
              {activeChips.length || period !== 'todo'
                ? 'Pruebe con otro periodo o quite algunos filtros.'
                : 'Todavía no hay registros en esta finca para este reporte.'}
            </p>
            {activeChips.length || period !== 'todo' ? (
              <button type="button" className="rep-btn" onClick={clearAll}>Ver todo sin filtros</button>
            ) : null}
          </div>
        ) : content}
      </section>
    </div>
  )
}
