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
