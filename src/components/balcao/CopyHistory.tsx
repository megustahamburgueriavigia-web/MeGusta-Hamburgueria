import {useState,useEffect} from 'react'
import {copyHistory,copyStates} from '../../lib/copyLog'
export default function CopyHistory(){
  const [rows,refresh]=useState(copyHistory)
  useEffect(()=>{
    const update=()=>refresh(copyHistory())
    window.addEventListener('storage',update)
    window.addEventListener('mg:copies',update)
    return ()=>{
      window.removeEventListener('storage',update)
      window.removeEventListener('mg:copies',update)
    }
  },[])
  if(!rows.length)return null
  return <details className="no-print rounded-xl border border-neutral-800 bg-neutral-900 p-3 text-sm">
    <summary className="cursor-pointer text-emerald-300">WhatsApp · cópias dos pedidos</summary>
    <p className="py-2 text-xs text-neutral-300">Últimas 30 tentativas neste aparelho. A aceitação pela API não confirma a entrega ao cliente.</p>
    <ol className="max-h-52 overflow-auto divide-y divide-neutral-700">{rows.map(row=>
      <li key={row.id} className="py-2">#{row.id} · {new Date(row.time).toLocaleString('pt-BR')}
        <div className={row.state==='accepted'?'text-emerald-300':'text-amber-300'}>{copyStates[row.state]}</div>
      </li>)}</ol>
  </details>
}
