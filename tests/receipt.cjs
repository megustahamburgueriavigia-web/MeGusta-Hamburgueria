const fs=require('node:fs'), assert=require('node:assert/strict')
const ts=require(process.cwd()+'/node_modules/typescript')
let fn, captured, sent, payload, offline=false,configured=true
const o={tracking_key:'01010101-0101-4101-8101-010101010101',origin:'Delivery',delivery_token:'4567',id:202612190001,items:[{quantity:2,name:'Produto',notes:'Sem cebola',price:32,comboDetails:{drinkName:'Suco de Manga'}}],total:67,delivery_details:{deliveryFee:3,whatsappConsent:true,phone:'91900000000'},payment_method:'PIX',paid:false}
const db={auth:{getUser:async()=>({data:{user:{app_metadata:{megusta_role:'master'}}}})},from(t){this.t=t;return this},update(x){if(x.pix_payload)payload=x.pix_payload;return this},in(){return this},eq(){return this},is(){return this},select(){return this},async single(){return {data:this.t==='settings'?{value:{chave:'+5591993459654',nome:'ME GUSTA'}}:o}}}
const fake=async(url,req)=>{
 if(url.endsWith('/123?fields=id'))return Response.json({id:'123'})
 const body=JSON.parse(req.body)
 if(url.includes('mercadopago.com')){captured=body;assert.equal(req.headers['X-Idempotency-Key'],'megusta-'+o.id);return Response.json({status:'pending',transaction_amount:67,payment_method_id:'pix',currency_id:'BRL',external_reference:'megusta-'+o.id,point_of_interaction:{transaction_data:{qr_code:'000201010212MOCK6304ABCD'}}})}
 if(url.includes('facebook.com')){if(offline)throw Error();sent=body;return Response.json({messages:[{id:'mock'}]})}
 throw Error('unknown')
}
const code=fs.readFileSync('supabase/functions/_shared/pix.ts','utf8').replace('export ','')+'\n'+fs.readFileSync('supabase/functions/order-copy/index.ts','utf8').replace(/^import.*$/gm,'')
new Function('Deno','fetch','createClient',ts.transpile(code,{target:ts.ScriptTarget.ES2022}))({serve:f=>fn=f,env:{get:k=>!configured&&k.startsWith('WHATSAPP')?undefined:k==='WHATSAPP_PHONE_NUMBER_ID'?'123':'test'}},fake,()=>db)
;(async()=>{
const diagnostic=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({action:'check-whatsapp'})}))
assert.match((await diagnostic.json()).message,/Número reconhecido/)
assert.equal(sent,undefined)
const r=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id,total:0.01})}))
assert.deepEqual(await r.json(),{message:'',copyStatus:'accepted'})
assert.equal(captured,undefined)
assert.match(sent.template.components[0].parameters[1].text,/Suco de Manga/)
assert.match(sent.template.components[0].parameters[1].text,/30 a 40 minutos/)
assert.match(sent.template.components[0].parameters[1].text,/Sem cebola/)
assert.match(sent.template.components[0].parameters[0].text,/4567/)
assert.match(payload,/540567\.00/); assert.match(sent.template.components[0].parameters[3].text,/5591993459654/)
const text=sent.template.components[0].parameters[4].text
assert.ok(!text.includes(payload))
assert.ok(text.includes('?track='+o.id+'#pedido='+o.tracking_key))
const ticket=text.match(/pix\.html#([\w.]+)/)[1]
const consult=t=>fn(new Request('https://test.invalid/?pix=1',{method:'POST',body:t}))
o.pix_payload=payload
const data=await (await consult(ticket)).json()
assert.deepEqual(data,{key:'+5591993459654',code:payload,name:'ME GUSTA',total:'R$ 67,00'})
assert.equal((await consult('9'+ticket)).status,403)
o.total++
assert.equal((await consult(ticket)).status,410)
o.total--
assert.equal(sent.to,'5591900000000')
o.amount_received=100
for (const method of ['Dinheiro','Cartão de Crédito','Cartão de Débito']) {
 o.payment_method=method
 await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id})}))
 const fields=sent.template.components[0].parameters
 assert.equal(fields[2].text,'R$ 67,00')
 assert.equal(fields[3].text,method)
 assert.match(fields[4].text,method==='Dinheiro'?/Troco para R\$ 100,00 • Troco: R\$ 33,00/:/Levar a maquininha/)
 assert.doesNotMatch(fields[4].text,/000201/)
}
offline=true
const fallback=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id})}))
const failed=await fallback.json()
assert.match(failed.manual.text,/30 a 40 minutos/)
assert.equal(failed.copyStatus,'uncertain')
offline=false
sent=null
for(const method of ['PIX','Dinheiro','Cartão de Débito','Cartão de Crédito']){
 o.payment_method=method
 for(const preview of [false,true]){
  configured=preview
  const res=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id,action:preview?'manual-copy':undefined})}))
  const {manual,copyStatus}=await res.json()
  assert.equal(copyStatus,'manual')
  assert.equal(manual.phone,'5591900000000')
  assert.ok(manual.text.includes(method)&&manual.text.includes('R$ 67,00')&&manual.text.includes('4567'))
  assert.match(manual.text,method==='PIX'?/pix.html#/:method==='Dinheiro'?/Troco: R\$ 33,00/:/Levar a maquininha/)
  assert.equal(sent,null)
 }
}
o.delivery_details.whatsappConsent=false
sent=null
const skipped=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id})}))
assert.equal((await skipped.json()).copyStatus,'skipped')
assert.equal(sent,null)
console.log('Simulação Pix e WhatsApp aprovada')
})()
