import type {Order} from '../types'
import {customerNote} from './itemNotes'
import {formatCurrency as money, padOrderId} from './printer'

export function pendingReceipt(order:Order,draft?:Window|null) {
  const digits=(order.clientPhone || order.deliveryDetails?.phone || (typeof prompt==='function'?prompt('WhatsApp com DDD'):null) || '').replace(/\D/g,'')
  const phone=digits.length<=11 ? '55'+digits : digits
  if (!/^55[1-9]\d{9,10}$/.test(phone)) return alert('Confira o WhatsApp do cliente com DDD.')
  const lines=['*Me Gusta • Comanda #'+padOrderId(order.id)+'*',order.status==='Novo'?'⏳ Aguardando aceite da loja':'Pedido aceito pela loja','']
  for(const item of order.items){
    const extras=item.addons || []
    const price=item.price+extras.reduce((sum,a)=>sum+a.price*a.quantity,0)
    lines.push(item.quantity+'x '+item.name+' — '+money(price*item.quantity))
    if(item.comboDetails?.fries) lines.push('  + Batata frita')
    if(item.comboDetails?.drinkName) lines.push('  + '+item.comboDetails.drinkName)
    for(const a of extras) lines.push('  + '+a.quantity+'x '+a.name)
    if(customerNote(item)) lines.push('Obs. '+customerNote(item))
  }
  if(order.obs) lines.push('Obs. geral '+order.obs)
  if(order.deliveryDetails?.deliveryFee) lines.push('Entrega '+money(order.deliveryDetails.deliveryFee))
  if(order.origin?.startsWith('Mesa ')) lines.push(order.origin,'*Total '+money(order.total)+'*','Pagamento ao solicitar a conta')
  else {
  lines.push('*Total '+money(order.total)+'*','Pagamento • '+order.paymentMethod+(order.paid?' (pago)':''))
  if(!order.paid && order.paymentMethod==='PIX') lines.push('Aguarde a confirmação da loja antes de pagar.')
  if(!order.paid && order.paymentMethod==='Dinheiro') lines.push(order.amountReceived ? 'Troco para '+money(order.amountReceived)+' • Troco '+money(order.changeGiven ?? Math.max(0,order.amountReceived-order.total)) : 'Sem troco informado')
  }
  const url='https://wa.me/'+phone+'?text='+encodeURIComponent(lines.join('\n'))
  if(location.hostname==='appassets.androidplatform.net') {location.href=url;return}
  const tab=draft||window.open('about:blank','_blank')
  if(tab){tab.opener=null;tab.location.replace(url)}
  else window.dispatchEvent(new CustomEvent('mg:receipt-ready',{detail:{id:order.id,url}}))
}
