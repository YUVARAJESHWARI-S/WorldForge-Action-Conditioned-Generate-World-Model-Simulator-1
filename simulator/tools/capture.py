"""Capture stills from the running app with headless Chrome.

usage: python tools/capture.py OUT WIDTHxHEIGHT "env=city&time=17&cam=..." ["query" ...]
Needs: pip install playwright, a Chrome/Chromium install, and the app running (npm run build && npm start).
"""
import os, sys, base64, time
from pathlib import Path
from playwright.sync_api import sync_playwright
out, size, *queries = sys.argv[1:]
w, h = map(int, size.split("x"))
Path(out).mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel="chrome", args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist", "--no-sandbox"])
    for i, q in enumerate(queries):
        page = b.new_page(viewport={"width": w, "height": h}); t = time.time(); seen = set()
        page.on("console", lambda m: m.type in ("error", "warning") and m.text[:60] not in seen and (seen.add(m.text[:60]), print("  ", m.type, m.text[:1800])))
        page.on("pageerror", lambda e: print("  pageerror", str(e)[:800]))
        page.goto(f"{os.environ.get('BASE', 'http://localhost:8787')}/?{q}&freeze")
        try:
            page.wait_for_function("window.worldforge && worldforge.store.getState().phase !== 'loading' && (worldforge.runtime.world || worldforge.store.getState().error)", timeout=280000, polling=500)
            data = page.evaluate("new Promise(r => { let n = 0; const f = c => { if (n++ < 2) worldforge.runtime.capture = f; else r(c.toDataURL('image/jpeg', .93)) }; worldforge.runtime.capture = f })")
            name = q.split("env=")[1].split("&")[0] + f"_{i}.jpg"
            Path(out, name).write_bytes(base64.b64decode(data.split(",")[1]))
            print(name, "%.0fs" % (time.time() - t), page.evaluate("JSON.stringify(worldforge.store.getState().stats)"))
        except Exception as e:
            print("FAILED", q, str(e)[:300], page.evaluate("JSON.stringify([worldforge.store.getState().phase, worldforge.store.getState().error, worldforge.store.getState().progress])"))
        page.close()
    b.close()
