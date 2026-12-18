import {supabase} from './supabase'
import type {Order} from '../types'

export async function confirmDelivery(id:number,token:string,time:string,signal:AbortSignal,courier?:string){
  const db=supabase!
  const item={id,token,time}
  const rpc=await db.rpc('confirm_delivery',{p_id:id,p_token:token,p_time:time}).abortSignal(signal)
  if(rpc.error?.code!=='PGRST202')return rpc
  const result=await db.from('orders')
    .update({status:'Finalizado',paid:true,delivered_at:item.time,updated_at:new Date().toISOString()})
    .eq('id',item.id).match(courier?{entregador_id:courier}:{}).eq('delivery_token',item.token)
    .eq('origin','Delivery').eq('status','Saiu para Entrega').eq('is_refunded',false)
    .select('id').abortSignal(signal).maybeSingle()
  if(result.error || result.data) return {...result,data:result.data?'confirmed':null}
  // A lost response can mean the previous attempt already succeeded.
  const prior=await db.from('orders').select('id')
    .eq('id',item.id).match(courier?{entregador_id:courier}:{}).eq('delivery_token',item.token)
    .eq('origin','Delivery').eq('status','Finalizado').eq('paid',true).eq('is_refunded',false)
    .abortSignal(signal).maybeSingle()
  return {...prior,data:prior.data?'confirmed':'conflict'}
}

export async function closeFromCounter(order:Order,token:string) {
  if(!/^\d{4}$/.test(token) || token!==order.deliveryToken || order.status!=='Saiu para Entrega')
    return 'Informe os quatro dígitos corretos apresentados pelo cliente.'
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try {
    const time=new Date().toLocaleTimeString('pt-BR',{timeZone:'America/Belem',hour:'2-digit',minute:'2-digit',hourCycle:'h23'})
    const {data,error}=await confirmDelivery(order.id,token,time,controller.signal)
    if(error || data!=='confirmed') return 'Baixa não confirmada. Confira o pedido e a conexão.'
    window.dispatchEvent(new Event('mg:delivery-sync'))
    return ''
  } catch { return 'Sem confirmação do servidor. Confira o pedido antes de tentar novamente.' }
  finally {clearTimeout(timeout)}
}
