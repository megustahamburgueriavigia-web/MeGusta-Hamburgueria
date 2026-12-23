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
  for(const paymentMethod of ['Cartão de Crédito','Cartão de Débito']){
    const ticket=printer.generateOrderReceiptHtml({...order,paymentMethod})
    assert.equal(ticket.includes('LEVAR A MAQUININHA'),origin==='Delivery')
    assert.ok(!printer.generateOrderReceiptHtml({...order,paymentMethod,paid:true}).includes('MAQUININHA'))
  }
  assert(!html.includes(order.deliveryToken))
  assert.equal((await printer.printIncomingOrder(order)).method,'bluetooth')
 }
 assert.deepEqual(jobs,[100,101,102])
 const order={id:103,origin:'Mesa 1',items:[],clientName:'Teste',total:0}
 assert.match(printer.generateOrderReceiptHtml(order,true),/SEGUNDA VIA/)
 let running=0
 service.printOrder=async o=>{
   assert.equal(++running,1)
   jobs.push(o.id)
   await new Promise(resolve=>setTimeout(resolve,10))
   running--
   return {success:o.id!==103}
 }
 const submit=id=>printer.printIncomingOrder({...order,id})
 const result=await Promise.all([submit(103),submit(103),submit(104)])
 assert.deepEqual(result.map(r=>r.method),['bluetooth','pending','bluetooth'])
 assert.equal(printer.needsPaperCheck(103),true)
 assert.equal((await submit(103)).method,'pending')
 assert.equal((await submit(104)).method,'already-sent')
 assert.deepEqual(jobs,[100,101,102,103,104])
 printer.confirmPaper(103)
 assert.equal(printer.needsPaperCheck(103),false)
 const ble={}
 const impl=ts.transpile(fs.readFileSync('src/lib/PrinterService.ts','utf8'),{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS})
 new Function('exports','require','localStorage','console',impl)(ble,
  ()=>({htmlToEscPosBytes:()=>new Uint8Array(120)}),{getItem:()=>null},{warn:()=>{}})
 const real=ble.defaultPrinterService
 let writes=0,reconnects=0
 real.device={gatt:{connected:true}}
 real.characteristic={properties:{},writeValue:async()=>{if(++writes===2)throw Error('disconnected')}}
 real.autoReconnect=async()=>{reconnects++;return false}
 assert.equal((await real.printHtml('ticket')).success,false)
 assert.equal(writes,2)
 assert.equal(reconnects,0)
 assert.equal(real.characteristic,null)
 console.log('OK: queda no segundo pacote sem repetição')
 console.log('OK: fila, falha, envio duplicado, segunda via e conferência')
 console.log('OK: 3 comandas, impressora Bluetooth simulada')
}
run().catch(e=>{console.error(e);process.exitCode=1})
