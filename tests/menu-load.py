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
        catalog = dict(products=[PRODUCT],categories=[dict(id=i+1,name=name) for i,name in enumerate(["Lanches","Hambúrgueres","Combos","Acompanhamentos","Bebidas","Sobremesas","Sucos naturais"])],open=True)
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
        desktop, mobile = pages[:2]
        strip = desktop.locator(".menu-strip")
        assert await strip.locator("button").count() == 8
        forward = desktop.get_by_label("Próximas categorias")
        await forward.click(timeout=3000)
        assert await strip.evaluate("el=>el.scrollLeft>0")
        await desktop.get_by_label("Categorias anteriores").click(timeout=3000)
        await strip.hover()
        await desktop.mouse.wheel(0,120)
        await desktop.wait_for_function("document.querySelector('.menu-strip').scrollLeft>0",timeout=3000)
        assert not await mobile.get_by_label("Próximas categorias").is_visible()
        row = mobile.locator(".menu-strip")
        await row.scroll_into_view_if_needed()
        box = await row.bounding_box()
        session = await mobile.context.new_cdp_session(mobile)
        await session.send("Emulation.setTouchEmulationEnabled", {"enabled":True})
        for event,x in [("touchStart",300),("touchMove",220),("touchMove",55),("touchEnd",0)]:
            await session.send("Input.dispatchTouchEvent",dict(type=event,touchPoints=[dict(x=x,y=box["y"]+30)] if x else []))
        await mobile.wait_for_function("document.querySelector('.menu-strip').scrollLeft>0",timeout=3000)
        print("OK desktop arrows, wheel and mobile swipe")
        await browser.close()

asyncio.run(run())
