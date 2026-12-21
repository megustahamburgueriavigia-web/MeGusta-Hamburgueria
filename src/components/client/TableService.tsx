import React,{useEffect,useRef,useState} from 'react'
import type {Order} from '../../types'
import {supabase} from '../../lib/supabase'
import {refreshVisible} from '../../lib/refresh'
import {getOrCreateClientDeviceToken} from '../../lib/storage'
import {formatCurrency,padOrderId} from '../../lib/printer'
import {Bell} from 'lucide-react'

type Ticket=Pick<Order,'id'|'status'|'total'|'items'>
type Account={bill:boolean,canUndo:boolean,orders:Ticket[]}
const empty:Account={bill:false,canUndo:false,orders:[]}
const label=(o:Ticket)=>o.status==='Pronto'?'Pronto · Em mesa':o.status==='Novo'?'Aguardando aceite':'Aceito · Em preparo'

export function TableService({number,revision,hasCart,onBill}:{
  number:string,revision:number,hasCart:boolean,onBill:(bill:boolean)=>void
}){
  const [account,setAccount]=useState(empty)
  const [notice,notify]=useState('')
  const [busy,setBusy]=useState(false)
  const [offline,setOffline]=useState(false)
  const [change,refresh]=useState(0)
  const previous=useRef<Account|null>(null)
  const {orders,bill,canUndo}=account
  const total=orders.reduce((sum,o)=>sum+Math.round(o.total*100),0)/100
  useEffect(()=>{
    if(!notice) return
    const timer=setTimeout(()=>notify(''),6500)
    return ()=>clearTimeout(timer)
  },[notice])
  useEffect(()=>{
    if(revision) notify('Pedido enviado ao balcão. Você pode continuar no cardápio.')
  },[revision])
  useEffect(()=>{
    const lost=()=>setOffline(true)
    window.addEventListener('offline',lost)
    const stop=refreshVisible(async signal=>{
      const {data,error}=await supabase!.rpc('table_service',{
        p_number:number,p_token:getOrCreateClientDeviceToken()
      }).abortSignal(signal)
      if(error) throw error
      if(signal.aborted) return 5000
      const next:Account=data??empty
      const old=previous.current
      const messages:string[]=[]
      for(const o of next.orders){
        const before=old?.orders.find(x=>x.id===o.id)
        if(o.status!=='Novo' && before?.status!==o.status)
          messages.push('Pedido #'+padOrderId(o.id)+' · '+label(o))
      }
      if(messages.length) notify(messages.join(' • '))
      else if(old?.orders.length && !next.orders.length) notify('Atendimento encerrado. Não há pedidos em aberto.')
      previous.current=next
      setAccount(next)
      onBill(next.bill)
      return next.orders.length ? 3000 : 15000
    },ok=>setOffline(!ok))
    return ()=>{stop();window.removeEventListener('offline',lost)}
  },[number,revision,change,onBill])

  async function act(ticket?:Ticket){
    if(busy) return
    if(!ticket && !bill && hasCart) return notify('Há produtos no carrinho. Envie ou retire os itens antes de solicitar a conta.')
    const prompt=ticket?'Cancelar o pedido #'+padOrderId(ticket.id)+'?':
      bill?'Cancelar a solicitação e continuar consumindo?':'Solicitar a conta ao balcão?'
    if(!window.confirm(prompt)) return
    setBusy(true)
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),12000)
    try{
      const device=getOrCreateClientDeviceToken()
      const {data,error}=await (ticket
        ? supabase!.rpc('cancel_pending',{order_number:ticket.id,device})
        : supabase!.rpc(bill?'undo_table_bill':'request_table_bill',{p_number:number,p_token:device})
      ).abortSignal(controller.signal)
      if(error || data!==true) throw Error()
      if(!ticket) {
        setAccount(a=>({...a,bill:!bill,canUndo:!bill}))
        onBill(!bill)
      }
      notify(ticket?'Pedido cancelado.':bill?'Solicitação cancelada. A mesa continua aberta.':'Conta solicitada. Aguarde o atendimento.')
    } catch {notify('Ação não confirmada. Confira a mesa com o balcão.')}
    finally {clearTimeout(timer);setBusy(false);refresh(v=>v+1)}
  }

  return <section className="rounded-2xl border border-amber-500/30 bg-[#1b1712] p-4 space-y-3">
    <div className="flex justify-between items-center gap-2">
      <h2 className="text-xl font-black text-amber-400">Mesa {number}</h2>
      {orders.length>0 && <span className="text-right text-xs text-neutral-300">Seu consumo <strong className="block text-lg text-white">{formatCurrency(total)}</strong></span>}
    </div>
    {offline && <p role="alert" className="text-amber-300 text-sm">Sem atualização. Confira a conexão.</p>}
    {orders.map(o=><details key={o.id} className="border-t border-white/10 pt-2 text-sm">
      <summary className="cursor-pointer py-1 font-bold">#{padOrderId(o.id)} · <span className={o.status==='Pronto'?'text-emerald-400':'text-amber-200'}>{label(o)}</span> · {formatCurrency(o.total)}</summary>
      {o.items.map((item,i)=><p key={i} className="text-neutral-300 py-1">{item.quantity}× {item.name}</p>)}
      {o.status!=='Pronto' && <button disabled={busy||offline} className="text-red-300 py-3 font-semibold" onClick={()=>act(o)}>Cancelar pedido</button>}
    </details>)}
    {bill && <p className="text-amber-300 text-sm">Conta solicitada. {canUndo?'Cancele a solicitação para pedir mais.':'Fale com o balcão para pedir mais.'}</p>}
    {orders.length>0 && (!bill||canUndo) && <button disabled={busy||offline} onClick={()=>act()}
      className="flex items-center justify-center gap-2 w-full rounded-xl bg-amber-400 text-black font-bold py-3 disabled:opacity-50">
      <Bell size={18}/>{busy?'Aguarde…':bill?'Cancelar solicitação da conta':'Solicitar a conta'}
    </button>}
    {notice && <div role="status" className="pointer-events-none fixed top-3 inset-x-3 z-[150] mx-auto max-w-md rounded-xl bg-amber-300 px-4 py-3 text-center font-bold text-black shadow-xl">{notice}</div>}
  </section>
}
