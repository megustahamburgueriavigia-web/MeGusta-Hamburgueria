import json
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
 r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/usr/bin/chromium')
 p,m=[b.new_page(service_workers='block') for i in range(2)]
 for page in (p,m):
  page.route('**/*',route)
  page.route_web_socket('**/*',socket)
  page.set_default_timeout(3500)
 m.goto(base+'cardapio/')
 p.goto(base+'painel/')
 p.get_by_placeholder('Digite seu usuário').fill('Megusta')
 p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
 p.locator('button[type=submit]').click()
 p.get_by_text('Balcão',exact=True).first.click()
 p.get_by_text('Pedidos em tempo real',exact=True).wait_for()
 for button,status in [('Ligar pedidos','LOJA ABERTA'),('Desligar pedidos','LOJA FECHADA')]:
  p.get_by_text(button,exact=True).click()
  p.get_by_text(status,exact=True).first.wait_for()
  publish('settings',dict(key='store_status',value=dict(isOpen=opened)))
  m.get_by_text(status,exact=True).first.wait_for()
  print(status)
 publish('orders',dict(id=20261219000123,date_time='13:00',client_name='Cliente',origin='Retirada no Balcão',payment_method='PIX',paid=False,status='Novo',items=[dict(id=1,name='Produto',price=32,quantity=2)],total=64),'INSERT')
 p.get_by_text('Aceitar e Imprimir',exact=True).first.wait_for()
 print('INSERT OK')
 publish('orders',dict(id=20261219000124,date_time='13:10',client_name='Cliente',origin='Delivery',payment_method='PIX',paid=False,status='Saiu para Entrega',entregador_id='moto',delivery_token='4815',items=[],total=40),'INSERT')
 p.get_by_text('Token 4815',exact=True).first.wait_for()
 print('TOKEN OK')
 b.close()
