import {useEffect,useState,useRef} from 'react'
import {supabase} from './supabase'
import type {Order} from '../types'

type Entry = {id:number,token:string,time:string,conflict?:boolean}
const prefix=(id:string)=>'mg:delivery:1:'+id+':'
const key=(id:string,item:Entry)=>prefix(id)+item.id+':'+item.token
function read(id:string):Entry[]{
  return Object.keys(localStorage).filter(k=>k.startsWith(prefix(id))).flatMap(k=>{
    try {
      const item=JSON.parse(localStorage.getItem(k) || 'null')
      return item && key(id,item)===k && Number.isSafeInteger(item.id) ? [item] : []
    } catch {return []}
  })
}

// Older installations still use the restricted assigned-order update policy.
// Never fall back on a permission denial or a failed token check.
async function confirm(courier:string,item:Entry,signal:AbortSignal) {
  const db=supabase!
  const rpc=await db.rpc('confirm_delivery',{
    p_id:item.id,p_token:item.token,p_time:item.time
  }).abortSignal(signal)
  if(rpc.error?.code!=='PGRST202') return rpc
  const result=await db.from('orders')
    .update({status:'Finalizado',paid:true,delivered_at:item.time,updated_at:new Date().toISOString()})
    .eq('id',item.id).eq('entregador_id',courier).eq('delivery_token',item.token)
    .eq('origin','Delivery').eq('status','Saiu para Entrega').eq('is_refunded',false)
    .select('id').abortSignal(signal).maybeSingle()
  if(result.error || result.data) return {...result,data:result.data?'confirmed':null}
  // A lost response can mean the previous attempt already succeeded.
  const prior=await db.from('orders').select('id')
    .eq('id',item.id).eq('entregador_id',courier).eq('delivery_token',item.token)
    .eq('origin','Delivery').eq('status','Finalizado').eq('paid',true).eq('is_refunded',false)
    .abortSignal(signal).maybeSingle()
  return {...prior,data:prior.data?'confirmed':'conflict'}
}

export function useDeliveryQueue(id:string) {
  const [entries,setEntries]=useState<Entry[]>(()=>{try{return read(id)}catch{return []}})
  const [notice,setNotice]=useState('')
  const wake=useRef(()=>{})
  useEffect(()=>{
    let active=true, running=false, again=false, delay=2000
    let refresh=false
    let timer:ReturnType<typeof setTimeout>
    const controller=new AbortController()
    function schedule(){
      if(!active) return
      clearTimeout(timer)
      if(running){again=true;return}
      timer=setTimeout(sync,0)
    }
    async function sync(){
      if(!active || running) return
      running=true
      try {
        const queue=read(id)
        setEntries(queue)
        if(!navigator.onLine || !queue.some(x=>!x.conflict)) return
        const {data:{session}}=await supabase!.auth.getSession()
        if(session?.user.id!==id) {
          if(active) setNotice('Entre novamente com o mesmo usuário para sincronizar.')
          return
        }
        for(const item of queue) {
          if(item.conflict || !active || !navigator.onLine) continue
          const timeout=new AbortController()
          const abort=()=>timeout.abort()
          controller.signal.addEventListener('abort',abort)
          const limit=setTimeout(abort,15000)
          try {
            const {data,error,status}=await confirm(id,item,timeout.signal)
            if(!active) return
            if(error || !['confirmed','conflict'].includes(data)) {
              if(status===401 || status===403) setNotice('Entre novamente com o mesmo usuário para sincronizar.')
              break
            }
            if(data==='confirmed'){
              localStorage.removeItem(key(id,item))
              setNotice('Entrega #'+item.id+' confirmada pelo servidor.')
              refresh=true
            } else {
              localStorage.setItem(key(id,item),JSON.stringify({...item,conflict:true}))
            }
            setEntries(read(id))
            delay=2000
          } finally {
            clearTimeout(limit)
            controller.signal.removeEventListener('abort',abort)
          }
        }
      } catch {
        if(active) setNotice('Falha ao sincronizar. Confira a conexão e o armazenamento.')
      } finally {
        if(active && refresh){
          refresh=false
          window.dispatchEvent(new Event('mg:delivery-sync'))
        }
        running=false
        if(active && again){again=false;schedule()}
        else if(active && navigator.onLine) {
          try {
            if(read(id).some(x=>!x.conflict)){
              timer=setTimeout(sync,delay)
              delay=Math.min(60000,delay*2)
            }
          } catch {}
        }
      }
    }
    wake.current=schedule
    schedule()
    const events=['online','pageshow','focus','storage']
    events.forEach(e=>window.addEventListener(e,schedule))
    document.addEventListener('visibilitychange',schedule)
    return ()=>{
      active=false
      controller.abort()
      clearTimeout(timer)
      events.forEach(e=>window.removeEventListener(e,schedule))
      document.removeEventListener('visibilitychange',schedule)
    }
  },[id])
  function enqueue(order:Order,token:string) {
    if(order.entregadorId!==id || order.status!=='Saiu para Entrega' || !/^\d{4}$/.test(token) || token!==order.deliveryToken) return false
    const time=new Date().toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit',timeZone:'America/Belem',hourCycle:'h23'})
    const item={id:order.id,token,time}
    try {
      const name=key(id,item)
      if(!localStorage.getItem(name)) localStorage.setItem(name,JSON.stringify(item))
      setEntries(read(id))
      setNotice('')
      wake.current()
      return true
    } catch { return false }
  }
  function acknowledge(item:Entry){
    if(!item.conflict) return
    localStorage.removeItem(key(id,item))
    setEntries(read(id))
  }
  return {entries,notice,enqueue,acknowledge,retry:()=>wake.current()}
}
