import assert from 'node:assert/strict'
import {shiftSales,cashByDriver} from '../src/lib/shift'
import type {CaixaRecord,Order} from '../src/types'
const shift={openedAt:'2026-12-21T12:00Z',isOpen:true} as CaixaRecord
const sale={id:1,status:'Finalizado',origin:'Delivery',paymentMethod:'Dinheiro',entregadorId:'Ana',
 total:45.10,finalizedAt:'2026-12-21T14:00Z',createdAt:'2026-12-21T11:00Z'} as Order
const orders:Order[]=[sale,{...sale,id:2,total:1.20},{...sale,id:3,paymentMethod:'PIX'},
 {...sale,id:4,paidAtDispatch:true},{...sale,id:5,isRefunded:true},{...sale,id:6,status:'Cancelado'},
 {...sale,id:7,finalizedAt:undefined},{...sale,id:8,createdAt:undefined,finalizedAt:undefined}]
assert.deepEqual(shiftSales(orders,shift).map(o=>o.id),[1,2,3,4])
assert.equal(cashByDriver(orders,shift)[0].expected,4630)
for(const amountCents of [1000,4630,4800]){
 const [row]=cashByDriver(orders,{...shift,handoffs:[{driver:'Ana',amountCents,time:'12:00',operator:'Teste'}]})
 assert.equal(row.balance,4630-amountCents)
}
console.log('OK pagamentos, datas, estornos e diferenças em centavos')
