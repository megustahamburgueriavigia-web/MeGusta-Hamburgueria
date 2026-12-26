const assert = require('node:assert/strict')
const bundle = require('esbuild').buildSync({
  entryPoints: ['src/lib/sales.ts'],
  bundle: true,
  platform: 'node',
  write: false,
})
const api = {}
new Function('module', bundle.outputFiles[0].text)(api)
const { interval, movements, totals } = api.exports
assert.deepEqual(interval('Semanal', '2026-01-01', ''), [
  '2025-12-29',
  '2026-01-04',
  '2025-12-22',
  '2025-12-28',
])
assert.deepEqual(interval('Mensal', '2024-03-31', ''), [
  '2024-03-01',
  '2024-03-31',
  '2024-02-01',
  '2024-02-29',
])
assert.deepEqual(interval('Anual', '2026-01-01', ''), [
  '2026-01-01',
  '2026-12-31',
  '2025-01-01',
  '2025-12-31',
])
assert.deepEqual(
  interval('Personalizado', '2026-01-01', '2026-01-03').slice(2),
  ['2025-12-29', '2025-12-31'],
)
assert.equal(interval('Personalizado', '2026-01-03', '2026-01-01'), undefined)
const sale = {
  status: 'Finalizado',
  total: 10.11,
  origin: 'Mesa 1',
  items: [{ name: 'Combo', quantity: 2 }],
  finalizedAt: '2026-01-01T02:59:59Z',
}
const rows = movements([
  sale,
  { ...sale, status: 'Arquivado' },
  { ...sale, status: 'Cancelado', isRefunded: true },
  { ...sale, status: 'Cancelado' },
  { ...sale, status: 'Novo' },
  {
    ...sale,
    status: 'Arquivado',
    finalizedAt: null,
    dateTime: '31/12/2025 22:30',
  },
])
assert.ok(rows.every((r) => r.date === '2025-12-31'))
const t = totals(rows)
assert.deepEqual(
  [t.net, t.gross, t.refund, t.canceled, t.count, t.products[0][1]],
  [2022, 3033, 1011, 1011, 2, 4],
)
