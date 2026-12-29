#!/usr/bin/env python3
"""Makes public/suite/apps/insight-studio-guide.pdf from the guide pages inside Insight Studio (needs Playwright)."""
import datetime, os, pathlib
from playwright.sync_api import sync_playwright

root = pathlib.Path(__file__).resolve().parent.parent
apps = root / "public/suite/apps"
CSS = """body{font:11pt/1.5 'Helvetica Neue',Arial,sans-serif;color:#14202e;margin:0}h1{color:#062b4f;font-size:28pt;margin:0 0 6pt}
h2{color:#062b4f;font-size:16pt;border-bottom:2px solid #0e7c86;padding-bottom:3pt;margin:20pt 0 8pt;break-after:avoid}h4{margin:10pt 0 4pt;break-after:avoid}
table{border-collapse:collapse;width:100%;margin:6pt 0}td{border:1px solid #c9d4df;padding:4pt 6pt;vertical-align:top}tr{break-inside:avoid}li{margin:2pt 0}
.toc{columns:2;margin:14pt 0}.g{color:#0e7c86;font-weight:bold;text-transform:uppercase;font-size:9pt;margin-top:8pt}"""

with sync_playwright() as p:
    exe = "/opt/pw-browsers/chromium" if os.path.exists("/opt/pw-browsers/chromium") else None
    browser = p.chromium.launch(executable_path=exe)
    page = browser.new_page()
    page.set_content("<!doctype html><meta charset=utf-8><body></body>")
    page.add_script_tag(content="window.GUIDE=undefined")
    for f in ("insight-guide.js", "insight-howto.js"):
        page.add_script_tag(content=(apps / f).read_text())
    body = page.evaluate("""(when) => {
      const G = GUIDE.filter((x) => !x.house);
      let group = '', toc = '', text = '';
      for (const x of G) {
        if (x.group !== group) { group = x.group; toc += `<div class="g">${group}</div>`; }
        toc += `<div>${x.title}</div>`;
        text += `<h2>${x.title}</h2>${x.body.replace(/<p><a class="btn go"[\\s\\S]*?<\\/a><\\/p>/, '')}`;
      }
      return `<h1>Insight Studio</h1><p>How to use it: data analysis, dashboards and presentations.<br>${when}</p><div class="toc">${toc}</div>${text}`;
    }""", datetime.date.today().strftime("%B %Y"))
    page.set_content(f"<!doctype html><meta charset=utf-8><style>{CSS}</style><body>{body}</body>")
    page.pdf(path=str(apps / "insight-studio-guide.pdf"), format="A4", margin={"top": "16mm", "bottom": "18mm", "left": "16mm", "right": "16mm"},
             display_header_footer=True, header_template="<span></span>",
             footer_template="<div style='width:100%;font-size:8px;text-align:center;color:#667'>Insight Studio · page <span class=pageNumber></span> of <span class=totalPages></span></div>")
    browser.close()
