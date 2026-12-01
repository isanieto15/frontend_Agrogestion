import { useEffect, useMemo, useState } from 'react';
import { fetchAuditEvent, fetchAuditEvents } from '../services/auditoriaService';
import ModalCloseButton from './ModalCloseButton.jsx';
import {
  ACTION_INFO,
  AREA_LABELS,
  actionInfo,
  changeRows,
  describeAuditAction,
  formatAuditDateTime,
  formatAuditTime,
  groupAuditEvents,
  periodRange,
  referenceExtra,
} from '../utils/auditText.js';
import '../styles/admin-audit.css';

const PAGE_SIZE = 25;

const PERIODS = [
  { id: 'hoy', label: 'Hoy' },
  { id: '7dias', label: 'Últimos 7 días' },
  { id: 'mes', label: 'Este mes' },
  { id: 'todo', label: 'Todo' },
  { id: 'rango', label: 'Elegir fechas' },
];

// Tipos de registro para "Más opciones" (los técnicos no se listan).
const ENTITY_OPTIONS = [
  ['costo', 'Costos'],
  ['cosecha', 'Cosechas'],
  ['cultivo', 'Cultivos'],
  ['etapa_cultivo', 'Etapas de cultivos'],
  ['finca', 'Fincas'],
  ['usuario', 'Cuentas de usuario'],
  ['usuario_finca', 'Fincas asignadas a usuarios'],
  ['usuario_cultivo', 'Cultivos asignados a usuarios'],
  ['pago_mano_obra', 'Pagos de mano de obra'],
  ['categoria_costo', 'Categorías de costo'],
  ['subcategoria_costo', 'Subcategorías de costo'],
  ['etapas', 'Catálogo de etapas'],
  ['tipos_cultivo', 'Tipos de cultivo'],
  ['prorrateo_costos_generales', 'Distribución de costos generales'],
  ['reportes', 'Reportes'],
];

const SUMMARY_ORDER = ['CREACION', 'ACTUALIZACION', 'DESACTIVACION', 'REACTIVACION', 'ELIMINACION_FISICA'];

const INITIAL_FILTERS = {
  ...periodRange('7dias'),
  usuarioId: '',
  modulo: '',
  accion: '',
  entidad: '',
  registroId: '',
  busqueda: '',
  ocultarAutomaticos: true,
};

function Sentence({ event }) {
  return (
    <>
      <strong>{event.usuario}</strong> {describeAuditAction(event)}
    </>
  );
}

export default function AdminAudit() {
  const [filters, setFilters] = useState(INITIAL_FILTERS);
  const [period, setPeriod] = useState('7dias');
  const [searchDraft, setSearchDraft] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState({ eventos: [], total: 0, totalPages: 0, resumen: {}, usuarios: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);

  useEffect(() => {
    let active = true;
    fetchAuditEvents({ ...filters, page, pageSize: PAGE_SIZE })
      .then((result) => {
        if (!active) return;
        setData({
          eventos: result.eventos || [],
          total: result.total || 0,
          totalPages: result.totalPages || 0,
          resumen: result.resumen || {},
          usuarios: result.filtros?.usuarios || [],
        });
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || requestError.message || 'No se pudo cargar el historial.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [filters, page]);

  const days = useMemo(() => groupAuditEvents(data.eventos), [data.eventos]);

  // Cualquier cambio de filtro vuelve a la primera página.
  const applyFilters = (changes) => {
    setLoading(true);
    setError('');
    setPage(1);
    setFilters((current) => ({ ...current, ...changes }));
  };

  const choosePeriod = (id) => {
    setPeriod(id);
    if (id !== 'rango') applyFilters(periodRange(id));
  };

  const clearAll = () => {
    setPeriod('7dias');
    setSearchDraft('');
    applyFilters(INITIAL_FILTERS);
  };

  const changePage = (next) => {
    setLoading(true);
    setError('');
    setPage(next);
  };

  const openDetail = async (id) => {
    setDetailLoading(true);
    try {
      setSelected(await fetchAuditEvent(id));
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'No se pudo cargar el detalle.');
    } finally {
      setDetailLoading(false);
    }
  };

  const summaryActions = [
    ...SUMMARY_ORDER,
    ...Object.keys(data.resumen).filter((accion) => !SUMMARY_ORDER.includes(accion)),
  ];
  const hasActiveFilters = filters.usuarioId || filters.modulo || filters.accion || filters.entidad
    || filters.registroId || filters.busqueda || !filters.ocultarAutomaticos || period !== '7dias';
  const firstShown = data.total === 0 ? 0 : (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, data.total);

  return (
    <div className="aud">
      <header className="aud-head">
        <div>
          <h2>Historial de cambios</h2>
          <p>Aquí ves quién hizo cada cambio en el sistema y cuándo. Las horas están en hora de Colombia.</p>
        </div>
      </header>

      {/* Periodo */}
      <div className="aud-periods" role="group" aria-label="Periodo">
        {PERIODS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={`aud-chip${period === item.id ? ' is-active' : ''}`}
            aria-pressed={period === item.id}
            onClick={() => choosePeriod(item.id)}
          >
            {item.label}
          </button>
        ))}
        {period === 'rango' ? (
          <div className="aud-range">
            <label>
              Desde
              <input
                type="date"
                value={filters.fechaDesde}
                max={filters.fechaHasta || undefined}
                onChange={(e) => applyFilters({ fechaDesde: e.target.value })}
              />
            </label>
            <label>
              Hasta
              <input
                type="date"
                value={filters.fechaHasta}
                min={filters.fechaDesde || undefined}
                onChange={(e) => applyFilters({ fechaHasta: e.target.value })}
              />
            </label>
          </div>
        ) : null}
      </div>

      {/* Resumen por tipo de cambio: tocar una tarjeta filtra por ese tipo */}
      <div className="aud-summary">
        <div className="aud-summary__total">
          <strong>{data.total.toLocaleString('es-CO')}</strong>
          <span>{data.total === 1 ? 'cambio en el periodo' : 'cambios en el periodo'}</span>
        </div>
        {summaryActions.map((accion) => {
          const info = actionInfo(accion);
          const count = data.resumen[accion] || 0;
          const active = filters.accion === accion;
          return (
            <button
              key={accion}
              type="button"
              className={`aud-stat aud-tone-${info.tone}${active ? ' is-active' : ''}`}
              aria-pressed={active}
              title={active ? 'Quitar este filtro' : `Ver solo: ${info.label.toLowerCase()}`}
              onClick={() => applyFilters({ accion: active ? '' : accion })}
              disabled={!count && !active}
            >
              <span className="aud-stat__icon" aria-hidden="true">{info.icon}</span>
              <span className="aud-stat__count">{count}</span>
              <span className="aud-stat__label">{info.label}</span>
            </button>
          );
        })}
      </div>

      {/* Filtros principales */}
      <div className="aud-filters">
        <label>
          Persona
          <select value={filters.usuarioId} onChange={(e) => applyFilters({ usuarioId: e.target.value })}>
            <option value="">Todas las personas</option>
            {data.usuarios.map((user) => (
              <option key={user.id} value={user.id}>{user.nombre}</option>
            ))}
          </select>
        </label>
        <label>
          Área
          <select value={filters.modulo} onChange={(e) => applyFilters({ modulo: e.target.value })}>
            <option value="">Todas las áreas</option>
            {Object.entries(AREA_LABELS).map(([value, text]) => (
              <option key={value} value={value}>{text}</option>
            ))}
          </select>
        </label>
        <form
          className="aud-search"
          onSubmit={(e) => {
            e.preventDefault();
            applyFilters({ busqueda: searchDraft.trim() });
          }}
        >
          <label>
            Buscar
            <input
              type="search"
              maxLength="200"
              value={searchDraft}
              onChange={(e) => setSearchDraft(e.target.value)}
              placeholder="Nombre, motivo o dato…"
            />
          </label>
          <button type="submit" className="aud-btn aud-btn--primary">Buscar</button>
        </form>
        {hasActiveFilters ? (
          <button type="button" className="aud-btn aud-btn--ghost" onClick={clearAll}>Quitar filtros</button>
        ) : null}
      </div>

      <details className="aud-more">
        <summary>Más opciones de búsqueda</summary>
        <div className="aud-more__body">
          <label>
            Tipo de registro
            <select value={filters.entidad} onChange={(e) => applyFilters({ entidad: e.target.value })}>
              <option value="">Todos</option>
              {ENTITY_OPTIONS.map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </select>
          </label>
          <label>
            Número de registro
            <input
              type="number"
              min="1"
              value={filters.registroId}
              onChange={(e) => applyFilters({ registroId: e.target.value })}
              placeholder="Ej. 42"
            />
          </label>
          <label className="aud-check">
            <input
              type="checkbox"
              checked={!filters.ocultarAutomaticos}
              onChange={(e) => applyFilters({ ocultarAutomaticos: !e.target.checked })}
            />
            Mostrar también los movimientos automáticos del sistema
          </label>
        </div>
      </details>

      {error ? <div className="aud-error" role="alert">{error}</div> : null}

      {/* Historial */}
      <div className="aud-timeline" aria-busy={loading}>
        {loading ? (
          <div className="aud-empty">Cargando historial…</div>
        ) : days.length === 0 ? (
          <div className="aud-empty">
            <span aria-hidden="true">🗂️</span>
            <p>No hay cambios con estos filtros.</p>
            {hasActiveFilters ? <button type="button" className="aud-btn" onClick={clearAll}>Quitar filtros</button> : null}
          </div>
        ) : days.map((day) => (
          <section key={day.key} className="aud-day">
            <h3 className="aud-day__title">{day.heading}</h3>
            <ol className="aud-list">
              {day.groups.map(({ main, related }) => {
                const info = actionInfo(main.accion);
                const extra = referenceExtra(main);
                return (
                  <li key={main.id} className="aud-item">
                    <span className={`aud-item__icon aud-tone-${info.tone}`} aria-hidden="true">{info.icon}</span>
                    <div className="aud-item__body">
                      <p className="aud-item__text"><Sentence event={main} /></p>
                      <div className="aud-item__meta">
                        <span className="aud-time">{formatAuditTime(main.fecha)}</span>
                        <span className={`aud-tag aud-tone-${info.tone}`}>{info.short}</span>
                        {AREA_LABELS[main.modulo] ? <span className="aud-tag">{AREA_LABELS[main.modulo]}</span> : null}
                        {extra ? <span className="aud-extra">{extra}</span> : null}
                      </div>
                      {main.descripcion ? (
                        <p className="aud-item__reason"><span>Motivo:</span> {main.descripcion}</p>
                      ) : null}
                      {related.length ? (
                        <details className="aud-related">
                          <summary>
                            {related.length === 1 ? 'Incluye 1 cambio relacionado' : `Incluye ${related.length} cambios relacionados`}
                          </summary>
                          <ul>
                            {related.map((event) => (
                              <li key={event.id}>
                                <span aria-hidden="true">{actionInfo(event.accion).icon}</span>{' '}
                                {describeAuditAction(event)}
                                {referenceExtra(event) ? <span className="aud-extra"> · {referenceExtra(event)}</span> : null}
                                <button type="button" className="aud-link" onClick={() => openDetail(event.id)}>Ver</button>
                              </li>
                            ))}
                          </ul>
                        </details>
                      ) : null}
                    </div>
                    <button type="button" className="aud-btn aud-item__open" onClick={() => openDetail(main.id)}>
                      Ver detalle
                    </button>
                  </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      {data.total > 0 ? (
        <footer className="aud-pagination">
          <span>Mostrando {firstShown}–{lastShown} de {data.total.toLocaleString('es-CO')}</span>
          <div>
            <button type="button" className="aud-btn" disabled={page <= 1 || loading} onClick={() => changePage(page - 1)}>
              ← Más recientes
            </button>
            <button
              type="button"
              className="aud-btn"
              disabled={page >= data.totalPages || loading}
              onClick={() => changePage(page + 1)}
            >
              Más antiguos →
            </button>
          </div>
        </footer>
      ) : null}

      {detailLoading ? <div className="aud-toast" role="status">Cargando detalle…</div> : null}
      {selected ? <AuditDetail event={selected} onClose={() => setSelected(null)} /> : null}
    </div>
  );
}

function AuditDetail({ event, onClose }) {
  const info = actionInfo(event.accion);
  const rows = changeRows(event);
  const isCreation = event.accion === 'CREACION';
  const isDeletion = event.accion === 'ELIMINACION_FISICA';
  const extra = referenceExtra(event);

  return (
    <div className="aud-backdrop" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <section className="aud-modal" role="dialog" aria-modal="true" aria-labelledby="aud-modal-title">
        <ModalCloseButton onClose={onClose} />
        <header className="aud-modal__head">
          <span className={`aud-item__icon aud-tone-${info.tone}`} aria-hidden="true">{info.icon}</span>
          <h3 id="aud-modal-title"><Sentence event={event} /></h3>
        </header>

        <dl className="aud-facts">
          <div><dt>Cuándo</dt><dd>{formatAuditDateTime(event.fecha)} <small>(hora de Colombia)</small></dd></div>
          <div><dt>Quién</dt><dd>{event.usuario}</dd></div>
          <div><dt>Tipo de cambio</dt><dd>{ACTION_INFO[event.accion]?.short || event.accion}</dd></div>
          {AREA_LABELS[event.modulo] ? <div><dt>Área</dt><dd>{AREA_LABELS[event.modulo]}</dd></div> : null}
          {event.cultivo ? <div><dt>Cultivo</dt><dd>{event.cultivo}</dd></div> : null}
          {extra ? <div><dt>Valor</dt><dd>{extra}</dd></div> : null}
        </dl>

        {event.descripcion ? (
          <div className="aud-reason">
            <strong>Motivo</strong>
            <p>{event.descripcion}</p>
          </div>
        ) : null}

        <div className="aud-changes">
          <h4>{isCreation ? 'Datos registrados' : isDeletion ? 'Datos que tenía' : 'Qué cambió'}</h4>
          {rows.length === 0 ? (
            <p className="aud-muted">
              {event.accion === 'CAMBIO_CREDENCIAL'
                ? 'Por seguridad, las contraseñas y datos de acceso no se guardan en el historial.'
                : 'Este cambio no tiene datos para mostrar.'}
            </p>
          ) : (
            <div className="aud-table-wrap">
              <table className="aud-table">
                <thead>
                  <tr>
                    <th>Dato</th>
                    {isCreation ? <th>Valor</th> : isDeletion ? <th>Valor</th> : (<><th>Antes</th><th>Después</th></>)}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.field}>
                      <th scope="row">{row.label}</th>
                      {isCreation ? <td>{row.despues}</td> : isDeletion ? <td>{row.antes}</td> : (
                        <>
                          <td className="aud-before">{row.antes}</td>
                          <td className="aud-after">{row.despues}</td>
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <details className="aud-tech">
          <summary>Información técnica (para soporte)</summary>
          <dl>
            <div><dt>Evento</dt><dd>#{event.id}</dd></div>
            <div><dt>Tabla</dt><dd>{event.entidad}</dd></div>
            {event.registroId ? <div><dt>Registro</dt><dd>#{event.registroId}</dd></div> : null}
            {event.ipUsuario ? <div><dt>Origen (IP)</dt><dd>{event.ipUsuario}</dd></div> : null}
            <div><dt>Fecha guardada (UTC)</dt><dd>{event.fecha}</dd></div>
          </dl>
        </details>
      </section>
    </div>
  );
}
