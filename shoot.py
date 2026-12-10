#!/usr/bin/env python3
"""Take MoversBoard screenshots with headless Chromium via the dev proxy."""
import sys
from playwright.sync_api import sync_playwright

CHROME = "/home/hatch/.cache/ms-playwright/chromium-1255/chrome-linux64/chrome"
BASE = "http://localhost:8002/?apiBase=http://localhost:8473"

SHOTS = [
    ("gainers", "docs/screenshot-gainers.png", "#gainersBody tr:nth-child(2)"),
    ("losers", "docs/screenshot-losers.png", "#losersBody tr:nth-child(2)"),
    ("surge", "docs/screenshot-surge.png", "#surgeBody tr:nth-child(2)"),
    ("solana", "docs/screenshot-solana.png", "#solanaBody tr:nth-child(2)"),
    ("trending", "docs/screenshot-trending.png", "#trendingBody tr:nth-child(2)"),
]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=CHROME, args=["--no-sandbox"])
    page = browser.new_page(viewport={"width": 1280, "height": 900})
    errors = []
    page.on("console", lambda m: errors.append(m.text) if m.type == "error" else None)
    page.on("pageerror", lambda e: errors.append(str(e)))
    for tab, path, wait_sel in SHOTS:
        page.goto(BASE + "&tab=" + tab, wait_until="networkidle", timeout=60000)
        # Surge tab needs ~20 sequential chart calls; wait for its rows to fill.
        try:
            page.wait_for_selector(wait_sel, timeout=90000)
        except Exception as e:
            print(f"{tab}: WARN rows did not fill in time: {e}")
        page.wait_for_timeout(1200)
        page.screenshot(path=path, full_page=True)
        print(f"{tab}: saved {path}")
    print("console errors:", errors if errors else "none")
    browser.close()
