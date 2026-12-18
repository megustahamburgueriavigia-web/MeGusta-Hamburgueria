import assert from 'node:assert/strict'
import {orderPix} from '../src/lib/orderPix'
import type {Order} from '../src/types'
const order={id:1234,status:'Saiu para Entrega',paymentMethod:'PIX',total:45.3,paid:false} as Order
const config={chave:'11999999999',nome:'Loja teste',banco:'Teste'}
const code=orderPix(order,config)
assert.ok(code.includes('+5511999999999') && code.includes('540545.30') && code.includes('05041234'))
assert.equal(orderPix({...order,pixPayload:'dynamic'},config),'dynamic')
assert.equal(orderPix({...order,paid:true,pixPayload:'dynamic'},config),'')
assert.equal(orderPix({...order,paymentMethod:'Dinheiro'},config),'')
assert.equal(orderPix({...order,status:'Cancelado'},config),'')
assert.equal(orderPix(order,null),'')
console.log('OK: chave, valor, referência, cobrança existente, Pix pago e cancelamento')
