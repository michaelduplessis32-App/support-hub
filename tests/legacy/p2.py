from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000}); errs=[]
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.on('dialog', lambda d: d.accept('Test reason'))
    pg.goto('file:///home/claude/support-hub/index.html'); pg.click('#demoBtn'); pg.evaluate("show('prio')"); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/p_over.png', full_page=True)
    pg.click('[data-pv=backlog]'); pg.click('[data-pexp="t:3120"]'); pg.wait_for_timeout(100); pg.click('[data-pfx="t:3120"] summary')
    pg.screenshot(path='/tmp/p_exp.png', full_page=True)
    for v in ['products','themes','planning','rules','history']:
        pg.click(f'[data-pv={v}]'); pg.wait_for_timeout(200); pg.screenshot(path=f'/tmp/p_{v}.png', full_page=True)
    print('errors:', errs)
    b.close()
