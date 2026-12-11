# Submission pack — Naved Ahmed
Bounty: **Long Tail: Analytics, Data & Media with Coingecko Data** (Superteam Earn)
Listing: https://superteam.fun/earn/listing/long-tail-analytics-data-and-media-with-coingecko-data/
Deadline (per brief): Wed 16 Dec 2026, 3:59 AM Dubai time. Winners announced 22 Dec 2026.

## Title
Long Tail Reality Check — Solana

## One-paragraph pitch
Hundreds of Solana tokens have a CoinGecko price, but how many are real markets? Long Tail Reality Check is a static dashboard on CoinGecko API data that sorts ~1,000 Solana-ecosystem coins into native tokens, stablecoins, tokenized stocks and wrapped assets, shows how concentrated the value is, flags coins that trade far above their size, and checks how thin the newest on-chain Solana pools are. A plain-language readout at the top is written automatically from the live numbers, and a token checker lets anyone paste a Solana mint to see holders, mint authority and pool liquidity. It is built for people who write or trade about the long tail and want the context, not just the numbers.

## What it shows
1. Asset-type split of CoinGecko's Solana-ecosystem category and how much of the value is native tokens (toggle: native only / all).
2. Count vs. value by market-cap bucket, top-10 share, coins needed for 90% of value, median cap, Gini, memecoins vs. other native tokens.
3. Turnover (24h volume ÷ market cap) scatter and highest-turnover table; long-tail movers for 24h/7d with a volume floor.
4. On-chain depth of the ~100 newest Solana pools by liquidity bucket and by DEX/launchpad (Pump.fun, PumpSwap, Raydium, Meteora…).
5. Trending Solana pools with thin-liquidity flags, next to CoinGecko trending coins.
6. Token check for any Solana mint (shareable link `/#check=<mint>`).

Example readout seen on 6 Dec 2026 (~11:20 PM Dubai time; numbers change as markets move, don't quote them as fixed):
native tokens were about 19% of the combined market cap of the 1,000 coins checked; among ~710 native tokens the top 10 held ~75% and ~48 coins made up 90% of the value; ~72% of native tokens were under $10M but held only ~1.8% of native market cap; of the ~92 newest pools with data, ~89% held under $5k of liquidity.

## Data endpoints used
- CoinGecko API v3: `/coins/markets` (categories `solana-ecosystem` ×4 pages, `solana-meme-coins` ×2 pages), `/search/trending`, `/simple/price` (snapshot script only).
- CoinGecko on-chain data via the public GeckoTerminal API: `/networks/solana/new_pools`, `/networks/solana/trending_pools`, `/networks/solana/tokens/{mint}/info`, `/networks/solana/tokens/{mint}/pools`.
- Optional API key: with `CG_PLAN=pro` the client switches to `pro-api.coingecko.com` (including `/onchain`). Not tested with a key yet (none was available when this was built).

## How it meets each judging criterion
- **Usefulness:** A specific reader (a writer, researcher or trader looking at small Solana tokens) can see at a glance what is real and what is just listed, and check any mint. Whether someone returns next week is for the judges to decide; the data is live and refreshes on each visit.
- **CoinGecko data at work:** Every number comes from CoinGecko API data; the product's analysis (segmenting, concentration, turnover, pool depth) is computed from it in the browser. Attribution is on the page.
- **Execution:** Works end to end with no key and no backend. Caching, rate-limit back-off, stale-data fallback and a dated snapshot fallback are built in, and each case is labelled in the status bar. README has run steps and `.env.example`; analytics functions have unit tests (`npm test`).
- **Solana integration:** All on-chain content is Solana: new and trending Solana pools by DEX, and a Solana mint checker (holders, mint/freeze authority, pool liquidity). Weak spot to be upfront about: there is no wallet connection, signing or program interaction.
- **Design and demo:** Single-page dark UI with a readout, six sections and a 60–90 s demo script below. Track lens "original and accurate insight that people would share": the headline finding (most of the "Solana ecosystem" value is not native tokens, and most new pools are under $5k) is computed, labelled as heuristic where it is, and caveats are listed in the Method section.

## Live link
https://long-tail-reality-check-sol.netlify.app (verified loading and showing live CoinGecko data on 6 Dec 2026)

## Source location
Public GitHub repo: https://github.com/navedahmed395-create/long-tail-reality-check-sol (branch `master`). Page code is in `site/`, run notes in `README.md`.

## What Naved must supply himself
- ~~Public GitHub repo~~ done: https://github.com/navedahmed395-create/long-tail-reality-check-sol (commits authored as Naved Ahmed via GitHub noreply address).
- A **demo video** of up to 3 minutes (YouTube, Loom or X, viewable by anyone with the link). A 1:51 recording is ready as demo.mp4 (kept out of git); upload it and paste the link.
- Claim the free CoinGecko Analyst key through the access form by 12 Dec 23:59 UTC (13 Dec 3:59 AM Dubai) if he wants it; the site does not need it. Never put the key in the repo or in a deployed `config.js`.
- Optional but encouraged by the listing: share progress on X tagging @coingecko_api and @superteam (not a submission field).
- The submit form fields themselves were not visible in the page text I could read (the form sits behind Superteam login). Expect: live link, GitHub repo, video link, plus the usual Earn fields (wallet/profile). Check the form when he submits.

## 60–90 second demo script
*(Open the live link. Screen record. About 220 words ≈ 75–85 s at a relaxed pace.)*

0:00 — "Hundreds of Solana tokens have a CoinGecko price. This is Long Tail Reality Check: how real is Solana's long tail? Everything here is live CoinGecko API data."

0:10 — *Scroll the readout.* "The readout is written from the numbers. Right now most of the value CoinGecko files under Solana is stablecoins, tokenized stocks and wrapped assets, not native tokens. So by default I show native tokens only."

0:25 — *Section 1, point at bucket chart and tiles.* "Among native tokens, the top ten hold about three quarters of the market cap, and a few dozen coins make up ninety percent. Most tokens are under ten million dollars and together they barely register."

0:40 — *Section 2, hover scatter and table.* "Turnover is volume divided by market cap. Dots near the top trade their whole market cap in a day. That's a reason to look closer. Here are the long-tail movers, with a volume floor so we skip noise."

0:55 — *Section 3.* "Now on-chain. Of the newest Solana pools, most hold under five thousand dollars of liquidity, and many see almost no trades. Pump.fun dominates new pools, and you can compare launchpads."

1:10 — *Section 4 then click a trending pool.* "Trending pools get a thin-liquidity flag. Click one to run the token check: holders, mint authority, pool depth."

1:20 — "It works without a key, caches to respect rate limits, and credits CoinGecko and GeckoTerminal. Thanks for watching."

Tip: do the recording once the page shows green "live" chips. If a chip is amber, press Refresh and wait about 20 seconds (free API rate limits).
