import assert from 'node:assert/strict'
import test from 'node:test'
import {
  authorLabel,
  daysSince,
  formatDateShort,
  isActiveRecord,
  isOwnRecord,
  toLocalDate,
  uniqueOptions,
} from './workerPanel.js'

test('un registro es propio solo si su autor es el usuario', () => {
  assert.equal(isOwnRecord({ creadoPor: 5 }, 5), true)
  assert.equal(isOwnRecord({ creadoPor: '5' }, '5'), true)
  assert.equal(isOwnRecord({ creadoPor: 8 }, 5), false)
  assert.equal(isOwnRecord({ creadoPor: null }, 5), false, 'sin autor: solo el admin lo modifica')
  assert.equal(isOwnRecord({}, 5), false)
  assert.equal(isOwnRecord({ creadoPor: 5 }, undefined), false)
})

test('las fechas del servidor no se corren un día por la zona horaria', () => {
  // Render envía la fecha a medianoche UTC; en Colombia eso sería el día anterior.
  const date = toLocalDate('2026-10-01T00:00:00.000Z')
  assert.equal(date.getFullYear(), 2026)
  assert.equal(date.getMonth(), 9)
  assert.equal(date.getDate(), 1)
  assert.equal(toLocalDate('15/11/2026').getDate(), 15)
  assert.equal(toLocalDate(''), null)
  assert.equal(formatDateShort(null), '—')
  assert.match(formatDateShort('2026-10-01'), /1.*oct.*2026/i)
})

test('días transcurridos desde una fecha', () => {
  const today = new Date(2026, 11, 1)
  assert.equal(daysSince('2026-11-01', today), 30)
  assert.equal(daysSince('2026-12-05', today), 0, 'fechas futuras cuentan como 0')
  assert.equal(daysSince(null, today), null)
})

test('opciones de filtro salen de los datos reales', () => {
  const costos = [
    { categoria: 'Mano de Obra Directa', etapa: 'Siembra' },
    { categoria: 'Materia Prima', etapa: null },
    { categoria: 'Mano de Obra Directa', etapa: 'Cosecha' },
  ]
  assert.deepEqual(uniqueOptions(costos, 'categoria'), ['Mano de Obra Directa', 'Materia Prima'])
  assert.deepEqual(uniqueOptions(costos, 'etapa'), ['Cosecha', 'Siembra'])
  assert.deepEqual(uniqueOptions(null, 'x'), [])
})

test('estado de registro y nombre del autor', () => {
  assert.equal(isActiveRecord({ estado_registro: 'ACTIVO' }), true)
  assert.equal(isActiveRecord({ estado_registro: 'ANULADO' }), false)
  assert.equal(authorLabel({ creadoPor: 5, creadoPorNombre: 'Ana' }, 5), 'Tú')
  assert.equal(authorLabel({ creadoPor: 1, creadoPorNombre: 'Admin Uno' }, 5), 'Admin Uno')
  assert.equal(authorLabel({ creadoPor: 1, usuario: 'Luis Gómez' }, 5), 'Luis Gómez')
  assert.equal(authorLabel({ creadoPor: null }, 5), 'Sin registro')
})
