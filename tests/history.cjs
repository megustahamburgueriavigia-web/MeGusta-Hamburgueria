const ts=require('typescript'),assert=require('node:assert/strict')
const source=require('node:fs').readFileSync('src/lib/customerHistory.ts','utf8')
const mod={}
new Function('exports',ts.transpile(source,{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}))(mod)
const older={clientPhone:'(91) 90000-0000',id:2,status:'Finalizado'}
const next={deliveryDetails:{phone:'+5591900000000'},id:3}
assert.deepEqual(mod.labelOrders([next,older,{id:4}]).map(o=>o.customerLabel),['CLIENTE RECORRENTE','PRIMEIRO PEDIDO',undefined])
for(const skip of [{status:'Cancelado'},{isRefunded:true}])
 assert.equal(mod.labelOrders([next,{...older,...skip}])[0].customerLabel,'PRIMEIRO PEDIDO')
console.log('Histórico por telefone OK')
