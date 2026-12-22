const fs=require('node:fs'), assert=require('node:assert/strict'), ts=require('typescript')
const source=fs.readFileSync('src/lib/printer.ts','utf8')
const js=ts.transpile(source,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})
const printer={}
const jobs=[]
const service={checkStatus:()=>({isConnected:true}),printOrder:async o=>{jobs.push(o.id);return {success:true}}}
new Function('exports','require','window','localStorage',js)(printer,
  name=>name==='./PrinterService'?{defaultPrinterService:service}:{},{},{getItem:()=>null})
async function run(){
 for(const origin of ['Delivery','Mesa 1','Retirada no Balcão']){
  const order={customerLabel:'CLIENTE RECORRENTE',id:100+jobs.length,origin,clientName:'Teste',dateTime:'19:00',paymentMethod:'PIX',
    items:[{name:'Burger',notes:'Sem cebola',quantity:1,price:32}],deliveryDetails:{address:'Rua Teste',number:'1',neighborhood:'Centro',phone:'91900000000'},deliveryToken:'8472',total:32}
  const html=printer.generateOrderReceiptHtml(order)
  assert.match(html,/CLIENTE RECORRENTE/)
  assert.match(html,/Sem cebola/)
  assert.match(html,/Burger/i)
  assert(!html.includes(order.deliveryToken))
  assert.equal((await printer.autoPrintOrderOnAccept(order)).method,'bluetooth')
 }
 assert.deepEqual(jobs,[100,101,102])
 console.log('OK: 3 comandas, impressora Bluetooth simulada')
}
run().catch(e=>{console.error(e);process.exitCode=1})
