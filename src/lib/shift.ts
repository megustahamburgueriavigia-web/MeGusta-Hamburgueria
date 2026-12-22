import type {CaixaRecord,Order} from '../types'

export const cents=(amount:number)=>Math.round(amount*100)
export function shiftSales(orders:Order[],shift:CaixaRecord){
  const start=Date.parse(shift.openedAt)
  const end=shift.closedAt?Date.parse(shift.closedAt):Infinity
  return orders.filter(o=>{
    const time=Date.parse(o.finalizedAt||o.completedAt||o.createdAt||'')
    return o.status==='Finalizado'&&!o.isRefunded&&time>=start&&time<=end
  })
}

export function cashByDriver(orders:Order[],shift:CaixaRecord){
  const drivers=new Map<string,{expected:number,ids:number[]}>()
  for(const o of shiftSales(orders,shift)){
    if(o.origin!=='Delivery'||o.paymentMethod!=='Dinheiro'||o.paidAtDispatch===true)continue
    const driver=o.entregadorId||''
    const row=drivers.get(driver)||{expected:0,ids:[]}
    row.ids.push(o.id)
    row.expected+=cents(o.total)
    drivers.set(driver,row)
  }
  for(const receipt of shift.handoffs||[]){
    if(!drivers.has(receipt.driver))drivers.set(receipt.driver,{expected:0,ids:[]})
  }
  return Array.from(drivers,([driver,row])=>{
    const receipts=(shift.handoffs||[]).filter(h=>h.driver===driver)
    const received=receipts.reduce((n,h)=>n+h.amountCents,0)
    return {driver,...row,receipts,received,balance:row.expected-received}
  })
}
