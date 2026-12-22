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
 await query(fs.readFileSync('supabase/optional/20261224120000_delivery_payment.sql','utf8'))
 const uid=randomUUID(), device=randomUUID()
 await query(`grant usage on schema auth to authenticated;
 create or replace function auth.uid() returns uuid language sql as 'select $$${uid}$$::uuid';
 insert into auth.users values ('${uid}');
 insert into app_users(id,name,username,role) values ('${uid}','Rota','rota','entregador');
 insert into orders(id,origin,date_time,client_name,status,entregador_id,delivery_token,client_device_token) values
 (1,'Delivery','10:00','Teste','Saiu para Entrega','${uid}','1234','${device}'),
 (2,'Delivery','10:00','Teste','Saiu para Entrega','outro','1234',null),
 (3,'Delivery','10:00','Teste','Cancelado','${uid}','1234',null)`)
 const a=await pool.connect(), b=await pool.connect()
 const pin=(await query('select delivery_token from orders where id=1')).rows[0].delivery_token
 assert.match(pin,/^[0-9]{4}$/)
 const confirm=(c,id=1,token=pin,time='11:00')=>c.query('select confirm_delivery($1,$2,$3) result',[id,token,time]).then(r=>r.rows[0].result)
 await a.query('set role anon')
 const customer=async key=>(await a.query('select customer_orders(array[1]::bigint[],$1) o',[key])).rows[0]?.o
 assert.equal((await customer(device)).delivery_token,pin)
 assert.equal(await customer(randomUUID()),undefined)
 await assert.rejects(confirm(a))
 await query(`insert into orders(id,origin,date_time,client_name,status,client_device_token)
 values(4,'Delivery','12:00','Cliente','Novo','${device}')`)
 const getCode=async()=> (await a.query('select customer_orders(array[4]::bigint[],$1) o',[device])).rows[0].o.delivery_token
 assert.equal(await getCode(),undefined)
 await query("update orders set status='Em Preparação' where id=4")
 const code=await getCode()
 assert.match(code,/^[0-9]{4}$/)
 await query("update orders set status='Pronto',paid=true,delivery_token=null where id=4")
 await query("update orders set status='Saiu para Entrega',delivery_token='0000' where id=4")
 assert.equal(await getCode(),code)
 await query("update app_users set role='balcao' where username='rota'")
 await b.query('set role authenticated')
 await assert.rejects(b.query("update orders set status='Finalizado' where id=4"),/token/)
 assert.equal(await confirm(b,4,''),'conflict')
 assert.equal(await confirm(b,4,'0000'),'conflict')
 assert.equal(await confirm(b,4,code),'confirmed')
 assert.equal((await query("select accepted_at <= dispatched_at and dispatched_at <= completed_at as valid from orders where id=4")).rows[0].valid,true)
 assert.equal((await query('select paid from orders where id=4')).rows[0].paid,true)
 await query("update app_users set role='entregador' where username='rota'")
 for(const c of [a,b]) await c.query('set role authenticated')
 assert.equal((await a.query("update orders set paid=true where id=1")).rowCount,0)
 assert.equal(await confirm(a,1,'0000'),'conflict')
 for(const id of [2,3]) assert.equal(await confirm(a,id),'conflict')
 assert.deepEqual(await Promise.all([confirm(a),confirm(b)]),['confirmed','confirmed'])
 assert.equal(await confirm(b,1,pin,'12:00'),'confirmed')
 assert.deepEqual((await query('select status,paid,delivered_at from orders where id=1')).rows[0],{status:'Finalizado',paid:true,delivered_at:'11:00'})
 await a.query('set role anon')
 assert.equal((await customer(device)).delivery_token,undefined)
 const cancel=async(id,key=device)=>(await a.query('select cancel_pending($1,$2) ok',[id,key])).rows[0].ok
 assert.equal(await cancel(1),false)
 for(const [id,status] of [[5,'Em Preparação'],[6,'Pronto'],[7,'Saiu para Entrega']]){
   await query("insert into orders(id,origin,date_time,client_name,status,client_device_token) values($1,'Delivery','12:00','Teste',$2,$3)",[id,status,device])
   assert.equal(await cancel(id,randomUUID()),false)
   assert.equal(await cancel(id),id!==7)
 }
 assert.equal((await query('select paid_at_dispatch and finalized_at is not null as ok from orders where id=4')).rows[0].ok,true)
 await query(`insert into settings(key,value) values('caixa_status','{"isOpen":true,"revision":"old","id":"test"}')`)
 const pay=()=>query(`update settings set value=value||'{"revision":"new","handoffs":[{"amountCents":4500}]}'::jsonb
  where key='caixa_status' and value->>'revision'='old'`)
 const results=await Promise.all([pay(),pay()])
 assert.equal(results[0].rowCount+results[1].rowCount,1)
 await query(`update settings set value=value||'{"isOpen":false}'::jsonb where key='caixa_status'`)
 assert.equal((await query("select snapshot->'handoffs'->0->>'amountCents' as amount from cash_closings where shift_id='test'")).rows[0].amount,'4500')
 console.log('OK repasse concorrente, pagamento anterior e fechamento arquivado')
 a.release();b.release();await pool.end()
 console.log('OK: owner device, role, wrong token, reassignment, cancellation, concurrent retry')
}
run().catch(e=>{console.error(e);process.exit(1)})
