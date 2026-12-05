from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000}); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('file:///home/claude/support-hub/index.html'); pg.click('#demoBtn'); pg.evaluate("show('prio')"); pg.wait_for_timeout(400)
    print('errors:', errs)
    print('tiles:', pg.eval_on_selector_all('#prTiles button', "b=>b.map(x=>x.innerText.replace(/\\n/g,' | '))"))
    pg.screenshot(path='/tmp/p_over.png', full_page=True)
    pg.click('[data-pv=backlog]'); pg.wait_for_timeout(200); print('errors:', errs)
    print(pg.eval_on_selector_all('#prBody tr', "rs=>rs.map(r=>r.innerText.replace(/\\s+/g,' ').slice(0,190))"))
    pg.screenshot(path='/tmp/p_back.png')
    b.close()
