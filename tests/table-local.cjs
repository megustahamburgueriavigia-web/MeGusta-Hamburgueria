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
 for(const f of fs.readdirSync('supabase/optional').sort()) await query(fs.readFileSync('supabase/optional/'+f,'utf8'))
 const uid=randomUUID(),token=randomUUID()
 await query(`grant usage on schema auth to authenticated;
 create or replace function auth.uid() returns uuid language sql as 'select $$${uid}$$::uuid';
 insert into auth.users values ('${uid}');
 insert into app_users(id,name,username,role) values ('${uid}','Teste','teste','balcao');
 insert into tables(id,number) values(1,'01') on conflict(id) do nothing;
 insert into products(id,name,price,category) values(1,'Teste',32,'Menu');
 update settings set value='{"isOpen":true}' where key='store_status'`)
 const a=await pool.connect(),b=await pool.connect()
 for(const c of [a,b]) await c.query('set role authenticated')
 const payload={origin:'Mesa 01',clientName:'Teste',paymentMethod:'PIX',items:[{id:1,name:'Teste',price:32,quantity:1}],total:32,deliveryDetails:{},clientPhone:'91900000000'}
 const manual=async()=> (await a.query('select create_order_atomic($1) as o',[{...payload,status:'Em Preparação',requestId:randomUUID()}])).rows[0].o.id
 const first=await manual()
 await b.query('set role anon')
 const second=(await b.query('select submit_menu_order($1) as o',[{...payload,clientDeviceToken:token,requestId:randomUUID()}])).rows[0].o.id
 for(const device of [randomUUID(),token]) assert.equal((await b.query("select request_table_bill('01',$1) ok",[device])).rows[0].ok,device===token)
 const pay=(c,ids,total,received)=>c.query("select settle_table(1,$1,$2,'Dinheiro',$3)",[ids,total,received])
 await assert.rejects(pay(b,[first,second],64,100))
 await b.query('set role authenticated')
 await assert.rejects(pay(a,[first],32,32),/Consumo alterado/)
 await assert.rejects(pay(a,[first,second],64,100),/Confira/)
 await a.query("update orders set status='Em Preparação' where id=$1",[second])
 await assert.rejects(pay(a,[first,second],64,50),/Confira/)
 const results=await Promise.allSettled([a,b].map(c=>pay(c,[first,second],64,100)))
 assert.equal(results.filter(r=>r.status==='fulfilled').length,1)
 assert.equal((await query("select count(*)::int n from tables where id=1 and status='free' and not bill_requested")).rows[0].n,1)
 const third=await manual()
 await a.query("select settle_table(1,$1,32,'PIX',32)",[[third]])
 assert.equal((await query("select count(*)::int n from orders where paid and status='Finalizado' and payment_method='Dinheiro'")).rows[0].n,2)
 assert.equal((await query('select sum(change_given)::int n from orders')).rows[0].n,36)
 await b.query('set role anon')
 const submit=(id=randomUUID())=>b.query('select submit_menu_order($1) as o',[{...payload,clientName:undefined,clientPhone:undefined,clientDeviceToken:token,requestId:id}]).then(r=>r.rows[0].o.id)
 const rpc=(name,key=token)=>b.query("select "+name+"('01',$1) v",[key]).then(r=>r.rows[0].v)
 const cancel=id=>b.query("select cancel_pending($1,$2) v",[id,token]).then(r=>r.rows[0].v)
 const rid=randomUUID(),one=await submit(rid)
 assert.equal(await submit(rid),one)
 await a.query("update orders set status='Pronto' where id=$1",[one])
 assert.equal(await cancel(one),false)
 const two=await submit()
 assert.equal(await rpc('table_service',randomUUID()),null)
 assert.equal((await rpc('table_service')).orders.reduce((n,o)=>n+o.total,0),64)
 assert.equal(await rpc('request_table_bill'),true)
 assert.equal(await rpc('undo_table_bill',randomUUID()),false)
 await assert.rejects(submit(),/Conta solicitada/)
 assert.equal(await rpc('undo_table_bill'),true)
 assert.equal(await cancel(two),true)
 assert.equal((await rpc('table_service')).orders.length,1)
 await pay(a,[one],32,32)
 assert.equal(await rpc('table_service'),null)
 assert.equal(await cancel(await submit()),true)
 assert.equal((await query("select status from tables where id=1")).rows[0].status,'free')
 console.log('OK: counter, QR, bill, stale balance, cash, double checkout, reuse and PIX')
 a.release();b.release();await pool.end()
}
run().catch(e=>{console.error(e);process.exit(1)})
