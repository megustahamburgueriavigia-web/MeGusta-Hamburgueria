// Requires pg and an isolated, empty PostgreSQL cluster owned by the tester.
const {Pool}=require('pg')
const fs=require('node:fs')
const {randomUUID}=require('node:crypto')
const assert=require('node:assert/strict')
const dir=process.argv[2]
assert(dir && dir.startsWith('/tmp/') && fs.statSync(dir+'/.s.PGSQL.5432').isSocket())
const pool=new Pool({host:dir,port:5432,user:'postgres',database:'postgres',max:100})
async function run(){
 const query=(...args)=>pool.query(...args)
 await query(`create role anon; create role authenticated; create role service_role;
 create schema auth; create table auth.users(id uuid primary key);
 create function auth.uid() returns uuid language sql as 'select null::uuid';
 create function auth.jwt() returns jsonb language sql as 'select null::jsonb';
 create publication supabase_realtime;`)
 for (const f of fs.readdirSync('supabase/migrations').sort()) {
   await query(fs.readFileSync('supabase/migrations/'+f,'utf8'))
 }
 await query(fs.readFileSync('supabase/optional/20261223120000_delivery_confirmation.sql','utf8'))
 await query(`insert into products(id,name,price,category) values (1,'Teste',32,'Menu');
 update settings set value='{"isOpen":true}' where key='store_status';
 insert into order_counters values ('daily',9900,to_char(now() at time zone 'America/Belem','YYYY-MM-DD'))`)
 const clients=await Promise.all(Array.from({length:100},()=>pool.connect()))
 await Promise.all(clients.map(c=>c.query('set role anon')))
 const requests=Array.from({length:1000},()=>({
   clientName:'Teste',clientPhone:'91900000000',clientDeviceToken:randomUUID(),requestId:randomUUID(),
   items:[{id:1,name:'Teste',price:32,quantity:2}],paymentMethod:'PIX',origin:'Delivery',
   total:67,deliveryDetails:{neighborhood:'Centro'}
 }))
 const ids=new Map(), times=[]
 const start=performance.now()
 await Promise.all(clients.map(async(c,i)=>{
   for(let j=0;j<20;j++){
     const p=requests[Math.floor(i/2)*20+j]
     const t=performance.now()
     const {rows:[{o}]}=await c.query('select public.submit_menu_order($1) o',[p])
     times.push(performance.now()-t)
     if(ids.has(p.requestId))assert.equal(ids.get(p.requestId),o.id)
     ids.set(p.requestId,o.id)
     assert.equal(o.total,67)
     await c.query('select public.menu_snapshot()')
     const {rowCount}=await c.query('select * from public.customer_orders($1,$2)',[[o.id],p.clientDeviceToken])
     assert.equal(rowCount,1)
   }
 }))
 const seconds=(performance.now()-start)/1000
 times.sort((a,b)=>a-b)
 assert.equal(new Set(ids.values()).size,1000)
 await Promise.all(clients.map(c=>c.query('reset role')))
 const results=await Promise.all(clients.map(c=>c.query("update orders set status='Em Preparação' where id=$1 and status='Novo'",[ids.values().next().value])))
 assert.equal(results.reduce((a,r)=>a+r.rowCount,0),1)
 clients.forEach(c=>c.release())
 const {rows:[row]}=await query('select count(*)::int orders, max(id)%1000000 seq from orders')
 assert.equal(row.orders,1000)
 assert.equal(+row.seq,10900)
 console.log({seconds,requests:times.length,orders:row.orders,p95ms:times[1899],maxms:times.at(-1),accepts:1})
}
run().then(()=>pool.end()).catch(e=>{console.error(e);process.exit(1)})
