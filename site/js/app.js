import { makeClient } from "./api.js";
import * as A from "./analytics.js";

const cfg = window.LTR_CONFIG || {};
const api = makeClient(cfg, (() => { try { return window.localStorage; } catch { return null; } })());
const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const S = { scope: "native", win: "24h", coins: [], memeIds: new Set(), pools: [], tPools: [], cgTrending: null, snapshot: null, sources: {} };
const charts = {};
const GAP = 2200; // polite pacing for the keyless public API (rate-limited per IP)

// ---------- status chips ----------
const STATUS = {};
function setStatus(key, label, state, detail = "") { STATUS[key] = { label, state, detail }; drawStatus(); }
function drawStatus() {
  $("statusbar").innerHTML = Object.values(STATUS).map((s) =>
    `<span class="chip ${s.state}"><i></i>${esc(s.label)}${s.detail ? " · " + esc(s.detail) : ""}</span>`).join("");
}
const clock = (t) => new Date(t).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
function sourceChip(key, label, sources, fetchedAt) {
  const worst = sources.includes("stale") ? "stale" : sources.includes("live") ? "live" : "cache";
  const word = { live: "live", cache: "cached", stale: "stale (API unreachable)" }[worst];
  setStatus(key, label, worst, `${word} · ${clock(fetchedAt)}`);
}

// ---------- helpers ----------
function chart(id, cfg2) {
  if (!window.Chart) { const c = $(id)?.parentElement; if (c) c.innerHTML = '<div class="err-box">Chart library failed to load (CDN blocked?). Tables below still work.</div>'; return; }
  charts[id]?.destroy();
  charts[id] = new window.Chart($(id), cfg2);
}
if (window.Chart) {
  Chart.defaults.color = "#a8a3cc"; Chart.defaults.borderColor = "#2b2650"; Chart.defaults.font.family = "Inter, system-ui, sans-serif";
}
const pctCls = (v) => (v === null || v === undefined ? "" : v >= 0 ? "pos" : "neg");
const fmtChg = (v) => (v === null || v === undefined || !Number.isFinite(Number(v)) ? "—" : (v >= 0 ? "+" : "") + Number(v).toFixed(1) + "%");
const coinCell = (c) => `<div class="coin">${c.image ? `<img src="${esc(c.image)}" alt="" loading="lazy">` : ""}<span>${esc(c.name)} <small>${esc((c.symbol || "").toUpperCase())}</small></span></div>`;
const age = (t) => { if (!t) return "—"; const m = (Date.now() - t) / 60000; return m < 90 ? Math.max(1, Math.round(m)) + "m" : m < 2880 ? Math.round(m / 60) + "h" : Math.round(m / 1440) + "d"; };
const errBox = (msg, retryId) => `<div class="err-box">${esc(msg)} ${retryId ? `<button class="ghost" data-retry="${retryId}">Retry</button>` : ""}</div>`;
const scoped = () => (S.scope === "native" ? S.coins.filter((c) => c._seg === "native") : S.coins);

// ---------- loading ----------
async function loadSnapshot() {
  if (S.snapshot) return S.snapshot;
  const r = await fetch("data/snapshot.json"); if (!r.ok) throw new Error("snapshot unavailable");
  return (S.snapshot = await r.json());
}

async function loadMarket() {
  setStatus("market", "CoinGecko market data", "load", "loading…");
  try {
    const all = [], srcs = []; let t = 0;
    for (let p = 1; p <= 4; p++) {
      setStatus("market", "CoinGecko market data", "load", `page ${p}/4…`);
      const r = await api.cgMarkets("solana-ecosystem", p);
      all.push(...r.data); srcs.push(r.source); t = Math.max(t, r.fetchedAt);
      if (r.source === "live") await api.sleep(GAP);
    }
    S.coins = A.cleanCoins(all); sourceChip("market", "CoinGecko market data", srcs, t);
    renderMarket();
    try {
      const memes = [];
      for (let p = 1; p <= 2; p++) { const r = await api.cgMarkets("solana-meme-coins", p); memes.push(...r.data); if (r.source === "live") await api.sleep(GAP); }
      S.memeIds = new Set(memes.map((c) => c.id));
    } catch {
      try { S.memeIds = new Set((await loadSnapshot()).memeIds); S.memeNote = true; } catch { S.memeIds = new Set(); }
    }
  } catch (e) {
    console.warn("Market live load failed, using snapshot:", e);
    try {
      const snap = await loadSnapshot();
      S.coins = A.cleanCoins(snap.ecosystem); S.memeIds = new Set(snap.memeIds);
      setStatus("market", "CoinGecko market data", "snapshot", `live API unavailable (${e.message}); showing snapshot from ${new Date(snap.generatedAt).toLocaleString()}`);
    } catch { S.coins = []; setStatus("market", "CoinGecko market data", "err", e.message); }
  }
  renderMarket();
}

async function loadOnchain() {
  setStatus("onchain", "On-chain pools", "load", "loading…");
  try {
    const raw = [], srcs = []; let t = 0, partial = false;
    for (let p = 1; p <= 5; p++) {
      setStatus("onchain", "On-chain pools", "load", `page ${p}/5…`);
      let r;
      try { r = await api.gtNewPools(p); } catch (e) { if (raw.length) { partial = true; break; } throw e; }
      raw.push(...r.data.data); srcs.push(r.source); t = Math.max(t, r.fetchedAt);
      if (r.source === "live" && p < 5) await api.sleep(700);
    }
    const seen = new Set(); S.pools = raw.filter((p) => !seen.has(p.id) && seen.add(p.id)).map(A.parsePool);
    const tr = await api.gtTrendingPools(); S.tPools = tr.data.data.map(A.parsePool); srcs.push(tr.source);
    sourceChip("onchain", "On-chain pools", srcs, t);
    if (partial) setStatus("onchain-partial", "Some pool pages were rate-limited", "stale", `showing ${S.pools.length} pools`);
  } catch (e) {
    console.warn("On-chain live load failed, using snapshot:", e);
    try {
      const snap = await loadSnapshot();
      S.pools = snap.newPools.map(A.parsePool); S.tPools = snap.trendingPools.map(A.parsePool);
      setStatus("onchain", "On-chain pools", "snapshot", `live API unavailable; snapshot from ${new Date(snap.generatedAt).toLocaleString()}`);
    } catch { S.pools = []; setStatus("onchain", "On-chain pools", "err", e.message); }
  }
  renderOnchain(); renderTrendingPools(); renderInsights();
}

async function loadCgTrending() {
  try { const r = await api.cgTrending(); S.cgTrending = r.data; }
  catch { try { S.cgTrending = (await loadSnapshot()).cgTrending; } catch { S.cgTrending = null; } }
  renderCgTrending();
}

// ---------- rendering: market ----------
function renderMarket() {
  if (!S.coins.length) { for (const id of ["tiles", "turn-table", "mv-up", "mv-down", "meme-table"]) $(id).innerHTML = errBox("Market data is unavailable right now (API rate limit or network).", "market"); return; }
  const seg = A.segmentSummary(S.coins);
  const distAll = A.distribution(S.coins);
  $("n-all").textContent = S.coins.length.toLocaleString();

  chart("ch-seg", {
    type: "doughnut",
    data: { labels: A.SEGMENTS.map((s) => `${s.label} · ${seg[s.key].count} coins`), datasets: [{ data: A.SEGMENTS.map((s) => seg[s.key].mcap), backgroundColor: A.SEGMENTS.map((s) => s.color), borderColor: "#120f24", borderWidth: 3 }] },
    options: { maintainAspectRatio: false, cutout: "62%", plugins: { legend: { position: "bottom", labels: { boxWidth: 12 } },
      tooltip: { callbacks: { label: (c) => ` ${A.fmtUsd(c.parsed)} (${A.fmtPct(c.parsed / distAll.total, 1)} of value)` } } } },
  });
  $("seg-note").textContent = `Share of total market cap (${A.fmtUsd(distAll.total)}). Segments are name/price heuristics; see Method.`;

  const U = scoped(); const d = A.distribution(U);
  chart("ch-dist", {
    type: "bar",
    data: { labels: d.buckets.map((b) => b.label), datasets: [
      { label: "% of coins", data: d.buckets.map((b) => +(b.shareOfCount * 100).toFixed(2)), backgroundColor: "#9b87f5" },
      { label: "% of market cap", data: d.buckets.map((b) => +(b.shareOfMcap * 100).toFixed(2)), backgroundColor: "#34d399" } ] },
    options: { maintainAspectRatio: false, scales: { y: { ticks: { callback: (v) => v + "%" } } },
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.dataset.label}: ${c.parsed.y}%` } } } },
  });

  const tile = (b, s) => `<div class="tile"><b>${b}</b><span>${s}</span></div>`;
  $("tiles").innerHTML = [
    tile(d.n.toLocaleString(), `${S.scope === "native" ? "native tokens" : "coins"} analysed (smallest ${A.fmtUsd(d.smallest, 2)})`),
    tile(A.fmtPct(d.top10), "of market cap in the top 10"),
    tile(String(d.n90), "coins make up 90% of the value"),
    tile(A.fmtUsd(d.medianMcap), "median market cap"),
    tile(A.fmtPct(d.under10m.shareOfCount), `of coins under $10M, only ${A.fmtPct(d.under10m.shareOfMcap, 1)} of value`),
    tile(d.gini.toFixed(2), "Gini of market caps (0 even, 1 one coin)"),
  ].join("");

  // memes vs other native
  const nat = S.coins.filter((c) => c._seg === "native");
  const groups = [["Memecoins", nat.filter((c) => S.memeIds.has(c.id))], ["Other native tokens", nat.filter((c) => !S.memeIds.has(c.id))]];
  const natTotal = nat.reduce((s, c) => s + c.market_cap, 0);
  $("meme-tag").textContent = S.memeIds.size ? (S.memeNote ? "native tokens only · meme tags from snapshot" : "native tokens only") : "meme tags unavailable";
  $("meme-table").innerHTML = !S.memeIds.size ? '<p class="muted">The memecoin category could not be loaded.</p>' :
    `<table><thead><tr><th>Group</th><th class="r">Coins</th><th class="r">Market cap</th><th class="r">Share of native cap</th><th class="r">Median cap</th><th class="r">Median turnover</th><th class="r">Under $10M</th></tr></thead><tbody>${
      groups.map(([name, g]) => { const cap = g.reduce((s, c) => s + c.market_cap, 0);
        return `<tr><td>${name}</td><td class="r">${g.length}</td><td class="r">${A.fmtUsd(cap)}</td><td class="r">${A.fmtPct(cap / natTotal, 1)}</td><td class="r">${A.fmtUsd(A.median(g.map((c) => c.market_cap)))}</td><td class="r">${(A.median(g.map((c) => c.total_volume / c.market_cap)) * 100).toFixed(1)}%</td><td class="r">${A.fmtPct(g.filter((c) => c.market_cap < 1e7).length / (g.length || 1))}</td></tr>`; }).join("")}</tbody></table>`;

  renderTurnover(U); renderMovers(U); renderInsights();
}

function renderTurnover(U) {
  const pts = A.scatterPoints(U);
  const memeSet = S.memeIds;
  const mk = (arr, label, color) => ({ label, data: arr, backgroundColor: color, pointRadius: 3, pointHoverRadius: 6 });
  const byName = new Map(U.map((c) => [c.name, c.id]));
  const meme = pts.filter((p) => memeSet.has(byName.get(p.name))), other = pts.filter((p) => !memeSet.has(byName.get(p.name)));
  chart("ch-scatter", {
    type: "scatter",
    data: { datasets: memeSet.size ? [mk(other, "Other", "#9b87f5aa"), mk(meme, "Memecoins", "#f59e0baa")] : [mk(pts, "Coins", "#9b87f5aa")] },
    options: { maintainAspectRatio: false, scales: {
      x: { type: "logarithmic", title: { display: true, text: "Market cap (USD, log)" }, ticks: { maxTicksLimit: 8, callback: (v) => A.fmtUsd(v, 0) } },
      y: { type: "logarithmic", title: { display: true, text: "24h volume ÷ market cap (log)" }, ticks: { callback: (v) => { const l = Math.log10(v); return Math.abs(l - Math.round(l)) < 1e-9 ? +(v * 100).toPrecision(3) + "%" : ""; } } } },
      plugins: { tooltip: { callbacks: { label: (c) => ` ${c.raw.name} (${c.raw.sym}): cap ${A.fmtUsd(c.raw.x)}, turnover ${(c.raw.y * 100).toFixed(1)}%` } } } },
  });
  const rows = A.turnoverTable(U);
  $("turn-table").innerHTML = `<table><thead><tr><th>Coin</th><th class="r">Mkt cap</th><th class="r">24h vol</th><th class="r">Turnover</th></tr></thead><tbody>${
    rows.map((c) => `<tr><td>${coinCell(c)}</td><td class="r">${A.fmtUsd(c.market_cap)}</td><td class="r">${A.fmtUsd(c.total_volume)}</td><td class="r"><b>${(c.turnover * 100).toFixed(0)}%</b></td></tr>`).join("")}</tbody></table>`;
}

function renderMovers(U) {
  const field = S.win === "24h" ? "price_change_percentage_24h_in_currency" : "price_change_percentage_7d_in_currency";
  const m = A.movers(U, { field });
  const tbl = (rows) => `<table><thead><tr><th>Coin</th><th class="r">Mkt cap</th><th class="r">24h vol</th><th class="r">${S.win}</th></tr></thead><tbody>${
    rows.map((c) => `<tr><td>${coinCell(c)}</td><td class="r">${A.fmtUsd(c.market_cap)}</td><td class="r">${A.fmtUsd(c.total_volume)}</td><td class="r ${pctCls(c[field])}">${fmtChg(c[field])}</td></tr>`).join("") || '<tr><td colspan="4" class="muted">No coins match.</td></tr>'}</tbody></table>`;
  $("mv-up").innerHTML = tbl(m.gainers); $("mv-down").innerHTML = tbl(m.losers);
}

// ---------- rendering: on-chain ----------
function renderOnchain() {
  if (!S.pools.length) { $("dex-table").innerHTML = errBox("On-chain pool data is unavailable right now.", "onchain"); return; }
  const h = A.poolHealth(S.pools);
  $("n-pools").textContent = h.n;
  chart("ch-liq", {
    type: "bar",
    data: { labels: h.liqBuckets.map((b) => b.label), datasets: [{ label: "Pools", data: h.liqBuckets.map((b) => b.count), backgroundColor: ["#4b4678", "#f87171", "#fb923c", "#f59e0b", "#34d399", "#38bdf8"] }] },
    options: { maintainAspectRatio: false, plugins: { legend: { display: false } }, scales: { y: { title: { display: true, text: "Number of new pools" }, ticks: { precision: 0 } } } },
  });
  $("dex-table").innerHTML = `<table><thead><tr><th>DEX / launchpad</th><th class="r">Pools</th><th class="r">Median liq.</th><th class="r">&lt; $5k</th><th class="r">Quiet</th><th class="r">No liq. data</th></tr></thead><tbody>${
    h.shown.map((r) => `<tr><td>${esc(r.label)}</td><td class="r">${r.count}</td><td class="r">${A.fmtUsd(r.medianLiq)}</td><td class="r">${A.fmtPct(r.pctUnder5k)}</td><td class="r">${A.fmtPct(r.pctQuiet)}</td><td class="r">${A.fmtPct(r.pctNoLiq)}</td></tr>`).join("")}
    <tr><td><b>All ${h.n} pools</b></td><td class="r">${h.n}</td><td class="r">${A.fmtUsd(h.medianLiq)}</td><td class="r">${A.fmtPct(h.pctUnder5k)}</td><td class="r">${A.fmtPct(h.pctQuiet)}</td><td class="r">${A.fmtPct(h.pctNoLiq)}</td></tr></tbody></table>`;
}

function renderTrendingPools() {
  if (!S.tPools.length) { $("tp-table").innerHTML = errBox("Trending pools unavailable.", "onchain"); return; }
  $("tp-table").innerHTML = `<table><thead><tr><th>Pool</th><th class="r">Age</th><th class="r">Liquidity</th><th class="r">24h vol</th><th class="r">Vol ÷ liq</th><th class="r">24h</th><th>Flag</th></tr></thead><tbody>${
    S.tPools.slice(0, 12).map((p) => { const f = A.thinFlag(p); const ratio = p.liquidity ? p.vol24 / p.liquidity : null;
      return `<tr class="click" data-mint="${esc(p.mint)}" title="Run token check"><td>${esc(p.name)} <small class="muted">${esc(A.prettyDex(p.dex))}</small></td><td class="r">${age(p.createdAt)}</td><td class="r">${A.fmtUsd(p.liquidity)}</td><td class="r">${A.fmtUsd(p.vol24)}</td><td class="r">${ratio === null ? "—" : ratio.toFixed(1) + "×"}</td><td class="r ${pctCls(p.ch24)}">${fmtChg(p.ch24)}</td><td>${f.level === "ok" ? "" : `<span class="pill ${f.level}">${esc(f.text)}</span>`}</td></tr>`; }).join("")}</tbody></table>`;
}

function renderCgTrending() {
  const coins = S.cgTrending?.coins || [];
  if (!coins.length) { $("tc-table").innerHTML = errBox("Trending coins unavailable.", "trending"); return; }
  $("tc-table").innerHTML = `<table><thead><tr><th>Coin</th><th class="r">Rank</th><th class="r">24h</th></tr></thead><tbody>${
    coins.slice(0, 10).map(({ item: i }) => { const ch = i.data?.price_change_percentage_24h?.usd;
      return `<tr><td><div class="coin">${i.thumb ? `<img src="${esc(i.thumb)}" alt="" loading="lazy">` : ""}<span>${esc(i.name)} <small>${esc(i.symbol)}</small></span></div></td><td class="r">${i.market_cap_rank ? "#" + i.market_cap_rank : "—"}</td><td class="r ${pctCls(ch)}">${fmtChg(ch)}</td></tr>`; }).join("")}</tbody></table>`;
}

// ---------- readout ----------
function renderInsights() {
  if (!S.coins.length && !S.pools.length) return;
  const seg = S.coins.length ? A.segmentSummary(S.coins) : null;
  const items = A.writeInsights({
    seg, distAll: S.coins.length ? A.distribution(S.coins) : null,
    distNative: S.coins.length ? A.distribution(S.coins.filter((c) => c._seg === "native")) : null,
    pools: S.pools.length ? A.poolHealth(S.pools) : null,
  });
  $("insights").innerHTML = items.map((t) => `<li>${esc(t)}</li>`).join("");
}

// ---------- token check ----------
const MINT_RE = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
async function checkToken(mint) {
  const out = $("check-out"); mint = (mint || "").trim();
  if (!MINT_RE.test(mint)) { out.innerHTML = errBox("That doesn't look like a Solana mint address (32–44 base58 characters)."); return; }
  $("mint").value = mint;
  out.classList.remove("muted"); out.innerHTML = '<div class="skeleton"></div>';
  try {
    const [infoR, poolsR] = await Promise.all([api.gtTokenInfo(mint), api.gtTokenPools(mint).catch(() => null)]);
    const a = infoR.data.data.attributes;
    const pools = (poolsR?.data?.data || []).map(A.parsePool);
    const liq = pools.reduce((s, p) => s + (p.liquidity || 0), 0);
    const vol = pools.reduce((s, p) => s + (p.vol24 || 0), 0);
    const top10 = a.holders?.distribution_percentage?.top_10 != null ? Number(a.holders.distribution_percentage.top_10) : null;
    const flags = [];
    if (a.mint_authority === "no") flags.push(["good", "Mint authority is revoked: no new supply can be minted."]);
    else if (a.mint_authority) flags.push(["bad", "Mint authority is still set, so the owner may be able to create more supply."]);
    if (a.freeze_authority && a.freeze_authority !== "no") flags.push(["warn", "Freeze authority is set: token accounts can be frozen."]);
    if (top10 !== null) flags.push([top10 > 60 ? "bad" : top10 > 35 ? "warn" : "good", `Top 10 holders own ${top10.toFixed(1)}% of supply${top10 > 60 ? " (highly concentrated; may include pools and exchanges)" : ""}.`]);
    if (pools.length) flags.push([liq < 5000 ? "bad" : liq < 25000 ? "warn" : "good", `${pools.length} pool(s) listed, about ${A.fmtUsd(liq)} liquidity across the top pools${liq < 25000 ? ": thin, so expect heavy slippage" : ""}.`]);
    else flags.push(["warn", "No pools were returned for this token."]);
    if (a.is_honeypot === "yes") flags.push(["bad", "Flagged as a honeypot."]);
    out.innerHTML = `<div class="tk-head">${a.image_url ? `<img src="${esc(a.image_url)}" alt="">` : ""}<div><b style="font-size:18px">${esc(a.name)}</b> <span class="muted">${esc(a.symbol)}</span><div class="small muted">${esc(mint)}</div></div></div>
      <div class="facts">
        <div class="fact"><span>Holders</span><b>${a.holders?.count != null ? Number(a.holders.count).toLocaleString() : "—"}</b></div>
        <div class="fact"><span>Top-10 share</span><b>${top10 === null ? "—" : top10.toFixed(1) + "%"}</b></div>
        <div class="fact"><span>Pool liquidity (top pools)</span><b>${pools.length ? A.fmtUsd(liq) : "—"}</b></div>
        <div class="fact"><span>24h volume (top pools)</span><b>${pools.length ? A.fmtUsd(vol) : "—"}</b></div>
        <div class="fact"><span>GeckoTerminal score</span><b>${a.gt_score != null ? Number(a.gt_score).toFixed(0) + "/100" : "—"}</b></div>
      </div>
      <ul class="flags">${flags.map(([k, t]) => `<li class="${k}">${esc(t)}</li>`).join("")}</ul>
      <p class="note">On-chain data provided by <a href="https://www.geckoterminal.com/solana/tokens/${esc(mint)}?utm_source=long-tail-reality-check&utm_medium=referral" target="_blank" rel="noopener">GeckoTerminal</a>. Flags are simple rules, not security advice.</p>`;
  } catch (e) {
    out.innerHTML = errBox(/404/.test(e.message) ? "CoinGecko's on-chain data has no record of this mint." : `Could not check this token: ${e.message}`);
  }
}

// ---------- events ----------
document.querySelectorAll("[data-scope]").forEach((b) => b.addEventListener("click", () => {
  S.scope = b.dataset.scope; document.querySelectorAll("[data-scope]").forEach((x) => x.classList.toggle("on", x === b)); renderMarket();
}));
document.querySelectorAll("[data-win]").forEach((b) => b.addEventListener("click", () => {
  S.win = b.dataset.win; document.querySelectorAll("[data-win]").forEach((x) => x.classList.toggle("on", x === b)); renderMovers(scoped());
}));
$("check-form").addEventListener("submit", (e) => { e.preventDefault(); checkToken($("mint").value); });
$("try-sol").addEventListener("click", () => checkToken("So11111111111111111111111111111111111111112"));
document.addEventListener("click", (e) => {
  const tr = e.target.closest("tr[data-mint]");
  if (tr) { checkToken(tr.dataset.mint); $("check").scrollIntoView({ behavior: "smooth" }); return; }
  const rb = e.target.closest("[data-retry]");
  if (rb) startAll(rb.dataset.retry === "onchain" ? ["onchain"] : rb.dataset.retry === "trending" ? ["trending"] : ["market"]);
});
$("refresh").addEventListener("click", () => {
  try { Object.keys(localStorage).filter((k) => k.startsWith("ltr:")).forEach((k) => localStorage.removeItem(k)); } catch {}
  startAll(["market", "onchain", "trending"]);
});

function startAll(parts = ["market", "onchain", "trending"]) {
  if (parts.includes("onchain")) loadOnchain();
  if (parts.includes("market")) loadMarket().then(() => parts.includes("trending") && loadCgTrending());
  else if (parts.includes("trending")) loadCgTrending();
}
if (api.usingKey) console.info("Long Tail Reality Check: using configured CoinGecko API key (" + api.plan + ").");
startAll();
{ const m = /[#&?]check=([1-9A-HJ-NP-Za-km-z]{32,44})/.exec(location.hash); if (m) checkToken(m[1]); } // shareable link: #check=<mint>
