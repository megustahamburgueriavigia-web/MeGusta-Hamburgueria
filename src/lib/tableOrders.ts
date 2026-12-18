import type { Order } from '../types'

// Every ticket stays independent in production and joins only its current table bill.
export function tableLedger(orders: Order[]) {
  const result = new Map<string, Order[]>()
  for (const order of orders) {
    if (!order.origin.startsWith('Mesa ') || ['Finalizado','Cancelado','Arquivado'].includes(order.status)) continue
    const number = order.origin.slice(5)
    if (!result.has(number)) result.set(number, [])
    result.get(number)!.push(order)
  }
  return result
}

export function tableBalance(orders: Order[]) {
  return orders.reduce((sum, order) => sum + Math.round(order.total * 100), 0) / 100
}
