from playwright.sync_api import sync_playwright
from pathlib import Path

with sync_playwright() as w:
    browser = w.chromium.launch(executable_path='/usr/bin/chromium')
    page = browser.new_page(viewport=dict(width=360,height=740),permissions=['clipboard-read','clipboard-write'])
    data = dict(key='+5591000000000',code='000201TESTE' * 14,total='R$ 58,00',name='Loja teste')
    def route(r):
        if '?pix=1' in r.request.url:
            return r.fulfill(json=data,headers={'access-control-allow-origin':'*'})
        if 'pix.html' in r.request.url:
            return r.fulfill(path=Path('dist/pix.html'))
        r.abort()
    page.route('**/*',route)
    page.goto('https://test.invalid/pix.html#111.1999999999999.'+'a'*64)
    for label,field in [('Copiar chave Pix','key'),('Copiar código com valor','code')]:
        page.get_by_text(label,exact=True).click(timeout=4000)
        page.get_by_text('✓',exact=False).last.wait_for(timeout=3000)
        assert page.evaluate('navigator.clipboard.readText()')==data[field]
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    print('OK: cópias independentes em 360px')
