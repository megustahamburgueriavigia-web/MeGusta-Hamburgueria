from playwright.sync_api import sync_playwright
from uuid import uuid4
from pathlib import Path
base='https://test.invalid/'
key=str(uuid4())
item=dict(id=1,name='Cola',category='Bebidas',status='Disponível',price=5,description='Teste',image='/icon-180.png',addons=[])
order=dict(id=20261222000123,origin='Retirada no Balcão',date_time='17:00',client_name='Teste',status='Em Preparação',items=[dict(item,quantity=1)],payment_method='PIX',total=5,paid=False)
owner=None
attempts=[]
def route(r):
    global owner
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0].split('#')[0]
        return r.fulfill(path=Path('dist')/(path+'index.html' if path.endswith('/') else path))
    data=[]
    if 'menu_snapshot' in u:data=dict(open=True,products=[item],categories=[])
    if 'submit_menu_order' in u:
        attempts.append(r.request.post_data_json['p_order']['requestId'])
        if len(attempts)==1:return r.fulfill(status=503,json={'message':'lost response'},headers={'access-control-allow-origin':'*'})
        owner=r.request.post_data_json['p_order']['clientDeviceToken']
        data=dict(id=order['id'],clientName='Teste',origin=order['origin'],paymentMethod='PIX',total=5)
    if 'customer_orders' in u and r.request.post_data_json['device']==owner:data=[order]
    if 'linked_order_status' in u:
        assert r.request.post_data_json==dict(p_id=order['id'],p_key=key)
        data={k:order[k] for k in ['id','status','origin','date_time']}
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    def visit(path):
        p=b.new_page(viewport=dict(width=375,height=800),service_workers='block')
        p.set_default_timeout(4000)
        p.route('**/*',route)
        p.route_web_socket('**/*',lambda ws:None)
        p.on('pageerror',lambda e:print(str(e)))
        p.goto(base+'cardapio/'+path)
        return p
    stale=visit('?track=99999')
    stale.get_by_role('button',name='Adicionar ao Pedido',exact=True).first.wait_for()
    stale.wait_for_timeout(500)
    assert not stale.locator('#order-tracker').is_visible()
    assert not stale.get_by_text('Acompanhar (1)').count()
    stale.reload()
    stale.get_by_role('button',name='Adicionar ao Pedido',exact=True).first.wait_for()
    stale.close()
    p=visit('?track='+str(order['id'])+'#pedido='+key)
    p.get_by_text('Em Preparação',exact=True).wait_for()
    assert not p.get_by_text('Cancelar Pedido').count()
    p.get_by_text('Fazer outro pedido',exact=True).click()
    p.get_by_text('Carrinho',exact=True).first.click()
    p.get_by_text('Acompanhar meus pedidos',exact=False).first.click()
    p.get_by_text('Em Preparação',exact=True).wait_for()
    print('OK link em outro aparelho e acesso pelo carrinho')
    p=visit('')
    p.get_by_role('button',name='Adicionar ao Pedido',exact=True).first.click()
    p.get_by_text('Carrinho',exact=True).first.click()
    p.get_by_text('🏪 Retirada',exact=False).first.click()
    p.get_by_placeholder('Ex: João da Silva').fill('Teste')
    p.get_by_placeholder('Ex: 91985868932').fill('91900000000')
    p.get_by_text('Concluir e Enviar Pedido',exact=False).click()
    p.get_by_text('Envio sem confirmação',exact=False).first.wait_for(timeout=8000)
    p.reload()
    p.get_by_text('Carrinho',exact=True).first.click()
    p.get_by_text('🏪 Retirada',exact=False).first.click()
    p.get_by_placeholder('Ex: João da Silva').fill('Teste')
    p.get_by_placeholder('Ex: 91985868932').fill('91900000000')
    p.get_by_text('Concluir e Enviar Pedido',exact=False).click()
    p.get_by_text('Fazer Outro Pedido',exact=True).click()
    p.get_by_role('button',name='Adicionar ao Pedido',exact=True).first.wait_for()
    p.get_by_text('Pedidos',exact=True).last.click()
    p.get_by_text('Seu Pedido • Teste',exact=False).first.wait_for()
    print('OK compra, voltar ao cardápio e acompanhar')

    assert len(attempts)==2 and attempts[0]==attempts[1],attempts
    assert not p.evaluate("sessionStorage.getItem('megusta:pending-checkout:v1')")
    print('OK mesma chave após erro e recarga')
