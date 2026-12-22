import assert from 'node:assert/strict'
import {milestone,lateOrders,trips} from '../src/lib/operations'
import type {Order} from '../src/types'

assert.deepEqual([34,35,44,45,59,60,74,75,90,106].map(milestone),[0,35,35,45,45,60,60,75,90,105])
const base=Date.parse('2026-12-25T23:50:00-03:00')
const iso=(m:number)=>new Date(base+m*60000).toISOString()
const order={id:1,status:'Em Preparação',acceptedAt:iso(0)} as Order
assert.deepEqual(lateOrders([order,{...order,id:2,acceptedAt:iso(-30)},{...order,status:'Pronto'},
 {...order,status:'Cancelado'},{...order,status:'Saiu para Entrega'},{...order,acceptedAt:undefined}],base+35*60000)
 .map(o=>o.order.id),[2,1])
const trip=(id:number,driver:string,start:number,end:number)=>({id,origin:'Delivery',status:'Finalizado',
 entregadorId:driver,dispatchedAt:iso(start),completedAt:iso(end)} as Order)
const result=trips([trip(4,'A',23,25),trip(3,'B',8,16),trip(2,'A',4,15),trip(1,'A',0,3),trip(5,'B',30,20)])
assert.deepEqual(result.map(t=>[t.id,t.duration,t.gap]),[[1,3,undefined],[2,11,undefined],[3,8,undefined],[4,2,10]])
console.log('OK atrasos, virada do dia, intervalos e separação por entregador')
