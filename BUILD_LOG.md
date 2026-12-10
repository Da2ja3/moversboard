# MoversBoard build log

## 10 December 2026

- Built MoversBoard for the Superteam x CoinGecko Long Tail hackathon, **Trading & Financial Markets track**. Deliberately distinct from AgentLens (the AI Agents track entry): no AI briefs, no wallet connect, no watchlist. MoversBoard is a trader's screener built around tables, market breadth and volume surge, with a dark terminal-style board design.
- Built as a static site (plain HTML/CSS/JS, no build step) so a judge can run it from the README with one command.
- Verified live, without a key: `/coins/markets` (top 250 and solana-ecosystem), `/global`, `/coins/{id}/market_chart` (30 day volume history), `/search/trending`, `/simple/price`, `/onchain/networks/solana/trending_pools`.
- No key is committed anywhere. The app runs on the CoinGecko public API; the dev proxy reads `COINGECKO_API_KEY` from the environment only, and routes through the Pro API when it is set. See `.env.example`.
- Fixed during testing: the first build used one `Promise.all` for all five endpoints, so a single 502/429 on one endpoint (seen live on `/onchain/.../trending_pools` and on `/coins/markets`) blanked every board. Loading is now per-endpoint, so a failing call only marks its own panel and the rest still render. The dev proxy now passes real CoinGecko statuses through (429 stays 429) instead of collapsing everything to 502. Coin images that fail to load (for example in a sandboxed browser with no image egress) are hidden instead of showing broken icons. A deep-linked surge tab (`?tab=surge`) never started its check because the market list was empty when the tab was first shown; the check now starts once the market data lands. Verified end to end after the fix: all 20 surge rows computed live (top surge 5.1× on Provenance Blockchain, 4 of 20 coins at 2× or more).
- The CoinGecko public API rate limit (30 calls/minute) was hit during repeated screenshot runs: the surge board showed "no data" on every row and `/onchain/.../trending_pools` once returned 401 while the limit was in effect. The app degrades gracefully (per-panel errors, "no data" badges) and works normally once the limit window clears. A judge loading the page once will not hit this; the surge check's 20 sequential chart calls are the heaviest part of the app.
- Screenshots in `docs/` were taken with a headless browser against a local dev proxy (`dev-proxy.py`), because the sandbox browser has no direct internet egress. In a normal browser the app calls the CoinGecko API directly, and coin icons load from CoinGecko's image host.
- Known behaviour: the volume surge check makes 20 sequential `/market_chart` calls (10 biggest gainers + 10 biggest losers) and takes about 20 seconds, longer if CoinGecko rate limits. Each coin that fails shows "no data" instead of blocking the board.

## Still outstanding (not part of this build)

- The GitHub repo has not been created and the entry has not been submitted (both out of scope for this build). Live demo and repo links in the README and `submission-details.md` are placeholders until the repo exists and Pages is enabled.
- The demo video (shot list and script in `DEMO_VIDEO_SHOTLIST.md`) still needs recording. Limit: 3 minutes.
- The Superteam submission itself (track listing: Long Tail: Trading & Financial Markets with CoinGecko Data) still needs submitting before 15 Dec 2026, 23:59 UTC.
- Per the Builder Kit checklist, post about the build on X and tag @coingecko_api and @superteam.
