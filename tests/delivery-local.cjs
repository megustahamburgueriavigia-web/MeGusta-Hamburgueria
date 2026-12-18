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
 // Exercise the existing policy in the currently deployed schema first.
 await a.query('begin')
 await a.query('set local role authenticated')
 const patch=(id,token)=>a.query(`update orders set status='Finalizado',paid=true,delivered_at='11:00',updated_at=now()
  where id=$1 and delivery_token=$2 and entregador_id=auth.uid()::text and origin='Delivery'
  and status='Saiu para Entrega' and not is_refunded returning id`,[id,token])
 assert.equal((await patch(1,'0000')).rowCount,0)
 assert.equal((await patch(2,'1234')).rowCount,0)
 assert.equal((await patch(3,'1234')).rowCount,0)
 assert.equal((await patch(1,'1234')).rowCount,1)
 assert.equal((await patch(1,'1234')).rowCount,0)
 await a.query('rollback')
 console.log('OK: existing courier policy and retries')
 await query(fs.readFileSync('supabase/optional/20261222120000_offline_delivery.sql','utf8'))
 const confirm=(c,id=1,token='1234',time='11:00')=>c.query('select confirm_delivery($1,$2,$3) result',[id,token,time]).then(r=>r.rows[0].result)
 await a.query('set role anon')
 const customer=async key=>(await a.query('select customer_orders(array[1]::bigint[],$1) o',[key])).rows[0]?.o
 assert.equal((await customer(device)).delivery_token,'1234')
 assert.equal(await customer(randomUUID()),undefined)
 await assert.rejects(confirm(a))
 for(const c of [a,b]) await c.query('set role authenticated')
 assert.equal((await a.query("update orders set paid=true where id=1")).rowCount,0)
 assert.equal(await confirm(a,1,'9999'),'conflict')
 for(const id of [2,3]) assert.equal(await confirm(a,id),'conflict')
 assert.deepEqual(await Promise.all([confirm(a),confirm(b)]),['confirmed','confirmed'])
 assert.equal(await confirm(b,1,'1234','12:00'),'confirmed')
 assert.deepEqual((await query('select status,paid,delivered_at from orders where id=1')).rows[0],{status:'Finalizado',paid:true,delivered_at:'11:00'})
 await a.query('set role anon')
 assert.equal((await customer(device)).delivery_token,undefined)
 a.release();b.release();await pool.end()
 console.log('OK: owner device, role, wrong token, reassignment, cancellation, concurrent retry')
}
run().catch(e=>{console.error(e);process.exit(1)})
