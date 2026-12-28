const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs')
const code=ts.transpile(fs.readFileSync('src/lib/orderAcceptance.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})
const mod={},order={id:123,origin:'Balcão',deliveryDetails:{whatsappConsent:true,phone:'91900000000'}}
let blocked=false,opened=0,redirect='',fallback='',accepted=0,body
const win={open:()=>{opened++;return blocked?null:{document:{body:{}},location:{replace:url=>redirect=url}}},dispatchEvent:e=>fallback=e.detail.url}
const db={from(){return this},update(){accepted++;return this},eq(){return this},select(){return this},maybeSingle(){return {data:order}},functions:{invoke:async(_,args)=>{
 body=args.body
 return {data:{copyStatus:'manual',manual:{phone:'5591900000000',text:'Pedido #123 • R$ 20,00'}}}
}}}
new Function('exports','require','window','location',code)(mod,()=>({pendingReservation:async()=>{},fromOrderRow:r=>r,recordCopy:()=>{},supabase:db}),win,{hostname:'test.invalid'})
;(async()=>{
 const job=mod.acceptOrder(order,false)
 assert.equal(opened,0)
 assert.equal(accepted,0)
 await job
 assert.equal(body,undefined)
 assert.equal(opened,0)
 await mod.reopenReceipt(order)
 assert.equal(opened,1)
 assert.equal(decodeURIComponent(redirect),'https://wa.me/5591900000000?text=Pedido #123 • R$ 20,00')
 assert.equal(fallback,'')
 blocked=true
 await mod.reopenReceipt(order)
 assert.equal(body.action,'manual-copy')
 assert.equal(fallback,redirect)
 assert.equal(accepted,1)
 console.log('OK clique, link, bloqueio de janela e recuperação sem novo aceite')
})()
