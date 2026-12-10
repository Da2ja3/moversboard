# MoversBoard

A market screener for traders: the biggest 24 hour gainers and losers, volume surge detection and market breadth, from live CoinGecko data. No advice, no buy or sell calls, just what moved.

Built for the **Superteam x CoinGecko Long Tail hackathon, Trading & Financial Markets track**, December 2026.

**Live demo:** https://da2ja3.github.io/moversboard/

## What it does

- **Biggest gainers and losers.** The top 15 movers in either direction over the last 24 hours, from the top 100 or top 250 coins by market cap, with price, 24h and 7d change, volume and market cap. Stablecoins and wrapped duplicates are left out so the board shows real market moves.
- **Volume surge.** For the 10 biggest gainers and 10 biggest losers, 24 hour volume is compared with the average daily volume of the last 30 days. A surge above 2× means today traded at more than twice its usual daily volume. The check runs when you open the tab and takes about 20 seconds, because each coin needs its own 30 day history.
- **Market breadth.** A live read on the top 100 coins: how many rose, how many fell, how many were flat, on one bar, plus total market cap, its 24 hour change and Bitcoin dominance.
- **Solana markets.** SOL price, 24h and 7d change, SOL share of total market cap, the biggest Solana ecosystem movers, and the trending Solana DEX pools.
- **Trending now.** The coins people are searching for most on CoinGecko right now, with live prices.
- **Auto-refresh.** Market data refreshes every 2 minutes, or on demand with the Refresh button.

## Screenshots

![Biggest gainers board with live prices](docs/screenshot-gainers.png)

![Volume surge board](docs/screenshot-surge.png)

![Solana markets tab](docs/screenshot-solana.png)

![Trending now tab](docs/screenshot-trending.png)

## Run it locally

No build step and no API key needed. The app uses the CoinGecko public API.

```bash
python3 -m http.server 8000
# open http://localhost:8000
```

Or serve the folder with any static server, for example `npx serve`.

## Deploy

### GitHub Pages

1. Push this repo to GitHub.
2. In the repo, open Settings, then Pages.
3. Under "Build and deployment", choose "Deploy from a branch", branch `main`, folder `/ (root)`.
4. The site goes live at `https://<username>.github.io/moversboard/`.

## How CoinGecko API is used

CoinGecko data is the core of the product: every number on screen comes from one of these calls.

| Need | Endpoint |
| --- | --- |
| Gainers, losers and breadth (top 250) | `GET /coins/markets?order=market_cap_desc&per_page=250&price_change_percentage=24h,7d` |
| Total market cap, 24h change, Bitcoin dominance | `GET /global` |
| Volume surge, 30 day average volume | `GET /coins/{id}/market_chart?days=30&interval=daily` (one call per checked coin, 20 coins) |
| Solana ecosystem movers | `GET /coins/markets?category=solana-ecosystem` |
| Trending Solana pools | `GET /onchain/networks/solana/trending_pools` |
| Trending searches | `GET /search/trending` |
| Live prices for trending coins | `GET /simple/price?include_24hr_change=true` |

The public API is enough for the demo. If you hold a CoinGecko Analyst key, the dev proxy (`dev-proxy.py`) reads `COINGECKO_API_KEY` from the environment and routes through the Pro API with the higher Analyst limits. No key is committed anywhere; see `.env.example`.

## How Solana is used

- **Solana ecosystem movers.** The Solana tab reads the Solana ecosystem list from CoinGecko (`category=solana-ecosystem`) and ranks it by 24 hour change.
- **SOL dominance.** SOL market cap from the ecosystem list is divided by total crypto market cap from `/global`, giving SOL's share of the whole market.
- **Onchain data.** The trending pools table reads live Solana DEX pools from CoinGecko's onchain API (`/onchain/networks/solana/trending_pools`), with price, 24 hour change and 24 hour volume per pool.

## Local development

`dev-proxy.py` is a small dev-only proxy that forwards requests to the CoinGecko API. It exists for environments where the browser has no direct internet access (for example, taking screenshots in a sandboxed headless browser). It is not part of the shipped app.

```bash
python3 dev-proxy.py   # listens on http://localhost:8472
# open http://localhost:8000/?apiBase=http://localhost:8472
```

`shoot.py` takes the screenshots in `docs/` with headless Chromium through that proxy.

## Attribution

Data by [CoinGecko](https://www.coingecko.com). Prices and market data are CoinGecko data; MoversBoard only sorts them and shows what moved. Not financial advice.

## Team

- Adedeji Adekunle - [@Chrixprime](https://x.com/Chrixprime) on X, [Da2ja3](https://github.com/Da2ja3) on GitHub.

Built 10 December 2026, during the Long Tail hackathon build window (1–15 December 2026).
