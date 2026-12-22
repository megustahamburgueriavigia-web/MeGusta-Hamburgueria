"""Simulate Android discarding the WebView. All remote APIs are mocked."""
import mimetypes
from pathlib import Path
from playwright.sync_api import sync_playwright

base='https://appassets.androidplatform.net/'
profile=dict(id='m1',name='Moto',username='moto',role='entregador')
ticket=dict(id=518,origin='Delivery',date_time='17:00',client_name='Rota teste',
            status='Saiu para Entrega',entregador_id='m1',items=[],payment_method='Dinheiro',total=20)
logins=[]
checks=[]
connected=True
def route(r):
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0]
        if path.endswith('/'):path+='index.html'
        return r.fulfill(path=Path('dist')/path,content_type=mimetypes.guess_type(path)[0])
    if 'supabase.co/' not in u or not connected:return r.abort()
    data=[]
    if '/auth/v1/token' in u:
        logins.append(u)
        data=dict(access_token='test',refresh_token='test',expires_in=3600,token_type='bearer',
                  user=dict(id='m1',app_metadata=dict(megusta_staff=True)))
    if '/app_users?' in u:
        checks.append(u)
        data=profile
    if '/orders?' in u:data=[ticket]
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})

with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    context=b.new_context(viewport=dict(width=360,height=720),service_workers='block')
    context.set_default_timeout(6000)
    context.route('**/*',route)
    context.route_web_socket('**/*',lambda ws:None)
    def reopen():
        p=context.new_page()
        p.goto(base+'painel/')
        return p
    p=reopen()
    p.get_by_placeholder('Digite seu usuário').fill('moto')
    p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
    p.locator('button[type=submit]').click()
    p.get_by_text('Rota teste',exact=True).first.wait_for()
    p.wait_for_function("""localStorage.getItem('mg:courier:android:1')?.includes('Rota teste')""")
    assert 'mock-test-password' not in p.evaluate('JSON.stringify(localStorage)')
    p.close()
    connected=False
    p=reopen()
    p.get_by_text('Rota teste',exact=True).first.wait_for()
    connected=True
    with p.expect_response(lambda r:'/app_users?' in r.url):
        p.evaluate("window.dispatchEvent(new Event('mg:resume'))")
    assert len(logins)==1
    p.get_by_text('Sair',exact=True).first.click()
    p.get_by_placeholder('Digite seu usuário').wait_for()
    p.close()
    p=reopen()
    p.get_by_placeholder('Digite seu usuário').wait_for()
    assert not p.evaluate("localStorage.getItem('mg:courier:android:1')")
    p.get_by_placeholder('Digite seu usuário').fill('moto')
    p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
    p.locator('button[type=submit]').click()
    p.get_by_text('Rota teste',exact=True).first.wait_for()
    profile['role']='balcao'
    p.evaluate("window.dispatchEvent(new Event('mg:resume'))")
    p.get_by_placeholder('Digite seu usuário').wait_for()
    assert not p.evaluate("localStorage.getItem('mg:courier:android:1')")
    print('OK: mudança de perfil encerra a sessão antiga')
    print('OK Android: rota offline, retomada, login único, saída e reabertura')
    b.close()
