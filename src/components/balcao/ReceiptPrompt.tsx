import {useState,useEffect} from 'react'
import {padOrderId} from '../../lib/printer'

type Draft={id:number,url:string,message?:string}
export default function ReceiptPrompt(){
  const [queue,setQueue]=useState<Draft[]>([])
  useEffect(()=>{
    const ready=(event:Event)=>{
      const draft=(event as CustomEvent<Draft>).detail
      if(/^https:\/\/wa\.me\/55\d{10,11}\?text=/.test(draft.url))
        setQueue(previous=>[...previous.filter(item=>item.id!==draft.id),draft])
    }
    window.addEventListener('mg:receipt-ready',ready)
    return ()=>window.removeEventListener('mg:receipt-ready',ready)
  },[])
  const draft=queue[0]
  if(!draft)return null
  const close=()=>setQueue(previous=>previous.slice(1))
  return <div className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/80 p-4">
    <section role="dialog" aria-modal="true" aria-label="Via do pedido" className="w-full max-w-sm rounded-2xl border border-neutral-700 bg-neutral-900 p-6 text-white space-y-4">
      <h2 className="font-bold text-xl">Via do pedido #{padOrderId(draft.id)}</h2>
      {draft.message && <p className="text-amber-300">{draft.message}</p>}
      <p>Abra a conversa, confira a via e toque em <strong>Enviar</strong> no WhatsApp.</p>
      <a href={draft.url} target="_blank" rel="noopener noreferrer" onClick={close}
        className="block rounded-xl bg-emerald-400 p-3 font-bold text-black text-center">Abrir via no WhatsApp</a>
      <button className="w-full p-2" onClick={close}>Fechar</button>
    </section>
  </div>
}
