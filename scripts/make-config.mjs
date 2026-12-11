// Writes site/config.js from CG_API_KEY / CG_PLAN. LOCAL USE ONLY: do not deploy or commit a file containing a real key.
import { writeFileSync } from "node:fs";
const cfg = { apiKey: process.env.CG_API_KEY || "", plan: process.env.CG_PLAN === "pro" ? "pro" : "demo" };
writeFileSync(new URL("../site/config.js", import.meta.url), `window.LTR_CONFIG = ${JSON.stringify(cfg, null, 2)};\n`);
console.log(cfg.apiKey ? "config.js written WITH a key: do not commit or deploy it." : "config.js written (keyless).");
