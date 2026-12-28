import React,{useEffect,useRef,useState} from 'react'
import {generatePixPayload} from '../../lib/pix'
import type {Table,Order} from '../../types'
import {supabase} from '../../lib/supabase'
import {refreshVisible} from '../../lib/refresh'
import {getOrCreateClientDeviceToken} from '../../lib/storage'
import {formatCurrency,padOrderId} from '../../lib/printer'
import {Bell} from 'lucide-react'

type Ticket=Pick<Order,'id'|'status'|'total'|'items'>
type Account={locked?:boolean,payment?:Table["billPayment"],pix?:{chave:string,nome:string},bill:boolean,canUndo:boolean,orders:Ticket[]}
const empty:Account={bill:false,canUndo:false,orders:[]}
const label=(o:Ticket)=>o.status==='Pronto'?'Pronto · Em mesa':o.status==='Novo'?'Aguardando aceite':'Aceito · Em preparo'

export function TableService({number,revision,hasCart,onBill}:{
  number:string,revision:number,hasCart:boolean,onBill:(bill:boolean)=>void
}){
  const [account,setAccount]=useState(empty)
  const [choosing,choose]=useState(false)
  const [method,pick]=useState('')
  const [cash,setCash]=useState('')
  const [notice,notify]=useState('')
  const [busy,setBusy]=useState(false)
  const [offline,setOffline]=useState(false)
  const [change,refresh]=useState(0)
  const previous=useRef<Account|null>(null)
  const {orders,bill,canUndo}=account
  const total=orders.reduce((sum,o)=>sum+Math.round(o.total*100),0)/100
  const cents=Math.round(total*100)
  const tender=/^[0-9]{1,8}([,.][0-9]{1,2})?$/.test(cash)?Math.round(Number(cash.replace(',','.'))*100):0
  let code=''
  if(bill && account.payment?.method==='PIX' && account.payment.total===cents && account.pix && orders.length){
    try{code=generatePixPayload(account.pix.chave,account.pix.nome,'VIGIA',total,'M'+number+'P'+orders[0].id)}
    catch{code=''}
  }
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
      // Only exit a table this tab actually occupied. An unused QR also returns null.
      const visit='mg:table-visit:'+number
      let occupied=!!old?.orders.length || revision>0
      try {
        occupied ||= sessionStorage.getItem(visit)==='active'
        if(next.orders.length) sessionStorage.setItem(visit,'active')
      } catch {}
      if(occupied && !next.orders.length && (data===null || next.locked || !next.bill)){
        try {
          sessionStorage.removeItem(visit)
          localStorage.removeItem('clientCart:Mesa '+number)
        } catch {}
        window.location.replace('/cardapio/')
        return 15000
      }
      const messages:string[]=[]
      for(const o of next.orders){
        const before=old?.orders.find(x=>x.id===o.id)
        if(o.status!=='Novo' && before?.status!==o.status)
          messages.push('Pedido #'+padOrderId(o.id)+' · '+label(o))
      }
      if(messages.length) notify(messages.join(' • '))
      previous.current=next
      setAccount(next)
      onBill(!!(next.bill||next.locked))
      if(next.bill || !next.orders.length) choose(false)
      return next.orders.length ? 3000 : 15000
    },ok=>setOffline(!ok))
    return ()=>{stop();window.removeEventListener('offline',lost)}
  },[number,revision,change,onBill])

  async function act(ticket?:Ticket){
    if(busy) return
    if(!ticket && !bill && hasCart) return notify('Há produtos no carrinho. Envie ou retire os itens antes de solicitar a conta.')
    if(!ticket && !bill && !choosing){pick('');setCash('');choose(true);return}
    const prompt=ticket?'Cancelar o pedido #'+padOrderId(ticket.id)+'?':
      bill?'Cancelar a solicitação e continuar consumindo?':'Solicitar a conta ao balcão?'
    if((ticket||bill) && !window.confirm(prompt)) return
    setBusy(true)
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),12000)
    try{
      const device=getOrCreateClientDeviceToken()
      const {data,error}=await (ticket
        ? supabase!.rpc('cancel_pending',{order_number:ticket.id,device})
        : !bill ? supabase!.rpc('request_table_payment',{p_number:number,p_token:device,p_method:method,p_cents:method==='Dinheiro'?tender:null,p_total:cents})
        : supabase!.rpc('undo_table_bill',{p_number:number,p_token:device})
      ).abortSignal(controller.signal)
      if(error || data!==true) throw Error()
      if(!ticket) {
        choose(false);setAccount(a=>({...a,payment:undefined,pix:undefined,bill:!bill,canUndo:!bill}))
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
    {account.locked && <p role="alert">Mesa ocupada por outro dispositivo. Procure o balcão.</p>}
    {offline && <p role="alert" className="text-amber-300 text-sm">Sem atualização. Confira a conexão.</p>}
    {orders.map(o=><details key={o.id} className="border-t border-white/10 pt-2 text-sm">
      <summary className="cursor-pointer py-1 font-bold">#{padOrderId(o.id)} · <span className={o.status==='Pronto'?'text-emerald-400':'text-amber-200'}>{label(o)}</span> · {formatCurrency(o.total)}</summary>
      {o.items.map((item,i)=><p key={i} className="text-neutral-300 py-1">{item.quantity}× {item.name}</p>)}
      {o.status!=='Pronto' && <button disabled={busy||offline} className="text-red-300 py-3 font-semibold" onClick={()=>act(o)}>Cancelar pedido</button>}
    </details>)}
    {bill && <p className="text-amber-300 text-sm">Conta solicitada. {canUndo?'Cancele a solicitação para pedir mais.':'Fale com o balcão para pedir mais.'}</p>}
    {bill && account.payment && <div className="space-y-2 text-sm">
      <strong>{account.payment.method==='Balcão'?'Pague no balcão':account.payment.method} · {formatCurrency(total)}</strong>
      {account.payment.method==='PIX' && (code && !offline ? <>
        <p>Pix Copia e Cola · Confira o destinatário e o valor antes de pagar.</p>
        <textarea readOnly aria-label="Pix Copia e Cola" className="w-full bg-black p-2 rounded-lg" value={code} onFocus={e=>e.target.select()}/>
        <button className="w-full bg-emerald-700 py-3 rounded-xl font-bold" onClick={async()=>{
          try{await navigator.clipboard.writeText(code);notify('Código Pix copiado. Cole no aplicativo do banco.')}
          catch{notify('Toque no código acima e selecione Copiar.')}
        }}>Copiar código Pix</button>
      </>:<p>Pix indisponível. Confira com o balcão.</p>)}
      <p>O balcão confirma o recebimento. Se já pagou, aguarde a baixa.</p>
    </div>}
    {choosing && !bill && orders.length>0 && <fieldset disabled={busy} className="space-y-2">
      <legend className="font-bold">Como deseja pagar?</legend>
      {['PIX','Dinheiro','Cartão de Crédito','Cartão de Débito','Balcão'].map(m=>
        <label key={m} className="flex items-center gap-3 bg-black/40 rounded-xl p-3">
          <input type="radio" name="formaMesa" checked={method===m} onChange={()=>pick(m)} className="accent-amber-400"/>
          {m==='Balcão'?'Pagar no balcão':m}
        </label>)}
      {method==='Dinheiro' && <label className="block">Quanto vai entregar em dinheiro?
        <input inputMode="decimal" value={cash} onChange={e=>setCash(e.target.value.trim())} placeholder="R$ 0,00" className="block w-full bg-black p-3 rounded-lg"/>
        {cash && tender<cents && <span>Informe pelo menos {formatCurrency(total)}.</span>}
        {tender>cents && <span>Troco de {formatCurrency((tender-cents)/100)}</span>}
      </label>}
      <button className="py-2 underline" onClick={()=>choose(false)}>Voltar</button>
    </fieldset>}
    {orders.length>0 && (!bill||canUndo) && <button disabled={busy||offline||(!bill&&choosing&&(!method||(method==='Dinheiro'&&tender<cents)))} onClick={()=>act()}
      className="flex items-center justify-center gap-2 w-full rounded-xl bg-amber-400 text-black font-bold py-3 disabled:opacity-50">
      <Bell size={18}/>{busy?'Aguarde…':bill?'Cancelar solicitação da conta':choosing?'Confirmar solicitação':'Solicitar a conta'}
    </button>}
    {notice && <div role="status" className="pointer-events-none fixed top-3 inset-x-3 z-[150] mx-auto max-w-md rounded-xl bg-amber-300 px-4 py-3 text-center font-bold text-black shadow-xl">{notice}</div>}
  </section>
}
