const assert=require('node:assert/strict')
const React=require('react')
const {renderToStaticMarkup}=require('react-dom/server')
const mod={}
const bundle=require('esbuild').buildSync({entryPoints:['src/components/balcao/PedidosRecebidosPanel.tsx'],external:['*/printer'],bundle:true,platform:'node',packages:'external',write:false})
new Function('require','module',bundle.outputFiles[0].text)(name=>name.endsWith('/printer')?{formatCurrency:n=>'R$ '+n.toFixed(2).replace('.',','),padOrderId:String}:require(name),mod)
function ticket(id,total,status,paid=false){
  return {id,total,status,paid,origin:'Mesa 01',clientName:'Mesa 01',items:[],paymentMethod:'PIX',dateTime:new Date().toLocaleDateString('pt-BR')}
}
function render(orders){
  return renderToStaticMarkup(React.createElement(mod.exports.PedidosRecebidosPanel,{orders})).replace(/<[^>]*>/g,'').replace(/\s+/g,' ')
}
const archived=[ticket(1,32,'Arquivado'),ticket(2,44.5,'Arquivado')]
const empty=render(archived)
assert.match(empty,/Lista de Pedidos \(0\)/)
assert.match(empty,/PIX \(0\).*?R\$ 0,00/)
assert.ok(!empty.includes('76,50'))
const mixed=render([...archived,ticket(3,60,'Cancelado',true),ticket(4,15,'Novo'),ticket(5,30,'Finalizado',true)])
assert.match(mixed,/Lista de Pedidos \(2\)/)
assert.match(mixed,/PIX \(1\)\s*R\$ 30,00/)
assert.match(mixed,/Subtotal Listado: R\$ 45,00/)
console.log('OK lista e fechamento Pix')
