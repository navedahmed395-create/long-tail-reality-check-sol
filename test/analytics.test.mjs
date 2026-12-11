import assert from "node:assert/strict";
import { gini, median, segmentOf, distribution, parsePool, liqBucketOf, poolHealth, movers, turnoverTable } from "../site/js/analytics.js";

assert.equal(median([3, 1, 2]), 2);
assert.equal(median([1, 2, 3, 4]), 2.5);
assert.ok(Math.abs(gini([1, 1, 1, 1])) < 1e-9);
assert.ok(gini([0.001, 0.001, 0.001, 100]) > 0.7);

const mk = (id, name, symbol, price, mcap, vol = 1e6, p7 = 0, p24 = 0) => ({ id, name, symbol, current_price: price, market_cap: mcap, total_volume: vol, price_change_percentage_7d_in_currency: p7, price_change_percentage_24h_in_currency: p24 });
assert.equal(segmentOf(mk("usd-coin", "USDC", "usdc", 0.9997, 1e9)), "stable");
assert.equal(segmentOf(mk("tesla-xstock", "Tesla xStock", "tslax", 414, 1e8)), "tokenized");
assert.equal(segmentOf(mk("wrapped-bitcoin", "Wrapped Bitcoin", "wbtc", 46000, 1e9)), "wrapped");
assert.equal(segmentOf(mk("bonk", "Bonk", "bonk", 0.00001, 1e9)), "native");
assert.equal(segmentOf(mk("jupiter-exchange-solana", "Jupiter", "jup", 0.3, 1e9)), "native");

const coins = [5e9, 1e9, 5e7, 2e6, 5e5].map((m, i) => mk("c" + i, "C" + i, "c" + i, 1, m));
const d = distribution(coins);
assert.equal(d.n, 5);
assert.equal(d.buckets.reduce((s, b) => s + b.count, 0), 5);
assert.ok(Math.abs(d.buckets.reduce((s, b) => s + b.shareOfMcap, 0) - 1) < 1e-9);
assert.ok(d.top1 > 0.8);

assert.equal(liqBucketOf(null), "none");
assert.equal(liqBucketOf(999), "lt1k");
assert.equal(liqBucketOf(5000), "5_25k");
assert.equal(liqBucketOf(2e5), "gt100k");

const p = parsePool({ attributes: { name: "QI / SOL", address: "A", pool_created_at: "2026-12-04T02:33:37Z", reserve_in_usd: "100241.1", volume_usd: { h24: "865112" }, transactions: { h24: { buys: 5, sells: 3, unique_traders: 6 } }, price_change_percentage: { h24: "-2.03" } }, relationships: { base_token: { data: { id: "solana_MINT" } }, dex: { data: { id: "pumpswap" } } } });
assert.equal(p.mint, "MINT"); assert.equal(p.base, "QI"); assert.equal(p.liquidity, 100241.1); assert.equal(p.tx24, 8);
const h = poolHealth([p, { ...p, liquidity: null, dex: "raydium" }, { ...p, liquidity: 100, dex: "raydium" }]);
assert.equal(h.n, 3); assert.equal(h.rows[0].dex, "raydium"); assert.equal(h.pctNoLiq, 1 / 3);

const m = movers([mk("a", "A", "a", 1, 5e6, 2e5, 0, 50), mk("b", "B", "b", 1, 5e6, 2e5, 0, -40), mk("c", "C", "c", 1, 5e6, 10, 0, 900)]);
assert.equal(m.gainers[0].id, "a"); assert.equal(m.losers[0].id, "b"); assert.equal(m.pool, 2);
assert.equal(turnoverTable([mk("a", "A", "a", 1, 5e6, 1e7)])[0].turnover, 2);
console.log("analytics tests passed");
