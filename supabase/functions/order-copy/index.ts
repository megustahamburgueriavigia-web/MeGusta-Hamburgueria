import {generatePixPayload} from '../_shared/pix.ts'
import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const env = (key:string) => Deno.env.get(key)
console.info('receipt-config', JSON.stringify({tokenSet:!!env('WHATSAPP_ACCESS_TOKEN'),senderSet:!!env('WHATSAPP_PHONE_NUMBER_ID'),templateSet:!!env('WHATSAPP_TEMPLATE')}))
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply = (status:number,message:string) => Response.json({message},{status,headers})
const reais = (v:number) => 'R$ '+Number(v).toFixed(2).replace('.',',')
const site='https://megusta-vigia.patientpond4.chatgpt.site'
async function pixSignature(ticket:string, signature?:string) {
  const encoder=new TextEncoder()
  const key=await crypto.subtle.importKey('raw',encoder.encode(env('SUPABASE_SERVICE_ROLE_KEY')!),{name:'HMAC',hash:'SHA-256'},false,['sign','verify'])
  const bytes=encoder.encode('megusta:pix-only:'+ticket)
  if(signature) return crypto.subtle.verify('HMAC',key,Uint8Array.from(signature.match(/../g)!,pair=>parseInt(pair,16)),bytes)
  return Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',key,bytes)),v=>v.toString(16).padStart(2,'0')).join('')
}
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers})
  if(req.method!=='POST') return reply(405,'Método inválido')
  // This capability grants only the current payment details for one unpaid order.
  if(new URL(req.url).searchParams.has('pix')){
    try {
      const ticket=await req.text()
      if(!/^\d{1,16}\.\d{13}\.[a-f0-9]{64}$/.test(ticket)) return reply(403,'Link inválido')
      const [id,expiry,sig]=ticket.split('.')
      if(Number(expiry)<Date.now() || !await pixSignature(id+'.'+expiry,sig)) return reply(403,'Link expirado ou inválido')
      const db=createClient(env('SUPABASE_URL')!,env('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false}})
      const {data:o,error}=await db.from('orders').select('pix_payload,total').eq('id',id)
        .eq('payment_method','PIX').eq('paid',false).in('status',['Em Preparação','Pronto','Saiu para Entrega']).single()
      if(error || !o?.pix_payload) return reply(410,'Pagamento indisponível')
      const {data:setting}=await db.from('settings').select('value').eq('key','pix_config').single()
      const {chave,nome}=setting?.value||{}
      if(!chave || !nome || generatePixPayload(chave,nome,'VIGIA',Number(o.total),id)!==o.pix_payload) return reply(410,'Pix alterado')
      return Response.json({key:chave.trim(),code:o.pix_payload,total:reais(o.total),name:nome},{headers:{...headers,'Cache-Control':'no-store'}})
    }catch{return reply(503,'Pix indisponível')}
  }
  const jwt=req.headers.get('authorization')?.match(/^Bearer (.+)$/i)?.[1]
  if(!jwt) return reply(401,'Sessão necessária')
  try {
    const db=createClient(env('SUPABASE_URL')!,env('SUPABASE_SERVICE_ROLE_KEY')!,{auth:{persistSession:false,autoRefreshToken:false}})
    const {data:{user}}=await db.auth.getUser(jwt)
    if(!user) return reply(403,'Acesso negado')
    if(user.app_metadata.megusta_role!=='master'){
      const {data}=await db.from('app_users').select('role').eq('id',user.id).single()
      if(data?.role!=='balcao') return reply(403,'Acesso negado')
    }
    const {id,action}=await req.json()
    if(action==='check-whatsapp'){
      if(user.app_metadata.megusta_role!=='master')return reply(403,'Acesso negado')
      const token=env('WHATSAPP_ACCESS_TOKEN'),sender=env('WHATSAPP_PHONE_NUMBER_ID')
      if(!token || !sender)return reply(200,'Configuração incompleta. Confira o token e o ID do número no Supabase.')
      if(!/^\d+$/.test(sender))return reply(200,'Confira o ID do número no Supabase.')
      try{
        const response=await fetch('https://graph.facebook.com/v24.0/'+sender+'?fields=id',{
          headers:{Authorization:'Bearer '+token},signal:AbortSignal.timeout(8000)})
        if(response.ok && (await response.json()).id===sender)
          return reply(200,'Número reconhecido pela Meta. O modelo e a entrega de mensagens ainda precisam de validação.')
        return reply(200,'Não foi possível consultar o número. Confira o ID, a validade do token e as permissões de leitura na Meta.')
      }catch{return reply(200,'A Meta não respondeu. Tente novamente.')}
    }
    if(!Number.isSafeInteger(id)) return reply(400,'Pedido inválido')
    const preview=action==='manual-copy'
    const {data:o}=preview
      ? await db.from('orders').select('*').eq('id',id).eq('is_refunded',false)
        .in('status',['Em Preparação','Pronto','Saiu para Entrega']).single()
      : await db.from('orders').update({receipt_claimed_at:new Date().toISOString()})
      .eq('id',id).eq('status','Em Preparação').is('receipt_claimed_at',null).select().single()
    if(!o || o.is_refunded) return reply(409,'Pedido já processado ou indisponível')
    const notes:string[]=[]
    let manual: {phone:string,text:string}|undefined
    let pix='', key=''
    const info=o.delivery_details || {}
    if(!o.paid && o.payment_method==='PIX' && !o.origin.startsWith('Mesa')){
      try {
        const {data:setting}=await db.from('settings').select('value').eq('key','pix_config').single()
        const {chave,nome}=setting?.value||{}
        if(!chave?.trim() || !nome?.trim()) throw Error()
        const code=generatePixPayload(chave,nome,'VIGIA',Number(o.total),String(id))
        if(preview && o.pix_payload && o.pix_payload!==code) throw Error()
        const {error}=preview && o.pix_payload===code ? {error:null} : await db.from('orders').update({pix_payload:code})
          .eq('id',id).eq('paid',false).eq('total',o.total).in('status',['Em Preparação','Pronto','Saiu para Entrega']).select('id').single()
        if(error) throw Error()
        pix=code
        key=chave.trim()
      } catch { notes.push('Pix indisponível. Confira a chave da loja e o valor no balcão.') }
    }
    const token=env('WHATSAPP_ACCESS_TOKEN'), sender=env('WHATSAPP_PHONE_NUMBER_ID')
    let copyStatus="skipped"
    const phone=String(o.client_phone||info.phone||'').replace(/\D/g,'')
    if(!phone) return Response.json({message:'Pedido sem telefone para WhatsApp.',copyStatus},{headers})
    if(!info.whatsappConsent || !/^(55)?[1-9]\d{9,10}$/.test(phone)) notes.push('Sem autorização ou número para WhatsApp.')
    else try {
      const summary='Preparo médio de 30 a 40 minutos após o aceite. • '+o.items.map((item:any)=>{
        const extra=(item.addons||[]).map((a:any)=>a.quantity+'x '+a.name).join(', ')
        const unit=Number(item.price)+(item.addons||[]).reduce((v:number,a:any)=>v+a.quantity*a.price,0)
        const drink=item.comboDetails?.drinkName
        return item.quantity+'x '+item.name+(drink?' ('+drink+')':'')+(extra?' + '+extra:'')+(item.notes?' [Obs: '+String(item.notes).slice(0,160)+']':'')+' '+reais(unit*item.quantity)
      }).join(' • ')+(info.deliveryFee?' • Entrega '+reais(info.deliveryFee):'')
      if(o.origin==='Delivery' && !/^[0-9]{4}$/.test(o.delivery_token||'')) throw Error('Token ausente')
      const confirmation=o.origin==='Delivery'
        ? String(id)+' • 🔐 TOKEN DE ENTREGA: '+o.delivery_token+' • Mostre somente ao receber o pedido'
        : String(id)
      const ticket=id+'.'+(Date.now()+86400000)
      const link=pix ? site+'/pix.html#'+ticket+'.'+await pixSignature(ticket) : ''
      const track=site+'/cardapio/?track='+id+(o.tracking_key?'#pedido='+o.tracking_key:'')
      const cash=Number(o.amount_received)
      const instruction=o.paid ? 'Pagamento recebido'
        : o.payment_method==='Dinheiro' ? (cash>Number(o.total)
          ? 'Troco para '+reais(cash)+' • Troco: '+reais(cash-Number(o.total)) : 'Sem troco')
        : o.payment_method.startsWith('Cartão') && o.origin==='Delivery' ? 'Levar a maquininha'
        : o.payment_method==='PIX' ? 'Consulte o balcão sobre o Pix.' : 'Pagamento na retirada'
      const fields=[confirmation,summary,reais(o.total),o.payment_method+(o.paid?' • Pago':key?' • Chave Pix: '+key:''),
        (link?'Copiar chave ou Pix Copia e Cola: '+link:instruction)+' • Acompanhe seu pedido: '+track]
      const parameters=fields.map(text=>({type:'text',text:text.replace(/\s+/g,' ').trim()}))
      manual={phone:phone.length<=11?'55'+phone:phone,text:[
        '🍔 *Me Gusta • Pedido aceito!*', 'Pedido #'+(o.protocol||id),summary,'*Total:* '+fields[2],
        '*Pagamento:* '+o.payment_method+(o.paid?' • Pago':''),
        link?'🔑 *Chave Pix:* '+key+'\n*Copiar chave ou Pix Copia e Cola*\n'+link:o.paid?'':instruction,
        o.origin==='Delivery'?'🔐 *Código de entrega: '+o.delivery_token+'*\nInforme somente ao receber seu pedido.':'',
        '📍 *Acompanhe seu pedido*\n'+track
      ].filter(Boolean).join('\n\n')}
      if(preview || !token || !sender) return Response.json({manual,copyStatus:'manual',
        message:notes.join(' ')},{headers})
      const res=await fetch('https://graph.facebook.com/v24.0/'+sender+'/messages',{
        method:'POST',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({messaging_product:'whatsapp',to:phone.length<=11?'55'+phone:phone,type:'template',
          template:{name:env('WHATSAPP_TEMPLATE')||'megusta_pedido_aceito',language:{code:'pt_BR'},components:[{type:'body',parameters}]}})
      })
      const response=await res.json()
      if(!res.ok || !response.messages?.[0]?.id){
        if(Number.isInteger(response.error?.code)) notes.push('Meta • erro '+response.error.code+'.')
        throw Error()
      }
      copyStatus="accepted"
      manual=undefined
    } catch {
      copyStatus=manual && (!token||!sender)?"manual":"uncertain"
      notes.push(!token || !sender?'WhatsApp Business sem configuração.':'Envio automático não confirmado. Confira antes de reenviar.')
      if(manual) return Response.json({message:notes.join(' '),manual,copyStatus},{headers})
    }
    return Response.json({message:notes.join(' '),copyStatus},{headers})
  } catch { return reply(500,'Falha ao emitir a via do cliente.') }
})
