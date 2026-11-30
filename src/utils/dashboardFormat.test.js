import assert from 'node:assert/strict'
import test from 'node:test'
import { computeDelta, formatCompactMoney, formatPct } from './dashboardFormat.js'

test('formato compacto de pesos', () => {
  assert.equal(formatCompactMoney(850000), '$850 mil')
  assert.equal(formatCompactMoney(9820000), '$9,8 M')
  assert.equal(formatCompactMoney(-3100000), '-$3,1 M')
  assert.equal(formatCompactMoney(1250000000), '$1,3 mil M')
  assert.equal(formatCompactMoney(500), '$500')
  assert.equal(formatCompactMoney(null), '$0')
})

test('porcentaje sin dato muestra guion', () => {
  assert.equal(formatPct(null), '—')
  assert.equal(formatPct(52.9), '53%')
})

test('variación: subir costos es malo, subir ingresos es bueno', () => {
  assert.deepEqual(computeDelta(200, 100, false), { text: '100%', tone: 'bad', arrow: '▲' })
  assert.deepEqual(computeDelta(50, 100, true), { text: '50%', tone: 'bad', arrow: '▼' })
  assert.deepEqual(computeDelta(150, 100, true), { text: '50%', tone: 'good', arrow: '▲' })
  assert.equal(computeDelta(100, null), null)
  assert.equal(computeDelta(100, 100).tone, 'neutral')
  assert.equal(computeDelta(100, 0, true).text, 'Nuevo')
  assert.equal(computeDelta(0, 0), null)
})

test('variación de ganancia negativa usa el valor absoluto como base', () => {
  // de -100 a 50 es una mejora del 150 %
  assert.deepEqual(computeDelta(50, -100, true), { text: '150%', tone: 'good', arrow: '▲' })
})
