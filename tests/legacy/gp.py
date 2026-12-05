from playwright.sync_api import sync_playwright
with sync_playwright() as p:
    b=p.chromium.launch(); pg=b.new_page(viewport={'width':1440,'height':1000})
    pg.goto('file:///home/claude/support-hub/index.html'); pg.click('#demoBtn')
    pg.evaluate("show('team')"); pg.click('#gpersonBox summary'); pg.click('[data-pm=none]'); print('team menu still open:', pg.is_visible('#gpersonMenu'))
    pg.evaluate("show('crm')"); pg.click('#ccPersonBox summary'); pg.click('[data-ccpm=none]'); print('crm menu still open:', pg.is_visible('#ccPersonMenu'))
    pg.mouse.click(5,600); print('closes on outside click:', not pg.is_visible('#ccPersonMenu'))
    b.close()
