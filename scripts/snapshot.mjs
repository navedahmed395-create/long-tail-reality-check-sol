// Saves a dated fallback snapshot to site/data/snapshot.json (used only if the live APIs are unreachable).
// Usage: node scripts/snapshot.mjs      (optional: CG_API_KEY=... CG_PLAN=demo|pro)
import { writeFileSync } from "node:fs";
import { makeClient } from "../site/js/api.js";

const api = makeClient({ apiKey: process.env.CG_API_KEY, plan: process.env.CG_PLAN }, null);
const pace = () => api.sleep(api.usingKey ? 300 : 2500);
const eco = [], meme = [], pools = [];
for (let p = 1; p <= 4; p++) { eco.push(...(await api.cgMarkets("solana-ecosystem", p)).data); await pace(); }
for (let p = 1; p <= 2; p++) { meme.push(...(await api.cgMarkets("solana-meme-coins", p)).data); await pace(); }
const trending = (await api.cgTrending()).data; await pace();
const sol = (await api.cgGlobalSolPrice()).data; await pace();
for (let p = 1; p <= 5; p++) { pools.push(...(await api.gtNewPools(p)).data.data); await api.sleep(1200); }
const trendingPools = (await api.gtTrendingPools()).data.data;

const slim = (c) => ({ id: c.id, symbol: c.symbol, name: c.name, image: c.image, current_price: c.current_price, market_cap: c.market_cap,
  market_cap_rank: c.market_cap_rank, total_volume: c.total_volume,
  price_change_percentage_24h_in_currency: c.price_change_percentage_24h_in_currency,
  price_change_percentage_7d_in_currency: c.price_change_percentage_7d_in_currency });
const out = { generatedAt: new Date().toISOString(), ecosystem: eco.map(slim), memeIds: meme.map((c) => c.id), cgTrending: trending, solPrice: sol, newPools: pools, trendingPools };
writeFileSync(new URL("../site/data/snapshot.json", import.meta.url), JSON.stringify(out));
console.log("snapshot saved:", out.ecosystem.length, "coins,", out.memeIds.length, "meme ids,", pools.length, "new pools,", trendingPools.length, "trending pools");
