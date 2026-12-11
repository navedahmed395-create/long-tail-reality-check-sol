// Data layer: CoinGecko API v3 (market data) + CoinGecko onchain data (GeckoTerminal) for Solana.
// Works in the browser and in Node 18+ (used by scripts/snapshot.mjs).
// Features: optional API key, localStorage cache with TTL, stale-on-error fallback, 429 back-off.

const CG_PUBLIC = "https://api.coingecko.com/api/v3";
const CG_PRO = "https://pro-api.coingecko.com/api/v3";
const GT_PUBLIC = "https://api.geckoterminal.com/api/v2";

export function makeClient(cfg = {}, storage = null) {
  const key = (cfg.apiKey || "").trim();
  const plan = cfg.plan === "pro" ? "pro" : "demo";
  const cgBase = key && plan === "pro" ? CG_PRO : CG_PUBLIC;
  // With a paid/analyst key the same onchain data is served under /onchain on the CoinGecko API.
  const gtBase = key && plan === "pro" ? `${CG_PRO}/onchain` : GT_PUBLIC;
  const headers = { accept: "application/json" };
  if (key) headers[plan === "pro" ? "x-cg-pro-api-key" : "x-cg-demo-api-key"] = key;
  const gtHeaders = key && plan === "pro" ? headers : { accept: "application/json;version=20230302" };

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const mem = new Map();

  function readCache(k) {
    try {
      const raw = storage ? storage.getItem("ltr:" + k) : null;
      if (raw) return JSON.parse(raw);
    } catch {}
    return mem.get(k) || null;
  }
  function writeCache(k, value) {
    const rec = { t: Date.now(), v: value };
    mem.set(k, rec);
    try { storage && storage.setItem("ltr:" + k, JSON.stringify(rec)); } catch {}
  }

  // Returns { data, source: "live" | "cache" | "stale", fetchedAt }
  async function get(base, hdrs, path, { ttl = 300000, retries = 2 } = {}) {
    const url = base + path;
    const cached = readCache(url);
    if (cached && Date.now() - cached.t < ttl) return { data: cached.v, source: "cache", fetchedAt: cached.t };
    let lastErr;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        const res = await fetch(url, { headers: hdrs });
        if (res.status === 429) {
          const ra = Number(res.headers.get("retry-after")) || 0;
          lastErr = new Error("Rate limited by the CoinGecko API (HTTP 429)");
          lastErr.rateLimited = true;
          if (attempt < retries) { await sleep(Math.min(Math.max(ra * 1000, 4000 * (attempt + 1)), 15000)); continue; }
          break;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status} from ${new URL(url).host}`);
        const data = await res.json();
        writeCache(url, data);
        return { data, source: "live", fetchedAt: Date.now() };
      } catch (e) {
        lastErr = e;
        if (attempt < retries) await sleep(1500 * (attempt + 1));
      }
    }
    if (cached) return { data: cached.v, source: "stale", fetchedAt: cached.t, error: lastErr };
    throw lastErr;
  }

  const cg = (path, o) => get(cgBase, headers, path, o);
  const gt = (path, o) => get(gtBase, gtHeaders, path, o);

  return {
    usingKey: !!key,
    plan,
    cgMarkets: (category, page) =>
      cg(`/coins/markets?vs_currency=usd&category=${category}&order=market_cap_desc&per_page=250&page=${page}&price_change_percentage=24h%2C7d&sparkline=false`),
    cgTrending: () => cg(`/search/trending`),
    cgGlobalSolPrice: () => cg(`/simple/price?ids=solana&vs_currencies=usd`),
    gtNewPools: (page) => gt(`/networks/solana/new_pools?page=${page}`, { ttl: 120000 }),
    gtTrendingPools: () => gt(`/networks/solana/trending_pools?duration=24h`, { ttl: 120000 }),
    gtTokenInfo: (mint) => gt(`/networks/solana/tokens/${encodeURIComponent(mint)}/info`, { ttl: 120000, retries: 1 }),
    gtTokenPools: (mint) => gt(`/networks/solana/tokens/${encodeURIComponent(mint)}/pools`, { ttl: 120000, retries: 1 }),
    sleep,
  };
}
