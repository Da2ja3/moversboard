#!/usr/bin/env python3
"""Dev-only local proxy for MoversBoard screenshots and local testing.

Forwards every request to https://api.coingecko.com/api/v3 and returns the
response with CORS headers, so a headless browser with no direct egress can
still load live CoinGecko data. Not part of the shipped app.

If COINGECKO_API_KEY is set in the environment, requests go to the Pro API
(https://pro-api.coingecko.com/api/v3) with the x-cg-pro-api-key header.

Usage: python3 dev-proxy.py [--port 8472]  (listens on http://localhost:8472)
Then open the app with ?apiBase=http://localhost:8472
"""
import argparse
import json
import os
import urllib.error
import urllib.request
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

KEY = os.environ.get("COINGECKO_API_KEY", "").strip()
BASE = "https://pro-api.coingecko.com/api/v3" if KEY else "https://api.coingecko.com/api/v3"


class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        url = BASE + self.path
        headers = {"Accept": "application/json"}
        if KEY:
            headers["x-cg-pro-api-key"] = KEY
        req = urllib.request.Request(url, headers=headers)
        try:
            with urllib.request.urlopen(req, timeout=20) as res:
                body = res.read()
                self.send_response(res.status)
                self.send_header("Content-Type", "application/json")
                self.send_header("Access-Control-Allow-Origin", "*")
                self.end_headers()
                self.wfile.write(body)
        except urllib.error.HTTPError as e:
            # Pass the real CoinGecko status (e.g. 429 rate limit) through,
            # so the app can report it honestly instead of a generic 502.
            body = e.read()
            self.send_response(e.code)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(body)
        except Exception as e:
            self.send_response(502)
            self.send_header("Content-Type", "application/json")
            self.send_header("Access-Control-Allow-Origin", "*")
            self.end_headers()
            self.wfile.write(json.dumps({"error": str(e)}).encode())

    def log_message(self, *args):
        pass


if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--port", type=int, default=8472)
    args = ap.parse_args()
    print("MoversBoard dev proxy -> " + BASE + " on http://localhost:" + str(args.port))
    ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
