#!/usr/bin/env python3
"""Puts the AHT Support Hub portal layer (src/) into index.html.

Run from the repository folder:  python3 build.py
It can be run again after editing anything in src/: each piece sits between
markers in index.html and is replaced in place.
"""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).parent
INDEX = ROOT / "index.html"
SRC = ROOT / "src"


def read(name):
    return (SRC / name).read_text(encoding="utf-8")


def put(html, start, end, content, anchor_before=None, replace_re=None):
    """Replace the block between start/end markers, or create it the first time."""
    block = f"{start}\n{content}\n{end}"
    if start in html:
        pat = re.compile(re.escape(start) + r".*?" + re.escape(end), re.S)
        return pat.sub(lambda _m: block, html, count=1)
    if replace_re:
        new, n = re.subn(replace_re, lambda _m: block, html, count=1, flags=re.S)
        if n != 1:
            sys.exit(f"Could not find the place for {start}")
        return new
    if anchor_before not in html:
        sys.exit(f"Could not find the anchor for {start}: {anchor_before[:60]}")
    return html.replace(anchor_before, block + "\n" + anchor_before, 1)


def once(html, old, new):
    """One-time edit: skipped if already done."""
    if new in html:
        return html
    if html.count(old) != 1:
        sys.exit(f"Expected exactly one: {old[:70]!r} (found {html.count(old)})")
    return html.replace(old, new, 1)


html = INDEX.read_text(encoding="utf-8")

# Every date and time the Hub shows is South African time (SAST), whatever the computer's own time zone, on a 24-hour clock.
SAST_JS = ("(function(){var TZ='Africa/Johannesburg';"
           "function wrap(n,t){var o=Date.prototype[n];Date.prototype[n]=function(l,p){var q=Object.assign({},p||{});"
           "if(!q.timeZone)q.timeZone=TZ;if(t&&q.hour12===undefined&&!q.hourCycle)q.hourCycle='h23';"
           "try{return o.call(this,l,q);}catch(e){return o.call(this,l,p);}};}"
           "wrap('toLocaleString',true);wrap('toLocaleDateString',false);wrap('toLocaleTimeString',true);})();")
# 0. build number: the newest entry in CHANGELOG.md ("## Build 36 · 2026-12-08 14:30" + "- what changed" lines)
import json
_builds = []
for _blk in re.split(r"^## ", (ROOT / "CHANGELOG.md").read_text(encoding="utf-8"), flags=re.M)[1:]:
    _m = re.match(r"Build (\d+) · (\d{4}-\d{2}-\d{2} \d{2}:\d{2})(?: SAST)?\n", _blk)
    if _m:
        _builds.append({"n": int(_m.group(1)), "at": _m.group(2), "notes": [l[2:].strip() for l in _blk.splitlines() if l.startswith("- ")]})
if not _builds:
    sys.exit("CHANGELOG.md has no '## Build N · date' entry")
_builds.sort(key=lambda b: -b["n"])
BUILD = _builds[0]
# build times are South African time (SAST, UTC+2); a time in the future means it was typed wrong
import datetime as _dt
_sast = _dt.timezone(_dt.timedelta(hours=2))
if _dt.datetime.strptime(BUILD["at"], "%Y-%m-%d %H:%M").replace(tzinfo=_sast) > _dt.datetime.now(_sast) + _dt.timedelta(minutes=15):
    sys.exit(f"CHANGELOG.md: build {BUILD['n']} has a time in the future ({BUILD['at']} SAST)")
html = put(html, "<!--HUB2-BUILD-->", "<!--/HUB2-BUILD-->",
           f'<meta name="hub-build" content="{BUILD["n"]}">\n<script>' + SAST_JS + 'window.HUB_AUTH = ' + json.dumps({k: v for k, v in json.loads((ROOT / "auth-config.json").read_text(encoding="utf-8")).items() if not k.startswith("_")}) + ';window.HUB_BUILD = ' + json.dumps({"n": BUILD["n"], "at": BUILD["at"], "recent": _builds[:12]}, ensure_ascii=False).replace("</", "<\\/") + ';</script>',
           anchor_before="<title>AHT Support Hub</title>")

# 1. styles
html = put(html, "/*HUB2-CSS*/", "/*/HUB2-CSS*/", read("hub2.css"), anchor_before="</style>")
# 2. side menu and top line (replaces the old top bar the first time)
html = put(html, "<!--HUB2-SHELL-->", "<!--/HUB2-SHELL-->", read("shell.html"), replace_re=r'<header class="top">.*?</header>')
# 3. new screens
html = put(html, "<!--HUB2-VIEWS-->", "<!--/HUB2-VIEWS-->", read("views.html"), anchor_before="  <!-- ===================== MY WORK")
# 4. close the layout, add the insights panel and the no-access screen
html = put(html, "<!--HUB2-OVERLAYS-->", "<!--/HUB2-OVERLAYS-->", "</div><!--/mainarea-->\n</div><!--/app-->\n" + read("overlays.html"), anchor_before="<!-- Settings -->")
# 5. sign-in screen
html = once(html, '<form class="dlg" method="dialog">\n    <h1 id="setH">Connect Azure DevOps</h1>',
            '<div class="loginwrap">\n  <div class="loginbrand"><span style="display:flex;align-items:center;gap:10px;font-size:13px;font-weight:600;color:#7FD3D7">' + read("login_mark.html").strip() + 'AHT Support Hub</span><h2>Cases and DevOps in one place</h2>'
            '<ul style="margin:0;padding-left:18px;line-height:1.5"><li>Your day: what to do first, and why</li><li>Every NetSuite case with its DevOps work</li><li>History and a summary for every case</li><li>Your scorecard, live</li></ul>'
            '<span style="margin-top:auto;font-size:12.5px;color:#9FB0C0">Access is managed by the AHT Support Hub administrator.</span></div>\n'
            '  <form class="dlg" method="dialog">\n    <h1 id="setH">Your connection</h1>')
html = once(html, '      <button class="btn" type="button" id="connectBtn">Connect</button>\n    </div>\n  </form>\n</dialog>',
            '      <button class="btn" type="button" id="connectBtn">Connect</button>\n    </div>\n  </form>\n</div>\n</dialog>')
# logo: browser-tab icon (the sign-in page mark is in step 5)
_fav = (ROOT / "assets" / "logo-mark.svg").read_text(encoding="utf-8").strip().replace("#", "%23").replace('"', "'")
html = put(html, "<!--HUB2-ICON-->", "<!--/HUB2-ICON-->", '<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,' + _fav + '">', anchor_before="<title>AHT Support Hub</title>")
# 6. hook the new navigation and the sign-in gate into the existing code
html = once(html, "function show(view) {\n  S.view = view;", "function showOld(view) {\n  S.view = view;")
html = once(html, 'function render() {\n  if (S.view === "team") renderTeam();', 'function renderOld() {\n  if (S.view === "team") renderTeam();')
html = once(html, "  await detectCrmFields();\n  await loadMe();\n",
            "  await detectCrmFields();\n  await loadMe();\n  if (!(await hubGate())) { setStatus(\"err\", \"No access\"); return; }\n")
html = once(html, "  render();\n  fillAssignedDates();", "  runAutomation();\n  render();\n  fillAssignedDates();")
html = once(html, "demoMyReminders(); demoPrio(); $(\"settings\").close();", "demoMyReminders(); demoPrio(); hubGate(); runAutomation(); if (typeof demoSched === \"function\") demoSched(); $(\"settings\").close();")
html = once(html, 'show(["mine", "team", "crm", "prio", "follow", "admin"].includes(S.view) ? S.view : "mine");', 'show(VIEW_SECTIONS[S.view] ? S.view : "day");')
html = once(html, "if (S.org && S.pat) { schedule(); refresh(); }\nelse openSettings();", "if (S.org && S.pat) { schedule(); refresh(); }\nelse openLogin();")
html = once(html, "<title>Support Hub – Workload</title>", "<title>AHT Support Hub</title>")
html = once(html, """@media (prefers-color-scheme: dark){
  :root{--bg:#111318;""", """:root[data-theme="dark"]{--bg:#111318;""")
html = once(html, """--fill-full:#FF8A80;}
}
*{box-sizing:border-box}""", """--fill-full:#FF8A80;}
*{box-sizing:border-box}""")
html = once(html, '$("refreshBtn").addEventListener("click", refresh);', '$("refreshBtn").addEventListener("click", () => refreshAll());')
# set the theme before the page draws, so it doesn't flash
html = once(html, "<style>\n:root{", '<script>(function(){var t="";try{t=JSON.parse(localStorage.getItem("sh.theme")||"\\"\\"");}catch(e){}document.documentElement.dataset.theme=t||(window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"day");})();</script>\n<style>\n:root{')
html = once(html, 'document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => show(t.dataset.view)));',
            'document.querySelectorAll(".tab").forEach((t) => t.addEventListener("click", () => { if (S.view === t.dataset.view) return; busyThen(() => show(t.dataset.view)); }));')
# Microsoft sign-in window: hand the result back to the Hub and stop (must run before anything else)
html = put(html, "<!--HUB2-MSAUTH-->", "<!--/HUB2-MSAUTH-->", read("msauth.html"), anchor_before="<style>\n:root{")
# 7. the portal code itself
html = put(html, "/*HUB2-JS*/", "/*/HUB2-JS*/", read("engine.js") + "\n" + read("msauth.js") + "\n" + read("lock.js") + "\n" + read("hub2.js") + "\n" + read("wistore.js") + "\n" + read("sched.js") + "\n" + read("teams.js") + "\n" + read("work.js") + "\n" + read("auto.js") + "\n" + read("assign.js") + "\n" + read("ai.js") + "\n" + read("day.js") + "\n" + read("remind.js") + "\n" + read("mention.js") + "\n" + read("people.js") + "\n" + read("docreate.js") + "\n" + read("caseedit.js") + "\n" + read("autolink.js") + "\n" + read("activity.js") + "\n" + read("emailpics.js") + "\n" + read("version.js"), anchor_before="/* ---------- start ---------- */")

INDEX.write_text(html, encoding="utf-8")
print("index.html built:", len(html.splitlines()), "lines")
print(f"Built index.html: build {BUILD['n']} ({BUILD['at']})")
