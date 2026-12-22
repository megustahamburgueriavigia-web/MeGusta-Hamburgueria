import {useState} from 'react'
import type {CaixaRecord,Entregador,Order,User} from '../types'
import {cashByDriver,cents} from '../lib/shift'
import {formatCurrency} from '../lib/printer'

type Props={shift:CaixaRecord,orders:Order[],drivers:Entregador[],operator:User,
  save:(next:CaixaRecord)=>Promise<boolean>}
const money=(n:number)=>formatCurrency(n/100)
export default function CashHandoffs({shift,orders,drivers,operator,save}:Props){
  const [busy,setBusy]=useState(false)
  const rows=cashByDriver(orders,shift)
  const pending=rows.reduce((n,r)=>n+Math.max(0,r.balance),0)
  return <details className="rounded-xl border border-neutral-700 bg-neutral-900 p-4 text-sm text-white">
    <summary className="cursor-pointer text-amber-400 font-bold">Acerto dos entregadores · {money(pending)} a receber</summary>
    <p className="my-3 text-xs text-neutral-300">Entregas finalizadas em dinheiro neste turno. O repasse não conta como nova venda. Confira pagamentos anteriores à saída em pedidos antigos.</p>
    {!rows.length && <p>Nenhum repasse neste turno.</p>}
    {rows.map(row=>{
      const name=drivers.find(d=>d.id===row.driver)?.name||row.driver||'Sem entregador identificado'
      return <section key={row.driver} className="space-y-2 border-t border-neutral-700 py-3 break-words">
        <strong>{name} · {row.ids.length} entregas</strong>
        <p>Previsto {money(row.expected)} · Recebido {money(row.received)}</p>
        <p className={row.balance?'text-amber-300':'text-green-400'}>{row.balance>0?'Falta '+money(row.balance):row.balance<0?'Sobra '+money(-row.balance):'Conferido'}</p>
        <details><summary className="cursor-pointer">Pedidos e repasses</summary>
          <p>{row.ids.map(id=>'#'+id).join(' · ')}</p>
          {row.receipts.map(r=><p key={r.time}>{new Date(r.time).toLocaleString('pt-BR')} · {r.operator} · {money(r.amountCents)}</p>)}
        </details>
        {row.driver && row.balance>0 && <form className="flex gap-2 flex-wrap" onSubmit={async e=>{
          e.preventDefault()
          const form=e.currentTarget
          const value=cents(Number(new FormData(form).get('value')))
          if(busy||!Number.isSafeInteger(value)||value<=0)return
          if(!confirm('Registrar '+money(value)+' de '+name+'?'+(value>row.balance?' O valor supera o saldo previsto.':'')))return
          setBusy(true)
          try{
            const receipt={driver:row.driver,amountCents:value,time:new Date().toISOString(),operator:operator.name}
            if(await save({...shift,handoffs:[...shift.handoffs||[],receipt]}))form.reset()
          }finally{setBusy(false)}
        }}>
          <input required name="value" type="number" min="0.01" step="0.01" placeholder="Recebido (R$)" aria-label={'Recebido de '+name} className="min-w-0 rounded bg-neutral-800 p-2"/>
          <button disabled={busy} className="rounded bg-amber-400 px-3 py-2 font-bold text-black">Registrar repasse</button>
        </form>}
      </section>
    })}
  </details>
}
