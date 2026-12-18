from playwright.sync_api import sync_playwright
from hashlib import sha256
from uuid import uuid4

base='http://127.0.0.1:4184/'
device=str(uuid4())
ticket=dict(id=20261219000123,origin='Delivery',date_time='17:00',client_name='Teste',
            status='Em Preparação',items=[],payment_method='PIX',total=40,paid=False,
            delivery_details=dict(tokenVersion=1))
digest=sha256(f"mg:delivery:v1:{ticket['id']}:{device}".encode()).digest()
code=str(1000+int.from_bytes(digest[:4],'big')%9000)

def route(r):
    u=r.request.url
    if u.startswith(base):return r.continue_()
    if 'supabase.co/' not in u:return r.abort()
    data=[]
    if 'cancel_pending' in u:
        ticket['status']='Cancelado'
        data=True
    if 'customer_orders' in u:data=[ticket]
    if 'menu_snapshot' in u:data=dict(open=True,products=[],categories=[])
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})

with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(service_workers='block',viewport=dict(width=375,height=800))
    p.route('**/*',route)
    p.route_web_socket('**/*',lambda ws:None)
    p.add_init_script(f"localStorage.setItem('megusta_client_device_token','{device}')")
    for status in ['Em Preparação','Pronto','Saiu para Entrega']:
        ticket['status']=status
        p.goto(base+'cardapio/?track='+str(ticket['id']))
        p.get_by_text(code,exact=True).wait_for(timeout=4000)


        assert p.get_by_text('Cancelar Pedido',exact=True).is_visible()==(status!='Saiu para Entrega')
    ticket['status']='Finalizado'
    p.reload()
    p.wait_for_function("localStorage.myOrderIds==='[]'",timeout=8000)
    ticket['status']='Em Preparação'
    p.goto(base+'cardapio/?track='+str(ticket['id']))
    p.get_by_text('Cancelar Pedido',exact=True).click(timeout=5000)
    p.get_by_text('Sim, Cancelar',exact=True).click(timeout=5000)
    p.wait_for_function("localStorage.myOrderIds==='[]'",timeout=5000)
    assert ticket['status']=='Cancelado'
    print('OK: cliente sem pedido finalizado e cancelamento após aceite')
