import {recordCopy} from './copyLog'
import {deviceDeliveryToken,randomDeliveryToken} from './deliveryToken'
import {supabase} from './supabase'
import {fromOrderRow} from './supabaseServices'
import {autoPrintOrderOnAccept} from './printer'
import type {Order} from '../types'

export async function issueReceipt(order:Order) {
  recordCopy(order.id,"pending")
  const copy = supabase!.functions.invoke('order-copy',{body:{id:order.id}})
    .then(({error,data})=>error ? {message:'Confira a via do cliente. Envio não confirmado.'} : data)
    .catch(()=> ({message:'Envio não confirmado. Confira a conexão.'}))
    .then(result=>{
      recordCopy(order.id,result?.copyStatus||'uncertain')
      return result
    })
  const print = await autoPrintOrderOnAccept(order).catch(()=>({success:false}))
  const result=await copy
  const notice = [print.success ? '' : 'Comanda #'+order.id+' sem confirmação. Confira o papel antes de reimprimir.', result?.message].filter(Boolean)
  if(result?.manual && /^55[1-9]\d{9,10}$/.test(result.manual.phone)) {
    if(confirm('Pedido aceito. '+notice.join(' ')+' Abrir a via no WhatsApp para enviar manualmente?')){
      const link='https://wa.me/'+result.manual.phone+'?text='+encodeURIComponent(result.manual.text)
      if(location.hostname==='appassets.androidplatform.net') location.href=link
      else window.open(link,'_blank','noopener,noreferrer')
    }
  } else if (notice.length) alert('Pedido aceito. '+notice.join(' '))
}

export async function acceptOrder(order:Order,paid:boolean) {
  const {data,error} = await supabase!.from('orders')
    .update({status:'Em Preparação',paid,
      ...(order.origin==='Delivery'?{
        delivery_token:order.clientDeviceToken?await deviceDeliveryToken(order.id,order.clientDeviceToken):randomDeliveryToken(),
        delivery_details:{...order.deliveryDetails,tokenVersion:1}
      }:{}),
      updated_at:new Date().toISOString()})
    .eq('id',order.id).eq('status','Novo').eq('total',order.total).eq('paid',!!order.paid)
    .select().maybeSingle()
  if (error || !data) {
    alert('Pedido alterado ou conexão indisponível. Confira a esteira antes de reimprimir.')
    return
  }
  await issueReceipt({...fromOrderRow(data),customerLabel:order.customerLabel})
}
