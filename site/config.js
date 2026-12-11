// Optional configuration. Leave apiKey empty to use CoinGecko's public keyless endpoints.
// NEVER commit a real key. For local use only: `CG_API_KEY=... CG_PLAN=demo|pro npm run config`
window.LTR_CONFIG = {
  apiKey: "",          // empty = keyless public API
  plan: "demo",        // "demo" -> api.coingecko.com (x-cg-demo-api-key); "pro" -> pro-api.coingecko.com (x-cg-pro-api-key)
};
