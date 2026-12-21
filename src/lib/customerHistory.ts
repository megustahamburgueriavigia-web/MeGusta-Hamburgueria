import type { Order } from '../types'

function phone(o:Order) {
  const n=(o.clientPhone || o.deliveryDetails?.phone || '').replace(/\D/g,'')
  return /^(?:55)?[1-9]\d{9,10}$/.test(n) ? n.length>11?n.slice(2):n : ''
}

export function labelOrders(orders:Order[]) {
  const first=new Map<string,number>()
  for(const o of orders) {
    const key=phone(o)
    if(key && o.status!=='Cancelado' && !o.isRefunded)
      first.set(key,Math.min(first.get(key)??Infinity,o.id))
  }
  return orders.map(o=>{
    const key=phone(o)
    const customerLabel=!key ? undefined : (first.get(key)??Infinity)<o.id ? 'CLIENTE RECORRENTE':'PRIMEIRO PEDIDO'
    return {...o,customerLabel}
  })
}
