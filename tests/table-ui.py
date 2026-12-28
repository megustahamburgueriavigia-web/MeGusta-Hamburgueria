import json
from urllib.parse import urlparse,parse_qs
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:4184/'
opened=False
channels={}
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
table=dict(id=1,number='01',status='occupied',client_name='Teste',bill_requested=True)
def order(i,status='Em Preparação'):
 return dict(id=i,client_phone='91900000000',origin='Mesa 01',date_time='18:05',client_name='Teste',items=[dict(name='Burger',id=1,quantity=1,price=32)],total=32,status=status,payment_method='PIX',paid=status=='Finalizado')
payments=[]
added=[]
def route(r):
 global opened
 u=r.request.url
 if u.startswith(base):return r.continue_()
 if 'supabase.co/' not in u:return r.abort()
 data=[]
 if 'auth/v1/token' in u:
  data=dict(access_token='fake',refresh_token='fake',expires_in=3600,token_type='bearer',user=dict(id='abcd',app_metadata=dict(megusta_role='master')))
 if 'menu_snapshot' in u:data=dict(open=opened,products=[],categories=[])
 if 'settings?' in u and 'store_status' in u:
  if r.request.method=='PATCH':opened=r.request.post_data_json['value']['isOpen']
  data=dict(value=dict(isOpen=opened))
 if '/tables?' in u:data=[table]
 if '/orders?' in u:data=[order(3),order(2,'Finalizado'),order(1,'Cancelado')]
 if '/products?' in u:data=[dict(id=1,name='Burger',category='Lanches',price=32,status='Disponível',image='/icon-180.png')]
 if '/create_order_atomic' in u:
  payload=r.request.post_data_json['p_order']
  added.append(payload)
  data=dict(payload,id=4)
 if '/settle_table' in u:
  payments.append(r.request.post_data_json)
  table.update(status='free',bill_requested=False)
  data=True
 r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 p,m=[b.new_page(service_workers='block') for i in range(2)]
 for page in (p,m):
  page.route('**/*',route)
  page.route_web_socket('**/*',socket)
  page.set_default_timeout(3500)
 p.set_viewport_size(dict(width=390,height=840))
 p.on('dialog',lambda d:d.accept())
 p.on('pageerror',lambda e:print(e))
 p.add_init_script('window.print=()=>{}')
 p.goto(base+'painel/')
 p.get_by_placeholder('Digite seu usuário').fill('Megusta')
 p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
 p.locator('button[type=submit]').click()
 p.get_by_text('Balcão',exact=True).first.click()
 p.get_by_text('Conta solicitada',exact=True).first.click()
 p.get_by_text('+ Cardápio Visual',exact=True).click()
 p.get_by_text('Adicionar',exact=True).first.click()
 p.get_by_text('Pedido',exact=True).first.click()
 p.get_by_text('Enviar Pedido',exact=True).click()
 p.wait_for_timeout(450)
 assert len(added)==1 and added[0]['origin']=='Mesa 01',added
 publish('orders',order(4),'INSERT')
 p.get_by_text('Pedido #4',exact=True).wait_for()
 p.evaluate('window.billLinks=[];window.open=url=>window.billLinks.push(url)')
 def share(paid):
  phone=p.get_by_label('WhatsApp do cliente com DDD')
  assert phone.input_value()=='91900000000'
  send=p.get_by_role('button',name='Enviar conta pelo WhatsApp')
  before=p.evaluate('billLinks.length')
  phone.fill('123')
  send.click()
  assert p.evaluate('billLinks.length')==before
  phone.fill('+55 (91) 98888-1234')
  send.click()
  url=urlparse(p.evaluate('billLinks.at(-1)'))
  assert url.hostname=='wa.me' and url.path=='/5591988881234'
  text=parse_qs(url.query)['text'][0]
  assert 'Burger' in text and '64,00' in text,text
  if paid:assert 'Conta paga' in text and '70,00' in text and '6,00' in text,text
  else:assert 'EM ABERTO' in text and 'Conta paga' not in text,text
 p.get_by_text('Imprimir conta em aberto',exact=True).click()
 share(False)
 p.get_by_role('button',name='Fechar',exact=True).last.click()
 p.locator('select').last.select_option('Dinheiro')
 cash=p.locator('input[type=text]').last
 cash.fill('40')
 pay=p.get_by_text('Confirmar Pagamento & Liberar Mesa 01',exact=True)
 pay.click()
 assert not payments
 cash.fill('70')
 pay.click()
 p.get_by_text('Conta paga • Mesa 01',exact=True).wait_for()
 share(True)
 print(payments)
 assert payments==[dict(p_id=1,p_ids=[3,4],p_total=64,p_method='Dinheiro',p_received=70,p_cancel=None)]
 publish('tables',table)
 p.wait_for_timeout(450)
 p.get_by_text('Livre',exact=True).first.wait_for()
 print('OK')
 b.close()
