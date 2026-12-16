// Licence verification logic, isolated from I/O so it can be tested offline.
// stripeGet(path) must resolve {status, json} and may throw on network errors.
"use strict";

const crypto = require("crypto");

// Bind each issued key to its subscription, so replaying an older paid session
// cannot replace the subscription backing a newer customer licence.
function makeLicense(secret, email, subscription) {
  const identity = JSON.stringify([String(email).toLowerCase().trim(), subscription]);
  return "VLG-" + crypto.createHmac("sha256", secret).update(identity).digest("hex").slice(0, 20).toUpperCase();
}

const ACTIVE = new Set(["active", "trialing", "past_due"]);
const OK_TTL = 5 * 60 * 1000;       // fresh successful status
const FAIL_TTL = 30 * 1000;         // do not hammer Stripe after a failure
const STALE_GRACE = 60 * 60 * 1000; // keep last good status this long if Stripe is unreadable

function createVerifier({ stripeGet, now = Date.now }) {
  const cache = new Map(); // subId -> {at, status}   (only successful reads)
  const failures = new Map(); // subId -> at

  // Returns {status} on success, {unavailable:true, reason} when Stripe cannot tell us.
  async function subStatus(subId) {
    const c = cache.get(subId);
    if (c && now() - c.at < OK_TTL) return { status: c.status };
    const f = failures.get(subId);
    if (f && now() - f < FAIL_TTL) return staleOrUnavailable(subId, c, "recent_failure");
    try {
      const r = await stripeGet("/v1/subscriptions/" + encodeURIComponent(subId));
      if (r.status === 200 && r.json && typeof r.json.status === "string") {
        cache.set(subId, { at: now(), status: r.json.status });
        failures.delete(subId);
        return { status: r.json.status };
      }
      failures.set(subId, now());
      const msg = r.json && r.json.error && r.json.error.message;
      return staleOrUnavailable(subId, c, "stripe_http_" + r.status + (msg ? ":" + String(msg).slice(0, 80) : ""));
    } catch (e) {
      failures.set(subId, now());
      return staleOrUnavailable(subId, c, "stripe_unreachable");
    }
  }

  function staleOrUnavailable(subId, c, reason) {
    if (c && now() - c.at < STALE_GRACE) return { status: c.status, stale: true };
    return { unavailable: true, reason };
  }

  // lic: record from licenses.json or undefined.
  // Result: {ok}, or {ok:false, unavailable:true} when verification cannot be done.
  async function verify(lic) {
    if (!lic) return { ok: false };
    // Fail closed: a licence with no subscription id can never be checked, so it grants nothing.
    if (!lic.subscription) return { ok: false, reason: "no_subscription" };
    const s = await subStatus(lic.subscription);
    if (s.unavailable) return { ok: false, unavailable: true, reason: s.reason };
    return { ok: ACTIVE.has(s.status), status: s.status };
  }

  return { subStatus, verify };
}

// Checkout gate: closed unless explicitly enabled AND the key can read subscriptions
// (otherwise a customer could pay for a licence that can never be verified).
function createCheckoutGate({ enabled, stripeGet, now = Date.now, ttl = 60 * 1000 }) {
  let last = null; // {at, open, reason}
  return async function check() {
    if (!enabled) return { open: false, reason: "disabled" };
    if (last && now() - last.at < ttl) return last;
    let res;
    try {
      const r = await stripeGet("/v1/subscriptions?limit=1");
      res = r.status === 200 && r.json && Array.isArray(r.json.data)
        ? { open: true }
        : { open: false, reason: "subscriptions_read_http_" + r.status };
    } catch (e) {
      res = { open: false, reason: "stripe_unreachable" };
    }
    last = { at: now(), ...res };
    return last;
  };
}

module.exports = { createVerifier, createCheckoutGate, makeLicense, ACTIVE };
