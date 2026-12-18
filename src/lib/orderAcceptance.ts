import {deviceDeliveryToken,randomDeliveryToken} from './deliveryToken'
import {supabase} from './supabase'
import {fromOrderRow} from './supabaseServices'
import {autoPrintOrderOnAccept} from './printer'
import type {Order} from '../types'

export async function issueReceipt(order:Order) {
  const copy = supabase!.functions.invoke('order-copy',{body:{id:order.id}})
    .then(({error,data})=>error ? 'Confira a via do cliente. Envio não confirmado.' : data?.message)
    .catch(()=> 'Envio não confirmado. Confira a conexão.')
  const print = await autoPrintOrderOnAccept(order).catch(()=>({success:false}))
  const notice = [print.success ? '' : 'Reimprima a comanda no balcão.', await copy].filter(Boolean)
  if (notice.length) alert('Pedido aceito. '+notice.join(' '))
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
  await issueReceipt(fromOrderRow(data))
}
