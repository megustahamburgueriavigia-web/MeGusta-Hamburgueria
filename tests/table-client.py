"""Mobile QR checkout. Serve dist on port 4194. All APIs are simulated."""
from playwright.sync_api import sync_playwright
base='http://127.0.0.1:4194/'
product=dict(id=1,name='Hambúrguer teste',price=32,status='Disponível',category='Lanches',image='/icon-180.png',description='Teste')
orders=[]
bill=False
payment=None
errors=[]
def route(r):
    global bill, payment
    u=r.request.url
    if u.startswith(base):return r.continue_()
    if 'supabase.co/' not in u:return r.abort()
    data=[]
    if 'menu_snapshot' in u:data=dict(open=True,products=[product],categories=[dict(id=1,name='Lanches')])
    if 'submit_menu_order' in u:
        o=r.request.post_data_json['p_order']
        assert o['origin']=='Mesa 01' and not o['clientPhone'] and o['clientName']=='Mesa 01' and o['total']==32
        assert o['items'][0]['notes']=='Sem cebola'
        data=dict(o,id=100+len(orders))
        orders.append(data)
    if 'table_service' in u:data=dict(orders=orders,bill=bill,canUndo=bill,payment=payment if bill else None,pix=dict(chave="teste@example.com",nome="Teste"))
    if 'request_table_payment' in u:
        payload=r.request.post_data_json
        assert payload['p_total']==6400
        payment=dict(method=payload['p_method'],total=6400,received=payload['p_cents'])
        bill=True
        data=True
    if 'undo_table_bill' in u:bill=False;data=True
    if 'cancel_pending' in u:orders.pop();data=True
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=360,height=760),is_mobile=True,has_touch=True)
    p.route('**/*',route)
    p.route_web_socket('**/*',lambda ws:None)
    p.on('pageerror',lambda e:errors.append(str(e)))
    p.on('dialog',lambda d:d.accept())
    p.set_default_timeout(8500)
    p.goto(base+'cardapio/?table=01')
    def btn(name):return p.get_by_role('button',name=name,exact=True)
    def send():
        btn('Adicionar ao Pedido').first.click()
        p.get_by_placeholder('Ex. Sem cebola, molho à parte').fill('Sem gelo')
        p.get_by_role('button',name='Adicionar ao carrinho').click()
        p.get_by_text('Carrinho',exact=True).first.click()
        p.get_by_text('Obs: Sem gelo',exact=True).click()
        p.get_by_label('Observações de Hambúrguer teste').fill('Sem cebola')
        assert not p.locator('input[placeholder*="João"]').count()
        assert not p.get_by_text('Quero receber a via',exact=False).count()
        btn('Enviar Pedido').click()
        btn('Enviar Pedido').wait_for(state='hidden')
        p.get_by_text('Aguardando aceite',exact=True).first.wait_for()
    send()
    orders[0]['status']='Em Preparação'
    p.get_by_text('Aceito · Em preparo',exact=True).wait_for()
    orders[0]['status']='Pronto'
    p.get_by_text('Pronto · Em mesa',exact=True).wait_for()
    send()
    p.reload()
    p.locator('#mesa-ativa strong').filter(has_text='64,00').wait_for()
    btn('Solicitar a conta').click()
    p.get_by_label('Dinheiro',exact=True).check()
    p.get_by_placeholder('R$ 0,00').fill('100')
    p.get_by_text('Troco de',exact=False).wait_for()
    btn('Confirmar solicitação').click()
    btn('Cancelar solicitação da conta').click()
    btn('Solicitar a conta').wait_for()
    for method in ['PIX','Cartão de Crédito','Cartão de Débito','Pagar no balcão']:
        btn('Solicitar a conta').click()
        p.get_by_text(method,exact=True).first.click()
        btn('Confirmar solicitação').click()
        btn('Cancelar solicitação da conta').wait_for()
        if method=='PIX':
            assert '540564.00' in p.get_by_label('Pix Copia e Cola',exact=True).input_value()
        assert payment['method']==('Balcão' if method=='Pagar no balcão' else method)
        btn('Cancelar solicitação da conta').click()
        btn('Solicitar a conta').wait_for()
    p.locator('summary').last.click()
    btn('Cancelar pedido').click()
    p.locator('#mesa-ativa strong').filter(has_text='32,00').wait_for()
    assert len(orders)==1 and not bill and not errors,errors
    assert p.evaluate('document.documentElement.scrollWidth<=innerWidth')
    print('OK: QR, aceite, em mesa, segundo pedido, soma, recarga, conta e cancelamento')
    orders.clear()
    p.wait_for_url(base+'cardapio/')
    btn('Adicionar ao Pedido').first.wait_for()
    assert not p.locator('#mesa-ativa').count()
    print('OK saída da mesa e retorno ao cardápio geral')
