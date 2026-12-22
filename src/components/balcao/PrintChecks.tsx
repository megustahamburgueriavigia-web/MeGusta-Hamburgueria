import {useEffect,useState} from 'react'
import type {Order} from '../../types'
import {confirmPaper,paperChecks,printing} from '../../lib/printer'

export function PrintChecks({orders,reprint}:{orders:Order[],reprint:(order:Order)=>void}){
  const [checks,refresh]=useState(paperChecks)
  const [offline,setOffline]=useState(false)
  useEffect(()=>{
    const update=()=>refresh(paperChecks())
    const connected=()=>setOffline(false)
    const lost=()=>setOffline(true)
    window.addEventListener('mg:print-check',update)
    window.addEventListener('mg:printer-online',connected)
    window.addEventListener('mg:printer-offline',lost)
    window.addEventListener('storage',update)
    return ()=>{
      window.removeEventListener('mg:print-check',update)
      window.removeEventListener('mg:printer-online',connected)
      window.removeEventListener('mg:printer-offline',lost)
      window.removeEventListener('storage',update)
    }
  },[])
  const pending=orders.filter(o=>checks.has(o.id)&&!printing(o.id))
  if(!offline&&!pending.length)return null
  return <section role="alert" className="no-print rounded-xl border border-amber-500 bg-amber-950 p-3 text-sm text-amber-100">
    {offline && <div className="flex justify-between gap-2"><strong>A impressora Bluetooth perdeu a conexão. Confira o aparelho.</strong>
      <button onClick={()=>setOffline(false)} className="underline">Ciente</button></div>}
    {!!pending.length && <>
      <strong>Confira as comandas neste aparelho ({pending.length})</strong>
      <p>Veja se a via saiu completa antes de reimprimir. Nenhum pedido será reenviado.</p>
      <div className="max-h-48 overflow-auto divide-y divide-amber-700">
        {pending.map(o=><div key={o.id} className="flex flex-wrap items-center gap-2 py-2">
          <span className="mr-auto">#{o.id} · {o.origin} · {o.status}</span>
          {!o.isRefunded && !['Cancelado','Arquivado'].includes(o.status) &&
            <button className="rounded-lg bg-amber-400 px-3 py-2 font-bold text-black" onClick={()=>reprint(o)}>Segunda via</button>}
          <button className="rounded-lg border px-3 py-2" onClick={()=>confirmPaper(o.id)}>Conferido</button>
        </div>)}
      </div>
    </>}
  </section>
}
