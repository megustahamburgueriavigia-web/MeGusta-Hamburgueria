import QR from 'qrcode-generator'
import {makeTablePdf,tableRows,createPdfDownload} from '../../lib/tablePdf'
import {publicOrigin} from '../../lib/publicOrigin'
import React, { useRef, useState } from 'react'
import { QRCodeCanvas } from 'qrcode.react'
import type { Table } from '../../types'

const menu = new URL('/cardapio/', publicOrigin)
const preview = /(^|\.)preview\.chatgpt\.site$|^localhost$|^127\./.test(menu.hostname)
const action = 'rounded-xl px-4 py-3 bg-amber-400 text-black font-bold disabled:opacity-50'

function makeCard(number: string, qr: HTMLCanvasElement, logo: HTMLImageElement) {
  const card = document.createElement('canvas')
  card.width = 900
  card.height = 880
  const ctx = card.getContext('2d')!
  ctx.fillStyle = 'white'
  ctx.fillRect(0,0,900,880)
  ctx.strokeStyle = '#aaa'
  ctx.strokeRect(1,1,898,878)
  ctx.drawImage(logo,233,35,90,90)
  ctx.fillStyle = '#190e0d'
  ctx.font = 'italic 900 62px sans-serif'
  ctx.fillText('ME GUSTA',340,102,335)
  ctx.textAlign = 'center'
  ctx.font = 'bold 76px sans-serif'
  ctx.fillText('MESA ' + number,450,215,810)
  ctx.imageSmoothingEnabled = false
  ctx.drawImage(qr,166,225,568,568)
  ctx.font = 'bold 35px sans-serif'
  ctx.fillText(preview ? 'TESTE • ACESSO PRIVADO' : 'Escaneie para abrir o cardápio',450,830)
  return card
}

function printCards(cards: HTMLCanvasElement[]) {
  document.getElementById('table-print')?.remove()
  const frame = document.createElement('iframe')
  frame.id = 'table-print'
  frame.title = 'Impressão de mesas'
  frame.style.cssText = 'position:fixed;left:-10000px;width:210mm;height:297mm;border:none'
  document.body.append(frame)
  const doc = frame.contentDocument!
  const css = doc.createElement('style')
  css.textContent = '@page{size:A4 portrait;margin:10mm}body{margin:0}section{display:grid;grid-template-columns:repeat(2,90mm);gap:4mm;justify-content:center;break-after:page}section:last-child{break-after:auto}canvas{width:90mm;height:88mm}'
  doc.head.append(css)
  for (let i=0;i<cards.length;i+=6) {
    const sheet = doc.createElement('section')
    sheet.append(...cards.slice(i,i+6))
    doc.body.append(sheet)
  }
  frame.contentWindow!.onafterprint = () => frame.remove()
  frame.contentWindow!.print()
}

function encode(value:string) {
 const qr=QR(0,'M')
 qr.addData(value)
 qr.make()
 const length=qr.getModuleCount()
 return Array.from({length},(_,i)=>Array.from({length},(_,j)=>qr.isDark(i,j)))
}

export function TableCodes({tables}:{tables: Table[]}) {
  const [selection,select] = useState('')
  const [busy,setBusy] = useState(false)
  const [error,setError] = useState('')
  const [file,setFile]=useState<{url:string,filename:string}|null>(null)
  const list = useRef<HTMLDivElement>(null)
  const logo = useRef<HTMLImageElement>(null)
  const sorted = [...tables].sort((a,b)=>String(a.number).localeCompare(String(b.number),'pt-BR',{numeric:true}))
  const visible = sorted.filter(t=> !selection || String(t.id)===selection)
  async function output(print: boolean) {
    setBusy(true)
    setError('')
    try {
      setFile(null)
      if(!print){
        const name=selection?'MG-mesa-'+String(visible[0].number).replace(/[^0-9a-z_-]/gi,'-')+'.pdf':'MG-mesas.pdf'
        setFile(createPdfDownload(makeTablePdf(tableRows(visible,menu.href,encode),preview),name))
        return
      }
      const image = logo.current!
      await image.decode()
      const codes = list.current!.querySelectorAll('canvas')
      const cards = visible.map((t,i)=>makeCard(t.number,codes[i],image))
      printCards(cards)
    } catch {
      setError('Não foi possível preparar os códigos. Confira a conexão e tente novamente.')
    } finally { setBusy(false) }
  }
  return <section className="p-4 rounded-2xl bg-neutral-900 space-y-4 text-white">
    <h2 className="text-xl font-black">QR Codes das mesas</h2>
    <p className="text-sm text-neutral-300 break-all">A4 • Até 6 mesas por folha • {menu.href}</p>
    {preview && <p className="text-amber-300">Prévia privada. Use estes códigos apenas em testes. Gere os definitivos no endereço público do cardápio.</p>}
    <img hidden ref={logo} src="/icon-180.png" alt="" />
    <div className="flex flex-wrap gap-3">
      <select aria-label="Selecionar mesa" className="bg-black rounded-xl p-3 border border-neutral-700" disabled={busy} value={selection} onChange={e=>{setFile(null);select(e.target.value)}}>
        <option value="">Todas as mesas ({tables.length})</option>
        {sorted.map(t=><option key={t.id} value={t.id}>Mesa {t.number}</option>)}
      </select>
      <button className={action} disabled={busy || !visible.length} onClick={()=>output(true)}>Imprimir em A4</button>
      <button className={action} disabled={busy || !visible.length} onClick={()=>output(false)}>Baixar PDF</button>
    </div>
    {file && <div role="status" className="text-amber-200">{file.url?<><p>PDF pronto. Se o download não começou, abra o arquivo para salvar ou imprimir.</p><a className="underline inline-block p-2" href={file.url} target="_blank" rel="noopener">Abrir PDF</a><a className="underline p-2" download={file.filename} href={file.url}>Salvar novamente</a></>: 'Escolha a pasta e confirme em Salvar no Android.'}</div>}
    {error && <p role="alert">{error}</p>}
    {!visible.length && <p>Nenhuma mesa disponível. Confira a quantidade em Configurações.</p>}
    <div ref={list} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {visible.map(t=><div className="rounded-xl bg-white text-black text-center p-4" key={t.id}>
        <img src="/icon-180.png" alt="Me Gusta" className="mx-auto w-12 rounded-lg"/>
        <h3 className="mt-2 text-xl font-black">Mesa {t.number}</h3>
        <QRCodeCanvas value={menu.href+'?table='+encodeURIComponent(t.number)} level="M" marginSize={4} size={568} style={{width:'100%',maxWidth:220,height:'auto',margin:'auto'}}/>
      </div>)}
    </div>
  </section>
}
