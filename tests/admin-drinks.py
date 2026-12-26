"""Isolated ADM test on built files. No network or real account."""
from pathlib import Path
from playwright.sync_api import sync_playwright
base='https://test.invalid/'
products=[dict(id=i,name=name,price=20,status='Disponível',category='Combos' if i==1 else 'Bebidas',image='/icon-180.png',description='Teste',combo_drink_options=['Suco'] if i==1 else []) for i,name in enumerate(['Combo X','Suco','Água'],1)]
saved=[]
def route(r):
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0]
        if path.endswith('/'):path+='index.html'
        return r.fulfill(path=Path('dist')/path)
    if 'supabase.co/' not in u:return r.abort()
    data=[]
    if 'auth/v1/token' in u:
        data=dict(access_token='fake',refresh_token='fake',expires_in=3600,token_type='bearer',user=dict(id='abcd',app_metadata=dict(megusta_role='master')))
    if '/functions/v1/order-copy' in u:
        assert r.request.post_data_json=={'action':'check-whatsapp'}
        data=dict(message='Verificação simulada sem envio')
    if '/categories?' in u:data=[dict(id=1,name='Combos'),dict(id=2,name='Bebidas')]
    if '/products' in u:
        if r.request.method=='POST':
            saved.append(r.request.post_data_json)
            products[0].update(saved[-1])
        data=products
    r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    for width in [360,1280]:
        products[0]['combo_drink_options']=['Suco']
        saved.clear()
        p=b.new_page(viewport=dict(width=width,height=760))
        p.route('**/*',route)
        p.route_web_socket('**/*',lambda ws:None)
        p.set_default_timeout(3500)
        p.goto(base+'painel/')
        p.get_by_placeholder('Digite seu usuário').fill('megusta')
        p.get_by_placeholder('Digite sua senha').fill('mock-test-password')
        p.locator('button[type=submit]').click()
        p.get_by_role('button',name='Balcão',exact=True).first.click()
        p.get_by_text('Monitor de Entregas',exact=True).click()
        metrics=p.get_by_text('Desempenho das entregas',exact=True)
        metrics.click()
        p.get_by_text('Comparar todos',exact=True).wait_for(state='attached')
        metrics.click()
        p.get_by_role('button',name='Cozinha',exact=True).click()
        p.get_by_label('Fila da cozinha').wait_for()
        p.get_by_role('button',name='Voltar',exact=True).click()
        p.get_by_text('Configuração',exact=True).first.click()
        p.get_by_role('button',name='Verificar conexão',exact=True).click()
        p.get_by_text('Verificação simulada sem envio').wait_for()
        p.get_by_text('Produtos',exact=True).first.click()
        edit=p.locator('tr').filter(has_text='Combo X').get_by_text('Editar',exact=True)
        edit.click()
        water=p.get_by_role('checkbox',name='Água',exact=True)
        water.check()
        p.get_by_role('checkbox',name='Suco',exact=True).uncheck()
        p.get_by_role('button',name='Salvar',exact=True).click()
        water.wait_for(state='hidden')
        assert saved[0]['combo_drink_options']==['Água']
        edit.click()
        assert water.is_checked()
        p.close()
        print('OK ADM',width)
