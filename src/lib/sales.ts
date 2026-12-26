import type { Order } from '../types'
import { day } from './operations'

export const periods = ['Diário', 'Semanal', 'Mensal', 'Anual', 'Personalizado']
const iso = (ms: number) => new Date(ms).toISOString().slice(0, 10)
const shift = (date: string, n: number) => iso(Date.parse(date) + n * 86400000)
export function interval(mode: string, date: string, end: string) {
  if (!date || !Number.isFinite(Date.parse(date))) return
  let start = date,
    last = date
  if (mode === 'Personalizado') {
    if (!end || end < date) return
    last = end
  }
  if (mode === 'Semanal') {
    start = shift(date, -((new Date(date).getUTCDay() + 6) % 7))
    last = shift(start, 6)
  }
  if (mode === 'Mensal' || mode === 'Anual') {
    const y = Number(date.slice(0, 4)),
      m = Number(date.slice(5, 7))
    const span = mode === 'Mensal' ? 1 : 12
    const boundary = (i: number) =>
      iso(Date.UTC(y, (span === 1 ? m - 1 : 0) + i * span, 1))
    return [
      boundary(0),
      shift(boundary(1), -1),
      boundary(-1),
      shift(boundary(0), -1),
    ]
  }
  return [
    start,
    last,
    shift(start, (Date.parse(start) - Date.parse(last)) / 86400000 - 1),
    shift(start, -1),
  ]
}

function saleDate(o: Order) {
  for (const raw of [o.finalizedAt, o.completedAt, o.createdAt, o.dateTime]) {
    if (!raw) continue
    const br = raw.match(/^(\d{2})\/(\d{2})\/(\d{4})/)
    if (br) return [br[3], br[2], br[1]].join('-')
    if (/^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw
    if (/^\d{4}-/.test(raw) && Number.isFinite(Date.parse(raw)))
      return day(Date.parse(raw))
  }
  return ''
}
export function movements(orders: Order[]) {
  return orders
    .filter(
      (o) =>
        o.isRefunded ||
        ['Finalizado', 'Cancelado', 'Arquivado'].includes(o.status),
    )
    .map((o) => ({
      o,
      date: saleDate(o),
      value: Math.round(o.total * 100),
      kind: o.isRefunded
        ? 'Estorno'
        : o.status === 'Cancelado'
          ? 'Cancelamento'
          : o.status === 'Arquivado' && !o.finalizedAt
            ? 'Sem confirmação'
            : 'Venda',
    }))
}
export type Sales = ReturnType<typeof movements>
export function totals(rows: Sales) {
  const sales = rows.filter((r) => r.kind === 'Venda')
  const sum = (kind: string) =>
    rows.reduce((s, r) => s + (r.kind === kind ? r.value : 0), 0)
  const net = sum('Venda'),
    refund = sum('Estorno')
  const groups = (key: (o: Order) => string) => {
    const map = new Map<string, number>()
    for (const { o, value } of sales)
      map.set(key(o), (map.get(key(o)) || 0) + value)
    return [...map].sort((a, b) => b[1] - a[1])
  }
  const products = new Map<string, number>()
  for (const { o } of sales)
    for (const i of o.items)
      products.set(i.name, (products.get(i.name) || 0) + i.quantity)
  return {
    net,
    refund,
    gross: net + refund,
    canceled: sum('Cancelamento'),
    count: sales.length,
    ticket: sales.length ? Math.round(net / sales.length) : 0,
    payment: groups((o) => o.paymentMethod || 'Não informado'),
    channel: groups((o) =>
      o.origin.startsWith('Mesa')
        ? 'Mesas'
        : o.origin === 'Delivery'
          ? 'Delivery'
          : 'Balcão',
    ),
    products: [...products].sort((a, b) => b[1] - a[1]),
  }
}
