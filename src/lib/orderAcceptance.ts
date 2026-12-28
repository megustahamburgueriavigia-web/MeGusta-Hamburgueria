import {pendingReceipt} from './pendingReceipt'
import {pendingReservation} from './arrivalPrint'
import {deviceDeliveryToken,randomDeliveryToken} from './deliveryToken'
import {supabase} from './supabase'

import type {Order} from '../types'

const android=location.hostname==='appassets.androidplatform.net'
function openDraft(order:Order){
  if(android || !(order.clientPhone||order.deliveryDetails?.phone))return null
  try{
    const tab=window.open('about:blank','_blank')
    if(tab){
      tab.opener=null
      tab.document.title='Me Gusta • WhatsApp'
      tab.document.body.textContent='Preparando a via do pedido para o WhatsApp…'
    }
    return tab
  }catch{return null}
}

async function issueReceipt(order:Order,tab:Window|null) {
  if(!order.deliveryDetails?.whatsappConsent && (order.clientPhone||order.deliveryDetails?.phone)) return pendingReceipt(order,tab)
  const result=await supabase!.functions.invoke('order-copy',{body:{id:order.id,action:'manual-copy'}})
    .then(({error,data})=>error ? null : data).catch(()=>null)
  const manual=result?.manual
  if(manual && /^55[1-9]\d{9,10}$/.test(manual.phone) && manual.text){
    const url='https://wa.me/'+manual.phone+'?text='+encodeURIComponent(manual.text)
    if(result.copyStatus==='manual' && !result.message){
      if(android){location.href=url;return}
      if(tab && !tab.closed){
        try{tab.location.replace(url);return}catch{}
      }
    }
    tab?.close()
    window.dispatchEvent(new CustomEvent('mg:receipt-ready',{detail:{id:order.id,url,message:result.message}}))
    return
  }
  tab?.close()
  if(!result) alert('Via sem confirmação. Confira o WhatsApp e use “Via no WhatsApp” no pedido para recuperar a mensagem.')
  else if(result.message) alert(result.message)
}

export function reopenReceipt(order:Order){
  return issueReceipt(order,openDraft(order))
}

export async function acceptOrder(order:Order,paid:boolean) {
  try {
  await pendingReservation(order.id)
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
  }catch{
    alert('Verifique o status do pedido antes de repetir.')
  }
}
