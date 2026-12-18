"""Run against the local production build at 127.0.0.1:4184 with Playwright."""
import asyncio
import os
from playwright.async_api import async_playwright

BASE = "http://127.0.0.1:4184"
PRODUCT = dict(id=1, name="Hambúrguer teste", price=32, status="Disponível",
               category="Lanches", image="/icon-180.png", description="Teste local")

async def simulate(browser, index):
    page = await browser.new_page(service_workers="block",
        viewport=dict(width=375 if index % 2 else 1280, height=800))
    calls = []
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    async def route(r):
        url = r.request.url
        if url.startswith(BASE+"/"):
            return await r.continue_()
        key = url.split("?")[0].split("/")[-1]
        calls.append(key)
        headers = {"access-control-allow-origin": "*"}
        if index == 0 and key in ["products","menu_snapshot"] and calls.count(key)==1:
            return await r.fulfill(status=503, json={}, headers=headers)
        catalog = dict(products=[PRODUCT],categories=[dict(id=1,name="Lanches")],open=True)
        responses = {**catalog, "menu_snapshot":catalog, "settings":{"value":{"isOpen":True}}}
        await r.fulfill(json=responses.get(key,[]), headers=headers)
    await page.route("**/*",route)
    await page.route_web_socket("**/*",lambda ws: calls.append("socket"))
    await page.goto(BASE+"/cardapio/",wait_until="domcontentloaded")
    await page.get_by_text(PRODUCT["name"],exact=True).first.wait_for(timeout=30000)
    assert calls.count("socket")==1 and "orders" not in calls and not errors,(calls,errors)
    assert calls.count("products")+calls.count("menu_snapshot")==1+int(index==0),calls
    return page

async def run():
    async with async_playwright() as w:
        browser = await w.chromium.launch(executable_path=os.getenv("CHROMIUM"))
        pages=await asyncio.gather(*(simulate(browser,i) for i in range(12)))
        print(len(pages),"menus loaded, including recovery after 503")
        await browser.close()

asyncio.run(run())
