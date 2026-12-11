# Long Tail Reality Check — Solana

A static analytics dashboard that asks one question: **how real is Solana's long tail?**
It uses CoinGecko API data to show who holds the value among ~1,000 Solana-ecosystem coins, which coins trade far above their size, and how thin the newest on-chain Solana pools actually are. A plain-language "readout" at the top is written automatically from the live numbers.

- **Live demo:** https://long-tail-reality-check-sol.netlify.app
- **Source:** https://github.com/navedahmed395-create/long-tail-reality-check-sol
- **Track:** Long Tail: Analytics, Data & Media with CoinGecko Data (Superteam Earn)
- No backend, no build step, no key required. Plain HTML + ES modules + Chart.js (CDN).

![overview](docs/screenshot-1-overview.png)

## What it shows

1. **The shape of the tail.** Splits CoinGecko's `solana-ecosystem` coins into native tokens, stablecoins, tokenized stocks/ETFs and wrapped assets, then shows size-bucket distribution, top-10 share, "coins needed for 90% of value", median market cap and Gini. A toggle switches between native-only and all coins. Memecoins vs. other native tokens side by side.
2. **Who trades above their weight.** 24h volume ÷ market cap scatter (log/log), a highest-turnover table, and long-tail movers ($1M–$100M cap, ≥ $100k volume) for 24h or 7d.
3. **On-chain pool depth.** The newest Solana pools grouped by liquidity bucket and by DEX/launchpad: median liquidity, share under $5k, share with almost no trading.
4. **Trending with a liquidity check.** Trending Solana pools with thin-liquidity flags, next to CoinGecko trending coins.
5. **Token check.** Paste any Solana mint (or click a trending pool, or open `/#check=<mint>`): holders, top-10 share, mint/freeze authority, pool liquidity and volume, with plain-language flags.

![turnover](docs/screenshot-2-turnover.png)
![on-chain](docs/screenshot-3-onchain-trending.png)
![token check](docs/screenshot-4-token-check.png)

## Run it

```bash
git clone https://github.com/navedahmed395-create/long-tail-reality-check-sol && cd long-tail-reality-check-sol
npm start            # serves ./site at http://localhost:8080 (needs python3)
# or any static server: npx serve site
npm test             # unit tests for the analytics functions (Node 18+)
```

No install step. Open http://localhost:8080 and the page fetches live data in your browser.

### Configuration and `.env.example`

The page works with CoinGecko's public keyless endpoints. A key is optional and only raises rate limits.
Copy `.env.example` to `.env` (never commit it) and, for **local** use only:

```bash
CG_API_KEY=your_key CG_PLAN=demo npm run config      # writes site/config.js
CG_API_KEY=your_key CG_PLAN=pro  npm run snapshot    # refresh the fallback snapshot with a paid/Analyst key
```

- `CG_PLAN=demo` → `api.coingecko.com` + `x-cg-demo-api-key`
- `CG_PLAN=pro`  → `pro-api.coingecko.com` + `x-cg-pro-api-key`; on-chain calls then go to `pro-api.coingecko.com/api/v3/onchain/...`
- Anything in `site/config.js` is visible to every visitor. **Do not deploy a real key in a public static site.** The committed `config.js` has an empty key.

### Rate limits, caching and fallbacks

- Responses are cached in `localStorage` (5 min for market data, 2 min for on-chain).
- HTTP 429 and network errors are retried with back-off; if a refresh fails the last cached response is used and the status chip turns amber ("stale").
- If live data cannot be loaded at all, the page falls back to `site/data/snapshot.json` (a dated copy made by `npm run snapshot`) and says so in the status bar. Nothing is silently faked.

## How CoinGecko API is used

All numbers on the page come from CoinGecko API data, fetched client-side:

| Endpoint | Used for |
|---|---|
| `GET /coins/markets?category=solana-ecosystem` (4 pages × 250) | Market cap, volume, price changes for ~1,000 coins: distribution, turnover, movers |
| `GET /coins/markets?category=solana-meme-coins` (2 pages) | Memecoin tagging |
| `GET /search/trending` | Trending coins |
| `GET /simple/price` | SOL price in the snapshot script only |
| On-chain (GeckoTerminal public API, same data as CoinGecko's `/onchain`): `/networks/solana/new_pools`, `/networks/solana/trending_pools`, `/networks/solana/tokens/{mint}/info`, `/networks/solana/tokens/{mint}/pools` | Pool liquidity, volume, DEX, holders, authorities |

Attribution ("Powered by CoinGecko API", "On-chain data provided by GeckoTerminal", linked) is in the footer and in the token-check panel, following CoinGecko's attribution guide. This is an independent project, not affiliated with or endorsed by CoinGecko.

## How Solana is used

The whole on-chain half of the dashboard is Solana: new and trending Solana pools (Pump.fun, PumpSwap, Raydium, Meteora, Orca…) and a mint-address checker that reads Solana token data (holders, mint authority, freeze authority, pool liquidity). The coin universe is CoinGecko's Solana ecosystem and Solana memecoin categories. There is no wallet connection or transaction signing.

## Method and honest caveats

- Segments (native / stablecoin / tokenized / wrapped) are name and price heuristics, so a few coins will be misfiled; the "all coins" toggle shows everything.
- CoinGecko market caps are global, so multi-chain assets (USDT, USDC, wrapped BTC) count in full.
- 24h volume is as reported by CoinGecko and can include wash trading.
- New-pool stats are a point-in-time snapshot of the newest pools, not a survival study over time.
- Not financial advice.

## Project layout

```
site/index.html, style.css      page
site/js/api.js                  CoinGecko client: optional key, cache, back-off
site/js/analytics.js            pure analytics functions (tested)
site/js/app.js                  rendering and interaction
site/data/snapshot.json         dated fallback data
scripts/snapshot.mjs            refresh the snapshot
scripts/make-config.mjs         write site/config.js from env (local only)
test/analytics.test.mjs         unit tests
docs/                           screenshots
```

## Built during the hackathon

Everything in this repository was created on 6 December 2026 for this hackathon (the hackathon started 1 Dec); it is not an existing project.

## License

MIT
