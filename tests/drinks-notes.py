"""Built cardápio with isolated API responses."""
from pathlib import Path
from playwright.sync_api import sync_playwright
base='https://test.invalid/'
products=[dict(id=i,name=n,category=c,status='Disponível',price=5,description='Teste',image='/icon-180.png',addons=a) for i,(n,c,a) in enumerate([
    ('Cola','Bebidas',[]),('Laranja','Sucos',[dict(name='Gelo',price=1,id='a')]),('Burger','Lanches',[])],1)]
def route(r):
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0]
        return r.fulfill(path=Path('dist')/(path+'index.html' if path.endswith('/') else path))
    if 'menu_snapshot' in u:return r.fulfill(json=dict(open=True,products=products,categories=[]),headers={'access-control-allow-origin':'*'})
    return r.abort()
with sync_playwright() as w:
    b=w.chromium.launch(executable_path='/usr/bin/chromium')
    p=b.new_page(viewport=dict(width=360,height=760))
    p.route('**/*',route)
    p.route_web_socket('**/*',lambda ws:None)
    p.set_default_timeout(4000)
    p.goto(base+'cardapio/')
    add=p.get_by_role('button',name='Adicionar ao Pedido',exact=True)
    note=p.get_by_placeholder('Ex. Sem cebola, molho à parte')
    confirm=p.get_by_role('button',name='Adicionar ao carrinho')
    add.nth(0).click()
    assert not note.count() and not confirm.count()
    add.nth(1).click()
    confirm.wait_for()
    assert not note.count()
    confirm.click()
    add.nth(2).click()
    note.fill('Sem cebola')
    confirm.click()
    p.get_by_text('Carrinho',exact=True).first.click()
    p.get_by_text('Obs: Sem cebola',exact=True).wait_for()
    assert not p.get_by_text('Adicionar observação',exact=True).count()
    print('OK bebida simples, suco com adicional, lanche e carrinho')
