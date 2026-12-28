const assert=require('node:assert/strict'),ts=require('typescript'),fs=require('fs')
const code=ts.transpile(fs.readFileSync('src/lib/pendingReceipt.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})
const mod={},win={open:()=>({location:{replace:url=>link=new URL(url)}})}
let link,warning
new Function('exports','require','window','location','alert',code)(mod,()=>({customerNote:i=>i.notes,formatCurrency:n=>'R$ '+n,padOrderId:String}),win,{hostname:'test.invalid'},msg=>warning=msg)
const order={id:123,status:'Novo',deliveryDetails:{whatsappConsent:true,phone:'(91) 90000-0000'},items:[{name:'Combo',price:20,quantity:1,notes:'Sem cebola',comboDetails:{drinkName:'Suco'}}],total:20}
for(const paymentMethod of ['PIX','Dinheiro','Cartão Crédito','Cartão Débito']){
 mod.pendingReceipt({...order,paymentMethod,amountReceived:50})
 assert.equal(link.pathname,'/5591900000000')
 const text=link.searchParams.get('text')
 for(const part of ['Aguardando aceite','Combo','Suco','Sem cebola','Total R$ 20',paymentMethod])assert.ok(text.includes(part))
 if(paymentMethod==='Dinheiro')assert.ok(text.includes('Troco R$ 30'))
}
link=null
mod.pendingReceipt({...order,deliveryDetails:{}})
assert.ok(warning && !link)
warning=null
mod.pendingReceipt({...order,origin:'Mesa 01',clientPhone:'91900000000',deliveryDetails:{whatsappConsent:false}})
assert.equal(link.pathname,'/5591900000000')
assert.ok(!warning && link.searchParams.get('text').includes('Pagamento ao solicitar a conta'))
