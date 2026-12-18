const fs=require('node:fs'), assert=require('node:assert/strict')
const ts=require(process.cwd()+'/node_modules/typescript')
let fn, captured, sent, payload
const o={origin:'Delivery',delivery_token:'4567',id:202612190001,items:[{quantity:2,name:'Produto',price:32}],total:67,delivery_details:{payerEmail:'teste@example.invalid',deliveryFee:3,whatsappConsent:true,phone:'91900000000'},payment_method:'PIX',paid:false}
const db={auth:{getUser:async()=>({data:{user:{app_metadata:{megusta_role:'master'}}}})},from(t){this.t=t;return this},update(x){if(x.pix_payload)payload=x.pix_payload;return this},in(){return this},eq(){return this},is(){return this},select(){return this},async single(){return {data:o}}}
const fake=async(url,req)=>{
 const body=JSON.parse(req.body)
 if(url.includes('mercadopago.com')){captured=body;assert.equal(req.headers['X-Idempotency-Key'],'megusta-'+o.id);return Response.json({status:'pending',transaction_amount:67,payment_method_id:'pix',currency_id:'BRL',external_reference:'megusta-'+o.id,point_of_interaction:{transaction_data:{qr_code:'000201010212MOCK6304ABCD'}}})}
 if(url.includes('facebook.com')){sent=body;return Response.json({messages:[{id:'mock'}]})}
 throw Error('unknown')
}
const code=fs.readFileSync('supabase/functions/_shared/mercadoPago.ts','utf8').replace('export ','')+'\n'+fs.readFileSync('supabase/functions/order-copy/index.ts','utf8').replace(/^import.*$/gm,'')
new Function('Deno','fetch','createClient',ts.transpile(code,{target:ts.ScriptTarget.ES2022}))({serve:f=>fn=f,env:{get:()=> 'test'}},fake,()=>db)
;(async()=>{
const r=await fn(new Request('https://test.invalid',{method:'POST',headers:{Authorization:'Bearer test'},body:JSON.stringify({id:o.id,total:0.01})}))
assert.equal((await r.json()).message,'')
assert.equal(captured.transaction_amount,67)
assert.match(sent.template.components[0].parameters[0].text,/4567/)
assert.equal(payload,'000201010212MOCK6304ABCD')
assert.equal(sent.template.components[0].parameters[4].text,payload)
assert.equal(sent.to,'5591900000000')
console.log('Simulação Pix e WhatsApp aprovada')
})()
