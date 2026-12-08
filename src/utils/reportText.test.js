import test from 'node:test'
import assert from 'node:assert/strict'
import {
  categoryShares,
  costMovements,
  filterMovements,
  formatReportDate,
  formatSignedMoney,
  groupCropRows,
  groupHarvests,
  groupWorkerPayments,
  profitSentence,
  reportPeriodRange,
  resultTone,
  summarizeCrops,
  unitSingular,
} from './reportText.js'

const plain = (text) => text.replace(/\s/g, ' ')

test('periodos rápidos usan el día de Colombia', () => {
  // 02:00 UTC del 1 de enero = 9:00 p. m. del 31 de diciembre en Colombia.
  const now = new Date('2027-01-01T02:00:00Z')
  assert.deepEqual(reportPeriodRange('mes', now), { fechaInicio: '2026-12-01', fechaFin: '2026-12-31' })
  assert.deepEqual(reportPeriodRange('anio', now), { fechaInicio: '2026-01-01', fechaFin: '2026-12-31' })
  assert.deepEqual(reportPeriodRange('3meses', now), { fechaInicio: '2026-10-01', fechaFin: '2026-12-31' })
  assert.deepEqual(reportPeriodRange('todo', now), { fechaInicio: '', fechaFin: '' })
  assert.deepEqual(reportPeriodRange('3meses', new Date('2026-02-10T15:00:00Z')), { fechaInicio: '2025-12-01', fechaFin: '2026-02-10' })
})

test('fechas sin correr el día por la zona horaria', () => {
  assert.equal(formatReportDate('2026-12-06T00:00:00.000Z'), '6 dic 2026')
  assert.equal(formatReportDate('2026-12-06T05:00:00.000Z'), '6 dic 2026')
  assert.equal(formatReportDate('2026-12-06'), '6 dic 2026')
  assert.equal(formatReportDate(null), '—')
})

test('formatos de dinero y unidades', () => {
  assert.equal(plain(formatSignedMoney(1500)), '+ $ 1.500')
  assert.equal(plain(formatSignedMoney(-2500.4)), '− $ 2.500')
  assert.equal(unitSingular('Kilogramos'), 'kilo')
  assert.equal(unitSingular('Bultos'), 'bulto')
  assert.equal(unitSingular('Cajas'), 'caja')
})

test('resultado: ganancia, pérdida o aún sin ventas', () => {
  assert.equal(resultTone(100, 500), 'gain')
  assert.equal(resultTone(-100, 500), 'loss')
  assert.equal(resultTone(-100, 0), 'pending')
  assert.equal(resultTone(0, 0), 'none')
})

const rentabilidad = [
  { id: 1, cultivo: 'Café', tipo_cultivo: 'Permanente', estado: 'En Proceso', etapa: 'Cosecha', total_costos: '1000', total_ingresos: '5000', total_produccion: '200', unidad_base: 'Kilogramos' },
  { id: 1, cultivo: 'Café', tipo_cultivo: 'Permanente', estado: 'En Proceso', etapa: 'Siembra', total_costos: '2000', total_ingresos: '0', total_produccion: null, unidad_base: null },
  { id: 1, cultivo: 'Café', tipo_cultivo: 'Permanente', estado: 'En Proceso', etapa: null, total_costos: '1000', total_ingresos: '0', total_produccion: null, unidad_base: null },
  { id: 2, cultivo: 'Tomate', tipo_cultivo: 'Hortaliza', estado: 'Finalizado', etapa: 'Cosecha', total_costos: '3000', total_ingresos: '1000', total_produccion: '50', unidad_base: 'Kilogramos' },
  { id: 3, cultivo: 'Aguacate', tipo_cultivo: 'Frutal', estado: 'En Proceso', etapa: 'Desarrollo', total_costos: '700', total_ingresos: '0', total_produccion: null, unidad_base: null },
]

test('agrupa por cultivo y calcula costo por unidad con todo lo invertido', () => {
  const crops = groupCropRows(rentabilidad)
  assert.equal(crops.length, 3)
  const cafe = crops.find((crop) => crop.id === 1)
  assert.equal(cafe.costos, 4000)
  assert.equal(cafe.ingresos, 5000)
  assert.equal(cafe.ganancia, 1000)
  assert.equal(cafe.margen, 0.2)
  assert.equal(cafe.produccion, 200)
  assert.equal(cafe.costoPorUnidad, 20)
  assert.equal(cafe.tono, 'gain')
  assert.deepEqual(cafe.etapas.map((etapa) => etapa.etapa), ['Siembra', 'Cosecha', 'Gastos sin etapa'])
  assert.equal(crops.find((crop) => crop.id === 3).tono, 'pending')
})

test('resumen y frase de conclusión', () => {
  const summary = summarizeCrops(groupCropRows(rentabilidad))
  assert.equal(summary.ingresos, 6000)
  assert.equal(summary.costos, 7700)
  assert.equal(summary.conGanancia, 1)
  assert.equal(summary.conPerdida, 1)
  assert.equal(summary.sinVentas, 1)
  assert.equal(summary.mejor.cultivo, 'Café')
  assert.equal(summary.peor.cultivo, 'Tomate')
  const sentence = plain(profitSentence(summary))
  assert.match(sentence, /pérdida de \$ 1\.700/)
  assert.match(sentence, /1 cultivo con ganancia, 1 con pérdida, 1 todavía sin ventas/)
  assert.match(sentence, /El que mejor va es Café/)
})

test('reparto de gastos por categoría ordenado de mayor a menor', () => {
  const shares = categoryShares([
    { categoria: 'Materia Prima', costos: '250' },
    { categoria: 'Mano de Obra', costos: '750' },
    { categoria: 'Vacía', costos: '0' },
  ])
  assert.deepEqual(shares.map((item) => [item.categoria, item.porcentaje]), [['Mano de Obra', 0.75], ['Materia Prima', 0.25]])
})

test('movimientos: separa gastos e ingresos y busca por texto', () => {
  const movements = costMovements([
    { rowId: 'C1', kind: 'cost', fecha: '2026-12-01', cultivo: 'Café', etapa: 'Sin etapa', categoria: 'Costos Indirectos', concepto: 'Energía', costo: '100.00', ingreso: '0.00', origen: 'PRORRATEADO', porcentaje_prorrateo: '30.0000' },
    { rowId: 'I1', kind: 'income', fecha: '2026-12-02', cultivo: 'Café', etapa: 'Cosecha', categoria: 'Ingresos', concepto: 'Ingreso por cosecha', costo: '0.00', ingreso: '500.00', cantidad: '10', unidad: 'Kilogramos', valor_unitario: '50' },
  ])
  assert.equal(movements[0].cultivo, 'Café (30 %)')
  assert.equal(movements[0].etapa, '')
  assert.equal(movements[1].valor, 500)
  const merged = costMovements([
    { rowId: 'C1', kind: 'cost', fecha: '2026-12-01', cultivo: 'Café', categoria: 'Costos Indirectos', concepto: 'Energía', costo: '30.00', origen: 'PRORRATEADO', porcentaje_prorrateo: '30' },
    { rowId: 'C2', kind: 'cost', fecha: '2026-12-01', cultivo: 'Maíz', categoria: 'Costos Indirectos', concepto: 'Energía', costo: '70.00', origen: 'PRORRATEADO', porcentaje_prorrateo: '70' },
    { rowId: 'C3', kind: 'cost', fecha: '2026-12-01', cultivo: 'Maíz', categoria: 'Materia Prima', concepto: 'Abono', costo: '10.00', origen: 'CULTIVO' },
  ])
  assert.equal(merged.length, 2)
  assert.equal(merged[0].valor, 100)
  assert.equal(merged[0].cultivo, 'Gasto general repartido entre 2 cultivos')
  assert.deepEqual(merged[0].cultivos, ['Café (30 %)', 'Maíz (70 %)'])
  assert.equal(plain(movements[1].detalle), '10 Kilogramos a $ 50')
  assert.equal(filterMovements(movements, { kind: 'gastos' }).length, 1)
  assert.equal(filterMovements(movements, { kind: 'ingresos' }).length, 1)
  assert.equal(filterMovements(movements, { search: 'energ' }).length, 1)
})

test('cosechas por cultivo con precio promedio', () => {
  const result = groupHarvests([
    { cultivo: 'Café', id_cultivo: 1, fecha: '2026-11-01T05:00:00.000Z', cantidad: '100', unidad: 'Kilogramos', cantidad_unidad_base: '100', unidad_base: 'Kilogramos', precio_unitario: '10000', ingreso: '1000000' },
    { cultivo: 'Café', id_cultivo: 1, fecha: '2026-12-01T05:00:00.000Z', cantidad: '300', unidad: 'Kilogramos', cantidad_unidad_base: '300', unidad_base: 'Kilogramos', precio_unitario: '12000', ingreso: '3600000' },
    { cultivo: 'Maíz', id_cultivo: 2, fecha: '2026-10-01T05:00:00.000Z', cantidad: '2', unidad: 'Bultos', cantidad_unidad_base: '100', unidad_base: 'Kilogramos', precio_unitario: '90000', ingreso: '180000' },
  ])
  assert.equal(result.cosechas[0].fecha, '2026-12-01')
  assert.equal(result.totales.cosechas, 3)
  assert.equal(result.totales.ingresos, 4780000)
  assert.deepEqual(result.totales.produccion, [{ unidad: 'Kilogramos', cantidad: 500 }])
  const cafe = result.porCultivo[0]
  assert.equal(cafe.cultivo, 'Café')
  assert.equal(cafe.precioPromedio, 11500)
  assert.equal(cafe.ultima, '2026-12-01')
})

test('pagos por trabajador suman todas sus etapas', () => {
  const workers = groupWorkerPayments([
    { id: 7, nombre: 'Luisa', tipo_cultivo: 'Café', etapa: 'Cosecha', total_costos: '400', cultivos_asignados: '2' },
    { id: 7, nombre: 'Luisa', tipo_cultivo: 'Tomate', etapa: 'Siembra', total_costos: '600', cultivos_asignados: '2' },
    { id: 8, nombre: 'Jhon', tipo_cultivo: 'Papa', etapa: 'Cosecha', total_costos: '300', cultivos_asignados: '1' },
  ])
  assert.deepEqual(workers.map((worker) => [worker.nombre, worker.total, worker.cultivosAsignados]), [['Luisa', 1000, 2], ['Jhon', 300, 1]])
  assert.equal(workers[0].detalle[0].tipo, 'Tomate')
})
