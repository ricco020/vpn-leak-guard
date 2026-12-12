// Onboarding tab opened once, on install only. Local page: no network call at all.
(function () {
  const $ = (id) => document.getElementById(id);
  $("onb-test").href = VLG.links.welcome;
  $("onb-full").href = VLG.links.fullTest;
  $("onb-wg").href = VLG.links.wireguard;
  $("onb-privacy").href = VLG.links.privacy;
  $("onb-pro").href = VLG.links.proOnboarding;
  $("onb-proton").href = VLG.links.protonOnboarding;
  $("onb-contabo").href = VLG.links.contaboOnboarding;
  $("onb-pack").href = VLG.links.packOnboarding;
  // 1.0.23: REALITY pack for zh/ru/fa browsers (WireGuard is blocked there).
  (function () {
    const rl = VLG.realityLang();
    if (!rl) return;
    const a = $("onb-pack");
    a.href = VLG.links.realityOnboarding + "&hl=" + rl;
    a.textContent = "WireGuard blocked where you are? Tested VLESS + REALITY configs for Xray and sing-box, 4.90 EUR once";
  })();
})();
