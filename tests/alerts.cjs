const ts=require('typescript'), fs=require('node:fs'), assert=require('node:assert/strict')
function load(file,window={}){
 const code=fs.readFileSync('src/lib/'+file+'.ts','utf8')
 const exports={}
 new Function('exports','require','window',ts.transpile(code,{target:ts.ScriptTarget.ES2022,module:ts.ModuleKind.CommonJS}))(exports,()=>({default:'data:audio/mpeg;base64,AA=='}),window)
 return exports
}
const {nextAlert,counterAlertsEnabled}=load('orderAlerts')
for(const role of ['master','entregador','balcao',null,'unknown']){
 const user=role?{role}:null
 assert.equal(counterAlertsEnabled(true,user),role==='balcao')
 assert.equal(counterAlertsEnabled(false,user),false)
}
const orders=[3,2,1].map(id=>({id,status:'Novo'}))
const muted=new Set()
assert.equal(nextAlert(orders,muted),1)
muted.add(2)
assert.equal(nextAlert(orders,muted),1)
muted.add(1)
assert.equal(nextAlert(orders,muted),3)
orders[0].status='Em Preparação'
assert.equal(nextAlert(orders,muted),undefined)
orders.push({id:4,status:'Novo'})
assert.equal(nextAlert(orders,muted),4)
orders[3].status='Cancelado'
assert.equal(nextAlert(orders,muted),undefined)
let calls=[]
class AudioContext {
 decodeAudioData(){return Promise.resolve({})}
 createBufferSource(){return {connect(){},start(){calls.push(this.loop)},stop(){calls.push('stop')},disconnect(){}}}
}
const {startOrderBell,playNewOrderChime,stopOrderPreview}=load('audioAlert',{AudioContext,clearInterval})
;(async()=>{
 startOrderBell()()
 const stop=startOrderBell()
 await new Promise(resolve=>setTimeout(resolve,100))
 assert.deepEqual(calls,[true])
 stop()
 assert.deepEqual(calls,[true,'stop'])
 const preview=playNewOrderChime()
 stopOrderPreview()
 await preview
 assert.deepEqual(calls,[true,'stop'])
 await playNewOrderChime()
 stopOrderPreview()
 assert.equal(calls.length,4)
 assert.equal(calls.at(-1),'stop')
 console.log('OK fila, cancelamento, aceite, repetição e interrupção')
})()

const {pendingChanged}=load('orderAlerts')
const backlog=new Set(Array.from({length:100},(_,i)=>i+1))
const firstPage=[...backlog].slice(0,50).map(id=>({id:String(id)}))
assert.equal(pendingChanged(backlog,firstPage,100),false)
assert.equal(pendingChanged(backlog,firstPage,101),true)
assert.equal(pendingChanged(new Set([1]),[],0),true)
assert.equal(pendingChanged(new Set([1]),[{id:2}],1),true)
assert.equal(pendingChanged(new Set([1]),[{id:'1'}],1),false)
assert.equal(pendingChanged(backlog,[...firstPage.slice(1),{id:'51'}],100),true)
