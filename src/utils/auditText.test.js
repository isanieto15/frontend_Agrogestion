import assert from 'node:assert/strict'
import test from 'node:test'
import {
  changeRows,
  colombiaDayKey,
  dayHeading,
  describeAuditAction,
  formatAuditDateTime,
  formatAuditTime,
  groupAuditEvents,
  periodRange,
  referenceExtra,
} from './auditText.js'

// 16:25 UTC = 11:25 a. m. en Colombia (UTC-5).
const EVENTO_UTC = '2026-12-01T16:25:02.736Z'

test('la hora se muestra en hora de Colombia, no en UTC', () => {
  assert.match(formatAuditTime(EVENTO_UTC), /^11:25\sa\.\s?m\.$/)
  assert.match(formatAuditDateTime(EVENTO_UTC), /^Martes, 1 de diciembre de 2026, 11:25\sa\.\s?m\.$/)
})

test('una fecha sin zona (backend anterior) también se toma como UTC', () => {
  assert.match(formatAuditTime('2026-12-01T16:45:00.000000'), /^11:45\sa\.\s?m\.$/)
  assert.match(formatAuditTime('2026-12-01 16:45:00'), /^11:45\sa\.\s?m\.$/)
  assert.equal(colombiaDayKey('2026-12-02T01:00:00.000000'), '2026-12-01')
})

test('un evento a las 8 p. m. de Colombia queda en ese día aunque en UTC ya sea el siguiente', () => {
  // 01:00 UTC del 2 de diciembre = 8:00 p. m. del 1 de diciembre en Colombia.
  assert.equal(colombiaDayKey('2026-12-02T01:00:00.000Z'), '2026-12-01')
})

test('los títulos de día dicen Hoy, Ayer o la fecha completa', () => {
  const now = new Date('2026-12-01T20:00:00.000Z')
  assert.equal(dayHeading('2026-12-01', now), 'Hoy')
  assert.equal(dayHeading('2026-11-30', now), 'Ayer')
  assert.equal(dayHeading('2026-11-28', now), 'Sábado, 28 de noviembre de 2026')
})

test('los periodos rápidos usan días de Colombia', () => {
  // 03:00 UTC del 1 de diciembre = 10 p. m. del 30 de noviembre en Colombia.
  const now = new Date('2026-12-01T03:00:00.000Z')
  assert.deepEqual(periodRange('hoy', now), { fechaDesde: '2026-11-30', fechaHasta: '2026-11-30' })
  assert.deepEqual(periodRange('7dias', now), { fechaDesde: '2026-11-24', fechaHasta: '2026-11-30' })
  assert.deepEqual(periodRange('mes', now), { fechaDesde: '2026-11-01', fechaHasta: '2026-11-30' })
  assert.deepEqual(periodRange('todo', now), { fechaDesde: '', fechaHasta: '' })
})

test('las frases están en lenguaje sencillo', () => {
  assert.equal(
    describeAuditAction({ accion: 'DESACTIVACION', entidad: 'costo', cultivo: 'Café', referencia: { nombre: 'Jornales' } }),
    'anuló un costo de Jornales en “Café”',
  )
  assert.equal(
    describeAuditAction({ accion: 'CREACION', entidad: 'usuario_finca', referencia: { persona: 'Ana Pérez', finca: 'Monterey' } }),
    'asignó a Ana Pérez a la finca “Monterey”',
  )
  assert.equal(
    describeAuditAction({ accion: 'ELIMINACION_FISICA', entidad: 'usuario_finca', referencia: { persona: 'Ana Pérez', finca: 'Monterey' } }),
    'quitó a Ana Pérez de la finca “Monterey”',
  )
  assert.equal(
    describeAuditAction({ accion: 'DESACTIVACION', entidad: 'cultivo', cultivo: 'Café' }),
    'archivó el cultivo “Café”',
  )
  assert.equal(
    describeAuditAction({ accion: 'REACTIVACION', entidad: 'cosecha', cultivo: 'Café' }),
    'reanudó una cosecha en “Café”',
  )
  assert.equal(
    describeAuditAction({ accion: 'CREACION', entidad: 'etapa_cultivo', cultivo: 'Café', referencia: { nombre: 'Cosecha' } }),
    'agregó la etapa “Cosecha” del cultivo “Café”',
  )
  assert.equal(
    describeAuditAction({ accion: 'EXPORTACION', entidad: 'reportes', referencia: { nombre: 'Costos', formato: 'pdf' } }),
    'descargó el reporte “Costos” en PDF',
  )
})

test('el detalle corto muestra cantidad y valor', () => {
  const extra = referenceExtra({ entidad: 'cosecha', referencia: { cantidad: 120, unidad: 'Kilogramos', valor: 1140000 } })
  assert.match(extra, /^120 kilogramos · \$\s?1\.140\.000$/)
})

test('agrupa por día de Colombia y junta las filas de una misma operación', () => {
  const now = new Date('2026-12-01T20:00:00.000Z')
  const events = [
    { id: 3, fecha: '2026-12-01T16:11:21.453Z', usuarioId: 1, entidad: 'usuario_finca', accion: 'CREACION' },
    { id: 2, fecha: '2026-12-01T16:11:21.453Z', usuarioId: 1, entidad: 'usuario', accion: 'REACTIVACION' },
    { id: 1, fecha: '2026-11-30T15:00:00.000Z', usuarioId: 1, entidad: 'costo', accion: 'CREACION' },
  ]
  const days = groupAuditEvents(events, now)
  assert.deepEqual(days.map((d) => d.heading), ['Hoy', 'Ayer'])
  assert.equal(days[0].groups.length, 1)
  // La acción sobre el usuario es la principal; la asignación de finca queda como relacionada.
  assert.equal(days[0].groups[0].main.id, 2)
  assert.deepEqual(days[0].groups[0].related.map((e) => e.id), [3])
})

test('la tabla de cambios usa nombres, dinero y oculta claves internas y datos sensibles', () => {
  const rows = changeRows({
    valoresAnteriores: { idcosto: 9, valor: '150000', idsubcategoria: 3, estado_registro: 1, password: 'x' },
    valoresNuevos: { idcosto: 9, valor: '180000', idsubcategoria: 3, estado_registro: 0, password: 'y' },
    columnasModificadas: ['valor', 'estado_registro', 'password', 'idcosto'],
    relacionados: { subcategorias: { 3: 'Mano de Obra / Jornales' } },
  })
  assert.deepEqual(rows.map((r) => r.label), ['Valor', 'Estado del registro'])
  assert.match(rows[0].antes, /^\$\s?150\.000$/)
  assert.match(rows[0].despues, /^\$\s?180\.000$/)
  assert.equal(rows[1].despues, 'Anulado / inactivo')
})
