import {createPix} from '../_shared/mercadoPago.ts'
import {createClient} from 'npm:@supabase/supabase-js@2.120.1'
const env = (key:string) => Deno.env.get(key)
const headers = {'Access-Control-Allow-Origin':'*','Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'}
const reply = (status:number,message:string) => Response.json({message},{status,headers})
const reais = (v:number) => 'R$ '+Number(v).toFixed(2).replace('.',',')
Deno.serve(async req=>{
  if(req.method==='OPTIONS') return new Response(null,{headers})
  if(req.method!=='POST') return reply(405,'Método inválido')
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
    const {id}=await req.json()
    if(!Number.isSafeInteger(id)) return reply(400,'Pedido inválido')
    const {data:o}=await db.from('orders').update({receipt_claimed_at:new Date().toISOString()})
      .eq('id',id).eq('status','Em Preparação').is('receipt_claimed_at',null).select().single()
    if(!o) return reply(409,'Pedido já processado ou indisponível')
    const notes:string[]=[]
    let pix=''
    const info=o.delivery_details || {}
    if(!o.paid && o.payment_method==='PIX' && !o.origin.startsWith('Mesa')){
      const access=env('MERCADO_PAGO_ACCESS_TOKEN')
      if(!access) notes.push('Pix indisponível. Configure o Mercado Pago antes de cobrar.')
      else if(!info.payerEmail) notes.push('Sem e-mail para Pix. Combine o pagamento com o cliente.')
      else try {
        const code=await createPix(access,id,Number(o.total),info.payerEmail)
        const {error}=await db.from('orders').update({pix_payload:code})
          .eq('id',id).eq('paid',false).eq('total',o.total).in('status',['Em Preparação','Pronto','Saiu para Entrega']).select('id').single()
        if(error) throw Error()
        pix=code
      } catch { notes.push('Pix não confirmado. Confira o Mercado Pago antes de cobrar novamente.') }
    }
    const token=env('WHATSAPP_ACCESS_TOKEN'), sender=env('WHATSAPP_PHONE_NUMBER_ID')
    const phone=String(o.client_phone||info.phone||'').replace(/\D/g,'')
    if(!info.whatsappConsent || !/^(55)?[1-9]\d{9,10}$/.test(phone)) notes.push('Sem autorização ou número para WhatsApp.')
    else if(!token || !sender) notes.push('Configure o WhatsApp Business.')
    else try {
      const summary=o.items.map((item:any)=>{
        const extra=(item.addons||[]).map((a:any)=>a.quantity+'x '+a.name).join(', ')
        const unit=Number(item.price)+(item.addons||[]).reduce((v:number,a:any)=>v+a.quantity*a.price,0)
        return item.quantity+'x '+item.name+(extra?' + '+extra:'')+' '+reais(unit*item.quantity)
      }).join(' • ')+(info.deliveryFee?' • Entrega '+reais(info.deliveryFee):'')
      if(o.origin==='Delivery' && !/^[0-9]{4}$/.test(o.delivery_token||'')) throw Error('Token ausente')
      const confirmation=o.origin==='Delivery'
        ? String(id)+' • 🔐 TOKEN DE ENTREGA: '+o.delivery_token+' • Mostre somente ao receber o pedido'
        : String(id)
      const fields=[confirmation,summary,reais(o.total),o.paid?'Pago':o.payment_method,pix||'Sem código Pix disponível']
      const parameters=fields.map(text=>({type:'text',text:text.replace(/\s+/g,' ').trim()}))
      const res=await fetch('https://graph.facebook.com/v24.0/'+sender+'/messages',{
        method:'POST',signal:AbortSignal.timeout(12000),
        headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},
        body:JSON.stringify({messaging_product:'whatsapp',to:phone.length<=11?'55'+phone:phone,type:'template',
          template:{name:env('WHATSAPP_TEMPLATE')||'megusta_pedido_aceito',language:{code:'pt_BR'},components:[{type:'body',parameters}]}})
      })
      if(!res.ok || !(await res.json()).messages?.[0]?.id) throw Error()
    } catch { notes.push('Envio ao WhatsApp não confirmado. Confira o número e o modelo aprovado.') }
    return reply(200,notes.join(' '))
  } catch { return reply(500,'Falha ao emitir a via do cliente.') }
})
