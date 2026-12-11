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
})();
