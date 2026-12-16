const test = require("node:test"), assert = require("node:assert");
const { createVerifier, createCheckoutGate, makeLicense } = require("./licensing");
const mk = (state) => { let t = 1e9; const clock = () => t; return { adv: (ms) => (t += ms), clock, calls: [], state }; };

test("cycle test: active -> canceled -> retrait Pro, sans facturation", async () => {
  const c = mk({ status: "active" }); c.calls = [];
  const v = createVerifier({ now: c.clock, stripeGet: async (p) => { c.calls.push(p); return { status: 200, json: { status: c.state.status } }; } });
  const lic = { subscription: "sub_test_1" };
  assert.deepEqual(await v.verify(lic), { ok: true, status: "active" });
  c.state.status = "canceled"; c.adv(6 * 60 * 1000);
  assert.equal((await v.verify(lic)).ok, false);
  assert.equal((await v.verify(lic)).status, "canceled");
  c.state.status = "trialing"; c.adv(6 * 60 * 1000);
  assert.equal((await v.verify(lic)).ok, true);
});
test("403 Stripe (cle sans subscription_read) = unavailable, pas 'licence invalide', pas de mise en cache durable", async () => {
  let n = 0, perm = false;
  const c = mk();
  const v = createVerifier({ now: c.clock, stripeGet: async () => { n++; return perm ? { status: 200, json: { status: "active" } } : { status: 403, json: { error: { message: "more_permissions_required" } } }; } });
  const r = await v.verify({ subscription: "sub_x" });
  assert.equal(r.unavailable, true); assert.equal(r.ok, false); assert.match(r.reason, /403/);
  await v.verify({ subscription: "sub_x" }); assert.equal(n, 1, "pas de martelage dans les 30 s");
  perm = true; c.adv(31 * 1000);
  assert.equal((await v.verify({ subscription: "sub_x" })).ok, true, "recupere des que le droit est accorde");
});
test("panne Stripe apres succes: statut connu conserve 1 h puis unavailable", async () => {
  let up = true; const c = mk();
  const v = createVerifier({ now: c.clock, stripeGet: async () => { if (!up) throw new Error("net"); return { status: 200, json: { status: "active" } }; } });
  assert.equal((await v.verify({ subscription: "s" })).ok, true);
  up = false; c.adv(10 * 60 * 1000);
  assert.equal((await v.verify({ subscription: "s" })).ok, true);
  c.adv(61 * 60 * 1000);
  assert.equal((await v.verify({ subscription: "s" })).unavailable, true);
});
test("licence sans subscription ou inconnue: refusee (fail closed)", async () => {
  const v = createVerifier({ stripeGet: async () => ({ status: 200, json: { status: "active" } }) });
  assert.equal((await v.verify({ email: "a@b.c" })).ok, false);
  assert.equal((await v.verify(undefined)).ok, false);
});
test("statuts: past_due ok, incomplete_expired / unpaid / paused refuses", async () => {
  for (const [st, ok] of [["past_due", true], ["unpaid", false], ["incomplete_expired", false], ["paused", false]]) {
    const v = createVerifier({ stripeGet: async () => ({ status: 200, json: { status: st } }) });
    assert.equal((await v.verify({ subscription: "s" })).ok, ok, st);
  }
});
test("porte checkout: fermee par defaut, fermee sans droit, ouverte seulement flag + droit", async () => {
  let calls = 0, status = 403; const c = mk();
  const stripeGet = async () => { calls++; return { status, json: status === 200 ? { data: [] } : {} }; };
  assert.deepEqual(await createCheckoutGate({ enabled: false, stripeGet })(), { open: false, reason: "disabled" });
  assert.equal(calls, 0, "flag absent: aucun appel Stripe");
  const g = createCheckoutGate({ enabled: true, stripeGet, now: c.clock });
  assert.equal((await g()).open, false);
  status = 200; c.adv(61 * 1000);
  assert.equal((await g()).open, true);
});

test("same customer, different subscriptions: old checkout cannot overwrite new licence", () => {
  const oldKey = makeLicense("secret", " User@Example.com ", "sub_old");
  const newKey = makeLicense("secret", "user@example.com", "sub_new");
  assert.notEqual(oldKey, newKey);
  assert.equal(oldKey, makeLicense("secret", "user@example.com", "sub_old"));
  const records = { [newKey]: { subscription: "sub_new" } };
  records[oldKey] = { subscription: "sub_old" };
  assert.equal(records[newKey].subscription, "sub_new");
});
