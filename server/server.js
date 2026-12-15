// VPN Leak Guard Pro - pay page + license verification (couloir ndd-extension, 01/12/2026).
// Zero dependencies. Stripe Checkout sessions are created server-side (restricted key can
// create products/prices/checkout sessions, NOT payment links). Licenses are HMAC keys bound
// to the customer email; /api/verify checks the key AND the live Stripe subscription status.
// The extension never sees the Stripe key. CORS is open on /api/* so the popup/service worker
// can call /api/verify without a host permission (keeps the install warning unchanged).
const http = require("http");
const https = require("https");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const PORT = Number(process.env.PORT || 3134);
const BASE_URL = (process.env.BASE_URL || "https://pay.hostpilote.com").replace(/\/$/, "");
const PRICE_ID = process.env.PRICE_ID || "";
const DATA = path.join(__dirname, "data");
fs.mkdirSync(DATA, { recursive: true });

function stripeKey() {
  if (process.env.STRIPE_SECRET_KEY) return process.env.STRIPE_SECRET_KEY.trim();
  const f = "/home/lerer/Desktop/Orch/secrets/stripe_rk_live.txt";
  try { return fs.readFileSync(f, "utf8").trim(); } catch (e) { return ""; }
}
const KEY = stripeKey();

function licenseSecret() {
  const f = path.join(DATA, "secret.txt");
  try { return fs.readFileSync(f, "utf8").trim(); } catch (e) {}
  const s = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(f, s, { mode: 0o600 });
  return s;
}
const SECRET = licenseSecret();

function indexNowKey() {
  const f = path.join(DATA, "indexnow-key.txt");
  try { return fs.readFileSync(f, "utf8").trim(); } catch (e) {}
  const k = crypto.randomBytes(16).toString("hex");
  fs.writeFileSync(f, k, { mode: 0o644 });
  return k;
}
const INDEXNOW_KEY = indexNowKey();

function stripe(method, pathName, params) {
  return new Promise((resolve, reject) => {
    const body = params
      ? Object.entries(params).map(([k, v]) => {
          if (v && typeof v === "object") {
            return Object.entries(v).map(([k2, v2]) => `${encodeURIComponent(k + "[" + k2 + "]")}=${encodeURIComponent(v2)}`).join("&");
          }
          return `${encodeURIComponent(k)}=${encodeURIComponent(v)}`;
        }).join("&")
      : "";
    const req = https.request({
      hostname: "api.stripe.com", path: pathName, method,
      headers: {
        "Authorization": "Bearer " + KEY,
        "Content-Type": "application/x-www-form-urlencoded",
        "Content-Length": Buffer.byteLength(body)
      }
    }, (res) => {
      let d = "";
      res.on("data", (c) => (d += c));
      res.on("end", () => {
        try { resolve({ status: res.statusCode, json: JSON.parse(d) }); }
        catch (e) { reject(new Error("stripe parse " + res.statusCode + " " + d.slice(0, 200))); }
      });
    });
    req.on("error", reject);
    req.setTimeout(25000, () => req.destroy(new Error("stripe timeout")));
    if (body) req.write(body);
    req.end();
  });
}

function loadLicenses() {
  try { return JSON.parse(fs.readFileSync(path.join(DATA, "licenses.json"), "utf8")); }
  catch (e) { return {}; }
}
function saveLicenses(l) {
  fs.writeFileSync(path.join(DATA, "licenses.json"), JSON.stringify(l), { mode: 0o600 });
}
function makeLicense(email) {
  return "VLG-" + crypto.createHmac("sha256", SECRET).update(String(email).toLowerCase().trim()).digest("hex").slice(0, 20).toUpperCase();
}

const { createVerifier, createCheckoutGate } = require("./licensing");
const stripeGet = (p) => stripe("GET", p, null);
const verifier = createVerifier({ stripeGet });
// Checkout stays closed unless CHECKOUT_ENABLED=1 AND the key can read subscriptions.
const checkoutGate = createCheckoutGate({ enabled: process.env.CHECKOUT_ENABLED === "1", stripeGet });

const PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>VPN Leak Guard Pro - VPN drop alerts</title>
<meta name="description" content="VPN Leak Guard Pro: background VPN drop alerts for the Chrome extension, 4.99 EUR/month, cancel anytime. The WebRTC/DNS/IP leak test stays free."/>
<style>
body{margin:0;font-family:system-ui,-apple-system,Segoe UI,Roboto,sans-serif;background:#0f1420;color:#e8ecf4;display:flex;justify-content:center;padding:32px 16px}
.card{max-width:520px;background:#171e2e;border:1px solid #2a3450;border-radius:14px;padding:28px}
h1{font-size:22px;margin:0 0 6px}
.price{font-size:30px;font-weight:700;margin:10px 0 2px}
.per{color:#9aa7c0;font-size:14px}
ul{color:#c6d0e4;font-size:14px;line-height:1.7;padding-left:18px}
button{width:100%;margin-top:14px;padding:13px;border:0;border-radius:10px;background:#4f7cff;color:#fff;font-size:16px;font-weight:600;cursor:pointer}
button:hover{background:#3f6cf0}
.note{color:#8b96b0;font-size:12px;margin-top:12px;line-height:1.5}
a{color:#8fb0ff}
.free{color:#9aa7c0;font-size:13px;margin-top:10px}
</style></head><body><div class="card">
<h1>VPN Leak Guard Pro</h1>
<div class="per">Chrome extension feature, licensed per email.</div>
<div class="price">4.99 EUR<span style="font-size:15px;font-weight:400"> / month</span></div>
<ul>
<li>Background watch: public IP checked every 2 minutes.</li>
<li>Desktop notification + badge the moment your IP falls back to your saved home IP (VPN drop).</li>
<li>Cancel anytime in your Stripe customer portal.</li>
</ul>
<button id="buy">Subscribe - 4.99 EUR/month</button>
<div class="note">Secure payment by Stripe. After payment you get a license key on this page: paste it in the extension popup (Settings) to activate Pro. The free leak test stays free forever.</div>
<div class="free">Questions: github.com/ricco020/vpn-leak-guard - <a href="https://github.com/ricco020/vpn-leak-guard/blob/main/PRIVACY.md">privacy policy</a></div>
</div>
<script>
document.getElementById('buy').onclick = async () => {
  const b = document.getElementById('buy'); b.disabled = true; b.textContent = 'Redirecting to Stripe...';
  try {
    const r = await fetch('/api/checkout', {method:'POST', headers:{'Content-Type':'application/json'}, body: JSON.stringify({src: new URLSearchParams(location.search).get('src') || 'direct'})});
    const j = await r.json();
    if (j.url) location.href = j.url; else { b.disabled = false; b.textContent = 'Error: ' + (j.error || 'try again'); }
  } catch (e) { b.disabled = false; b.textContent = 'Network error, try again'; }
};
</script></body></html>`;

const OK_PAGE = `<!doctype html><html lang="en"><head><meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1"/>
<title>Payment received - VPN Leak Guard Pro</title>
<style>
body{margin:0;font-family:system-ui,sans-serif;background:#0f1420;color:#e8ecf4;display:flex;justify-content:center;padding:32px 16px}
.card{max-width:520px;background:#171e2e;border:1px solid #2a3450;border-radius:14px;padding:28px}
.key{font-family:ui-monospace,monospace;font-size:20px;background:#0f1420;border:1px solid #2a3450;border-radius:8px;padding:12px;text-align:center;letter-spacing:1px;user-select:all}
.note{color:#9aa7c0;font-size:13px;line-height:1.6;margin-top:14px}
</style></head><body><div class="card">
<h1>Thank you - Pro is yours</h1>
<p class="note">Copy this license key, then in the Chrome extension popup open Settings and paste it under "I have a license key":</p>
<div class="key" id="k">waiting for Stripe confirmation...</div>
<p class="note" id="h">If nothing appears in 30 seconds, reload this page. Manage or cancel your subscription anytime from the Stripe customer portal link in your receipt email.</p>
</div>
<script>
const sid = new URLSearchParams(location.search).get('session_id') || '';
let n = 0;
const t = setInterval(async () => {
  n++;
  try {
    const r = await fetch('/api/license?session_id=' + encodeURIComponent(sid));
    const j = await r.json();
    if (j.license) { document.getElementById('k').textContent = j.license; clearInterval(t); }
    else if (n > 15) { clearInterval(t); document.getElementById('k').textContent = 'not confirmed yet - reload'; }
  } catch (e) {}
}, 2000);
</script></body></html>`;

function send(res, code, body, type, cors) {
  const h = { "Content-Type": type || "text/html; charset=utf-8", "Cache-Control": "no-store" };
  if (cors) { h["Access-Control-Allow-Origin"] = "*"; h["Access-Control-Allow-Methods"] = "GET,POST,OPTIONS"; }
  res.writeHead(code, h);
  res.end(body);
}

const server = http.createServer(async (req, res) => {
  const u = new URL(req.url, BASE_URL);
  const p = u.pathname;
  if (req.method === "OPTIONS") return send(res, 204, "", "text/plain", true);
  try {
    if (p === "/health") return send(res, 200, "ok " + new Date().toISOString(), "text/plain", true);

    if (p === "/api/verify") {
      const key = (u.searchParams.get("key") || "").trim().toUpperCase();
      const lic = loadLicenses()[key];
      if (!lic) return send(res, 200, JSON.stringify({ ok: false }), "application/json", true);
      const v = await verifier.verify(lic);
      if (v.unavailable) return send(res, 503, JSON.stringify({ ok: false, unavailable: true }), "application/json", true);
      return send(res, 200, JSON.stringify({ ok: v.ok, pro: v.ok }), "application/json", true);
    }

    if (p === "/api/license") {
      const sid = u.searchParams.get("session_id") || "";
      if (!sid) return send(res, 400, JSON.stringify({ error: "missing session_id" }), "application/json", true);
      const r = await stripe("GET", "/v1/checkout/sessions/" + encodeURIComponent(sid) + "?expand[]=subscription", null);
      if (r.status !== 200) return send(res, 200, JSON.stringify({ paid: false }), "application/json", true);
      const s = r.json;
      const paid = s.status === "complete" && s.payment_status === "paid" && s.mode === "subscription" && s.metadata && s.metadata.produit === "vpn-leak-guard-pro";
      if (!paid) return send(res, 200, JSON.stringify({ paid: false }), "application/json", true);
      const email = (s.customer_details && s.customer_details.email) || s.customer_email || "";
      if (!email) return send(res, 200, JSON.stringify({ paid: true, error: "no email on session" }), "application/json", true);
      const sub = s.subscription && typeof s.subscription === "object" ? s.subscription.id : (typeof s.subscription === "string" ? s.subscription : null);
      if (!sub) return send(res, 200, JSON.stringify({ paid: false }), "application/json", true);
      const license = makeLicense(email);
      const all = loadLicenses();
      all[license] = { email, session: sid, subscription: sub, createdAt: new Date().toISOString() };
      saveLicenses(all);
      return send(res, 200, JSON.stringify({ paid: true, license }), "application/json", true);
    }

    if (p === "/api/checkout" && req.method === "POST") {
      const gate = await checkoutGate();
      if (!gate.open) return send(res, 503, JSON.stringify({ error: "Pro subscriptions are temporarily unavailable. The free extension remains available." }), "application/json", true);
      let body = "";
      req.on("data", (c) => (body += c));
      await new Promise((r) => req.on("end", r));
      let src = "direct";
      try { src = String(JSON.parse(body || "{}").src || "direct").slice(0, 80); } catch (e) {}
      if (!PRICE_ID || !KEY) return send(res, 500, JSON.stringify({ error: "server not configured" }), "application/json", true);
      const r = await stripe("POST", "/v1/checkout/sessions", {
        mode: "subscription",
        "line_items[0][price]": PRICE_ID,
        "line_items[0][quantity]": "1",
        success_url: BASE_URL + "/ok?session_id={CHECKOUT_SESSION_ID}",
        cancel_url: BASE_URL + "/vpn-leak-guard?src=" + encodeURIComponent(src),
        "metadata[src]": src,
        "metadata[produit]": "vpn-leak-guard-pro",
        "subscription_data[metadata][src]": src
      });
      if (r.status !== 200 || !r.json.url) return send(res, 500, JSON.stringify({ error: "checkout error" }), "application/json", true);
      return send(res, 200, JSON.stringify({ url: r.json.url }), "application/json", true);
    }

    if (p === "/ok") return send(res, 200, OK_PAGE);
    if (p === "/robots.txt") return send(res, 200, "User-agent: *\nAllow: /\n", "text/plain", true);
    if (p === "/" + INDEXNOW_KEY + ".txt") return send(res, 200, INDEXNOW_KEY, "text/plain", true);
    if (p === "/" || p === "/vpn-leak-guard") return send(res, 200, PAGE);
    return send(res, 404, "not found", "text/plain", true);
  } catch (e) {
    return send(res, 500, JSON.stringify({ error: String(e.message || e).slice(0, 200) }), "application/json", true);
  }
});

server.listen(PORT, "127.0.0.1", () => console.log("extpay on 127.0.0.1:" + PORT + " base=" + BASE_URL + " price=" + (PRICE_ID ? "set" : "MISSING")));
