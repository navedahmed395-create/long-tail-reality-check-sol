// Pure analytics functions (no DOM). Used by the page and by test/analytics.test.mjs.

export const MCAP_BUCKETS = [
  { key: "lt1m", label: "< $1M", min: 0, max: 1e6 },
  { key: "1_10m", label: "$1M–10M", min: 1e6, max: 1e7 },
  { key: "10_100m", label: "$10M–100M", min: 1e7, max: 1e8 },
  { key: "100m_1b", label: "$100M–1B", min: 1e8, max: 1e9 },
  { key: "gt1b", label: "≥ $1B", min: 1e9, max: Infinity },
];

export const LIQ_BUCKETS = [
  { key: "none", label: "No liquidity data" },
  { key: "lt1k", label: "< $1k", min: 0, max: 1e3 },
  { key: "1_5k", label: "$1k–5k", min: 1e3, max: 5e3 },
  { key: "5_25k", label: "$5k–25k", min: 5e3, max: 25e3 },
  { key: "25_100k", label: "$25k–100k", min: 25e3, max: 1e5 },
  { key: "gt100k", label: "≥ $100k", min: 1e5, max: Infinity },
];

const num = (x) => (x === null || x === undefined || x === "" ? null : Number.isFinite(Number(x)) ? Number(x) : null);

// ---------- Segmenting CoinGecko "Solana Ecosystem" coins (heuristic, documented in README) ----------
export function segmentOf(c) {
  const id = (c.id || "").toLowerCase();
  const name = (c.name || "").toLowerCase();
  const sym = (c.symbol || "").toLowerCase();
  if (/xstock|tokenized|ondo-us-dollar-yield|ousg|-ondo-/.test(id) || /\b(xstock|tokenized)\b/.test(name)) return "tokenized";
  const p7 = num(c.price_change_percentage_7d_in_currency);
  const stableName = /(^|[^a-z])(usd|eur|dollar|stablecoin)|usd$|usd[a-z0-9]?$/.test(sym + " " + name) || /usd|dollar/.test(id);
  const price = num(c.current_price);
  if (stableName && price !== null && price > 0.8 && price < 1.35 && (p7 === null || Math.abs(p7) < 3)) return "stable";
  if (/(^|-)wrapped(-|$)|^w(btc|eth|xrp|sol)$|cbbtc|-wrapped-/.test(id) || /wrapped/.test(name)) return "wrapped";
  return "native";
}
export const SEGMENTS = [
  { key: "native", label: "Native tokens", color: "#9b87f5" },
  { key: "stable", label: "Stablecoins & dollar yield", color: "#38bdf8" },
  { key: "tokenized", label: "Tokenized stocks / ETFs / funds", color: "#f59e0b" },
  { key: "wrapped", label: "Wrapped assets", color: "#34d399" },
];

export function segmentSummary(coins) {
  const out = Object.fromEntries(SEGMENTS.map((s) => [s.key, { count: 0, mcap: 0, volume: 0 }]));
  for (const c of coins) {
    const s = out[segmentOf(c)];
    s.count++; s.mcap += num(c.market_cap) || 0; s.volume += num(c.total_volume) || 0;
  }
  return out;
}

// ---------- Distribution ----------
export function cleanCoins(coins) {
  return coins.filter((c) => num(c.market_cap) > 0).map((c) => ({ ...c, _seg: segmentOf(c) }));
}

export function median(arr) {
  const a = arr.filter((x) => x !== null && Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

export function gini(values) {
  const a = values.filter((v) => v > 0).sort((x, y) => x - y);
  const n = a.length;
  if (n < 2) return 0;
  const sum = a.reduce((s, v) => s + v, 0);
  let cum = 0;
  for (let i = 0; i < n; i++) cum += (i + 1) * a[i];
  return (2 * cum) / (n * sum) - (n + 1) / n;
}

export function distribution(coins) {
  const mcaps = coins.map((c) => c.market_cap).sort((a, b) => b - a);
  const total = mcaps.reduce((s, v) => s + v, 0);
  const share = (k) => (total ? mcaps.slice(0, k).reduce((s, v) => s + v, 0) / total : 0);
  let cum = 0, n90 = 0;
  for (const v of mcaps) { cum += v; n90++; if (cum >= 0.9 * total) break; }
  const buckets = MCAP_BUCKETS.map((b) => {
    const m = coins.filter((c) => c.market_cap >= b.min && c.market_cap < b.max);
    const sum = m.reduce((s, c) => s + c.market_cap, 0);
    return { ...b, count: m.length, mcap: sum, shareOfCount: coins.length ? m.length / coins.length : 0, shareOfMcap: total ? sum / total : 0 };
  });
  const under10 = coins.filter((c) => c.market_cap < 1e7);
  const under10Sum = under10.reduce((s, c) => s + c.market_cap, 0);
  return {
    n: coins.length, total,
    top1: share(1), top10: share(10), top50: share(50),
    n90, medianMcap: median(mcaps), gini: gini(mcaps), buckets,
    under10m: { count: under10.length, shareOfCount: coins.length ? under10.length / coins.length : 0, shareOfMcap: total ? under10Sum / total : 0 },
    smallest: mcaps[mcaps.length - 1] ?? null,
  };
}

// ---------- Turnover & movers ----------
export function turnoverTable(coins, { minMcap = 1e6, limit = 12 } = {}) {
  return coins
    .filter((c) => c.market_cap >= minMcap && num(c.total_volume) !== null)
    .map((c) => ({ ...c, turnover: c.total_volume / c.market_cap }))
    .sort((a, b) => b.turnover - a.turnover)
    .slice(0, limit);
}

export function movers(coins, { field = "price_change_percentage_24h_in_currency", minMcap = 1e6, maxMcap = 1e8, minVolume = 1e5, limit = 8 } = {}) {
  const pool = coins.filter((c) => c.market_cap >= minMcap && c.market_cap < maxMcap && (num(c.total_volume) || 0) >= minVolume && num(c[field]) !== null);
  const sorted = [...pool].sort((a, b) => b[field] - a[field]);
  return { pool: pool.length, gainers: sorted.slice(0, limit), losers: sorted.slice(-limit).reverse() };
}

export function scatterPoints(coins) {
  return coins
    .filter((c) => c.market_cap >= 3e5 && (num(c.total_volume) || 0) > 0)
    .map((c) => ({ x: c.market_cap, y: c.total_volume / c.market_cap, name: c.name, sym: (c.symbol || "").toUpperCase() }));
}

// ---------- Onchain pools (GeckoTerminal / CoinGecko onchain schema) ----------
export function parsePool(p) {
  const a = p.attributes || {};
  const rel = p.relationships || {};
  const baseId = rel.base_token?.data?.id || "";
  const created = a.pool_created_at ? Date.parse(a.pool_created_at) : null;
  const [baseSym, quoteSym] = (a.name || "").split(" / ");
  return {
    address: a.address,
    name: a.name,
    base: (baseSym || a.name || "").trim(),
    quote: (quoteSym || "").trim().replace(/\s+\d+(\.\d+)?%$/, ""),
    mint: baseId.replace(/^solana_/, ""),
    dex: rel.dex?.data?.id || "unknown",
    createdAt: created,
    liquidity: num(a.reserve_in_usd),
    fdv: num(a.fdv_usd),
    vol24: num(a.volume_usd?.h24),
    vol1h: num(a.volume_usd?.h1),
    tx24: (a.transactions?.h24?.buys || 0) + (a.transactions?.h24?.sells || 0),
    traders24: a.transactions?.h24?.unique_traders ?? null,
    ch1h: num(a.price_change_percentage?.h1),
    ch24: num(a.price_change_percentage?.h24),
    buys24: a.transactions?.h24?.buys || 0,
    sells24: a.transactions?.h24?.sells || 0,
  };
}

export function liqBucketOf(liq) {
  if (liq === null) return "none";
  for (const b of LIQ_BUCKETS.slice(1)) if (liq >= b.min && liq < b.max) return b.key;
  return "gt100k";
}

export const prettyDex = (id) =>
  ({ "pump-fun": "Pump.fun", pumpswap: "PumpSwap", raydium: "Raydium", "raydium-clmm": "Raydium CLMM", "raydium-launchlab": "Raydium LaunchLab",
     "meteora-dlmm": "Meteora DLMM", "meteora-damm-v2": "Meteora DAMM v2", meteora: "Meteora", orca: "Orca", "orca-whirlpool": "Orca Whirlpool", heaven: "Heaven", bonk: "Bonk.fun" }[id]
    || id.split(/[-_]/).map((w) => w[0]?.toUpperCase() + w.slice(1)).join(" "));

export function poolHealth(pools, { topDexes = 5 } = {}) {
  const n = pools.length;
  const liqBuckets = LIQ_BUCKETS.map((b) => ({ ...b, count: 0 }));
  const idx = Object.fromEntries(liqBuckets.map((b, i) => [b.key, i]));
  const byDex = new Map();
  for (const p of pools) {
    liqBuckets[idx[liqBucketOf(p.liquidity)]].count++;
    if (!byDex.has(p.dex)) byDex.set(p.dex, []);
    byDex.get(p.dex).push(p);
  }
  const rows = [...byDex.entries()].map(([dex, ps]) => {
    const withLiq = ps.filter((p) => p.liquidity !== null);
    return {
      dex, label: prettyDex(dex), count: ps.length,
      medianLiq: median(withLiq.map((p) => p.liquidity)),
      medianVol24: median(ps.map((p) => p.vol24)),
      pctUnder5k: withLiq.length ? withLiq.filter((p) => p.liquidity < 5000).length / withLiq.length : null,
      pctNoLiq: ps.filter((p) => p.liquidity === null).length / ps.length,
      pctQuiet: ps.filter((p) => (p.tx24 || 0) < 10).length / ps.length,
    };
  }).sort((a, b) => b.count - a.count);
  const known = pools.filter((p) => p.liquidity !== null);
  const ages = pools.map((p) => p.createdAt).filter(Boolean);
  return {
    n, rows, liqBuckets,
    shown: rows.slice(0, topDexes),
    medianLiq: median(known.map((p) => p.liquidity)),
    pctUnder5k: known.length ? known.filter((p) => p.liquidity < 5000).length / known.length : null,
    pctNoLiq: n ? (n - known.length) / n : 0,
    pctQuiet: n ? pools.filter((p) => (p.tx24 || 0) < 10).length / n : 0,
    oldest: ages.length ? Math.min(...ages) : null,
    newest: ages.length ? Math.max(...ages) : null,
  };
}

// Volume relative to liquidity: a pool trading many times its liquidity per day is fragile / possibly churn.
export function thinFlag(p) {
  if (p.liquidity === null) return { level: "unknown", text: "no liquidity data" };
  if (p.liquidity < 5000) return { level: "high", text: "< $5k liquidity" };
  if (p.liquidity < 25000) return { level: "mid", text: "< $25k liquidity" };
  return { level: "ok", text: "" };
}

// ---------- Plain-language readout ----------
export const fmtUsd = (v, d = 1) => {
  if (v === null || v === undefined || !Number.isFinite(v)) return "—";
  const a = Math.abs(v);
  if (v === 0) return "$0";
  if (a >= 1e12) return "$" + (v / 1e12).toFixed(2) + "T";
  if (a >= 1e9) return "$" + (v / 1e9).toFixed(d) + "B";
  if (a >= 1e6) return "$" + (v / 1e6).toFixed(d) + "M";
  if (a >= 1e3) return "$" + (v / 1e3).toFixed(d) + "k";
  return "$" + v.toFixed(a < 1 ? 4 : 2);
};
export const fmtPct = (v, d = 0) => (v === null || v === undefined || !Number.isFinite(v) ? "—" : (v * 100).toFixed(d) + "%");

export function writeInsights({ seg, distAll, distNative, pools, nativeCoins }) {
  const out = [];
  if (seg && distAll) {
    const nonNative = 1 - (seg.native.mcap / (distAll.total || 1));
    const nonNativeCount = distAll.n - seg.native.count;
    out.push(`Only ${fmtPct(seg.native.mcap / distAll.total)} of the combined market cap of the ${distAll.n} coins CoinGecko files under Solana Ecosystem is in native tokens (market caps are global, so multi-chain assets like USDT count in full). Stablecoins, tokenized stocks/ETFs and wrapped assets are ${nonNativeCount} of the coins but ${fmtPct(nonNative)} of the value.`);
  }
  if (distNative) {
    out.push(`Among the ${distNative.n} native tokens, the top 10 hold ${fmtPct(distNative.top10)} of the market cap and the median coin is worth ${fmtUsd(distNative.medianMcap)}. It takes just ${distNative.n90} coins to reach 90% of the value; the other ${distNative.n - distNative.n90} share the last 10%.`);
    out.push(`${distNative.under10m.count} native tokens (${fmtPct(distNative.under10m.shareOfCount)}) are under $10M, together only ${fmtPct(distNative.under10m.shareOfMcap, 1)} of native market cap. That is the long tail: lots of names, almost no weight.`);
  }
  if (pools && pools.n) {
    out.push(`On-chain, ${pools.pctUnder5k === null ? "—" : fmtPct(pools.pctUnder5k)} of the ${pools.n} newest Solana pools with liquidity data hold under $5k, and ${fmtPct(pools.pctQuiet)} saw fewer than 10 trades in 24h. A listing is not the same as a market you can actually trade.`);
  }
  return out;
}
