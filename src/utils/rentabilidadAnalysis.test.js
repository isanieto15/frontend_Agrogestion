import assert from 'node:assert/strict'
import test from 'node:test'
import { applyProrrateo, buildInsights, filterByEstado, rentabilidadToCsv, sortCultivos } from './rentabilidadAnalysis.js'

const cultivos = [
  { id: 1, nombre: 'Café', estado: 'en proceso', ingresos: 1000, costo: 300, pendiente: 0, costoUnitario: 3, precioPromedio: 10, unidad: 'Kilogramos', produccion: [{ cantidad: 100 }], costosPorCategoria: [{ categoria: 'Materia Prima', total: 300 }] },
  { id: 2, nombre: 'Maíz', estado: 'finalizado', ingresos: 200, costo: 100, pendiente: 50, costoUnitario: 2, precioPromedio: 4, unidad: 'Bultos', produccion: [{ cantidad: 50 }], costosPorCategoria: [{ categoria: 'Mano de Obra Directa', total: 100 }] },
  { id: 3, nombre: 'Aguacate', estado: 'en pausa', ingresos: 0, costo: 0, pendiente: 0, costoUnitario: null, produccion: [], costosPorCategoria: [] },
]

test('sin prorrateo la ganancia efectiva es la directa', () => {
  const rows = applyProrrateo(cultivos, 400, false)
  assert.equal(rows[0].gananciaEfectiva, 700)
  assert.equal(rows[0].costoGeneral, 0)
  assert.equal(rows[0].margenEfectivo, 70)
})

test('el prorrateo reparte los costos generales según el costo directo', () => {
  const rows = applyProrrateo(cultivos, 400, true)
  assert.equal(rows[0].costoGeneral, 300)
  assert.equal(rows[1].costoGeneral, 100)
  assert.equal(rows[2].costoGeneral, 0)
  assert.equal(rows[1].gananciaEfectiva, 0)
  assert.equal(rows[0].costoUnitarioEfectivo, 6)
  const totalAsignado = rows.reduce((acc, r) => acc + r.costoGeneral, 0)
  assert.equal(totalAsignado, 400)
})

test('sin costos directos el prorrateo es en partes iguales', () => {
  const rows = applyProrrateo([{ ...cultivos[2] }, { ...cultivos[2], id: 4 }], 100, true)
  assert.deepEqual(rows.map((r) => r.costoGeneral), [50, 50])
})

test('ordena y filtra por estado', () => {
  const rows = applyProrrateo(cultivos, 0)
  assert.deepEqual(sortCultivos(rows, 'ganancia', 'desc').map((r) => r.id), [1, 2, 3])
  assert.deepEqual(sortCultivos(rows, 'nombre', 'asc').map((r) => r.nombre), ['Aguacate', 'Café', 'Maíz'])
  assert.deepEqual(filterByEstado(rows, 'otros').map((r) => r.id), [3])
  assert.deepEqual(filterByEstado(rows, 'finalizado').map((r) => r.id), [2])
})

test('la lectura rápida destaca pérdidas, el mejor cultivo y el mayor rubro', () => {
  const rows = applyProrrateo(
    [...cultivos, { id: 5, nombre: 'Papa', estado: 'en proceso', ingresos: 100, costo: 400, pendiente: 0, costoUnitario: 8, precioPromedio: 2, unidad: 'Kilogramos', produccion: [{ cantidad: 50 }], costosPorCategoria: [{ categoria: 'Materia Prima', total: 400 }] }],
    0,
  )
  const money = (v) => `$${Math.round(v)}`
  const insights = buildInsights({ summary: { costosGenerales: 0 }, costosPorEtapa: [] }, rows, money)
  assert.equal(insights[0].tone, 'bad')
  assert.match(insights[0].text, /Papa pierde \$300/)
  assert.match(insights[0].text, /cuesta \$8 por unidad \(kilogramos\) y se vende a \$2/)
  assert.equal(insights[1].tone, 'good')
  assert.match(insights[1].text, /Café es el más rentable/)
  assert.ok(insights.some((i) => /Materia Prima es el mayor rubro: 88%/.test(i.text)))
})

test('CSV con separador ; y escapado de comillas', () => {
  const rows = applyProrrateo([{ ...cultivos[0], nombre: 'Café "Castillo"' }], 0)
  const csv = rentabilidadToCsv(rows, ['Materia Prima'])
  const [header, line] = csv.split('\n')
  assert.match(header, /^Cultivo;Tipo;Estado/)
  assert.match(header, /Costo Materia Prima/)
  assert.match(line, /^"Café ""Castillo""";/)
  assert.match(line, /;1000;300;300;700;70;/)
})
