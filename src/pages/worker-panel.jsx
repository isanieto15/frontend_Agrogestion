import { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import Swal from 'sweetalert2'
import * as Agro from '../services/agroData'
import { clearTokens } from '../services/authSession'
import { logoutUser } from '../services/authApi'
import useAuthSession from '../hooks/useAuthSession'
import {
  formatMateriaPrimaCOP,
  formatMateriaPrimaDetalles,
  totalMateriaPrimaDetalles,
} from '../utils/materiaPrimaDetalles'
import { registerInventoryConsumption } from '../services/costeoService.js'
import { MODAL_TYPES } from '../utils/modalConfig'
import { DynamicModal } from '../components/DynamicModal'
import MateriaPrimaDetailsModal from '../components/MateriaPrimaDetailsModal.jsx'
import ReasonModal from '../components/ReasonModal'
import { StateFilterMenu } from '../components/StateFilters'
import { fetchFincasPorUsuario, fetchCultivosPorUsuario } from '../services/asignaciones-usuarioAPI'
import { normalizeRole } from '../utils/normalizeRole'
import {
  fetchCultivoDetalle,
  fetchCategoriasCosto,
  fetchSubcategoriasPorCategoria,
  fetchEstadosPago,
  fetchUnidadesMedida,
  fetchTiposPrecio,
  fetchEtapaEnProcesoPorCultivo,
  fetchEtapasPorCultivo,
  fetchAllEtapasCatalog,
  fetchEstados,
  createEtapaForCultivo,
  updateEtapaForCultivo,
  validateCultivoForCost,
  createCosto,
  updateCosto,
  fetchCosechasPorCultivo,
  createCosecha,
  updateCosecha,
  changeEtapaState,
  changeCostoState,
  changeCosechaState,
} from '../services/cultivoService'
import Header from '../components/Header'
import Sidebar from '../components/Sidebar'
import '../styles/admin-panel.css'
import '../styles/worker-panel.css'
import { getDefaultEstadoPagoId } from '../utils/estadoPago.js'
import {
  authorLabel,
  daysSince,
  formatDateShort,
  isActiveRecord,
  isOwnRecord,
  normalizeKey,
  toLocalDate,
  uniqueOptions,
} from '../utils/workerPanel.js'

const SECTION_TITLES = { inicio: 'Inicio', cultivos: 'Mis Cultivos' }
const WORKER_SELECTED_FINCA_KEY = 'workerSelectedFincaId'
// Ids de las secciones del detalle (los mismos que usa el panel admin y el encabezado).
const DETAIL_SECTION_IDS = {
  cosechas: 'cosechas-section',
  costos: 'costos-cultivo-section',
}

// Formatos de tabla idénticos a los del panel admin.
function formatDateValue(value) {
  if (!value) return '--'
  const parsedDate = new Date(value)
  if (Number.isNaN(parsedDate.getTime())) return value
  return parsedDate.toISOString().slice(0, 10)
}

function formatCantidadValue(value) {
  if (value === null || value === undefined || value === '') return ''
  const parsed = Number(String(value).replace(/,/g, '.'))
  if (Number.isNaN(parsed)) return String(value)
  return parsed.toLocaleString('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 6 })
}

// Clase de color de la categoría de costo (mismas clases que el admin).
function categoriaClassSuffix(categoria) {
  const norm = normalizeKey(categoria || '')
  if (norm.includes('mano')) return 'mano-obra'
  if (norm.includes('materia')) return 'materia-prima'
  if (norm.includes('servicio')) return 'servicios'
  return 'costos-indirectos'
}

function estadoClassName(estado) {
  return String(estado || 'desconocido').toLowerCase().replace(/\s+/g, '-')
}

function estadoText(estado) {
  return estado ? String(estado).replace(/-/g, ' ').replace(/\s+/g, ' ').trim() : '--'
}

function parseDateString(value) {
  if (!value) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  const str = String(value || '').trim()
  if (!str) return null

  if (str.includes('T') || str.includes('-')) {
    const date = new Date(str)
    if (!Number.isNaN(date.getTime())) return date
  }

  if (str.includes('/')) {
    const parts = str.split('/').map((part) => part.trim())
    if (parts.length === 3) {
      const [first, second, third] = parts
      if (first.length === 4) {
        const date = new Date(Number(first), Number(second) - 1, Number(third))
        if (!Number.isNaN(date.getTime())) return date
      }
      const date = new Date(Number(third), Number(second) - 1, Number(first))
      if (!Number.isNaN(date.getTime())) return date
    }
  }

  const date = new Date(str)
  return Number.isNaN(date.getTime()) ? null : date
}

// Etapas en orden cronológico (las más antiguas primero).
function sortEtapasForDisplay(etapas = []) {
  return [...etapas].sort((a, b) => {
    const dateA = parseDateString(a.fechaInicio || a.fecha_inicio || '')
    const dateB = parseDateString(b.fechaInicio || b.fecha_inicio || '')
    if (dateA && dateB) {
      return dateA - dateB
    }
    if (a.id != null && b.id != null) {
      return a.id - b.id
    }
    return 0
  })
}

function capitalizeWords(value) {
  if (value == null) return '--'
  return String(value)
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => `${word.charAt(0).toUpperCase()}${word.slice(1).toLowerCase()}`)
    .join(' ')
}

function parseMoneyValue(value) {
  if (value == null) return 0
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  let str = String(value).trim()
  if (!str) return 0
  const negative = str.includes('-')
  str = str.replace(/\s+/g, '').replace(/[^0-9.,]/g, '')
  if (!str) return 0

  const hasDot = str.includes('.')
  const hasComma = str.includes(',')

  if (hasDot && hasComma) {
    const lastComma = str.lastIndexOf(',')
    str = str.slice(0, lastComma).replace(/[.,]/g, '')
  } else if (hasDot) {
    const parts = str.split('.')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/\./g, '')
    } else {
      const decimalMatch = str.match(/(\.(\d{1,2}))$/)
      str = decimalMatch ? str.slice(0, decimalMatch.index) : str.replace(/\./g, '')
    }
  } else if (hasComma) {
    const parts = str.split(',')
    if (parts.length > 2 || (parts.length === 2 && parts[1].length === 3)) {
      str = str.replace(/,/g, '')
    } else {
      const decimalMatch = str.match(/(,(\d{1,2}))$/)
      str = decimalMatch ? str.slice(0, decimalMatch.index) : str.replace(/,/g, '')
    }
  }

  const normalized = str.replace(/[.,]/g, '')
  const parsed = Number(normalized)
  return Number.isFinite(parsed) ? (negative ? -parsed : parsed) : 0
}

function normalizeSelectValue(value) {
  if (value == null || value === '') return ''
  if (typeof value === 'object') {
    return String(value.id ?? value.value ?? '')
  }
  return String(value)
}

function getCosechaSelectId(cosecha, keys) {
  if (!cosecha || typeof cosecha !== 'object') return ''
  for (const key of keys) {
    const value = cosecha[key]
    if (value != null && value !== '') {
      return normalizeSelectValue(value)
    }
  }
  return ''
}

function formatMoneyDisplay(value) {
  if (value == null || String(value).trim() === '') return '--'
  const amount = parseMoneyValue(value)
  return Number.isFinite(amount)
    ? new Intl.NumberFormat('es-CO', { minimumFractionDigits: 0, maximumFractionDigits: 0 }).format(amount)
    : '--'
}

function normEtapaKey(s) {
  return (s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/ /g, '-')
    .replace(/_+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '')
}

const WORKER_SELECTED_CULTIVO_KEY = 'workerSelectedCultivoId'

function normalizeStateValue(value) {
  return normEtapaKey(String(value || ''))
}

function getRegistroEstado(item) {
  if (!item || typeof item !== 'object') return null
  const raw = item.estado_registro ?? item.estadoRegistro
  return raw != null ? String(raw).trim().toUpperCase() : null
}

export default function WorkerPanel() {
  const navigate = useNavigate()
  const session = useAuthSession()

  const worker = useMemo(() => {
    if (!session || normalizeRole(session.role) !== 'worker') return null

    if (session.workerKey) {
      const foundByKey = Agro.getTrabajadorByKey(session.workerKey)
      if (foundByKey) return foundByKey
    }

    if (session.email) {
      const foundByEmail = Agro.getTrabajadorByEmail(session.email)
      if (foundByEmail) return foundByEmail
    }

    return {
      id: session.id,
      nombre: session.nombre,
      apellidos: session.apellidos || '',
      email: session.email,
    }
  }, [session])

  const [activeSection, setActiveSection] = useState(() => localStorage.getItem('workerActiveSection') || 'inicio')
  const [fincaId, setFincaId] = useState(() => localStorage.getItem(WORKER_SELECTED_FINCA_KEY) || '')
  const [pageTitle, setPageTitle] = useState(() => {
    const section = localStorage.getItem('workerActiveSection') || 'inicio'
    return section === 'inicio' ? 'Inicio - Mi panel' : SECTION_TITLES[section] || 'Inicio - Mi panel'
  })
  const [selectedCultivo, setSelectedCultivo] = useState(null)
  const selectedCultivoEstadoNombre = String(selectedCultivo?.estado || '').replace(/-/g, ' ').replace(/\s+/g, ' ').trim()
  // Solo un cultivo "En proceso" admite etapas, costos y cosechas nuevas.
  const isSelectedCultivoCerrado = Boolean(selectedCultivo) && selectedCultivoEstadoNombre.toLowerCase() !== 'en proceso'

  const [filterCat, setFilterCat] = useState('todos')
  const [filterEtapa, setFilterEtapa] = useState('todos')
  const [filterDesde, setFilterDesde] = useState('')
  const [filterHasta, setFilterHasta] = useState('')

  const [searchCultivoTerm, setSearchCultivoTerm] = useState('')
  const [filterEstadoCultivo, setFilterEstadoCultivo] = useState('todos')
  const [searchEtapaTerm, setSearchEtapaTerm] = useState('')
  const [filterEtapaEstado, setFilterEtapaEstado] = useState('todos')
  const [cosechaFilterFechaDesde, setCosechaFilterFechaDesde] = useState('')
  const [cosechaFilterFechaHasta, setCosechaFilterFechaHasta] = useState('')
  const [filterEstadoPago, setFilterEstadoPago] = useState('todos')
  
  // Estado para menús de detalle (etapas, cosechas, costos)
  const [etapasEstado, setEtapasEstado] = useState('ACTIVO')
  const [detalleCostosEstado, setDetalleCostosEstado] = useState('ACTIVO')
  const [detalleCosechasEstado, setDetalleCosechasEstado] = useState('ACTIVO')

  const [showDynamicModal, setShowDynamicModal] = useState(false)
  const [dynamicModalType, setDynamicModalType] = useState(null)
  const [modalFieldOptions, setModalFieldOptions] = useState({})
  const [modalInitialData, setModalInitialData] = useState(undefined)
  const [editingEtapa, setEditingEtapa] = useState(null)
  const [reasonModal, setReasonModal] = useState({
    isOpen: false,
    title: '',
    question: '',
    callback: null,
    cancelCallback: null,
  })
  const [editingCosecha, setEditingCosecha] = useState(null)
  const [editingCosto, setEditingCosto] = useState(null)
  const [activeCostoEtapaId, setActiveCostoEtapaId] = useState(null)
  const [etapasCultivo, setEtapasCultivo] = useState([])
  const [detalleCosechas, setDetalleCosechas] = useState([])
  const [detalleCostos, setDetalleCostos] = useState([])
  const [isLoadingEtapas, setIsLoadingEtapas] = useState(false)
  const [isLoadingCosechas, setIsLoadingCosechas] = useState(false)
  const [isLoadingCostos, setIsLoadingCostos] = useState(false)
  const [isSavingEtapa, setIsSavingEtapa] = useState(false)
  const [isSavingCosecha, setIsSavingCosecha] = useState(false)
  const [isSavingCosto, setIsSavingCosto] = useState(false)
  const [cosechaUnidadOptions, setCosechaUnidadOptions] = useState([])
  const [cosechaTipoPrecioOptions, setCosechaTipoPrecioOptions] = useState([])
  const [costoCategoriaOptions, setCostoCategoriaOptions] = useState([])
  const [costoEstadoPagoOptions, setCostoEstadoPagoOptions] = useState([])

  const [elementosOpen, setElementosOpen] = useState(false)
  const [elementosRows, setElementosRows] = useState([])
  const [elementosTotal, setElementosTotal] = useState(0)
  const [usuarioFincas, setUsuarioFincas] = useState([])
  const [isLoadingFincas, setIsLoadingFincas] = useState(false)

  const trabajadorFincas = useMemo(() => (worker ? Agro.getTrabajadorFincas(worker.id) : []), [worker])
  const fincasAsignadas = useMemo(() => {
    const sourceFincas = usuarioFincas.length > 0 ? usuarioFincas : trabajadorFincas
    return sourceFincas.filter((finca) => getRegistroEstado(finca) === 'ACTIVO')
  }, [usuarioFincas, trabajadorFincas])

  const [cultivosFinca, setCultivosFinca] = useState([])
  const [isLoadingCultivosFinca, setIsLoadingCultivosFinca] = useState(false)

  useEffect(() => {
    if (!session || normalizeRole(session.role) !== 'worker') {
      navigate('/', { replace: true })
    }
  }, [session, navigate])

  useEffect(() => {
    const loadFincas = async () => {
      if (!worker) {
        setUsuarioFincas([])
        return
      }
      try {
        setIsLoadingFincas(true)
        const response = await fetchFincasPorUsuario()
        const list = response?.success ? response.data : []
        setUsuarioFincas(Array.isArray(list) ? list : [])
      } catch (error) {
        console.error('Error cargando fincas del trabajador:', error)
        setUsuarioFincas([])
      } finally {
        setIsLoadingFincas(false)
      }
    }

    loadFincas()
  }, [worker])

  const validFincaId = useMemo(() => {
    if (!worker || fincasAsignadas.length === 0) return ''
    const selectedFincaId = Number(fincaId)
    if (selectedFincaId && fincasAsignadas.some((f) => f.id === selectedFincaId)) return selectedFincaId
    return fincasAsignadas[0].id
  }, [worker, fincasAsignadas, fincaId])

  useEffect(() => {
    if (!validFincaId) return
    localStorage.setItem(WORKER_SELECTED_FINCA_KEY, String(validFincaId))
  }, [validFincaId])

  useEffect(() => {
    const load = async () => {
      if (!worker || !validFincaId) {
        setCultivosFinca([])
        return
      }
      try {
        setIsLoadingCultivosFinca(true)
        const res = await fetchCultivosPorUsuario(validFincaId)
        const list = res?.success ? res.data : (Array.isArray(res) ? res : [])
        setCultivosFinca(Array.isArray(list) ? list : [])
      } catch (e) {
        console.error('Error cargando cultivos del trabajador:', e)
        setCultivosFinca([])
      } finally {
        setIsLoadingCultivosFinca(false)
      }
    }

    load()
  }, [worker, validFincaId])

  useEffect(() => {
    if (activeSection !== 'detalle-cultivo' || selectedCultivo) return
    const storedCultivoId = localStorage.getItem(WORKER_SELECTED_CULTIVO_KEY)
    if (!storedCultivoId) return
    const cultivoId = Number(storedCultivoId)
    if (!cultivoId || !Array.isArray(cultivosFinca) || cultivosFinca.length === 0) return
    const savedCultivo = cultivosFinca.find((cultivo) => Number(cultivo.id) === cultivoId)
    if (savedCultivo) {
      // Restaura el cultivo abierto al recargar la página, cuando ya llegó la lista.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedCultivo(savedCultivo)
      setPageTitle(`Detalle del Cultivo: ${capitalizeWords(savedCultivo.nombre)}`)
    }
  }, [activeSection, cultivosFinca, selectedCultivo])

  useEffect(() => {
    const loadOptions = async () => {
      try {
        const [categoriasResponse, estadosPagoResponse, unidadesResponse, tiposPrecioResponse] = await Promise.all([
          fetchCategoriasCosto(),
          fetchEstadosPago(),
          fetchUnidadesMedida(),
          fetchTiposPrecio(),
        ])

        const categoriasArray = Array.isArray(categoriasResponse)
          ? categoriasResponse
          : categoriasResponse?.data || []
        const estadosPagoArray = Array.isArray(estadosPagoResponse)
          ? estadosPagoResponse
          : estadosPagoResponse?.data || []
        const unidadesArray = Array.isArray(unidadesResponse)
          ? unidadesResponse
          : unidadesResponse?.data || []
        const tiposPrecioArray = Array.isArray(tiposPrecioResponse)
          ? tiposPrecioResponse
          : tiposPrecioResponse?.data || []

        setCostoCategoriaOptions(categoriasArray)
        setCostoEstadoPagoOptions(estadosPagoArray)
        setCosechaUnidadOptions(unidadesArray)
        setCosechaTipoPrecioOptions(tiposPrecioArray)
      } catch (error) {
        console.error('Error cargando opciones iniciales:', error)
      }
    }

    loadOptions()
  }, [])

  useEffect(() => {
    const loadCultivoDetails = async () => {
      if (!selectedCultivo) {
        setEtapasCultivo([])
        setDetalleCosechas([])
        setDetalleCostos([])
        setIsLoadingEtapas(false)
        setIsLoadingCosechas(false)
        setIsLoadingCostos(false)
        return
      }

      const cultivoId = selectedCultivo.id

      try {
        setIsLoadingCostos(true)
        const detalle = await fetchCultivoDetalle(cultivoId)
        const costs = Array.isArray(detalle)
          ? detalle
          : detalle?.costos || detalle?.detalle || detalle?.detalleCostos || []
        setDetalleCostos(Array.isArray(costs) ? costs : [])
      } catch (error) {
        console.error('Error cargando costos del cultivo:', error)
        setDetalleCostos([])
      } finally {
        setIsLoadingCostos(false)
      }

      try {
        setIsLoadingEtapas(true)
        const etapas = await fetchEtapasPorCultivo(cultivoId)
        setEtapasCultivo(Array.isArray(etapas) ? sortEtapasForDisplay(etapas) : [])
      } catch (error) {
        console.error('Error cargando etapas del cultivo:', error)
        setEtapasCultivo([])
      } finally {
        setIsLoadingEtapas(false)
      }

      try {
        setIsLoadingCosechas(true)
        const cosechas = await fetchCosechasPorCultivo(cultivoId)
        setDetalleCosechas(Array.isArray(cosechas) ? cosechas : [])
      } catch (error) {
        console.error('Error cargando cosechas del cultivo:', error)
        setDetalleCosechas([])
      } finally {
        setIsLoadingCosechas(false)
      }
    }

    loadCultivoDetails()
  }, [selectedCultivo])

  const refreshCultivoDetalleData = async () => {
    if (!selectedCultivo) return
    const cultivoId = selectedCultivo.id

    try {
      setIsLoadingCostos(true)
      const detalle = await fetchCultivoDetalle(cultivoId)
      const costs = Array.isArray(detalle)
        ? detalle
        : detalle?.costos || detalle?.detalle || detalle?.detalleCostos || []
      setDetalleCostos(Array.isArray(costs) ? costs : [])
    } catch (error) {
      console.error('Error recargando costos del cultivo:', error)
      setDetalleCostos([])
    } finally {
      setIsLoadingCostos(false)
    }

    try {
      setIsLoadingEtapas(true)
      const etapas = await fetchEtapasPorCultivo(cultivoId)
      setEtapasCultivo(Array.isArray(etapas) ? sortEtapasForDisplay(etapas) : [])
    } catch (error) {
      console.error('Error recargando etapas del cultivo:', error)
      setEtapasCultivo([])
    } finally {
      setIsLoadingEtapas(false)
    }

    try {
      setIsLoadingCosechas(true)
      const cosechas = await fetchCosechasPorCultivo(cultivoId)
      setDetalleCosechas(Array.isArray(cosechas) ? cosechas : [])
    } catch (error) {
      console.error('Error recargando cosechas del cultivo:', error)
      setDetalleCosechas([])
    } finally {
      setIsLoadingCosechas(false)
    }
  }

  const showNotification = useCallback((message, type = 'info') => {
    Swal.fire({
      toast: true,
      position: 'top-end',
      icon: type,
      title: message,
      showConfirmButton: false,
      timer: 2200,
      timerProgressBar: true,
    })
  }, [])

  const handleCloseModal = () => {
    setShowDynamicModal(false)
    setDynamicModalType(null)
    setModalInitialData(undefined)
    setModalFieldOptions({})
    setEditingEtapa(null)
    setEditingCosecha(null)
    setEditingCosto(null)
    setActiveCostoEtapaId(null)
  }

  const handleCostoFieldChange = useCallback(
    async (name, value) => {
      if (name === 'categoria') {
        try {
          const subcategoriasResponse = await fetchSubcategoriasPorCategoria(value)
          const subcategoriasArray = Array.isArray(subcategoriasResponse)
            ? subcategoriasResponse
            : subcategoriasResponse?.data || []
          setModalFieldOptions((prev) => ({
            ...prev,
            subcategoria: subcategoriasArray.map((subcat) => ({ value: subcat.id, label: subcat.nombre })),
          }))
        } catch (error) {
          console.error('Error cargando subcategorías:', error)
          showNotification('Error al cargar subcategorías', 'error')
        }
      }
    },
    [showNotification]
  )

  const openAddEtapaModal = async () => {
    if (!selectedCultivo) {
      await Swal.fire({
        title: 'AgroGestion',
        text: 'Selecciona un cultivo primero.',
        icon: 'warning',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#dc3545',
      })
      return
    }
    if (isSelectedCultivoCerrado) {
      showNotification('No se pueden agregar etapas a un cultivo que no está En proceso', 'warning')
      return
    }

    try {
      const list = await fetchAllEtapasCatalog(selectedCultivo.idtipocultivo)
      const etapasArr = Array.isArray(list) ? list : []
      setModalFieldOptions({
        idetapa: etapasArr.map((e) => ({ value: String(e.id), label: e.nombre })),
      })
      setModalInitialData({ idetapa: '', descripcion: '' })
      setDynamicModalType(MODAL_TYPES.ETAPA)
      setEditingEtapa(null)
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error cargando catálogo de etapas:', error)
      showNotification('No se pudo cargar el catálogo de etapas', 'error')
    }
  }

  const handleSubmitAddEtapa = async (formData) => {
    const idetapa = Number(String(formData.idetapa || '').trim())
    const descripcion = String(formData.descripcion || '')
    if (!Number.isInteger(idetapa) || idetapa <= 0) {
      showNotification('Selecciona una etapa válida', 'error')
      return
    }

    try {
      setIsSavingEtapa(true)
      const current = await fetchEtapaEnProcesoPorCultivo(selectedCultivo.id)
      const hasEnProceso = current && ((Array.isArray(current) && current.length) || current.id || current.idetapacultivo)
      let forceFinalize = false
      if (hasEnProceso) {
        const result = await Swal.fire({
          title: 'AgroGestion',
          text: 'Para registrar esta nueva etapa se finalizará la etapa que se encuentra actualmente en proceso. ¿Estás seguro de que deseas agregar la nueva etapa?',
          icon: 'warning',
          showCancelButton: true,
          confirmButtonText: 'Sí, agregar nueva etapa',
          cancelButtonText: 'Cancelar',
          confirmButtonColor: '#dc3545',
          cancelButtonColor: '#ffffff',
          customClass: {
            cancelButton: 'custom-cancel-btn',
            confirmButton: 'custom-confirm-btn',
          },
        })
        if (!result.isConfirmed) {
          setIsSavingEtapa(false)
          return
        }
        forceFinalize = true
      }

      const res = await createEtapaForCultivo(selectedCultivo.id, { idetapa, descripcion, forceFinalize })
      if (res && res.success) {
        showNotification('Etapa registrada correctamente', 'success')
        const updated = await fetchEtapasPorCultivo(selectedCultivo.id)
        setEtapasCultivo(Array.isArray(updated) ? sortEtapasForDisplay(updated) : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'Error creando etapa', 'error')
      }
    } catch (error) {
      console.error('Error creando etapa:', error)
      const message = error?.response?.data?.message || error?.message || 'Error creando etapa'
      showNotification(message, 'error')
    } finally {
      setIsSavingEtapa(false)
    }
  }

  const handleOpenEditEtapa = async (etapa) => {
    try {
      const list = await fetchAllEtapasCatalog(selectedCultivo.idtipocultivo)
      const etapasArr = Array.isArray(list) ? list : []
      const estadosResponse = await fetchEstados()
      const estadosArr = Array.isArray(estadosResponse)
        ? estadosResponse
        : estadosResponse?.data || []
      const estadosFiltrados = estadosArr.filter((e) => {
        const nombre = (e.nombre || '').toLowerCase()
        return nombre === 'en proceso' || nombre === 'finalizado'
      })

      const etapaCatalog = etapasArr.find((e) => e.nombre === etapa.nombre)
      const idetapaValue = etapaCatalog ? String(etapaCatalog.id) : String(etapa.idetapa || etapa.id || '')
      const editingEtapaData = {
        ...etapa,
        id: etapa?.id ?? etapa?.idetapacultivo ?? etapa?.idetapa_cultivo,
        idetapacultivo: etapa?.idetapacultivo ?? etapa?.id,
      }

      setEditingEtapa(editingEtapaData)
      setModalFieldOptions({
        idetapa: etapasArr.map((e) => ({ value: String(e.id), label: e.nombre })),
        idestado: estadosFiltrados.map((s) => ({ value: s.id, label: s.nombre })),
      })
      setModalInitialData({
        idetapa: idetapaValue,
        idestado: String(etapa.idestado || etapa.estadoId || ''),
        descripcion: etapa.descripcion || '',
      })
      setDynamicModalType(MODAL_TYPES.ETAPA)
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error preparando edición de etapa:', error)
      showNotification('Error al cargar datos de la etapa', 'error')
    }
  }

  const handleSubmitEditEtapa = async (formData) => {
    if (!editingEtapa) {
      showNotification('Error: No hay etapa seleccionada para editar', 'error')
      return
    }

    const idetapa = Number(String(formData.idetapa || '').trim())
    const idestado = Number(String(formData.idestado || '').trim())
    const descripcion = String(formData.descripcion || '')

    try {
      setIsSavingEtapa(true)
      const updateData = {}
      const estadoCambio = idestado && idestado !== editingEtapa.idestado
      if (estadoCambio) {
        const estadosResponse = await fetchEstados()
        const estadosArr = Array.isArray(estadosResponse)
          ? estadosResponse
          : estadosResponse?.data || []
        const estadoEnProceso = estadosArr.find((e) => e.nombre?.trim().toLowerCase() === 'en proceso')
        const willSetEnProceso = idestado === estadoEnProceso?.id && editingEtapa.idestado !== estadoEnProceso?.id
        if (willSetEnProceso) {
          const result = await Swal.fire({
            title: 'AgroGestion',
            text: 'Para editar esta etapa se finalizará la etapa que se encuentra actualmente en proceso. ¿Estás seguro de que deseas editar el estado de la etapa?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: 'Sí, actualizar etapa',
            cancelButtonText: 'Cancelar',
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#ffffff',
            customClass: {
              cancelButton: 'custom-cancel-btn',
              confirmButton: 'custom-confirm-btn',
            },
          })
          if (!result.isConfirmed) {
            setIsSavingEtapa(false)
            return
          }
          updateData.forceFinalize = true
          updateData.forceEnProceso = true
        }
      }

      if (idetapa) {
        updateData.idetapa = idetapa
      }
      if (descripcion) {
        updateData.descripcion = descripcion
      }
      if (idestado) {
        updateData.idestado = idestado
      }

      const etapaId = Number(
        editingEtapa?.id ??
        editingEtapa?.idetapacultivo ??
        editingEtapa?.idetapa_cultivo ??
        editingEtapa?.idEtapaCultivo
      )

      if (!etapaId || Number.isNaN(etapaId)) {
        console.error('editingEtapa inválida al actualizar etapa:', editingEtapa)
        showNotification('ID de etapa inválido para actualizar', 'error')
        setIsSavingEtapa(false)
        return
      }

      const res = await updateEtapaForCultivo(etapaId, updateData, {
        forceFinalize: updateData.forceFinalize === true,
        forceEnProceso: updateData.forceEnProceso === true,
      })

      if (res && res.success) {
        showNotification('Etapa actualizada correctamente', 'success')
        const updated = await fetchEtapasPorCultivo(selectedCultivo.id)
        setEtapasCultivo(Array.isArray(updated) ? sortEtapasForDisplay(updated) : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'Error actualizando etapa', 'error')
      }
    } catch (error) {
      console.error('Error actualizando etapa:', error)
      const message = error?.response?.data?.message || error?.message || 'Error actualizando etapa'
      showNotification(message, 'error')
    } finally {
      setIsSavingEtapa(false)
    }
  }

  const handleDeleteEtapa = async (etapa) => {
    const etapaId = Number(
      etapa?.id ??
      etapa?.idetapacultivo ??
      etapa?.idetapa_cultivo ??
      etapa?.idEtapaCultivo
    )
    if (!etapaId || Number.isNaN(etapaId)) {
      showNotification('ID de etapa inválido para anular', 'error')
      return
    }

    const confirmed = await Swal.fire({
      title: 'Etapa 🚫',
      text: `Esta etapa dejará de participar en el seguimiento del cultivo.\n\nSi solo necesita corregir información, puede editar la etapa sin anularla.\n\n¿Desea continuar?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, anular',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#ffffff',
      customClass: {
        cancelButton: 'custom-cancel-btn',
        confirmButton: 'custom-confirm-btn',
      },
    })
    if (!confirmed.isConfirmed) return

    setReasonModal({
      isOpen: true,
      title: 'Anular Etapa',
      question: 'Indica el motivo por el cual se anula la etapa',
      callback: async (motivo) => {
        try {
          const res = await changeEtapaState(etapaId, 'ANULADO', motivo)
          if (res && res.success) {
            showNotification('Etapa anulada correctamente', 'success')
            await refreshCultivoDetalleData()
          } else {
            showNotification(res?.message || 'Error anulando etapa', 'error')
          }
        } catch (error) {
          console.error('Error anulando etapa:', error)
          const message = error?.response?.data?.message || error?.message || 'Error anulando etapa'
          showNotification(message, 'error')
        } finally {
          setReasonModal((r) => ({ ...r, isOpen: false }))
        }
      },
      cancelCallback: () => setReasonModal((r) => ({ ...r, isOpen: false })),
    })
  }

  const handleOpenAgregarCosecha = async () => {
    if (!selectedCultivo) {
      await Swal.fire({
        title: 'AgroGestion',
        text: 'Selecciona un cultivo primero.',
        icon: 'warning',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#dc3545',
      })
      return
    }
    if (isSelectedCultivoCerrado) {
      showNotification('No se pueden agregar cosechas a un cultivo que no está En proceso', 'warning')
      return
    }

    try {
      const etapas = await fetchEtapasPorCultivo(selectedCultivo.id)
      const hasCosechaActiva = Array.isArray(etapas)
        ? etapas.some((etapa) => {
            const nombreEtapa = normalizeStateValue(etapa.nombre || etapa.nombre_etapa)
            const estadoEtapa = normalizeStateValue(etapa.estado || etapa.nombre_estado)
            const isActive = etapa.activo === true || String(etapa.activo).toLowerCase() === 'true' || Number(etapa.activo) === 1
            return nombreEtapa === 'cosecha' && estadoEtapa === 'en-proceso' && isActive
          })
        : false

      if (!hasCosechaActiva) {
        await Swal.fire({
          title: 'AgroGestion',
          text: 'No puedes agregar cosechas a este cultivo porque no tiene una etapa de cosecha activa en proceso.',
          icon: 'warning',
          confirmButtonText: 'Aceptar',
          confirmButtonColor: '#dc3545',
        })
        return
      }

      const unidadesArray = cosechaUnidadOptions.length ? cosechaUnidadOptions : await fetchUnidadesMedida()
      const tiposPrecioArray = cosechaTipoPrecioOptions.length ? cosechaTipoPrecioOptions : await fetchTiposPrecio()
      const unidades = Array.isArray(unidadesArray) ? unidadesArray : unidadesArray?.data || []
      const tiposPrecio = Array.isArray(tiposPrecioArray) ? tiposPrecioArray : tiposPrecioArray?.data || []

      setModalFieldOptions({
        unidad_medida: unidades.map((unidad) => ({ value: unidad.id, label: unidad.nombre })),
        tipo_precio: tiposPrecio.map((tipo) => ({ value: tipo.id, label: tipo.nombre })),
      })
      setEditingCosecha(null)
      setModalInitialData({ cantidad: '', unidad_medida: '', precio: '', tipo_precio: '' })
      setDynamicModalType(MODAL_TYPES.COSECHA)
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error preparando modal de cosecha:', error)
      showNotification('Error al preparar la cosecha', 'error')
    }
  }

  const handleOpenEditCosecha = async (cosecha) => {
    try {
      const unidadesArray = cosechaUnidadOptions.length ? cosechaUnidadOptions : await fetchUnidadesMedida()
      const tiposPrecioArray = cosechaTipoPrecioOptions.length ? cosechaTipoPrecioOptions : await fetchTiposPrecio()
      const unidades = Array.isArray(unidadesArray) ? unidadesArray : unidadesArray?.data || []
      const tiposPrecio = Array.isArray(tiposPrecioArray) ? tiposPrecioArray : tiposPrecioArray?.data || []

      setModalFieldOptions({
        unidad_medida: unidades.map((unidad) => ({ value: unidad.id, label: unidad.nombre })),
        tipo_precio: tiposPrecio.map((tipo) => ({ value: tipo.id, label: tipo.nombre })),
      })
      setEditingCosecha(cosecha)
      setModalInitialData({
        cantidad: cosecha.cantidad ?? cosecha.cantidad_cosechada ?? '',
        unidad_medida: getCosechaSelectId(cosecha, [
          'unidadId',
          'unidadMedidaId',
          'unidadmedidaid',
          'idunidadmedida',
          'unidad_medida',
          'unidad',
        ]),
        precio: formatMoneyDisplay(cosecha.precio ?? cosecha.precio_unitario ?? ''),
        tipo_precio: getCosechaSelectId(cosecha, [
          'tipoPrecioId',
          'tipoprecioid',
          'idtipo_precio',
          'tipo_precio',
          'tipoPrecio',
        ]),
      })
      setDynamicModalType(MODAL_TYPES.COSECHA)
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error cargando datos para editar cosecha:', error)
      showNotification('Error preparando la edición de la cosecha', 'error')
    }
  }

  const handleSubmitAddCosecha = async (formData) => {
    if (!selectedCultivo) {
      showNotification('Selecciona un cultivo primero', 'error')
      return
    }

    try {
      setIsSavingCosecha(true)
      const res = await createCosecha(selectedCultivo.id, {
        cantidad: parseMoneyValue(formData.cantidad),
        idunidadmedida: Number(formData.unidad_medida),
        precio: parseMoneyValue(formData.precio),
        idtipo_precio: Number(formData.tipo_precio),
      })
      if (res && res.success) {
        showNotification('Cosecha agregada correctamente', 'success')
        const updated = await fetchCosechasPorCultivo(selectedCultivo.id)
        setDetalleCosechas(Array.isArray(updated) ? updated : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'No se pudo agregar la cosecha', 'error')
      }
    } catch (error) {
      console.error('Error agregando cosecha:', error)
      const message = error?.response?.data?.message || error?.message || 'Error al agregar cosecha'
      showNotification(message, 'error')
    } finally {
      setIsSavingCosecha(false)
    }
  }

  const handleSubmitEditCosecha = async (formData) => {
    if (!editingCosecha) {
      showNotification('No hay cosecha seleccionada para editar', 'error')
      return
    }

    const cosechaId = Number(editingCosecha.id || editingCosecha.idcosecha || editingCosecha.idCosecha)
    if (!cosechaId || Number.isNaN(cosechaId)) {
      showNotification('ID de cosecha inválido', 'error')
      return
    }

    try {
      setIsSavingCosecha(true)
      const res = await updateCosecha(cosechaId, {
        cantidad: parseMoneyValue(formData.cantidad),
        idunidadmedida: Number(formData.unidad_medida),
        precio: parseMoneyValue(formData.precio),
        idtipo_precio: Number(formData.tipo_precio),
      })
      if (res && res.success) {
        showNotification('Cosecha actualizada correctamente', 'success')
        const updated = await fetchCosechasPorCultivo(selectedCultivo.id)
        setDetalleCosechas(Array.isArray(updated) ? updated : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'No se pudo actualizar la cosecha', 'error')
      }
    } catch (error) {
      console.error('Error actualizando cosecha:', error)
      const message = error?.response?.data?.message || error?.message || 'Error al actualizar cosecha'
      showNotification(message, 'error')
    } finally {
      setIsSavingCosecha(false)
    }
  }

  const handleDeleteCosecha = async (cosecha) => {
    const cosechaId = Number(cosecha.id || cosecha.idcosecha || cosecha.idCosecha)
    if (!cosechaId || Number.isNaN(cosechaId)) {
      showNotification('ID de cosecha inválido', 'error')
      return
    }

    const confirmed = await Swal.fire({
      title: 'Cosecha 🚫',
      text: `Esta cosecha dejará de participar en los análisis de producción e ingresos.\n\nSi el registro contiene errores, puede editarla en lugar de anularla.\n\n¿Desea continuar?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, anular',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#ffffff',
      customClass: {
        cancelButton: 'custom-cancel-btn',
        confirmButton: 'custom-confirm-btn',
      },
    })
    if (!confirmed.isConfirmed) return

    setReasonModal({
      isOpen: true,
      title: 'Anular Cosecha',
      question: 'Indica el motivo por el cual se anula la cosecha',
      callback: async (motivo) => {
        try {
          const res = await changeCosechaState(cosechaId, 'ANULADO', motivo)
          if (res && res.success) {
            await refreshCultivoDetalleData()
            showNotification('Cosecha anulada correctamente', 'success')
          } else {
            showNotification(res?.message || 'No se pudo anular la cosecha', 'error')
          }
        } catch (error) {
          console.error('Error anulando cosecha:', error)
          const message = error?.response?.data?.message || error?.message || 'Error anulando cosecha'
          showNotification(message, 'error')
        } finally {
          setReasonModal((r) => ({ ...r, isOpen: false }))
        }
      },
      cancelCallback: () => setReasonModal((r) => ({ ...r, isOpen: false })),
    })
  }

  const handleOpenAddCosto = async () => {
    if (!selectedCultivo) {
      await Swal.fire({
        title: 'AgroGestion',
        text: 'Selecciona un cultivo primero para registrar el costo.',
        icon: 'warning',
        confirmButtonText: 'Aceptar',
        confirmButtonColor: '#dc3545',
      })
      return
    }
    if (isSelectedCultivoCerrado) {
      showNotification('No se pueden agregar costos a un cultivo que no está En proceso', 'warning')
      return
    }

    try {
      const validation = await validateCultivoForCost(selectedCultivo.id)
      if (!validation?.valid) {
        if (validation?.reason === 'no_active_etapa_en_proceso' || validation?.reason === 'no_etapa_en_proceso') {
          await Swal.fire({
            title: 'AgroGestion',
            text: 'No puede registrar el costo porque el cultivo no tiene una etapa activa en proceso',
            icon: 'warning',
            confirmButtonText: 'Aceptar',
            confirmButtonColor: '#dc3545',
          })
          return
        }

        let errorMsg = 'No es posible agregar el costo'
        if (validation.reason === 'no_etapas') {
          errorMsg += ' debido a que el cultivo actualmente no tiene etapas registradas'
        } else if (validation.reason === 'cultivo_not_in_process') {
          errorMsg += ' debido a que el cultivo no está en proceso'
        }

        await Swal.fire({
          title: 'AgroGestion',
          text: errorMsg,
          icon: 'warning',
          confirmButtonText: 'Aceptar',
          confirmButtonColor: '#dc3545',
        })
        return
      }

      const activeEtapa = await fetchEtapaEnProcesoPorCultivo(selectedCultivo.id)
      const etapaId = activeEtapa?.id || activeEtapa?.idetapacultivo || null
      if (!etapaId) {
        await Swal.fire({
          title: 'AgroGestion',
          text: 'No se encontró la etapa activa en proceso para asociar el costo.',
          icon: 'warning',
          confirmButtonText: 'Aceptar',
          confirmButtonColor: '#dc3545',
        })
        return
      }

      const categoriasArray = costoCategoriaOptions.length ? costoCategoriaOptions : await fetchCategoriasCosto()
      const estadosPagoArray = costoEstadoPagoOptions.length ? costoEstadoPagoOptions : await fetchEstadosPago()
      const categorias = Array.isArray(categoriasArray) ? categoriasArray : categoriasArray?.data || []
      const estadosPago = Array.isArray(estadosPagoArray) ? estadosPagoArray : estadosPagoArray?.data || []

      setModalFieldOptions({
        categoria: categorias.map((cat) => ({ value: cat.id, label: cat.nombre })),
        estado_pago: estadosPago.map((estado) => ({ value: estado.id, label: estado.nombre })),
        subcategoria: [],
      })
      // En el detalle del cultivo el costo se registra como "Pagado" por defecto.
      setModalInitialData({
        descripcion: '',
        valor: '',
        categoria: '',
        subcategoria: '',
        estado_pago: getDefaultEstadoPagoId(estadosPago),
      })
      setEditingCosto(null)
      setActiveCostoEtapaId(etapaId)
      setDynamicModalType(MODAL_TYPES.COSTO)
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error preparando modal de costo:', error)
      showNotification('Error al preparar el costo', 'error')
    }
  }

  const handleOpenEditCosto = async (costo) => {
    try {
      const categoriasArray = costoCategoriaOptions.length ? costoCategoriaOptions : await fetchCategoriasCosto()
      const estadosPagoArray = costoEstadoPagoOptions.length ? costoEstadoPagoOptions : await fetchEstadosPago()
      const categorias = Array.isArray(categoriasArray) ? categoriasArray : categoriasArray?.data || []
      const estadosPago = Array.isArray(estadosPagoArray) ? estadosPagoArray : estadosPagoArray?.data || []

      let subcategoriasArray = []
      const categoriaId = costo.categoriaId || costo.idcategoria || costo.idCategoria || null
      if (categoriaId) {
        const response = await fetchSubcategoriasPorCategoria(categoriaId)
        subcategoriasArray = Array.isArray(response) ? response : response?.data || []
      }

      setModalFieldOptions({
        categoria: categorias.map((cat) => ({ value: cat.id, label: cat.nombre })),
        estado_pago: estadosPago.map((estado) => ({ value: estado.id, label: estado.nombre })),
        subcategoria: subcategoriasArray.map((subcat) => ({ value: subcat.id, label: subcat.nombre })),
      })
      setEditingCosto(costo)
      setDynamicModalType(MODAL_TYPES.COSTO)
      setModalInitialData({
        descripcion: costo.descripcion || '',
        valor: formatMoneyDisplay(costo.valor || ''),
        categoria: categoriaId || '',
        subcategoria: costo.subcategoriaId || costo.idsubcategoria || costo.idSubcategoria || '',
        estado_pago: costo.estadoPagoId || costo.idestado_pago || costo.idEstadoPago || costo.estado_pago || '',
      })
      setShowDynamicModal(true)
    } catch (error) {
      console.error('Error preparando edición de costo:', error)
      showNotification('Error al editar el costo', 'error')
    }
  }

  const handleSubmitAddCosto = async (formData) => {
    if (!selectedCultivo) {
      showNotification('Selecciona un cultivo primero', 'error')
      return
    }
    const selectedCategory = (modalFieldOptions.categoria || []).find(
      (category) => String(category.value) === String(formData.categoria)
    )
    const isMateriaPrima = String(selectedCategory?.label || '').trim().toLowerCase() === 'materia prima'
    if (isMateriaPrima) {
      if (formData.detallesValid !== true) {
        showNotification('Selecciona salidas de Kardex y cantidades válidas', 'error')
        return
      }
      if (!validFincaId || !formData.subcategoria || !formData.estado_pago) {
        showNotification('Completa la subcategoría y el estado de pago del costo', 'error')
        return
      }
      if (selectedCultivo?.idfinca && Number(selectedCultivo.idfinca) !== Number(validFincaId)) {
        showNotification('El cultivo no pertenece a la finca seleccionada', 'error')
        return
      }
      try {
        setIsSavingCosto(true)
        const result = await registerInventoryConsumption({
          fincaId: Number(validFincaId),
          cultivoId: Number(selectedCultivo.id),
          subcategoriaId: Number(formData.subcategoria),
          estadoPagoId: Number(formData.estado_pago),
          detalles: formData.detalles.map((detail) => ({
            idKardex: Number(detail.idKardex),
            cantidad: Number(detail.cantidad),
          })),
          descripcion: formData.descripcion || null,
        })
        if (!result?.costoId) {
          throw new Error('No se recibió la confirmación del costo de Materia Prima.')
        }
        showNotification('Costo de Materia Prima registrado y asociado a las salidas de inventario', 'success')
        const detalle = await fetchCultivoDetalle(selectedCultivo.id)
        const costs = Array.isArray(detalle)
          ? detalle
          : detalle?.costos || detalle?.detalle || detalle?.detalleCostos || []
        setDetalleCostos(Array.isArray(costs) ? costs : [])
        handleCloseModal()
      } catch (error) {
        console.error('Error registrando costo de Materia Prima:', error)
        const message = error?.response?.data?.message || error?.message || 'Error registrando costo de Materia Prima'
        showNotification(message, 'error')
      } finally {
        setIsSavingCosto(false)
      }
      return
    }

    try {
      setIsSavingCosto(true)
      const res = await createCosto({
        descripcion: formData.descripcion || '',
        valor: parseMoneyValue(formData.valor),
        idcultivo: selectedCultivo.id,
        idetapa_cultivo: activeCostoEtapaId,
        idusuario: Number(session?.id || worker?.id || 0),
        idsubcategoria: Number(formData.subcategoria),
        idfinca: Number(validFincaId),
        idestado_pago: Number(formData.estado_pago),
      })
      if (res && res.success) {
        showNotification('Costo registrado correctamente', 'success')
        const detalle = await fetchCultivoDetalle(selectedCultivo.id)
        const costs = Array.isArray(detalle)
          ? detalle
          : detalle?.costos || detalle?.detalle || detalle?.detalleCostos || []
        setDetalleCostos(Array.isArray(costs) ? costs : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'Error registrando costo', 'error')
      }
    } catch (error) {
      console.error('Error registrando costo:', error)
      const message = error?.response?.data?.message || error?.message || 'Error registrando costo'
      showNotification(message, 'error')
    } finally {
      setIsSavingCosto(false)
    }
  }

  const handleSubmitEditCosto = async (formData) => {
    if (!editingCosto) {
      showNotification('No hay costo seleccionado para editar', 'error')
      return
    }

    const costoId = Number(editingCosto.id || editingCosto.idcosto || editingCosto.idCosto)
    if (!costoId || Number.isNaN(costoId)) {
      showNotification('ID de costo inválido', 'error')
      return
    }

    try {
      setIsSavingCosto(true)
      const res = await updateCosto(costoId, {
        descripcion: formData.descripcion || '',
        valor: parseMoneyValue(formData.valor),
        idsubcategoria: Number(formData.subcategoria),
        idestado_pago: Number(formData.estado_pago),
      })
      if (res && res.success) {
        showNotification('Costo actualizado correctamente', 'success')
        const detalle = await fetchCultivoDetalle(selectedCultivo.id)
        const costs = Array.isArray(detalle)
          ? detalle
          : detalle?.costos || detalle?.detalle || detalle?.detalleCostos || []
        setDetalleCostos(Array.isArray(costs) ? costs : [])
        handleCloseModal()
      } else {
        showNotification(res?.message || 'Error actualizando costo', 'error')
      }
    } catch (error) {
      console.error('Error actualizando costo:', error)
      const message = error?.response?.data?.message || error?.message || 'Error actualizando costo'
      showNotification(message, 'error')
    } finally {
      setIsSavingCosto(false)
    }
  }

  const handleDeleteCosto = async (costo) => {
    const costoId = Number(costo.id || costo.idcosto || costo.idCosto)
    if (!costoId || Number.isNaN(costoId)) {
      showNotification('ID de costo inválido', 'error')
      return
    }

    const confirmed = await Swal.fire({
      title: 'Costo 🚫',
      text: `Este costo dejará de participar en los análisis y reportes económicos del sistema.${
        /materia\s*prima/i.test(String(costo?.categoria || ''))
          ? '\n\nLas cantidades usadas volverán a quedar disponibles en las salidas de inventario. Si luego lo reanuda, se volverán a descontar.'
          : ''
      }\n\nSi el registro contiene información incorrecta, puede editarlo en lugar de anularlo.\n\n¿Desea continuar?`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, anular',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#ffffff',
      customClass: {
        cancelButton: 'custom-cancel-btn',
        confirmButton: 'custom-confirm-btn',
      },
    })
    if (!confirmed.isConfirmed) return

    setReasonModal({
      isOpen: true,
      title: 'Anular Costo',
      question: 'Indica el motivo por el cual se anula el costo',
      callback: async (motivo) => {
        try {
          const res = await changeCostoState(costoId, 'ANULADO', motivo)
          if (res && res.success) {
            await refreshCultivoDetalleData()
            showNotification('Costo anulado correctamente', 'success')
          } else {
            showNotification(res?.message || 'No se pudo anular el costo', 'error')
          }
        } catch (error) {
          console.error('Error anulando costo:', error)
          const message = error?.response?.data?.message || error?.message || 'Error anulando costo'
          showNotification(message, 'error')
        } finally {
          setReasonModal((r) => ({ ...r, isOpen: false }))
        }
      },
      cancelCallback: () => setReasonModal((r) => ({ ...r, isOpen: false })),
    })
  }

  // Reanuda un registro anulado (el backend solo lo permite sobre registros propios).
  const handleResumeRecord = async ({ id, tipo, updateState }) => {
    if (id == null) {
      showNotification(`No se puede reanudar ${tipo.toLowerCase()}: ID inválido`, 'error')
      return
    }

    const confirmed = await Swal.fire({
      title: `Reanudar ${tipo}`,
      text: 'El registro volverá a estar activo. ¿Desea continuar?',
      icon: 'question',
      showCancelButton: true,
      confirmButtonText: 'Sí, reanudar',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#27ae60',
      cancelButtonColor: '#ffffff',
      customClass: {
        cancelButton: 'custom-cancel-btn',
        confirmButton: 'custom-confirm-btn',
      },
    })
    if (!confirmed.isConfirmed) return

    setReasonModal({
      isOpen: true,
      title: `Reanudar ${tipo}`,
      question: `Indica el motivo por el cual se reanuda ${tipo.toLowerCase()}`,
      callback: async (motivo) => {
        try {
          const res = await updateState(id, 'ACTIVO', motivo)
          if (res && res.success === false) {
            showNotification(res.message || `No se pudo reanudar ${tipo.toLowerCase()}`, 'error')
          } else {
            showNotification(`${tipo} ${tipo === 'Costo' ? 'reanudado' : 'reanudada'} correctamente`, 'success')
            await refreshCultivoDetalleData()
          }
        } catch (error) {
          console.error(`Error al reanudar ${tipo.toLowerCase()}:`, error)
          const message = error?.response?.data?.message || error?.message || `Error al reanudar ${tipo.toLowerCase()}`
          showNotification(message, 'error')
        } finally {
          setReasonModal((r) => ({ ...r, isOpen: false }))
        }
      },
      cancelCallback: () => setReasonModal((r) => ({ ...r, isOpen: false })),
    })
  }

  const handleSubmitModal = async (formData) => {
    switch (dynamicModalType) {
      case MODAL_TYPES.ETAPA:
        if (editingEtapa) {
          await handleSubmitEditEtapa(formData)
        } else {
          await handleSubmitAddEtapa(formData)
        }
        break
      case MODAL_TYPES.COSECHA:
        if (editingCosecha) {
          await handleSubmitEditCosecha(formData)
        } else {
          await handleSubmitAddCosecha(formData)
        }
        break
      case MODAL_TYPES.COSTO:
        if (editingCosto) {
          await handleSubmitEditCosto(formData)
        } else {
          await handleSubmitAddCosto(formData)
        }
        break
      default:
        break
    }
  }

  const isEditingModal = Boolean(editingEtapa || editingCosecha || editingCosto)

  /* ===================== Datos derivados ===================== */

  const myUserId = Number(session?.id || worker?.id || 0)
  // Sección del detalle a la que se desplaza la vista al abrir un cultivo desde los accesos rápidos.
  const [pendingScroll, setPendingScroll] = useState(null)

  const fincaActual = useMemo(
    () => fincasAsignadas.find((f) => Number(f.id) === Number(validFincaId)) || null,
    [fincasAsignadas, validFincaId],
  )

  const cultivosEnProceso = useMemo(
    () => (cultivosFinca || []).filter((c) => normalizeStateValue(c.estado) === 'en-proceso'),
    [cultivosFinca],
  )

  const stats = useMemo(() => ({
    total: (cultivosFinca || []).length,
    enProceso: cultivosEnProceso.length,
    listos: cultivosEnProceso.filter((c) => c.etapaActual).length,
    sinEtapa: cultivosEnProceso.filter((c) => !c.etapaActual).length,
  }), [cultivosFinca, cultivosEnProceso])

  const cultivoEstadoFiltro = useMemo(() => uniqueOptions(cultivosFinca || [], 'estado'), [cultivosFinca])

  const filteredCultivos = useMemo(() => {
    const term = searchCultivoTerm.trim().toLowerCase()
    return (cultivosFinca || []).filter((cultivo) => {
      const matchesSearch = !term
        || (cultivo.nombre || '').toLowerCase().includes(term)
        || (cultivo.tipo || '').toLowerCase().includes(term)
      const matchesEstado = filterEstadoCultivo === 'todos' || cultivo.estado === filterEstadoCultivo
      return matchesSearch && matchesEstado
    })
  }, [cultivosFinca, searchCultivoTerm, filterEstadoCultivo])

  const etapaActualDetalle = useMemo(
    () => (etapasCultivo || []).find((e) => isActiveRecord(e) && normalizeStateValue(e.estado) === 'en-proceso') || null,
    [etapasCultivo],
  )

  const filteredEtapas = useMemo(() => {
    const term = searchEtapaTerm.trim().toLowerCase()
    return (etapasCultivo || []).filter((etapa) => {
      const estado = normalizeStateValue(etapa.estado || etapa.nombre_estado)
      if (term && !(etapa.nombre || '').toLowerCase().includes(term)) return false
      if (filterEtapaEstado !== 'todos' && estado !== filterEtapaEstado) return false
      if (etapasEstado !== 'TODOS' && getRegistroEstado(etapa) !== etapasEstado) return false
      return true
    })
  }, [etapasCultivo, searchEtapaTerm, filterEtapaEstado, etapasEstado])

  const filteredCosechas = useMemo(() => {
    const desde = cosechaFilterFechaDesde ? toLocalDate(cosechaFilterFechaDesde) : null
    const hasta = cosechaFilterFechaHasta ? toLocalDate(cosechaFilterFechaHasta) : null
    return (detalleCosechas || []).filter((cosecha) => {
      if (detalleCosechasEstado !== 'TODOS' && getRegistroEstado(cosecha) !== detalleCosechasEstado) return false
      const fecha = toLocalDate(cosecha.fecha || cosecha.fechaCosecha || cosecha.fecha_cosecha)
      if (fecha && desde && fecha < desde) return false
      if (fecha && hasta && fecha > hasta) return false
      return true
    })
  }, [detalleCosechas, detalleCosechasEstado, cosechaFilterFechaDesde, cosechaFilterFechaHasta])

  const costosSource = useMemo(() => detalleCostos || [], [detalleCostos])
  // Las opciones de los filtros salen de los costos reales del cultivo (no de una lista fija).
  const costoCategoriaFiltro = useMemo(() => uniqueOptions(costosSource, 'categoria'), [costosSource])
  const costoEtapaFiltro = useMemo(() => uniqueOptions(costosSource, 'etapa'), [costosSource])
  const costoEstadoPagoFiltro = useMemo(() => uniqueOptions(costosSource, 'estado_pago'), [costosSource])

  const filteredCostos = useMemo(() => {
    const desde = filterDesde ? toLocalDate(filterDesde) : null
    const hasta = filterHasta ? toLocalDate(filterHasta) : null
    return costosSource.filter((costo) => {
      if (detalleCostosEstado !== 'TODOS' && getRegistroEstado(costo) !== detalleCostosEstado) return false
      if (filterCat !== 'todos' && costo.categoria !== filterCat) return false
      if (filterEtapa !== 'todos' && costo.etapa !== filterEtapa) return false
      if (filterEstadoPago !== 'todos' && costo.estado_pago !== filterEstadoPago) return false
      if (desde || hasta) {
        const fecha = toLocalDate(costo.fecha)
        if (!fecha) return false
        if (desde && fecha < desde) return false
        if (hasta && fecha > hasta) return false
      }
      return true
    })
  }, [costosSource, detalleCostosEstado, filterCat, filterEtapa, filterEstadoPago, filterDesde, filterHasta])

  const costosTotales = useMemo(() => ({
    // Los costos anulados nunca suman en el total.
    total: filteredCostos.filter(isActiveRecord).reduce((acc, c) => acc + parseMoneyValue(c.valor), 0),
    count: filteredCostos.length,
  }), [filteredCostos])

  // Desplaza la vista a la sección pedida cuando el detalle terminó de cargar.
  useEffect(() => {
    if (!pendingScroll || activeSection !== 'detalle-cultivo') return undefined
    if (isLoadingEtapas || isLoadingCosechas || isLoadingCostos) return undefined
    const frame = requestAnimationFrame(() => {
      document.getElementById(pendingScroll)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
      setPendingScroll(null)
    })
    return () => cancelAnimationFrame(frame)
  }, [pendingScroll, activeSection, isLoadingEtapas, isLoadingCosechas, isLoadingCostos])

  /* ===================== Navegación ===================== */

  const resetDetailFilters = () => {
    setFilterCat('todos')
    setFilterEtapa('todos')
    setFilterEstadoPago('todos')
    setFilterDesde('')
    setFilterHasta('')
    setSearchEtapaTerm('')
    setFilterEtapaEstado('todos')
    setCosechaFilterFechaDesde('')
    setCosechaFilterFechaHasta('')
    setEtapasEstado('ACTIVO')
    setDetalleCosechasEstado('ACTIVO')
    setDetalleCostosEstado('ACTIVO')
  }

  const switchSection = useCallback((sectionId) => {
    if (sectionId !== 'detalle-cultivo') {
      setSelectedCultivo(null)
      localStorage.removeItem(WORKER_SELECTED_CULTIVO_KEY)
    }
    setActiveSection(sectionId)
    if (SECTION_TITLES[sectionId]) {
      setPageTitle(SECTION_TITLES[sectionId] === 'Inicio' ? 'Inicio - Mi panel' : SECTION_TITLES[sectionId])
    }
  }, [])

  // Abre el detalle de un cultivo; `tab` permite ir directo a costos o cosechas.
  const openCultivoDetail = (cultivo, tab = 'etapas') => {
    setSelectedCultivo(cultivo)
    localStorage.setItem(WORKER_SELECTED_CULTIVO_KEY, String(cultivo.id))
    resetDetailFilters()
    setPendingScroll(DETAIL_SECTION_IDS[tab] || null)
    setActiveSection('detalle-cultivo')
    setPageTitle(`Detalle del Cultivo: ${capitalizeWords(cultivo.nombre)}`)
    setElementosOpen(false)
  }

  const backToCultivos = () => {
    setSelectedCultivo(null)
    localStorage.removeItem(WORKER_SELECTED_CULTIVO_KEY)
    setElementosOpen(false)
    switchSection('cultivos')
    setPageTitle('Mis Cultivos')
  }

  const onLogout = async () => {
    const result = await Swal.fire({
      title: 'AgroGestion',
      text: '¿Estás seguro de que deseas cerrar sesión?',
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, cerrar sesión',
      cancelButtonText: 'Cancelar',
      confirmButtonColor: '#dc3545',
      cancelButtonColor: '#ffffff',
      customClass: {
        cancelButton: 'custom-cancel-btn',
        confirmButton: 'custom-confirm-btn',
      },
    })
    if (!result.isConfirmed) return

    await logoutUser()
    clearTokens()
    navigate('/', { replace: true })
  }

  const openInventario = (costo) => {
    setElementosRows(formatMateriaPrimaDetalles(costo.materiaPrimaDetalles))
    setElementosTotal(totalMateriaPrimaDetalles(costo.materiaPrimaDetalles))
    setElementosOpen(true)
  }

  const navItems = [
    {
      title: 'Principal',
      links: [{ section: 'inicio', label: 'Inicio', icon: '🏡' }],
    },
    {
      title: 'Gestión',
      links: [{ section: 'cultivos', label: 'Mis cultivos', icon: '🌱' }],
    },
  ]

  useEffect(() => {
    localStorage.setItem('workerActiveSection', activeSection)
  }, [activeSection])

  const workerFullName = [worker?.nombre, worker?.apellidos].filter(Boolean).join(' ') || worker?.email || 'Cuenta'
  const workerFirstName = worker?.nombre || workerFullName

  if (!worker) {
    return null
  }

  /* ===================== Piezas de interfaz ===================== */

  const estadoBadge = (estado) => {
    const key = normalizeStateValue(estado) || 'sin-estado'
    return <span className={`wp-badge wp-badge--${key}`}>{estado ? capitalizeWords(String(estado).replace(/-/g, ' ')) : 'Sin estado'}</span>
  }

  // Mismos botones que el admin, pero solo sobre los registros que creó el propio trabajador.
  const recordActions = (record, { onEdit, onAnular, onReanudar }) => {
    if (!isOwnRecord(record, myUserId)) {
      return (
        <div className="action-buttons">
          <span
            className="worker-readonly-lock"
            title={`Registrado por ${authorLabel(record, myUserId)}. Solo puedes modificar los registros que tú creaste.`}
          >
            🔒
          </span>
        </div>
      )
    }
    if (!isActiveRecord(record)) {
      return (
        <div className="action-buttons">
          <button
            type="button"
            className="btn-reactivate"
            onClick={(e) => {
              e.stopPropagation()
              onReanudar()
            }}
          >
            Reanudar
          </button>
        </div>
      )
    }
    return (
      <div className="action-buttons">
        <button
          type="button"
          className="btn-icon btn-edit"
          title="Editar"
          onClick={(e) => {
            e.stopPropagation()
            onEdit()
          }}
        >
          {'✏️'}
        </button>
        <button
          type="button"
          className="btn-icon btn-delete"
          title="Anular"
          onClick={(e) => {
            e.stopPropagation()
            onAnular()
          }}
        >
          {'🚫'}
        </button>
      </div>
    )
  }

  const emptyRow = (colSpan, text) => (
    <tr className="data-item">
      <td colSpan={colSpan} style={{ textAlign: 'center', padding: '20px' }}>{text}</td>
    </tr>
  )

  const renderCultivoCard = (cultivo, { compact = false } = {}) => {
    const enProceso = normalizeStateValue(cultivo.estado) === 'en-proceso'
    const dias = daysSince(cultivo.fechaInicio)
    const puedeCosechar = normalizeKey(cultivo.etapaActual) === 'cosecha'
    return (
      <article key={cultivo.id} className={`wp-crop${enProceso ? '' : ' wp-crop--closed'}`}>
        <button type="button" className="wp-crop__main" onClick={() => openCultivoDetail(cultivo)}>
          <div className="wp-crop__top">
            <h4>{capitalizeWords(cultivo.nombre || '--')}</h4>
            {estadoBadge(cultivo.estado)}
          </div>
          <p className="wp-crop__meta">
            {[cultivo.tipo, cultivo.fechaInicio ? `Desde ${formatDateShort(cultivo.fechaInicio)}` : null, dias != null ? `${dias} días` : null]
              .filter(Boolean).join(' · ')}
          </p>
          {enProceso ? (
            cultivo.etapaActual ? (
              <p className="wp-crop__stage">🌿 Etapa actual: <strong>{cultivo.etapaActual}</strong></p>
            ) : (
              <p className="wp-crop__stage wp-crop__stage--warn">⚠️ Sin etapa en proceso: agrega una etapa para poder registrar costos.</p>
            )
          ) : (
            <p className="wp-crop__stage wp-muted">🔒 Cerrado: solo consulta</p>
          )}
        </button>
        {enProceso && !compact ? (
          <div className="wp-crop__actions">
            <button type="button" className="wp-chip-btn" onClick={() => openCultivoDetail(cultivo, 'costos')} disabled={!cultivo.etapaActual}>
              💸 Costo
            </button>
            <button
              type="button"
              className="wp-chip-btn"
              onClick={() => openCultivoDetail(cultivo, 'cosechas')}
              disabled={!puedeCosechar}
              title={puedeCosechar ? 'Registrar una cosecha' : 'Solo disponible cuando la etapa actual es Cosecha'}
            >
              🧺 Cosecha
            </button>
            <button type="button" className="wp-chip-btn" onClick={() => openCultivoDetail(cultivo, 'etapas')}>
              🌿 Etapas
            </button>
          </div>
        ) : null}
      </article>
    )
  }

  const registroFilter = (value, onChange) => (
    <StateFilterMenu
      states={['ACTIVO', 'ANULADO']}
      activeState={value}
      onStateChange={onChange}
      labels={{ ACTIVO: 'ACTIVOS', ANULADO: 'ANULADOS' }}
    />
  )

  const scrollToSection = (id) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  return (
    <div className="container">
      <Sidebar
        roleSubtitle="Rol: Trabajador"
        fincaOptions={fincasAsignadas}
        fincaValue={validFincaId ? String(validFincaId) : ''}
        onFincaChange={(id) => setFincaId(id)}
        navItems={navItems}
        activeNavSection={activeSection === 'detalle-cultivo' ? 'cultivos' : activeSection}
        onNavClick={(sectionId) => switchSection(sectionId)}
        accountName={workerFullName}
        accountEmail={worker.email}
        onLogout={onLogout}
      />

      <main className="main-content">
        <Header
          title={pageTitle}
          showNavCultivo={activeSection === 'detalle-cultivo' && Boolean(selectedCultivo)}
          onScrollToSection={scrollToSection}
        />

        <div className="content-container">
          {/* ===================== INICIO ===================== */}
          <section id="inicio-section" className={`content-section wp ${activeSection === 'inicio' ? 'active' : ''}`}>
            <div className="wp-hero">
              <div>
                <p className="wp-eyebrow">{new Date().toLocaleDateString('es-CO', { weekday: 'long', day: 'numeric', month: 'long' })}</p>
                <h2>¡Hola, {workerFirstName}! 👋</h2>
                <p>{fincaActual ? `Estás trabajando en la finca ${fincaActual.nombre}.` : 'Aún no tienes fincas asignadas.'}</p>
              </div>
              {fincasAsignadas.length > 1 ? (
                <p className="wp-hero__hint">Puedes cambiar de finca en el menú lateral.</p>
              ) : null}
            </div>

            <div className="wp-stats">
              <div className="wp-stat">
                <span className="wp-stat__icon" aria-hidden="true">🌱</span>
                <div><strong>{stats.total}</strong><span>Cultivos asignados</span></div>
              </div>
              <div className="wp-stat">
                <span className="wp-stat__icon" aria-hidden="true">🔄</span>
                <div><strong>{stats.enProceso}</strong><span>En proceso</span></div>
              </div>
              <div className="wp-stat">
                <span className="wp-stat__icon" aria-hidden="true">✅</span>
                <div><strong>{stats.listos}</strong><span>Listos para registrar</span></div>
              </div>
              <div className={`wp-stat${stats.sinEtapa ? ' wp-stat--warn' : ''}`}>
                <span className="wp-stat__icon" aria-hidden="true">⚠️</span>
                <div><strong>{stats.sinEtapa}</strong><span>Sin etapa en proceso</span></div>
              </div>
            </div>

            <div className="wp-card">
              <header className="wp-card__head">
                <div>
                  <h3>Tus cultivos en proceso</h3>
                  <p>Toca un cultivo para ver su detalle, o usa los accesos rápidos para registrar.</p>
                </div>
                <button type="button" className="wp-link" onClick={() => switchSection('cultivos')}>Ver todos →</button>
              </header>
              {isLoadingCultivosFinca || isLoadingFincas ? (
                <div className="wp-empty">Cargando tus cultivos…</div>
              ) : cultivosEnProceso.length === 0 ? (
                <div className="wp-empty">
                  {stats.total === 0
                    ? 'Todavía no tienes cultivos asignados en esta finca. Pide al administrador que te asigne uno.'
                    : 'No tienes cultivos en proceso en esta finca.'}
                </div>
              ) : (
                <div className="wp-crop-grid">{cultivosEnProceso.map((c) => renderCultivoCard(c))}</div>
              )}
            </div>

            <div className="wp-card wp-help">
              <h3>¿Cómo registro mi trabajo?</h3>
              <ol>
                <li><strong>Etapa:</strong> el cultivo debe tener una etapa <em>En proceso</em> (por ejemplo Siembra o Cosecha).</li>
                <li><strong>Costos:</strong> registra jornales, insumos o servicios en la pestaña <em>Costos</em> del cultivo.</li>
                <li><strong>Cosechas:</strong> solo se habilitan cuando la etapa actual es <em>Cosecha</em>.</li>
                <li><strong>Correcciones:</strong> puedes editar o anular solo lo que tú registraste. Si un registro de otra persona tiene un error, avísale al administrador.</li>
              </ol>
            </div>
          </section>

          {/* ===================== MIS CULTIVOS (mismo diseño que el admin) ===================== */}
          <section id="cultivos-section" className={`content-section ${activeSection === 'cultivos' ? 'active' : ''}`}>
            <div className="section-header">
              <div className="search-wrapper" style={{ display: 'flex', gap: '10px', alignItems: 'center' }}>
                <input
                  type="text"
                  className="search-input"
                  placeholder="Buscar cultivo por nombre..."
                  value={searchCultivoTerm}
                  onChange={(e) => setSearchCultivoTerm(e.target.value)}
                />
                <button type="button" className="btn-search" onClick={() => setSearchCultivoTerm('')}>
                  Limpiar
                </button>
              </div>
              <div className="filter-wrapper">
                <label className="filter-label">Filtrar por estado:</label>
                <select
                  className="filter-select"
                  value={filterEstadoCultivo}
                  onChange={(e) => setFilterEstadoCultivo(e.target.value)}
                >
                  <option value="todos">Todos</option>
                  {cultivoEstadoFiltro.map((estado) => (
                    <option key={estado} value={estado}>
                      {estadoText(estado)}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="table-container">
              <table className="data-table">
                <thead>
                  <tr className="table-title-row">
                    <th colSpan={6}>Cultivos Asignados</th>
                  </tr>
                  <tr>
                    <th>Nombre</th>
                    <th>Tipo</th>
                    <th>Fecha Inicio</th>
                    <th>Fecha Final</th>
                    <th>Etapa Actual</th>
                    <th>Estado</th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingCultivosFinca ? (
                    emptyRow(6, 'Cargando cultivos...')
                  ) : filteredCultivos.length === 0 ? (
                    emptyRow(6, 'No se encontraron registros asociados.')
                  ) : (
                    filteredCultivos.map((c) => {
                      const estadoLower = (c.estado || '').toLowerCase()
                      return (
                        <tr
                          key={c.id}
                          className="data-item"
                          style={{ cursor: 'pointer' }}
                          title="Haz clic para ver el detalle del cultivo"
                          onClick={() => openCultivoDetail(c)}
                        >
                          <td data-field="nombre">{capitalizeWords(c.nombre || '--')}</td>
                          <td data-field="tipo">{c.tipo || '--'}</td>
                          <td data-field="fecha-siembra">{formatDateValue(c.fechaInicio)}</td>
                          <td data-field="fecha-cosecha">{formatDateValue(c.fechaCosecha)}</td>
                          <td data-field="etapa-actual">{c.etapaActual || '--'}</td>
                          <td data-field="estado">
                            <span
                              className={`status-badge status-${estadoLower.replace(/\s+/g, '-') || 'desconocido'}`}
                              style={estadoLower === 'perdido' ? { backgroundColor: '#c0392b', color: '#fff' } : undefined}
                            >
                              {c.estado || '--'}
                            </span>
                          </td>
                        </tr>
                      )
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>

          {/* ===================== DETALLE DEL CULTIVO (mismo diseño que el admin) ===================== */}
          <section id="detalle-cultivo-section" className={`content-section ${activeSection === 'detalle-cultivo' ? 'active' : ''}`}>
            <div className="section-header">
              <button type="button" className="btn-back" onClick={backToCultivos}>
                ← Volver a Cultivos
              </button>
            </div>

            {selectedCultivo ? (
              <>
                <div className="cultivo-estado-container">
                  <label className="estado-label">Estado actual:</label>
                  <span className={`detalle-cultivo-badge-estado detalle-cultivo-badge-estado-${estadoClassName(selectedCultivo.estado)}`}>
                    {estadoText(selectedCultivo.estado)}
                  </span>
                </div>
                {isSelectedCultivoCerrado ? (
                  <div className="detalle-cultivo-readonly-note">
                    <div className="readonly-note-icon">🔒</div>
                    <div className="readonly-note-content">
                      <strong>Este cultivo no está En proceso ({selectedCultivoEstadoNombre || 'sin estado'}).</strong>
                      <p>No se pueden agregar etapas, costos ni cosechas. Todas sus etapas quedaron finalizadas.</p>
                    </div>
                  </div>
                ) : !etapaActualDetalle && !isLoadingEtapas ? (
                  <div className="detalle-cultivo-readonly-note">
                    <div className="readonly-note-icon">⚠️</div>
                    <div className="readonly-note-content">
                      <strong>El cultivo no tiene una etapa en proceso.</strong>
                      <p>Agrega una etapa para poder registrar costos y cosechas.</p>
                    </div>
                  </div>
                ) : null}
                <div className="detalle-cultivo-readonly-note">
                  <div className="readonly-note-icon">👤</div>
                  <div className="readonly-note-content">
                    <strong>Solo puedes editar, anular o reanudar los registros que tú creaste.</strong>
                    <p>Los registros de otras personas aparecen con 🔒. Si alguno tiene un error, avísale al administrador.</p>
                  </div>
                </div>

                <div className="info-section" id="etapas-section">
                  <div className="section-info-header">
                    <h3>Etapas</h3>
                    {!isSelectedCultivoCerrado && (
                      <button type="button" className="btn-add btn-primary" onClick={openAddEtapaModal}>
                        + Agregar Nueva Etapa
                      </button>
                    )}
                  </div>
                  <div className="search-filter-wrapper">
                    <div className="search-wrapper">
                      <input
                        type="text"
                        className="search-input"
                        placeholder="Buscar por nombre..."
                        value={searchEtapaTerm}
                        onChange={(e) => setSearchEtapaTerm(e.target.value)}
                      />
                      <button type="button" className="btn-search" onClick={() => setSearchEtapaTerm('')}>
                        Limpiar
                      </button>
                    </div>
                    <div className="filter-wrapper">
                      <label className="filter-label">Filtrar por estado:</label>
                      <select
                        className="filter-select"
                        value={filterEtapaEstado}
                        onChange={(e) => setFilterEtapaEstado(e.target.value)}
                      >
                        <option value="todos">Todos</option>
                        <option value="en-proceso">En Proceso</option>
                        <option value="finalizado">Finalizado</option>
                      </select>
                    </div>
                  </div>
                  {registroFilter(etapasEstado, setEtapasEstado)}
                  <div className="table-container">
                    <table className="data-table">
                      <thead>
                        <tr className="table-title-row">
                          <th colSpan={6}>Etapas Registradas</th>
                        </tr>
                        <tr>
                          <th>Nombre</th>
                          <th>Descripción</th>
                          <th>Fecha Inicio</th>
                          <th>Fecha Final</th>
                          <th>Estado</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoadingEtapas ? (
                          emptyRow(6, 'Cargando etapas...')
                        ) : filteredEtapas.length === 0 ? (
                          emptyRow(6, 'No se encontraron registros asociados.')
                        ) : (
                          filteredEtapas.map((etapa, i) => {
                            const isActiveStage = String(etapa.estado || '').toLowerCase() === 'en proceso'
                            return (
                              <tr
                                key={etapa.id ?? i}
                                className="data-item"
                                style={isActiveStage ? { backgroundColor: '#e7f6ff' } : undefined}
                              >
                                <td data-field="nombre">
                                  <span className="detalle-cultivo-badge-etapa">{etapa.nombre}</span>
                                </td>
                                <td data-field="descripcion">{etapa.descripcion || '--'}</td>
                                <td data-field="fecha-inicio">{formatDateValue(etapa.fechaInicio || etapa.fecha_inicio)}</td>
                                <td data-field="fecha-final">{formatDateValue(etapa.fechaFinal || etapa.fecha_final)}</td>
                                <td data-field="estado">
                                  <span className={`detalle-cultivo-badge-estado detalle-cultivo-badge-estado-${estadoClassName(etapa.estado)}`}>
                                    {estadoText(etapa.estado)}
                                  </span>
                                </td>
                                <td data-field="acciones">
                                  {recordActions(etapa, {
                                    onEdit: () => handleOpenEditEtapa(etapa),
                                    onAnular: () => handleDeleteEtapa(etapa),
                                    onReanudar: () => handleResumeRecord({
                                      id: etapa.id ?? etapa.idetapacultivo ?? etapa.idetapa_cultivo ?? etapa.idEtapaCultivo,
                                      tipo: 'Etapa',
                                      updateState: changeEtapaState,
                                    }),
                                  })}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="info-section" id="cosechas-section">
                  <div className="section-info-header">
                    <h3>Cosechas</h3>
                    {!isSelectedCultivoCerrado && (
                      <button type="button" className="btn-add btn-primary" onClick={handleOpenAgregarCosecha}>
                        + Agregar Nueva Cosecha
                      </button>
                    )}
                  </div>
                  <div className="search-filter-wrapper">
                    <div className="filter-wrapper">
                      <label className="filter-label">Desde:</label>
                      <input
                        type="date"
                        className="filter-date"
                        value={cosechaFilterFechaDesde}
                        onChange={(e) => setCosechaFilterFechaDesde(e.target.value)}
                      />
                    </div>
                    <div className="filter-wrapper">
                      <label className="filter-label">Hasta:</label>
                      <input
                        type="date"
                        className="filter-date"
                        value={cosechaFilterFechaHasta}
                        onChange={(e) => setCosechaFilterFechaHasta(e.target.value)}
                      />
                    </div>
                  </div>
                  {registroFilter(detalleCosechasEstado, setDetalleCosechasEstado)}
                  <div className="table-container">
                    <table className="data-table">
                      <thead>
                        <tr className="table-title-row">
                          <th colSpan={6}>Cosechas Realizadas</th>
                        </tr>
                        <tr>
                          <th>Fecha</th>
                          <th>Cantidad</th>
                          <th>Unidad Medida</th>
                          <th>Precio</th>
                          <th>Tipo Precio</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoadingCosechas ? (
                          emptyRow(6, 'Cargando cosechas...')
                        ) : filteredCosechas.length === 0 ? (
                          emptyRow(6, 'No se encontraron registros asociados.')
                        ) : (
                          filteredCosechas.map((cosecha, i) => (
                            <tr key={cosecha.id ?? i} className="data-item">
                              <td data-field="fecha">{formatDateValue(cosecha.fechaCosecha || cosecha.fecha_cosecha || cosecha.fecha)}</td>
                              <td data-field="cantidad">{formatCantidadValue(cosecha.cantidad ?? cosecha.cantidad_cosechada)}</td>
                              <td data-field="unidad">{cosecha.unidad || cosecha.unidad_medida || cosecha.unidadMedida || '--'}</td>
                              <td data-field="precio">{formatMoneyDisplay(cosecha.precio ?? cosecha.precio_unitario)}</td>
                              <td data-field="tipo-precio">{cosecha.tipoPrecio || cosecha.tipoprecio || cosecha.tipo_precio || '--'}</td>
                              <td data-field="acciones">
                                {recordActions(cosecha, {
                                  onEdit: () => handleOpenEditCosecha(cosecha),
                                  onAnular: () => handleDeleteCosecha(cosecha),
                                  onReanudar: () => handleResumeRecord({
                                    id: cosecha.id ?? cosecha.idcosecha,
                                    tipo: 'Cosecha',
                                    updateState: changeCosechaState,
                                  }),
                                })}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <div className="info-section" id="costos-cultivo-section">
                  <div className="section-info-header">
                    <h3>Costos del Cultivo</h3>
                    {!isSelectedCultivoCerrado && (
                      <button type="button" className="btn-add btn-primary" onClick={handleOpenAddCosto}>
                        + Agregar Nuevo Costo
                      </button>
                    )}
                  </div>
                  <div className="search-filter-wrapper">
                    <div className="filter-wrapper">
                      <label className="filter-label">Filtrar por etapa:</label>
                      <select className="filter-select" value={filterEtapa} onChange={(e) => setFilterEtapa(e.target.value)}>
                        <option value="todos">Todos</option>
                        {costoEtapaFiltro.map((value) => (
                          <option key={value} value={value}>{value}</option>
                        ))}
                      </select>
                    </div>
                    <div className="filter-wrapper">
                      <label className="filter-label">Filtrar por categoría:</label>
                      <select className="filter-select" value={filterCat} onChange={(e) => setFilterCat(e.target.value)}>
                        <option value="todos">Todos</option>
                        {costoCategoriaFiltro.map((value) => (
                          <option key={value} value={value}>{value}</option>
                        ))}
                      </select>
                    </div>
                    <div className="filter-wrapper">
                      <label className="filter-label">Estado de pago:</label>
                      <select className="filter-select" value={filterEstadoPago} onChange={(e) => setFilterEstadoPago(e.target.value)}>
                        <option value="todos">Todos</option>
                        {costoEstadoPagoFiltro.map((value) => (
                          <option key={value} value={value}>{value}</option>
                        ))}
                      </select>
                    </div>
                    <div className="filter-wrapper" style={{ width: '100%' }}>
                      <label className="filter-label">Rango de fechas:</label>
                      <div className="date-range">
                        <input type="date" className="filter-date" value={filterDesde} onChange={(e) => setFilterDesde(e.target.value)} />
                        <span className="date-separator">-</span>
                        <input type="date" className="filter-date" value={filterHasta} onChange={(e) => setFilterHasta(e.target.value)} />
                      </div>
                    </div>
                  </div>

                  <div className="totales-bar">
                    {detalleCostosEstado === 'ANULADO' ? (
                      <span className="total-item">Los costos anulados no se suman en ningún total.</span>
                    ) : (
                      <span className="total-item">
                        Total: <strong>{Agro.formatCOP(costosTotales.total)}</strong>
                      </span>
                    )}
                    <span className="total-item">
                      {detalleCostosEstado === 'ANULADO' ? 'Anulados' : 'Registros'}: <strong>{costosTotales.count}</strong>
                    </span>
                  </div>

                  {registroFilter(detalleCostosEstado, setDetalleCostosEstado)}
                  <div className="table-container">
                    <table className="data-table costos-table">
                      <thead>
                        <tr className="table-title-row">
                          <th colSpan={9}>Costos Registrados del Cultivo</th>
                        </tr>
                        <tr>
                          <th>Fecha</th>
                          <th>Usuario</th>
                          <th>Categoría</th>
                          <th>Subcategoría</th>
                          <th>Etapa</th>
                          <th>Info Adicional</th>
                          <th>Valor</th>
                          <th>Estado</th>
                          <th>Acciones</th>
                        </tr>
                      </thead>
                      <tbody>
                        {isLoadingCostos ? (
                          emptyRow(9, 'Cargando costos del cultivo...')
                        ) : costosSource.length === 0 ? (
                          emptyRow(9, 'No se encontraron registros asociados.')
                        ) : filteredCostos.length === 0 ? (
                          emptyRow(9, 'No se encontraron costos con los filtros aplicados.')
                        ) : (
                          filteredCostos.map((costo, i) => {
                            const isMp = normalizeKey(costo.categoria) === 'materia-prima'
                            const pagoEstado = costo.estado_pago || costo.estado || 'Pendiente'
                            const valorNum = typeof costo.valor === 'number' ? costo.valor : parseMoneyValue(costo.valor)
                            const valorTexto = costo.valor == null || costo.valor === ''
                              ? '--'
                              : (isMp ? formatMateriaPrimaCOP(Number.isFinite(Number(costo.valor)) ? Number(costo.valor) : valorNum) : Agro.formatCOP(valorNum))
                            const catSuffix = categoriaClassSuffix(costo.categoria)
                            return (
                              <tr
                                key={costo.id ?? i}
                                className={`data-item ${isMp ? 'clickeable-materia-prima' : ''}`}
                                style={{ cursor: isMp ? 'pointer' : undefined }}
                                title={isMp ? 'Haz clic para ver el detalle de productos y subtotales.' : undefined}
                                onClick={(e) => {
                                  if (!isMp || e.target.closest('.action-buttons')) return
                                  openInventario(costo)
                                }}
                              >
                                <td data-field="fecha">{formatDateValue(costo.fecha)}</td>
                                <td data-field="usuario">{costo.usuario || '--'}</td>
                                <td data-field="categoria">
                                  <span className={`detalle-cultivo-badge-categoria cat-${catSuffix}`}>
                                    {costo.categoria || 'Sin categoría'}
                                  </span>
                                </td>
                                <td data-field="subcategoria">
                                  <span className={`detalle-cultivo-badge-subcategoria sub-cat-${catSuffix}`}>
                                    {costo.subcategoria || '--'}
                                  </span>
                                </td>
                                <td data-field="etapa">
                                  <span className="detalle-cultivo-badge-etapa">{costo.etapa || '--'}</span>
                                </td>
                                <td data-field="descripcion">
                                  {costo.descripcion || '--'}
                                  {isMp ? <small className="mp-cost-details-hint">Ver detalle del consumo</small> : null}
                                </td>
                                <td data-field="valor">{valorTexto}</td>
                                <td data-field="estado">
                                  <span className={`detalle-cultivo-badge-estado detalle-cultivo-badge-estado-${estadoClassName(pagoEstado)}`}>
                                    {estadoText(pagoEstado)}
                                  </span>
                                </td>
                                <td data-field="acciones">
                                  {recordActions(costo, {
                                    onEdit: () => handleOpenEditCosto(costo),
                                    onAnular: () => handleDeleteCosto(costo),
                                    onReanudar: () => handleResumeRecord({
                                      id: costo.id ?? costo.idcosto,
                                      tipo: 'Costo',
                                      updateState: changeCostoState,
                                    }),
                                  })}
                                </td>
                              </tr>
                            )
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>

                <MateriaPrimaDetailsModal
                  isOpen={elementosOpen}
                  rows={elementosRows}
                  total={elementosTotal}
                  onClose={() => setElementosOpen(false)}
                />
              </>
            ) : null}
          </section>
        </div>
        <DynamicModal
          isOpen={showDynamicModal}
          modalType={dynamicModalType}
          onClose={handleCloseModal}
          onSubmit={handleSubmitModal}
          onFieldChange={handleCostoFieldChange}
          fieldOptions={modalFieldOptions}
          initialData={modalInitialData}
          isEditing={isEditingModal}
          submitButtonText={isSavingEtapa || isSavingCosecha || isSavingCosto ? 'Guardando…' : undefined}
          materiaPrimaContext={{
            // Las salidas de Materia Prima son las de la finca en la que está posicionado el usuario.
            fincaId: validFincaId,
            cultivoId: selectedCultivo?.id,
          }}
        />
        <ReasonModal
          isOpen={reasonModal.isOpen}
          title={reasonModal.title}
          question={reasonModal.question}
          onConfirm={reasonModal.callback || (() => {})}
          onCancel={reasonModal.cancelCallback || (() => setReasonModal((r) => ({ ...r, isOpen: false })))}
        />
      </main>
    </div>
  )
}
