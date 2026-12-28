import json
from playwright.sync_api import sync_playwright
import mimetypes
import os
from pathlib import Path
base='https://appassets.androidplatform.net/'
dist=Path('dist').resolve()
polls=[]
claims=[]
receipts=[]
updates={}
opened=False
channels={}
calls=[]
shift=dict(id='test',openedAt='2026-01-01T00:00:00Z',openedBy='Teste',initialAmount=10,isOpen=True,revision='one')
payments=[]
def socket(ws):
 def receive(raw):
  msg=json.loads(raw)
  if isinstance(msg,list):
   msg=dict(zip(["join_ref","ref","topic","event","payload"],msg))
  changes=[dict(c,id=i+1) for i,c in enumerate(msg['payload'].get('config',{}).get('postgres_changes',[]))]
  if changes: channels[msg['topic']]=(ws,changes)
  ws.send(json.dumps([msg["join_ref"],msg["ref"],msg["topic"],"phx_reply",dict(status="ok",response=dict(postgres_changes=changes))]))
 ws.on_message(receive)
def publish(table,record,event='UPDATE'):
 for topic,(ws,changes) in list(channels.items()):
  for c in changes:
   if c['table']==table:
    data=dict(schema='public',table=table,type=event,record=record,old_record={},columns=[],commit_timestamp='2026-12-18T12:00:00Z')
    ws.send(json.dumps([None,None,topic,"postgres_changes",dict(ids=[c["id"]],data=data)]))
def route(r):
 global opened
 u=r.request.url
 if u.startswith(base):
  path=u[len(base):].split('?')[0]
  if path.endswith('/'):path+='index.html'
  asset=(dist/path).resolve()
  if dist not in asset.parents or not asset.is_file():return r.abort()
  headers={"Content-Security-Policy":os.getenv("APK_CSP") or "script-src 'self'; frame-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'"} if path.endswith('.html') else {}
  return r.fulfill(headers=headers,body=asset.read_bytes(),content_type=mimetypes.guess_type(path)[0] or 'application/octet-stream')
 if 'supabase.co/' not in u:return r.abort()
 data=[]
 if '/orders?' in u and 'id=in.' in u:
  data=[v for k,v in updates.items() if str(k) in u]
 if "/orders?select=id"  in u:polls.append(u)
 if 'auth/v1/token' in u:
  data=dict(access_token='fake',refresh_token='fake',expires_in=3600,token_type='bearer',user=dict(id='abcd',app_metadata=dict(megusta_staff=True)))
 if '/app_users?' in u:
  data=dict(id='abcd',role='balcao',username='caixa',name='Caixa') if 'username=eq' in u else [dict(id=i,name=i,role='entregador') for i in ['Ana','João']]
 if '/orders?' in u and r.request.method=='PATCH':
  calls.append((u,r.request.post_data_json))
  data=[dict(id=132 if 'id=eq.132' in u else 20261219000125)]
 if '/claim_arrival_print' in u:
  claims.append(r.request.post_data_json['p_id'])
  data=claims[-1]==126
 if '/order-copy' in u:
  receipts.append(r.request.post_data_json['id'])
  data=dict(copyStatus='accepted',message='')
 if '/orders?' in u and 'id=eq.126&' in u and r.request.method=='PATCH':
  data=[dict(id=126,origin='Balcão',status='Em Preparação',total=20,payment_method='PIX',items=[])]
 if 'menu_snapshot' in u:data=dict(open=opened,products=[],categories=[])
 if 'settings?' in u and 'caixa_status' in u:
  if r.request.method=='PATCH':
   payments.append(r.request.post_data_json)
   shift.update(payments[-1]['value'])
  data=dict(value=shift)
 if 'settings?' in u and 'store_status' in u:
  if r.request.method=='PATCH':opened=r.request.post_data_json['value']['isOpen']
  data=dict(value=dict(isOpen=opened))
 r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 p=b.new_page(viewport=dict(width=360,height=640),device_scale_factor=3,is_mobile=True,has_touch=True)
 for page in (p,):
  page.route('**/*',route)
  page.route_web_socket('**/*',socket)
  page.set_default_timeout(3500)

 def wait_for_js(expression):
  for _ in range(70):
   if p.evaluate(expression):return
   p.wait_for_timeout(50)
  raise AssertionError(expression)
 p.add_init_script("""AbortSignal.timeout=undefined;
 window.bells=[];
 window.MeGustaAlerts={watch:on=>window.watching=on,ring:id=>bells.push(id)}""")
 p.goto(base+'painel/')
 p.get_by_placeholder('Digite seu usuário').wait_for()
 assert p.locator('a[href*="cardapio"]').first.get_attribute('href')=='https://megusta-vigia.patientpond4.chatgpt.site/cardapio/'
 assert not p.evaluate("!!window.watching")
 p.get_by_placeholder('Digite seu usuário').fill('caixa')
 p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
 p.locator('button[type=submit]').click()

 p.get_by_text('Pedidos em tempo real',exact=True).wait_for()
 wait_for_js("window.watching===true")
 status=p.get_by_label('Estado da conexão dos pedidos')
 status.click()
 sync=p.get_by_text('Sincronizar pedidos',exact=True)
 p.context.set_offline(True)
 wait_for_js("JSON.parse(localStorage.getItem('mg:connection:v1')||'[]')[0]?.state===0")
 assert sync.is_disabled()
 with p.expect_response(lambda r:'/orders?' in r.url and 'select=*' in r.url):
  p.context.set_offline(False)
 p.get_by_text('Pedidos em tempo real',exact=True).wait_for()
 with p.expect_response(lambda r:'/orders?' in r.url and 'select=*' in r.url):
  sync.click()
 status.click()
 assert not calls
 print('OK conexão interrompida, recuperação automática e atualização manual')
 p.evaluate("window.mgCheckOrders()")
 assert polls
 publish('orders',dict(id=20261219000125,date_time='13:10',client_name='Cliente de exemplo',delivery_details=dict(address='Rua Exemplo',number='10',neighborhood='Centro',phone=''),origin='Delivery',payment_method='PIX',paid=False,status='Pronto',delivery_token='4815',items=[dict(id=1,name='Hambúrguer',price=20,quantity=2)],total=40),'INSERT')
 p.evaluate('''localStorage.setItem('mg:print-check:20261219000125','1')
 window.dispatchEvent(new Event('storage'))
 window.dispatchEvent(new Event('mg:printer-offline'))''')
 p.get_by_text('Ciente',exact=True).click()
 p.get_by_text('Segunda via',exact=True).click()
 p.locator('pre').filter(has_text='SEGUNDA VIA').first.wait_for()
 p.get_by_text('Fechar',exact=True).last.click()
 p.get_by_text('Conferido',exact=True).click()
 assert not p.evaluate("localStorage.getItem('mg:print-check:20261219000125')")
 assert not calls
 print('OK aviso de desconexão, segunda via e conferência sem modificar pedido')
 btn=p.get_by_text('Escolher entregador',exact=True).first
 btn.scroll_into_view_if_needed()
 btn.click()
 dispatch=p.get_by_text('Despachar',exact=True)
 assert dispatch.is_disabled() and not calls
 p.get_by_label('Entregador responsável').select_option(label='João')
 dispatch.click()
 dispatch.wait_for(state='hidden')
 assert len(calls)==1
 url,body=calls[0]
 assert 'id=eq.20261219000125' in url and 'status=eq.Pronto' in url and 'entregador_id=is.null' in url
 assert body['entregador_id']=='João' and body['status']=='Saiu para Entrega' and 'delivery_token' not in body
 print('OK: Balcão escolheu o segundo entregador para o pedido pronto')
 assert not any(p.evaluate('bells'))
 p.evaluate('''window.testPrints=0
 window.prompt=(key,html)=>{if(key==='megusta-print-v1'){window.testPrints++;return 'ok'}}
 void 0''')
 for number in [126,127]:
  publish('orders',dict(id=number,date_time='13:15',client_name='Teste '+str(number),origin='Balcão',payment_method='PIX',paid=False,status='Novo',items=[],total=20),'INSERT')
  wait_for_js("bells.at(-1)==='126'")
 p.get_by_text('Teste 127',exact=True).first.wait_for(state='attached')
 p.evaluate("mgSilence('126')")
 wait_for_js("bells.at(-1)==='127'")
 p.evaluate("mgSilence('126')")
 assert p.evaluate("bells.at(-1)==='127'")
 p.keyboard.press('AudioVolumeDown')
 wait_for_js("bells.at(-1)===''")
 assert len(calls)==1
 print('OK: consulta sem AbortSignal.timeout, fila e volume sem alterar venda')
 wait_for_js("window.testPrints===1")
 assert not receipts and sorted(claims)==[126,127],claims
 p.get_by_text('Aceitar Pedido',exact=True).first.wait_for()
 assert p.get_by_role('button',name='Enviar comanda',exact=True).count()>=2
 with p.expect_response(lambda r:'/order-copy' in r.url):
  p.get_by_text('Teste 126',exact=True).locator('xpath=ancestor::*[.//button[@title="Aceitar pedido e enviar a via ao cliente"]][1]').get_by_text('Aceitar Pedido',exact=True).click()
 assert receipts==[126] and p.evaluate("testPrints")==1
 print('OK impressão na chegada, reserva única e WhatsApp no aceite')
 from datetime import datetime,timezone,timedelta
 def ago(minutes):return (datetime.now(timezone.utc)-timedelta(minutes=minutes)).isoformat()
 p.evaluate('''window.tones=[];
 const start=OscillatorNode.prototype.start;
 OscillatorNode.prototype.start=function(...args){tones.push(this.frequency.value);return start.apply(this,args)};void 0''')
 ticket=dict(id=128,date_time='13:16',client_name='Teste atraso',origin='Delivery',payment_method='PIX',paid=False,status='Em Preparação',items=[],total=20,accepted_at=ago(61))
 publish('orders',ticket,'INSERT')
 p.get_by_text('URGENTE · 61 min',exact=False).first.wait_for()
 wait_for_js('tones.includes(880)')
 updates[128]=ticket
 ticket.update(status='Saiu para Entrega',entregador_id='Ana',dispatched_at=ago(18))
 publish('orders',ticket,'UPDATE')
 p.get_by_text('URGENTE · 61 min',exact=False).first.wait_for(state='hidden')
 ticket.update(status='Finalizado',completed_at=ago(0),paid=True)
 publish('orders',ticket,'UPDATE')
 p.get_by_text('Entregue #128 · Ana').wait_for()
 wait_for_js('tones.includes(1047)')
 assert not p.get_by_text('Desempenho das entregas',exact=True).count()
 assert p.get_by_text('Entregas',exact=True).count()==0
 assert p.get_by_text('Monitor de Entregas',exact=True).count()==1
 p.get_by_text('Monitor de Entregas',exact=True).click()
 p.get_by_text('Desempenho das entregas',exact=True).click()
 p.get_by_text('Saída até entrega · 18 min').wait_for()
 p.locator('details select').first.select_option('Ana')
 p.get_by_text('Ana por dia',exact=False).wait_for()
 p.get_by_text('Tempos por pedido',exact=True).click()
 assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
 print('OK atraso crítico, entrega, sons distintos, filtros e gráfico individual')
 ticket.update(id=130,payment_method='Dinheiro',paid_at_dispatch=False,finalized_at=ago(0))
 publish('orders',ticket,'INSERT')
 p.get_by_role('button',name='Caixa',exact=True).first.click()
 p.get_by_text('Acerto dos entregadores',exact=False).first.click()
 p.get_by_label('Recebido de Ana').fill('15.50')
 p.on('dialog',lambda d:d.accept())
 p.get_by_text('Registrar repasse',exact=True).first.click()
 p.get_by_text('Falta R$ 4,50',exact=True).wait_for()
 assert len(payments)==1 and shift['handoffs'][0]['amountCents']==1550
 print('OK Balcão: caixa em aberto, repasse parcial e saldo')
 p.get_by_role('button',name='Cozinha',exact=True).click()
 kitchen=p.get_by_label('Fila da cozinha')
 kitchen.get_by_text('Novos',exact=False).first.wait_for()
 for number,origin,age in [(131,'Delivery',36),(132,'Mesa 01',65)]:
  publish('orders',dict(id=number,origin=origin,accepted_at=ago(age),status='Em Preparação',date_time='13:00',client_name='Cliente privado',delivery_token='4822',items=[dict(id=1,name='Combo da casa',quantity=2,price=23,notes='Sem cebola',comboDetails=dict(fries=True,drinkName='Suco de manga'),addons=[dict(name='Bacon',quantity=1,price=3)])],total=52),'INSERT')
 kitchen.get_by_text('Urgente',exact=True).wait_for()
 assert 'Mesa 01' in kitchen.locator('article').first.inner_text()
 assert '4822' not in kitchen.inner_text() and 'Cliente privado' not in kitchen.inner_text()
 kitchen.get_by_role('button',name='Mesa · 1').click()
 assert kitchen.locator('article').count()==1
 for detail in ['Sem cebola','Suco de manga','Bacon']:assert detail in kitchen.inner_text()
 assert not kitchen.get_by_text('Marcar como pronto').count()
 assert not kitchen.locator('article button').count()
 print('OK cozinha somente leitura, prioridades, privacidade e filtros')
 b.close()
