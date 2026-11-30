// Estado de pago que se selecciona por defecto al registrar un costo.
const ESTADO_PAGO_POR_DEFECTO = 'pagado'

const normalizar = (value) => String(value ?? '').trim().toLowerCase()

// Devuelve el id del estado "Pagado" del catálogo, o '' si no existe.
export function getDefaultEstadoPagoId(estadosPago = []) {
  if (!Array.isArray(estadosPago)) return ''
  const pagado = estadosPago.find(
    (estado) => normalizar(estado?.nombre ?? estado?.label) === ESTADO_PAGO_POR_DEFECTO
  )
  return pagado ? String(pagado.id ?? pagado.value) : ''
}
