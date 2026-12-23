from playwright.sync_api import sync_playwright
from pathlib import Path
base='https://test.invalid/'
requests=[]
def route(r):
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0]
        return r.fulfill(path=Path('dist')/(path+'index.html' if path.endswith('/') else path))
    requests.append(u)
    data=[]
    if 'auth/v1/token' in u:
        data=dict(access_token='fake',refresh_token='fake',expires_in=3600,token_type='bearer',user=dict(id='abcd',app_metadata=dict(megusta_staff=True)))
    if 'app_users?' in u:data=dict(id='abcd',role='cozinha',username='cozinha',name='Produção')
    if 'kitchen_queue' in u:data=[dict(id=123,origin='Delivery',status='Novo',items=[dict(name='Burger',quantity=2)])]
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
    p=w.chromium.launch(executable_path='/usr/bin/chromium').new_page(service_workers='block')
    p.route('**/*',route)
    p.route_web_socket('**/*',lambda ws:None)
    p.set_default_timeout(5000)
    p.goto(base+'painel/')
    p.get_by_placeholder('Digite seu usuário').fill('cozinha')
    p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
    p.locator('button[type=submit]').click()
    p.get_by_text('Burger',exact=False).wait_for()
    assert p.get_by_text('Novo',exact=True).is_visible()
    assert not p.locator('article button').count()
    assert not any('/orders?' in u or 'claim_arrival_print' in u or 'settings?' in u for u in requests)
    print('OK login Cozinha restrito à fila')
