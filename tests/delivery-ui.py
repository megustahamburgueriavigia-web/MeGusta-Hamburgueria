"""Local mobile browser, mocked Supabase, real service worker and offline mode."""
from playwright.sync_api import sync_playwright
import os
legacy=bool(os.getenv("LEGACY"))

base = 'http://127.0.0.1:4184/'
courier = dict(id='abcd', name='Moto', username='moto', role='entregador')
ticket = dict(id=20261219000123, origin='Delivery', date_time='17:00', client_name='Cliente teste',
              status='Saiu para Entrega', delivery_token='1759', entregador_id='abcd',
              items=[], payment_method='PIX', total=40, paid=False,
              delivery_details=dict(address='Rua A',number='2',neighborhood='Centro',phone='91900000000'))
calls = []

def route(r):
    u = r.request.url
    if u.startswith(base):
        return r.continue_()
    if 'supabase.co/' not in u:
        return r.abort()
    data = []
    if 'auth/v1/token' in u:
        data = dict(access_token='fake', refresh_token='fake', expires_in=3600, token_type='bearer',
                    user=dict(id='abcd',app_metadata=dict(megusta_staff=True)))
    if 'pix_config' in u:
        data=[dict(value=dict(chave='11999999999',nome='Loja teste'))]
    if '/app_users?' in u:
        data = courier
    if '/orders?' in u:
        data = [ticket]
    if '/orders?' in u and r.request.method=='PATCH':
        assert legacy and 'entregador_id=eq.abcd' in u and 'delivery_token=eq.1759' in u and 'status=eq.Saiu' in u
        assert r.request.post_data_json['paid'] is True and r.request.post_data_json['status']=='Finalizado'
        ticket.update(status='Finalizado',paid=True)
        data=[{'id':ticket['id']}]
    if 'rpc/confirm_delivery' in u:
        calls.append(r.request.post_data_json)
        if len(calls)==1:
            return r.fulfill(status=503,json={'message':'offline'})
        if legacy:
            return r.fulfill(status=404,json={'code':'PGRST202','message':'missing'})
        ticket.update(status='Finalizado',paid=True)
        data = 'confirmed'
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})

with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=390,height=844),has_touch=True,is_mobile=True)
    p.set_default_timeout(8000)
    p.route('**/*',route)
    p.route_web_socket('**/*',lambda ws: None)
    p.on('pageerror',lambda err:print(err))
    p.goto(base+'painel/')
    p.get_by_placeholder('Digite seu usuário').fill('moto')
    p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
    p.locator('button[type=submit]').click()
    customer=p.get_by_text('Cliente teste',exact=True).first
    customer.wait_for()
    p.wait_for_function('!!navigator.serviceWorker.controller')
    customer.click()
    p.locator('svg').filter(has_text='Pix do pedido').wait_for()
    p.context.set_offline(True)
    p.reload()
    customer.click()
    p.locator('svg').filter(has_text='Pix do pedido').wait_for()
    p.get_by_text('Finalizar Entrega (Token)').click()
    code=p.get_by_placeholder('0000')
    code.fill('175')
    assert code.is_visible() and not calls
    code.fill('0000')
    p.get_by_text('Código de segurança inválido.',exact=False).wait_for()
    code.fill('1759')
    pending=p.get_by_text('Aguardando sincronização',exact=False)
    pending.wait_for()
    p.reload()
    pending.wait_for()
    assert not calls
    p.context.set_offline(False)
    p.get_by_text('confirmada pelo servidor.',exact=False).wait_for()
    assert len(calls)==2 and calls[0]==calls[1] and calls[0]['p_token']=='1759'
    pending.wait_for(state='hidden')
    p.get_by_text('Ver Minhas Entregas').click()
    customer.wait_for()
    print('OK: offline reload, rejected wrong token, persisted queue, 503 retry and history')
    b.close()
