#!/usr/bin/env python3
"""Take just the volume surge screenshot (slow tab: 20 sequential chart calls)."""
from playwright.sync_api import sync_playwright

CHROME = "/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"
URL = "http://localhost:8002/?apiBase=http://localhost:8473&tab=surge"

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    page.goto(URL, wait_until="networkidle", timeout=60000)
    try:
        page.wait_for_selector("#surgeBody tr:nth-child(2)", timeout=150000)
        print("surge rows filled")
    except Exception as e:
        print("surge WARN:", str(e)[:200])
    page.wait_for_timeout(1000)
    page.screenshot(path="docs/screenshot-surge.png", full_page=True)
    print("saved docs/screenshot-surge.png")
    browser.close()
