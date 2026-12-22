import {useEffect,useState} from 'react'
import type {Order} from '../types'
import {supabase} from '../lib/supabase'

const channels=['Todos','Delivery','Mesa','Retirada']
function channel(o:Order){
  return o.origin.startsWith('Mesa')?'Mesa':o.origin==='Delivery'?'Delivery':'Retirada'
}
function accepted(o:Order){
  const t=Date.parse(o.acceptedAt||'')
  return Number.isFinite(t)?t:0
}

function Ticket({order:o,now,online}:{key?:number,order:Order,now:number,online:boolean}){
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  const elapsed=accepted(o)?Math.max(0,Math.floor((now-accepted(o))/60000)):null
  const urgent=elapsed!==null&&elapsed>=60
  const late=elapsed!==null&&elapsed>=35
  async function ready(){
    if(!navigator.onLine||busy||!supabase)return
    setBusy(true)
    setError('')
    const controller=new AbortController()
    const timer=setTimeout(()=>controller.abort(),15000)
    try{
      const {data,error}=await supabase.from('orders')
        .update({status:'Pronto',updated_at:new Date().toISOString()})
        .eq('id',o.id).eq('status',o.status).eq('is_refunded',false)
        .select('id').abortSignal(controller.signal).maybeSingle()
      if(error||!data)throw Error()
    }catch{
      setError('Sem confirmação. Confira o pedido atualizado antes de tentar novamente.')
      setBusy(false)
    }finally{
      clearTimeout(timer)
      window.dispatchEvent(new Event('mg:delivery-sync'))
    }
  }
  return <article className={'flex flex-col rounded-2xl border overflow-hidden bg-neutral-900 '+(urgent?'border-red-500':late?'border-amber-500':'border-neutral-700')}>
    <header className={'flex justify-between items-start gap-2 p-4 '+(urgent?'bg-red-900':late?'bg-amber-950':'bg-neutral-800')}>
      <div className="min-w-0 break-words"><h2 className="font-black text-xl">{o.origin}</h2>
        <p className="text-sm font-mono">#{o.id}</p>
        {o.subComandaCode && <p className="text-xs">Comanda {o.subComandaCode}</p>}
      </div>
      <div className="shrink-0 text-right font-bold tabular-nums">
        <p className="text-xs uppercase">{urgent?'Urgente':late?'Atrasado':'Em preparo'}</p>
        <p>{elapsed===null?'Sem horário':elapsed+' min'}</p>
      </div>
    </header>
    <ul className="px-4 divide-y divide-neutral-700 break-words flex-1">
      {o.items.map((item,i)=><li key={i} className="py-3">
        <div className="text-lg font-bold"><span className="text-amber-400">{item.quantity}× </span>{item.name}</div>
        {item.comboDetails && <p>{item.comboDetails.fries?'Batata · ':''}{item.comboDetails.drinkName}</p>}
        {item.addons?.map((a,j)=><p key={j}>+ {a.quantity}× {a.name}</p>)}
        {item.notes && <p className="mt-1 rounded-lg bg-amber-200 p-2 font-bold text-amber-950">{item.notes}</p>}
      </li>)}
    </ul>
    {o.obs && <p className="mx-4 mb-2 text-amber-200 break-words">Obs. {o.obs}</p>}
    {error && <p role="alert" className="px-4 text-red-300">{error}</p>}
    <button disabled={busy||!online} onClick={ready} className="m-4 mt-2 rounded-xl py-3 bg-emerald-400 text-black font-bold disabled:opacity-50">
      {busy?'Atualizando…':online?'Marcar como pronto':'Sem internet'}
    </button>
  </article>
}

export default function Kitchen({orders,online}:{orders:Order[],online:boolean}){
  const [now,tick]=useState(Date.now)
  const [filter,choose]=useState('Todos')
  useEffect(()=>{
    const refresh=()=>tick(Date.now())
    const timer=setInterval(refresh,10000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const queue=orders.filter(o=>!o.isRefunded&&['Aceito','Em Preparação'].includes(o.status))
    .sort((a,b)=>accepted(a)-accepted(b)||a.id-b.id)
  const visible=queue.filter(o=>filter==='Todos'||channel(o)===filter)
  return <section aria-label="Fila da cozinha" className="space-y-4">
    <h1 className="text-2xl font-black">Cozinha · {visible.length} em preparo</h1>
    <div className="flex flex-wrap gap-2">
      {channels.map(c=><button key={c} onClick={()=>choose(c)} aria-pressed={filter===c}
        className={'rounded-full px-4 py-2 text-sm font-bold '+(filter===c?'bg-amber-400 text-black':'bg-neutral-800')}>
        {c} · {queue.filter(o=>c==='Todos'||channel(o)===c).length}</button>)}
    </div>
    {!visible.length && <p role="status" className="rounded-xl border border-neutral-800 p-6 text-center">Nenhuma comanda em preparo neste filtro.</p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {visible.map(order=><Ticket key={order.id} order={order} now={now} online={online}/>)}
    </div>
  </section>
}
