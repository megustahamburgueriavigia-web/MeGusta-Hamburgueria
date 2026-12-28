import type {Table} from '../types'
import {formatCurrency} from './printer'

export function instructions(p:Table['billPayment']){
  if(!p) return 'Confira o pagamento com o cliente.'
  if(p.method==='Balcão') return 'Cliente vai pagar no balcão. Dê baixa após receber.'
  if(p.method==='PIX') return 'Pix • Confira o crédito antes de dar baixa.'
  if(p.method==='Dinheiro' && p.received!=null){
    const change=p.received-p.total
    return 'Dinheiro • '+formatCurrency(p.received/100)+' • '+(change?'Troco '+formatCurrency(change/100):'Não precisa de troco')
  }
  return 'Levar a maquininha • '+p.method
}
