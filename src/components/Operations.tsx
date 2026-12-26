import {useEffect,useMemo,useRef,useState} from 'react'
import type {Order,Entregador} from '../types'
import {day,lateOrders,milestone,trips} from '../lib/operations'
import {playOperationsCue} from '../lib/audioAlert'

type Props={orders:Order[],drivers:Entregador[],sound:boolean}
const clock=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Belem',hour:'2-digit',minute:'2-digit'})
const minutes=(n:number)=>n.toLocaleString('pt-BR',{maximumFractionDigits:1})+' min'
const average=(values:number[])=>values.length?values.reduce((a,b)=>a+b,0)/values.length:undefined

export default function Operations({orders,drivers,sound}:Props){
  const [now,tick]=useState(Date.now)
  const notified=useRef(new Map<number,number>())
  const previous=useRef(new Set<number>())
  const [notice,show]=useState('')
  const names=new Map(drivers.map(d=>[d.id,d.name]))
  const name=(id:string)=>names.get(id)||'Entregador '+id.slice(-6)
  useEffect(()=>{
    const refresh=()=>tick(Date.now())
    const timer=setInterval(refresh,10000)
    document.addEventListener('visibilitychange',refresh)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',refresh)}
  },[])
  const late=useMemo(()=>lateOrders(orders,Date.now()),[orders,now])
  useEffect(()=>{
    const current=new Map(late.map(({order,minutes})=>[order.id,milestone(minutes)]))
    const due=late.find(({order,minutes})=>milestone(minutes)>(notified.current.get(order.id)||0))
    notified.current=current
    if(sound && due) playOperationsCue(due.minutes>=60?'urgent':'late')
  },[late,sound])
  useEffect(()=>{
    const done=orders.filter(o=>previous.current.has(o.id) && o.status==='Finalizado' && o.origin==='Delivery')
    previous.current=new Set(orders.filter(o=>o.origin==='Delivery' && ['Novo','Aceito','Em Preparação','Pronto','Saiu para Entrega'].includes(o.status)).map(o=>o.id))
    if(!done.length)return
    show(done.map(o=>'Entregue #'+o.id+' · '+name(o.entregadorId||'')).join(' • '))
    if(sound) playOperationsCue('delivery')
  },[orders,sound])
  useEffect(()=>{
    if(!notice)return
    const timer=setTimeout(()=>show(''),12000)
    return ()=>clearTimeout(timer)
  },[notice])
  return <section className="mb-3 space-y-2 text-sm text-zinc-100">
    {notice && <div role="status" className="rounded-xl bg-emerald-950 text-emerald-200 p-3">{notice}</div>}
    {!!late.length && <div role="alert" className="rounded-xl border border-orange-600/60 bg-zinc-950 p-3">
      <strong>Preparo em atraso ({late.length})</strong>
      <div className="max-h-44 overflow-auto mt-2 space-y-1">
        {late.map(({order:o,minutes:m})=><div key={o.id} className={'rounded-lg px-3 py-2 break-words '+(m>=60?'bg-red-900 text-white font-bold':'bg-amber-950 text-amber-200')}>
          {m>=60?'URGENTE · ':''}{m} min · #{o.id} · {o.origin} · {o.clientName}
          <div className="text-xs">{o.items.map(i=>i.quantity+'× '+i.name).join(' · ')}</div>
        </div>)}
      </div>
    </div>}
  </section>
}

export function DeliveryPerformance({orders,drivers}:Pick<Props,"orders"|"drivers">){
  const [driver,select]=useState('')
  const [from,setFrom]=useState(()=>day(Date.now()))
  const [until,setUntil]=useState('')
  const [open,expand]=useState(false)
  const names=new Map(drivers.map(d=>[d.id,d.name]))
  const name=(id:string)=>names.get(id)||'Entregador '+id.slice(-6)
  const history=useMemo(()=>open?trips(orders):[],[orders,open])
  const ids=[...new Set([...names.keys(),...history.map(t=>t.driver)])]
  const rows=history.filter(t=>(!driver||driver===t.driver)&&t.date>=from&&(!until||t.date<=until))
  const groups=new Map<string,typeof rows>()
  for(const t of rows){
    const key=driver? t.date:t.driver
    if(!groups.has(key))groups.set(key,[])
    groups.get(key)!.push(t)
  }
  const stats=[...groups].map(([key,list])=>({key,count:list.length,
    duration:average(list.map(t=>t.duration))!,
    gap:average(list.flatMap(t=>t.gap===undefined?[]:[t.gap]))}))
  const max=stats.reduce((m,s)=>Math.max(m,s.duration,s.gap||0),1)
  const field='block w-full min-w-0 rounded-lg bg-zinc-800 p-2 mt-1 text-white [color-scheme:dark]'
  return <section className="mb-3 space-y-2 text-sm text-zinc-100">
    <details className="rounded-xl bg-zinc-950 border border-zinc-800" onToggle={e=>expand(e.currentTarget.open)}>
      <summary className="cursor-pointer px-4 py-3 font-semibold text-amber-400">Desempenho das entregas</summary>
      {open && <div className="px-4 pb-4 space-y-3">
        <div className="grid gap-2 sm:grid-cols-3">
          <label>Entregador<select className={field} value={driver} onChange={e=>select(e.target.value)}>
            <option value="">Comparar todos</option>
            {ids.map(id=><option key={id} value={id}>{name(id)}</option>)}
          </select></label>
          <label className="min-w-0">De<input type="date" className={field} value={from} onChange={e=>setFrom(e.target.value)}/></label>
          <label className="min-w-0">Até<input type="date" className={field} value={until} onChange={e=>setUntil(e.target.value)}/></label>
        </div>
        <p>{driver?name(driver)+' por dia':'Médias por entregador'} · {rows.length} entregas</p>
        <p className="text-xs text-zinc-300">Até a confirmação no servidor, sem o retorno à loja. O intervalo considera entregas do mesmo dia e pode incluir espera. Sem internet, a confirmação pode atrasar.</p>
        {!rows.length && <p>{until && until<from?'Confira o período selecionado.':'Sem entregas com horários completos neste período.'}</p>}
        <div className="max-h-72 overflow-auto space-y-4">
          {stats.map(s=><div key={s.key}>
            <strong>{driver?s.key.split('-').reverse().join('/'):name(s.key)} · {s.count} entregas</strong>
            <div className="text-xs mt-2 text-amber-300">Saída até entrega · {minutes(s.duration)}</div>
            <div className="h-2 rounded bg-amber-400" style={{width:s.duration/max*100+'%'}}/>
            <div className="text-xs mt-2 text-sky-300">Entre entregas · {s.gap===undefined?'—':minutes(s.gap)}</div>
            {s.gap!==undefined && <div className="h-2 rounded bg-sky-400" style={{width:s.gap/max*100+'%'}}/>}
          </div>)}
        </div>
        {!!rows.length && <details><summary className="cursor-pointer">Tempos por pedido</summary>
          <div className="max-h-60 overflow-auto divide-y divide-zinc-800">
            {rows.slice().reverse().map(t=><div className="py-2" key={t.id}>#{t.id} · {name(t.driver)} · {t.date.split('-').reverse().join('/')}
              <div>{clock.format(t.start)} → {clock.format(t.end)} · {minutes(t.duration)} · Intervalo {t.gap===undefined?'—':minutes(t.gap)}</div>
            </div>)}
          </div>
        </details>}
      </div>}
    </details>
  </section>
}
