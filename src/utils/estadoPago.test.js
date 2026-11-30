import assert from 'node:assert/strict'
import test from 'node:test'
import { getDefaultEstadoPagoId } from './estadoPago.js'

test('default payment status is the "Pagado" option of the catalog', () => {
  assert.equal(getDefaultEstadoPagoId([{ id: 4, nombre: 'Pendiente' }, { id: 7, nombre: ' Pagado ' }]), '7')
  assert.equal(getDefaultEstadoPagoId([{ value: 2, label: 'PAGADO' }]), '2')
})

test('default payment status is empty when "Pagado" is missing', () => {
  assert.equal(getDefaultEstadoPagoId([{ id: 4, nombre: 'Pendiente' }]), '')
  assert.equal(getDefaultEstadoPagoId(null), '')
})
