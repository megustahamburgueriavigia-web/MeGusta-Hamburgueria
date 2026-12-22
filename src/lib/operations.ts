import type {Order} from '../types'

export function milestone(minutes:number) {
  return minutes>=60 ? 15*Math.floor(minutes/15) : minutes>=45 ? 45 : minutes>=35 ? 35 : 0
}

export function lateOrders(orders:Order[], now:number) {
  return orders.filter(o=>o.acceptedAt && !o.isRefunded && ['Aceito','Em Preparação'].includes(o.status))
    .map(order=>({order,minutes:Math.floor((now-Date.parse(order.acceptedAt!))/60000)}))
    .filter(x=>milestone(x.minutes)>0).sort((a,b)=>b.minutes-a.minutes)
}

const localDate = new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Belem'})
export const day=(ms:number)=>localDate.format(ms)

export function trips(orders:Order[]) {
  const previous=new Map<string,number>()
  return orders.filter(o=>o.origin==='Delivery' && o.entregadorId && !o.isRefunded &&
    ['Finalizado','Arquivado'].includes(o.status) && o.completedAt && o.dispatchedAt)
    .map(o=>({id:o.id,driver:o.entregadorId!,start:Date.parse(o.dispatchedAt!),end:Date.parse(o.completedAt!)}))
    .filter(t=>t.start<=t.end).sort((a,b)=>a.end-b.end)
    .map(t=>{
      const last=previous.get(t.driver)
      previous.set(t.driver,t.end)
      return {...t,date:day(t.end),duration:(t.end-t.start)/60000,
        gap:last!==undefined && day(last)===day(t.end) ? (t.end-last)/60000 : undefined}
    })
}
