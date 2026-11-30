import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  createCatalogoItem,
  deleteCatalogoItem,
  fetchCatalogos,
  updateCatalogoItem,
} from '../services/catalogoService.js';
import '../styles/catalog-management.css';

const CATALOG_GROUPS = [
  {
    title: 'Cultivos',
    catalogs: [
      { key: 'etapas', dataKey: 'etapas', label: 'Etapas de cultivo', short: 'Etapas', icon: '🌿', hasDescription: true, help: 'Fases por las que pasa un cultivo (siembra, desarrollo, cosecha…). Se eligen al registrar etapas y sirven para ver en qué etapa se gasta más.' },
      { key: 'tipos-cultivo', dataKey: 'tiposCultivo', label: 'Tipos de cultivo', short: 'Tipos', icon: '🌱', help: 'Clasificación de los cultivos al crearlos.' },
      { key: 'estados-cultivo', dataKey: 'estadosCultivo', label: 'Estados de cultivo', short: 'Estados', icon: '🚦', help: 'Situación de un cultivo o etapa. "En Proceso" y "Finalizado" los usa el sistema y no se pueden cambiar.' },
    ],
  },
  {
    title: 'Costos',
    catalogs: [
      { key: 'categorias-costo', dataKey: 'categoriasCosto', label: 'Categorías de costos', short: 'Categorías', icon: '🗂️', help: 'Grandes grupos de gasto. Se usan en el dashboard y en rentabilidad para ver en qué se va el dinero.' },
      { key: 'subcategorias-costo', dataKey: 'subcategoriasCosto', label: 'Subcategorías de costos', short: 'Subcategorías', icon: '🏷️', hasParent: true, help: 'Detalle de cada categoría. Es lo que se elige al registrar un costo.' },
      { key: 'estados-pago', dataKey: 'estadosPago', label: 'Estados de pago', short: 'Estados de pago', icon: '💳', help: 'Si un costo ya se pagó o está pendiente. Todo lo que no sea "Pagado" cuenta como cuenta por pagar.' },
    ],
  },
  {
    title: 'Cosechas',
    catalogs: [
      { key: 'unidades-medida', dataKey: 'unidadesMedida', label: 'Unidades de medida', short: 'Unidades de medida', icon: '⚖️', help: 'Unidades en que se registran las cosechas.' },
      { key: 'tipos-precio', dataKey: 'tiposPrecio', label: 'Tipos de precio', short: 'Tipos de precio', icon: '🏷', help: 'Forma de fijar el precio de venta de una cosecha.' },
    ],
  },
];

const CATALOGS = CATALOG_GROUPS.flatMap((group) => group.catalogs);

const EMPTY_FORM = { nombre: '', descripcion: '', categoriaId: '' };

function getErrorMessage(error, fallback) {
  return error?.response?.data?.message || fallback;
}

const normalize = (text) => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').trim().toLowerCase();

function isProtectedCultivationStatus(catalogKey, item) {
  const name = normalize(item.nombre);
  return catalogKey === 'estados-cultivo' && (name === 'en proceso' || name === 'finalizado');
}

export default function CatalogManagement() {
  const [catalogos, setCatalogos] = useState({});
  const [selectedCatalog, setSelectedCatalog] = useState(CATALOGS[0].key);
  const [addForm, setAddForm] = useState(EMPTY_FORM);
  const [editForm, setEditForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [search, setSearch] = useState('');
  const [parentFilter, setParentFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState(null);
  const [highlightId, setHighlightId] = useState(null);
  const addInputRef = useRef(null);

  const definition = useMemo(
    () => CATALOGS.find((catalog) => catalog.key === selectedCatalog) || CATALOGS[0],
    [selectedCatalog]
  );
  const items = useMemo(() => catalogos[definition.dataKey] || [], [catalogos, definition]);
  const categories = catalogos.categoriasCosto || [];

  const visibleItems = useMemo(() => {
    const term = normalize(search);
    return items.filter((item) => {
      if (definition.hasParent && parentFilter && String(item.categoriaId) !== parentFilter) return false;
      if (!term) return true;
      return normalize(item.nombre).includes(term)
        || normalize(item.descripcion).includes(term)
        || normalize(item.categoriaNombre).includes(term);
    });
  }, [items, search, parentFilter, definition]);

  // Subcategorías: agrupadas por categoría para leerlas mejor.
  const groupedItems = useMemo(() => {
    if (!definition.hasParent) return [{ key: 'all', title: null, items: visibleItems }];
    const groups = new Map();
    visibleItems.forEach((item) => {
      const key = String(item.categoriaId ?? 'sin');
      if (!groups.has(key)) groups.set(key, { key, title: item.categoriaNombre || 'Sin categoría', items: [] });
      groups.get(key).items.push(item);
    });
    return [...groups.values()].sort((a, b) => a.title.localeCompare(b.title, 'es'));
  }, [visibleItems, definition]);

  const showToast = useCallback((type, text) => setToast({ type, text, id: Date.now() }), []);

  useEffect(() => {
    if (!toast || toast.type === 'error') return undefined;
    const id = window.setTimeout(() => setToast(null), 3500);
    return () => window.clearTimeout(id);
  }, [toast]);

  useEffect(() => {
    if (highlightId == null) return undefined;
    const id = window.setTimeout(() => setHighlightId(null), 2200);
    return () => window.clearTimeout(id);
  }, [highlightId]);

  const loadCatalogos = useCallback(async () => {
    try {
      setCatalogos(await fetchCatalogos());
    } catch (error) {
      showToast('error', getErrorMessage(error, 'No se pudieron cargar las opciones.'));
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    fetchCatalogos()
      .then((data) => {
        if (active) setCatalogos(data);
      })
      .catch((error) => {
        if (active) setToast({ type: 'error', text: getErrorMessage(error, 'No se pudieron cargar las opciones.'), id: Date.now() });
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const selectCatalog = (key) => {
    setSelectedCatalog(key);
    setAddForm(EMPTY_FORM);
    setEditingId(null);
    setConfirmDeleteId(null);
    setSearch('');
    setParentFilter('');
    setToast(null);
  };

  const isDuplicate = (nombre, categoriaId, exceptId = null) => {
    const name = normalize(nombre);
    return items.some((item) => item.id !== exceptId
      && normalize(item.nombre) === name
      && (!definition.hasParent || String(item.categoriaId) === String(categoriaId)));
  };

  const buildPayload = (form) => ({
    nombre: form.nombre.trim(),
    ...(definition.hasDescription ? { descripcion: form.descripcion.trim() } : {}),
    ...(definition.hasParent ? { categoriaId: Number(form.categoriaId) } : {}),
  });

  const handleAdd = async (event) => {
    event.preventDefault();
    const categoriaId = addForm.categoriaId || parentFilter;
    if (!addForm.nombre.trim()) return;
    if (definition.hasParent && !categoriaId) {
      showToast('error', 'Elige la categoría a la que pertenece la subcategoría.');
      return;
    }
    if (isDuplicate(addForm.nombre, categoriaId)) {
      showToast('error', `Ya existe "${addForm.nombre.trim()}" en ${definition.label.toLowerCase()}.`);
      return;
    }
    setSaving(true);
    try {
      const created = await createCatalogoItem(definition.key, buildPayload({ ...addForm, categoriaId }));
      showToast('success', `"${addForm.nombre.trim()}" agregado.`);
      setAddForm({ ...EMPTY_FORM, categoriaId: addForm.categoriaId });
      const newId = created?.data?.id ?? created?.id;
      if (newId != null) setHighlightId(newId);
      await loadCatalogos();
      addInputRef.current?.focus();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'No se pudo guardar la opción.'));
    } finally {
      setSaving(false);
    }
  };

  const startEditing = (item) => {
    setConfirmDeleteId(null);
    setEditingId(item.id);
    setEditForm({
      nombre: item.nombre || '',
      descripcion: item.descripcion || '',
      categoriaId: item.categoriaId ? String(item.categoriaId) : '',
    });
  };

  const cancelEditing = () => {
    setEditingId(null);
    setEditForm(EMPTY_FORM);
  };

  const handleSaveEdit = async (item) => {
    if (!editForm.nombre.trim()) {
      showToast('error', 'El nombre no puede quedar vacío.');
      return;
    }
    if (isDuplicate(editForm.nombre, editForm.categoriaId, item.id)) {
      showToast('error', `Ya existe otra opción llamada "${editForm.nombre.trim()}".`);
      return;
    }
    setSaving(true);
    try {
      await updateCatalogoItem(definition.key, item.id, buildPayload(editForm));
      showToast('success', 'Cambios guardados.');
      setHighlightId(item.id);
      cancelEditing();
      await loadCatalogos();
    } catch (error) {
      showToast('error', getErrorMessage(error, 'No se pudo guardar la opción.'));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (item) => {
    setSaving(true);
    try {
      await deleteCatalogoItem(definition.key, item.id);
      showToast('success', `"${item.nombre}" eliminado.`);
      setConfirmDeleteId(null);
      await loadCatalogos();
    } catch (error) {
      setConfirmDeleteId(null);
      showToast('error', getErrorMessage(error, 'No se pudo eliminar la opción. Puede que tenga registros asociados.'));
    } finally {
      setSaving(false);
    }
  };

  const editKeyDown = (event, item) => {
    if (event.key === 'Escape') cancelEditing();
    if (event.key === 'Enter') {
      event.preventDefault();
      handleSaveEdit(item);
    }
  };

  return (
    <div className="catalogs">
      <header className="catalogs__head">
        <div>
          <h3>Opciones del sistema</h3>
          <p>Las listas que aparecen en los formularios. Elige una lista para ver, agregar, editar o eliminar sus opciones.</p>
        </div>
      </header>

      <div className="catalogs__layout">
        <nav className="catalogs__nav" aria-label="Listas de opciones">
          {CATALOG_GROUPS.map((group) => (
            <div key={group.title} className="catalogs__nav-group">
              <span className="catalogs__nav-title">{group.title}</span>
              {group.catalogs.map((catalog) => {
                const count = (catalogos[catalog.dataKey] || []).length;
                const active = catalog.key === selectedCatalog;
                return (
                  <button
                    key={catalog.key}
                    type="button"
                    className={`catalogs__nav-item${active ? ' is-active' : ''}`}
                    aria-current={active ? 'true' : undefined}
                    onClick={() => selectCatalog(catalog.key)}
                  >
                    <span className="catalogs__nav-icon" aria-hidden="true">{catalog.icon}</span>
                    <span className="catalogs__nav-label" title={catalog.label}>
                      <span className="catalogs__nav-short">{catalog.short || catalog.label}</span>
                      <span className="catalogs__nav-full">{catalog.label}</span>
                    </span>
                    <span className="catalogs__count">{loading ? '…' : count}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>

        <section className="catalogs__panel" aria-labelledby="catalogs-panel-title">
          <div className="catalogs__panel-head">
            <span className="catalogs__panel-icon" aria-hidden="true">{definition.icon}</span>
            <div>
              <h4 id="catalogs-panel-title">{definition.label}</h4>
              <p>{definition.help}</p>
            </div>
          </div>

          <form className="catalogs__add" onSubmit={handleAdd}>
            <input
              ref={addInputRef}
              className="catalogs__input"
              value={addForm.nombre}
              onChange={(event) => setAddForm((current) => ({ ...current, nombre: event.target.value }))}
              maxLength={100}
              placeholder="Nombre de la nueva opción"
              aria-label="Nombre de la nueva opción"
            />
            {definition.hasDescription && (
              <input
                className="catalogs__input"
                value={addForm.descripcion}
                onChange={(event) => setAddForm((current) => ({ ...current, descripcion: event.target.value }))}
                maxLength={2000}
                placeholder="Descripción (opcional)"
                aria-label="Descripción de la nueva opción"
              />
            )}
            {definition.hasParent && (
              <select
                className="catalogs__input"
                value={addForm.categoriaId || parentFilter}
                onChange={(event) => setAddForm((current) => ({ ...current, categoriaId: event.target.value }))}
                aria-label="Categoría de la nueva subcategoría"
              >
                <option value="">Categoría…</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.nombre}</option>
                ))}
              </select>
            )}
            <button type="submit" className="catalogs__btn catalogs__btn--primary" disabled={saving || !addForm.nombre.trim()}>
              {saving && editingId === null && confirmDeleteId === null ? 'Guardando…' : '+ Agregar'}
            </button>
          </form>

          {toast ? (
            <div className={`catalogs__toast catalogs__toast--${toast.type}`} role={toast.type === 'error' ? 'alert' : 'status'}>
              <span aria-hidden="true">{toast.type === 'error' ? '⚠️' : '✅'}</span>
              <span>{toast.text}</span>
              <button type="button" className="catalogs__toast-close" onClick={() => setToast(null)} aria-label="Cerrar mensaje">×</button>
            </div>
          ) : null}

          <div className="catalogs__tools">
            <input
              type="search"
              className="catalogs__input catalogs__search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Buscar…"
              aria-label="Buscar opciones"
            />
            {definition.hasParent && (
              <select
                className="catalogs__input catalogs__filter"
                value={parentFilter}
                onChange={(event) => setParentFilter(event.target.value)}
                aria-label="Filtrar por categoría"
              >
                <option value="">Todas las categorías</option>
                {categories.map((category) => (
                  <option key={category.id} value={category.id}>{category.nombre}</option>
                ))}
              </select>
            )}
            <span className="catalogs__total">
              {visibleItems.length === items.length ? `${items.length} opciones` : `${visibleItems.length} de ${items.length}`}
            </span>
          </div>

          {loading ? (
            <ul className="catalogs__list" aria-hidden="true">
              {[0, 1, 2].map((i) => <li key={i} className="catalogs__skeleton" />)}
            </ul>
          ) : visibleItems.length === 0 ? (
            <div className="catalogs__empty">
              {items.length === 0
                ? 'Esta lista aún no tiene opciones. Agrega la primera arriba.'
                : 'Ninguna opción coincide con la búsqueda.'}
            </div>
          ) : (
            groupedItems.map((group) => (
              <div key={group.key} className="catalogs__group">
                {group.title ? <h5 className="catalogs__group-title">{group.title} <span>{group.items.length}</span></h5> : null}
                <ul className="catalogs__list">
                  {group.items.map((item) => {
                    const isEditing = editingId === item.id;
                    const isConfirming = confirmDeleteId === item.id;
                    const isProtected = isProtectedCultivationStatus(definition.key, item);
                    return (
                      <li
                        key={item.id}
                        className={`catalogs__item${isEditing ? ' is-editing' : ''}${isConfirming ? ' is-confirming' : ''}${highlightId === item.id ? ' is-new' : ''}`}
                      >
                        {isEditing ? (
                          <div className="catalogs__edit">
                            <input
                              className="catalogs__input"
                              value={editForm.nombre}
                              onChange={(event) => setEditForm((current) => ({ ...current, nombre: event.target.value }))}
                              onKeyDown={(event) => editKeyDown(event, item)}
                              maxLength={100}
                              aria-label="Nombre"
                              autoFocus
                            />
                            {definition.hasDescription && (
                              <input
                                className="catalogs__input"
                                value={editForm.descripcion}
                                onChange={(event) => setEditForm((current) => ({ ...current, descripcion: event.target.value }))}
                                onKeyDown={(event) => editKeyDown(event, item)}
                                maxLength={2000}
                                placeholder="Descripción (opcional)"
                                aria-label="Descripción"
                              />
                            )}
                            {definition.hasParent && (
                              <select
                                className="catalogs__input"
                                value={editForm.categoriaId}
                                onChange={(event) => setEditForm((current) => ({ ...current, categoriaId: event.target.value }))}
                                aria-label="Categoría"
                              >
                                {categories.map((category) => (
                                  <option key={category.id} value={category.id}>{category.nombre}</option>
                                ))}
                              </select>
                            )}
                            <div className="catalogs__actions">
                              <button type="button" className="catalogs__btn catalogs__btn--primary" onClick={() => handleSaveEdit(item)} disabled={saving}>
                                {saving ? 'Guardando…' : 'Guardar'}
                              </button>
                              <button type="button" className="catalogs__btn" onClick={cancelEditing} disabled={saving}>Cancelar</button>
                            </div>
                            <span className="catalogs__hint">Enter para guardar · Esc para cancelar</span>
                          </div>
                        ) : (
                          <>
                            <div className="catalogs__item-text">
                              <strong>{item.nombre}</strong>
                              {definition.hasDescription && item.descripcion ? <small>{item.descripcion}</small> : null}
                            </div>
                            {isProtected ? (
                              <span className="catalogs__lock" title="El sistema usa esta opción para sus reglas; no se puede editar ni eliminar.">🔒 Requerido por el sistema</span>
                            ) : isConfirming ? (
                              <div className="catalogs__actions catalogs__confirm" role="group" aria-label={`Confirmar eliminación de ${item.nombre}`}>
                                <span>¿Eliminar?</span>
                                <button type="button" className="catalogs__btn catalogs__btn--danger" onClick={() => handleDelete(item)} disabled={saving}>
                                  {saving ? 'Eliminando…' : 'Sí, eliminar'}
                                </button>
                                <button type="button" className="catalogs__btn" onClick={() => setConfirmDeleteId(null)} disabled={saving}>No</button>
                              </div>
                            ) : (
                              <div className="catalogs__actions catalogs__row-actions">
                                <button type="button" className="catalogs__icon-btn" onClick={() => startEditing(item)} aria-label={`Editar ${item.nombre}`} title="Editar">✏️</button>
                                <button
                                  type="button"
                                  className="catalogs__icon-btn catalogs__icon-btn--danger"
                                  onClick={() => { setEditingId(null); setConfirmDeleteId(item.id); }}
                                  aria-label={`Eliminar ${item.nombre}`}
                                  title="Eliminar (solo si no tiene registros asociados)"
                                >
                                  🗑️
                                </button>
                              </div>
                            )}
                          </>
                        )}
                      </li>
                    );
                  })}
                </ul>
              </div>
            ))
          )}
          <p className="catalogs__footnote">Las opciones que ya se usan en registros no se pueden eliminar; puedes renombrarlas.</p>
        </section>
      </div>
    </div>
  );
}
