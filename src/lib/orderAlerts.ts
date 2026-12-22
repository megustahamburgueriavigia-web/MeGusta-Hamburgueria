import type {Order,User} from '../types'

export function counterAlertsEnabled(panel:boolean,user:Pick<User,'role'>|null) {
  return panel && user?.role==='balcao'
}

// Acknowledgement is local to this counter and never updates the sale.
export function nextAlert(orders:Order[], muted:ReadonlySet<number>) {
  let next:number|undefined
  for(const order of orders) {
    if(order.status==='Novo' && !muted.has(order.id) && (next===undefined || order.id<next)) next=order.id
  }
  return next
}

// Compare the oldest pending orders first, in the same order as the bell.
export function pendingChanged(local:ReadonlySet<number>, rows:{id:number|string}[], count:number|null) {
  if(count!==null && local.size!==count) return true
  const oldest=[...local].sort((a,b)=>a-b)
  return rows.some((row,index)=>oldest[index]!==Number(row.id))
}
