from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000}); pg.on('pageerror', lambda e: print('PAGEERR', e))
    pg.goto('file:///home/claude/support-hub/index.html'); pg.click('#demoBtn'); pg.evaluate("show('follow')"); pg.wait_for_timeout(200); pg.evaluate("document.getElementById('fuMore').open = true")
    rows=lambda: pg.locator('#fuList tr:not(:has(.empty))').count()
    print('start rows', rows())
    for k in ['all','acted','late','ignored','waiting','actioned','speed']:
        pg.click(f'[data-fus={k}]'); pg.wait_for_timeout(100)
        print(k.ljust(9), 'tile', pg.inner_text(f'[data-fus={k}] .v'), '-> rows', rows(), '|', pg.inner_text('#fuFilter').replace('\n',' ').replace('Show all','').strip(), '| pressed', pg.get_attribute(f'[data-fus={k}]','aria-pressed'))
    pg.click('[data-fus=speed]'); print('toggle off rows', rows())
    print('ACTIONED:', pg.inner_text('#fuACount')); print(pg.eval_on_selector_all('#fuActioned tr', "rs=>rs.map(r=>r.innerText.replace(/\\s+/g,' ').slice(0,160))"))
    pg.select_option('#fuAWhen','late'); print('late only', pg.locator('#fuActioned tr').count())
    pg.locator('#fuAH').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/fu3.png')
    b.close()
