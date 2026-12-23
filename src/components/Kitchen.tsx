import {padOrderId} from '../lib/printer'
import {useEffect,useState} from 'react'
import type {Order} from '../types'
import {supabase} from '../lib/supabase'
import {refreshVisible} from '../lib/refresh'
import {fromOrderRow} from '../lib/supabaseServices'

const channels=['Todos','Delivery','Mesa','Retirada']
function channel(o:Order){
  return o.origin.startsWith('Mesa')?'Mesa':o.origin==='Delivery'?'Delivery':'Retirada'
}
function accepted(o:Order){
  const t=Date.parse(o.acceptedAt||o.createdAt||'')
  return Number.isFinite(t)?t:0
}

function group(o:Order,now:number){
  if(o.status==='Pronto')return 'Prontos'
  if(accepted(o) && now-accepted(o)>=35*60000)return 'Atrasados'
  return o.status==='Novo'?'Novos':'Em preparo'
}
function Ticket({order:o,now}:{key?:number,order:Order,now:number}){
  const elapsed=accepted(o)?Math.max(0,Math.floor((now-accepted(o))/60000)):null
  const late=group(o,now)==='Atrasados'
  const urgent=late && elapsed!==null && elapsed>=60
  const ready=o.status==='Pronto'
  const fresh=o.status==='Novo'
  return <article className={'flex flex-col rounded-2xl border overflow-hidden bg-neutral-900 '+(urgent?'border-red-500':late?'border-amber-500':'border-neutral-700')}>
    <header className={'flex justify-between items-start gap-2 p-4 '+(urgent?'bg-red-900':late?'bg-amber-950':ready?'bg-emerald-900':fresh?'bg-blue-900':'bg-neutral-800')}>
      <div className="min-w-0 break-words"><h2 className="font-black text-xl">{o.origin}</h2>
        <p className="text-xl font-mono font-black">#{padOrderId(o.id)}</p>
        {late && fresh && <p>Novo · aguardando aceite</p>}
        {o.subComandaCode && <p className="text-xs">Comanda {o.subComandaCode}</p>}
      </div>
      <div className="shrink-0 text-right font-bold tabular-nums">
        <p className="text-xs uppercase">{urgent?'Urgente':late?'Atrasado':ready?'Pronto':fresh?'Novo':'Em preparo'}</p>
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
  const queue=orders.filter(o=>!o.isRefunded&&['Novo','Aceito','Em Preparação','Pronto'].includes(o.status))
    .sort((a,b)=>accepted(a)-accepted(b)||a.id-b.id)
  const [stage,setStage]=useState('Fila completa')
  const visible=queue.filter(o=>stage==='Fila completa'||group(o,now)===stage).filter(o=>filter==='Todos'||channel(o)===filter)
  const stages=['Fila completa','Atrasados','Novos','Em preparo','Prontos']
  visible.sort((a,b)=>stages.indexOf(group(a,now))-stages.indexOf(group(b,now)))
  return <section aria-label="Fila da cozinha"  className="space-y-4">
    <div className="flex flex-wrap gap-3 items-center justify-between">
      <h1 className="text-2xl font-black">Cozinha · Painel de chamada</h1>
      <span className={online?'text-emerald-300':'text-amber-300'}>{online?'Somente leitura · '+new Date(now).toLocaleTimeString('pt-BR',{hour:'2-digit',minute:'2-digit'}):'Sem atualização · confira a conexão'}</span>
    </div>
    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
      {stages.map(label=><button key={label} onClick={()=>setStage(label)} aria-pressed={stage===label}
        className={'p-3 rounded-xl text-left font-bold bg-neutral-900 border '+(stage===label?'border-amber-400':'border-neutral-700')}>
        {label}<span className={'block text-3xl tabular-nums '+(label==='Atrasados'?'text-red-400':label==='Prontos'?'text-emerald-400':label==='Novos'?'text-blue-300':'text-amber-300')}>{queue.filter(o=>(filter==='Todos'||channel(o)===filter)&&(label==='Fila completa'||group(o,now)===label)).length}</span></button>)}
    </div>
    <div className="flex flex-wrap gap-2">
      {channels.map(c=><button key={c} onClick={()=>choose(c)} aria-pressed={filter===c}
        className={'rounded-full px-4 py-2 text-sm font-bold '+(filter===c?'bg-amber-400 text-black':'bg-neutral-800')}>
        {c} · {queue.filter(o=>c==='Todos'||channel(o)===c).length}</button>)}
    </div>
    {!visible.length && <p role="status" className="rounded-xl border border-neutral-800 p-6 text-center">Nenhuma comanda neste filtro.</p>}
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
      {visible.map(order=><Ticket key={order.id} order={order} now={now}/>)}
    </div>
  </section>
}

export function KitchenScreen({logout}:{logout:()=>void}){
  const [queue,setQueue]=useState<Order[]>([])
  const [live,setLive]=useState(false)
  useEffect(()=>refreshVisible(async signal=>{
    const {data,error}=await supabase!.rpc('kitchen_queue').abortSignal(signal)
    if(error||!Array.isArray(data))throw Error()
    if(!signal.aborted)setQueue(data.map(fromOrderRow))
    return 4000
  },setLive),[])
  return <main className="min-h-screen bg-neutral-950 text-white p-4 sm:p-8">
    <div className="mb-5 flex items-center justify-between"><b className="text-amber-400">ME GUSTA</b>
    <button onClick={logout} className="rounded-lg border border-neutral-700 px-4 py-2">Sair</button></div>
    <Kitchen orders={queue} online={live}/>
  </main>
}
