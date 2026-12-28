import os
"""Isolated ADM test on built files. No network or real account."""
from pathlib import Path
from playwright.sync_api import sync_playwright
base='https://appassets.androidplatform.net/' if os.getenv('APK_CSP') else 'https://test.invalid/'
products=[dict(id=i,name=name,price=20,status='Disponível',category='Combos' if i==1 else 'Bebidas',image='/icon-180.png',description='Teste',combo_drink_options=['Suco'] if i==1 else []) for i,name in enumerate(['Combo X','Suco','Água'],1)]
saved=[]
def route(r):
    u=r.request.url
    if u.startswith(base):
        path=u[len(base):].split('?')[0]
        if path.endswith('/'):path+='index.html'
        return r.fulfill(path=Path('dist')/path, headers={'Content-Security-Policy':os.environ['APK_CSP']} if path.endswith('.html') and os.getenv('APK_CSP') else {})
    if 'supabase.co/' not in u:return r.abort()
    data=[]
    if 'auth/v1/token' in u:
        data=dict(access_token='fake',refresh_token='fake',expires_in=3600,token_type='bearer',user=dict(id='abcd',app_metadata=dict(megusta_role='master')))
    if '/functions/v1/order-copy' in u:
        assert r.request.post_data_json=={'action':'check-whatsapp'}
        data=dict(message='Verificação simulada sem envio')
    if '/rpc/owner_points' in u:
        data=dict(registered=True,earned=4,used=1,balance=3,history=[])
    if '/rpc/inventory' in u:
        data=dict(ingredients=[dict(id='meat',name='Carne',unit='g',price=40,pack=1000,minimum=100,balance=500)],recipes=[dict(product=1,ingredient='meat',qty=300)],moves=[])
    if 'management_report' in u:
        entry=r.request.post_data_json.get('entry')
        data=dict(costs=[entry] if entry and entry['action']=='add' else [],history=[],backup=None)
    if '/tables?' in u:
        data=[dict(id=i,number=str(i).zfill(2),status='Livre') for i in range(1,9)]
    if '/orders?' in u:
        from datetime import datetime,timezone
        data=[dict(id=i,origin='Delivery',total=total,status='Finalizado',payment_method='PIX',items=[dict(id=1,name='Combo teste',quantity=2,price=10)],finalized_at=stamp) for i,total,stamp in [(2,20,datetime.now(timezone.utc).isoformat()),(1,90,'2020-02-02T16:00:00Z')]]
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
        p.get_by_text('Relatório de vendas',exact=True).click()
        report=p.locator('details').filter(has_text='Relatório de vendas')
        report.get_by_text('Combo teste',exact=True).wait_for()
        assert '20,00' in p.get_by_text('Faturamento Hoje').locator('..').inner_text()
        assert report.evaluate('el=>el.scrollWidth<=el.clientWidth+1')
        report.get_by_text('Lançar despesa',exact=True).click()
        report.locator('[name=description]').fill('Teste energia')
        report.locator('[name=amount]').fill('7,50')
        report.get_by_text('Salvar despesa',exact=True).click()
        report.get_by_text('Resultado estimado',exact=False).filter(has_text='12,50').first.wait_for()
        report.get_by_text('Despesas do período (1)').click()
        p.once('dialog',lambda d:d.accept())
        report.get_by_text('Cancelar lançamento').click()
        report.get_by_text('Despesas do período (0)').wait_for()
        report.locator('select').first.select_option(label='Anual')
        report.locator('input').first.fill('2020-01-15')
        report.get_by_text('01/01/2020 a 31/12/2020',exact=True).wait_for()
        assert '90,00' in report.inner_text()
        for label in ['PDF','Excel']:
            with p.expect_download(timeout=10000) as d:
                report.get_by_text('Exportar '+label).click()
            path=d.value.path()
            if label=='PDF': assert path.read_bytes().startswith(b'%PDF')
            else:
                from zipfile import ZipFile
                with ZipFile(path) as z: assert b'90' in z.read('xl/worksheets/sheet1.xml')
        p.get_by_text('Relatório de vendas',exact=True).click()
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
        p.get_by_text('QR Codes',exact=True).first.click()
        for opt in ['', '1']:
            p.get_by_label('Selecionar mesa').select_option(opt)
            with p.expect_download(timeout=6000) as pdf:
                p.get_by_text('Baixar PDF',exact=True).click()
            content=pdf.value.path().read_bytes()
            assert content.startswith(b'%PDF') and len(content)>5000
            if os.getenv('QR_OUT'): Path(os.environ['QR_OUT']+pdf.value.suggested_filename).write_bytes(content)
        p.evaluate('window.MeGustaAlerts={savePdf:(name,data)=>window.savedPdf=[name,data.slice(0,7)]}')
        p.get_by_text('Baixar PDF',exact=True).click()
        assert p.evaluate('window.savedPdf')==['MG-mesa-01.pdf','JVBERi0']
        p.evaluate('delete window.MeGustaAlerts')
        p.get_by_text('Central',exact=True).first.click()
        p.get_by_text('Lucro estimado').first.wait_for()
        p.get_by_text('Carne · 1 × 1000 g').wait_for()
        p.get_by_label('Telefone com DDD').fill('91900000000')
        p.get_by_text('Consultar',exact=True).click()
        p.get_by_text('3 pontos disponíveis').wait_for()
        for label in ['PDF','Excel']:
            with p.expect_download(timeout=10000) as d:
                p.get_by_text('Baixar '+label,exact=True).click()
            assert d.value.path().read_bytes().startswith(b'%PDF' if label=='PDF' else b'PK')
        p.get_by_text('Estoque',exact=True).first.click()
        p.get_by_text('Carne',exact=True).wait_for()
        p.get_by_label('Produto da ficha').select_option('1')
        p.get_by_label('Carne (g)').last.fill('150')
        p.get_by_text('Capacidade atual de 3 unidades').wait_for()
        assert '70%' in p.get_by_text('Margem estimada').last.inner_text()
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
