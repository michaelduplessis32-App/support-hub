from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1100}); pg.on('pageerror', lambda e: print('PAGEERR', e))
    pg.goto('file:///home/claude/support-hub/index.html'); pg.click('#demoBtn'); pg.evaluate("show('mine')"); pg.wait_for_timeout(200)
    print('closeCard hidden:', pg.is_hidden('#closeCard'), '|', pg.inner_text('#closeCount'))
    print('A:', pg.inner_text('#closeA').replace('\n',' / ')); print('B:', pg.inner_text('#closeB').replace('\n',' / '))
    print('todos:', pg.eval_on_selector_all('#todos li', "l=>l.map(x=>x.innerText.replace(/\\s+/g,' ').trim())"))
    print('kpi todo', pg.inner_text('#kTodo'), pg.inner_text('#kTodoS'))
    pg.screenshot(path='/tmp/mw.png', full_page=False)
    pg.click('[data-remdone="d2240"]'); print('after dismiss:', pg.locator('#todos li').count())
    b.close()
