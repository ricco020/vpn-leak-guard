// Single place for every outbound link and identifier.
// 1.0.13: affiliate links go straight to the partner tracking URL with our sub-ids
// (Proton aff_sub2/aff_sub3, CJ sid). Since 18/11 vpnsmith.com/go/<slug> shows a
// "Continue" gate to any visitor without its click cookie, which is every popup user:
// one extra click and no server log. The partner dashboards count these sub-ids.
const VLG = {
  // 1.0.2: 100 % free, no payment code at all. Revenue comes only from the
  // disclosed affiliate links below, shown in the result card.
  SRC: "ext-leak-guard",
  IP_API: "https://ipwho.is/",
  IP_API_FALLBACK: "https://api.ipify.org?format=json",
  // DNS leak test: bash.ws (public service, CORS open). The browser resolves a few
  // random subdomains of a fresh test id, then bash.ws lists the resolvers it saw.
  DNS_API: "https://bash.ws",
  STUN: [
    { urls: "stun:stun.l.google.com:19302" },
    { urls: "stun:stun.cloudflare.com:3478" }
  ],
  WATCH_MINUTES_DEFAULT: 2,
  // Last day (local time, inclusive) the seasonal link is shown.
  // 1.0.14: the Black Friday / Cyber Monday offers ended 30/11/2026, so the
  // seasonal card is never shown again from 01/12 on (date check below).
  SEASON_UNTIL: "2026-11-30",
  links: {
    fullTest:
      "https://www.vpnsmith.com/en/tools/ip-leak-test?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard",
    wireguard:
      "https://www.vpnsmith.com/en/tools/wireguard-config-generator?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard",
    compare:
      "https://www.vpnsmith.com/en/blog/self-hosted-vpn-vs-paid-vpn-2026?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard&utm_content=leak-compare",
    protonvpn: "https://go.getproton.me/aff_c?offer_id=26&aff_id=18294&aff_sub=vpnsmith&aff_sub2=ext-leak-guard&aff_sub3=popup-leak",
    // 1.0.11: same offer, shown on a clean result (no leak found).
    protonvpnCalm: "https://go.getproton.me/aff_c?offer_id=26&aff_id=18294&aff_sub=vpnsmith&aff_sub2=ext-leak-guard&aff_sub3=popup-noleak",
    contabo: "https://www.tkqlhce.com/click-101772413-12454592?sid=ext-leak-guard-selfhost",
    site: "https://www.vpnsmith.com/?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard",
    // 1.0.4: opened once, on first install only (never on update). The popup cannot
    // prove a WebRTC block (Chrome exempts extension pages), so the first step is
    // the full test in a regular tab.
    welcome:
      "https://www.vpnsmith.com/en/tools/ip-leak-test?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard&utm_content=welcome",
    // Shown by Chrome after removal. No data is sent: the URL is fixed.
    uninstall:
      "https://www.vpnsmith.com/en/blog/self-hosted-vpn-vs-paid-vpn-2026?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard&utm_content=uninstall",
    // 1.0.5: seasonal link, shown in the popup until SEASON_UNTIL only, then hidden
    // by the date check in popup.js (no update needed to remove it).
    season:
      "https://www.vpnsmith.com/en/blog/black-friday-vpn-deals-2026?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard&utm_content=bf2026",
    privacy: "https://github.com/ricco020/vpn-leak-guard/blob/main/PRIVACY.md",
    // 1.0.15: freemium Pro (VPN drop watch). Payment happens only on our pay page
    // (Stripe Checkout created server-side); the popup just opens it and verifies the
    // license key against /api/verify (CORS open, no host permission needed).
    pro: "https://pay.hostpilote.com/vpn-leak-guard?src=ext-leak-guard-pro",
    // 1.0.16: same pay page from the popup footer (always visible), own src.
    proPopup: "https://pay.hostpilote.com/vpn-leak-guard?src=ext-leak-guard-popup",
    // 1.0.17: same pay page from the result card (visible on every clean test), own src.
    proFix: "https://pay.hostpilote.com/vpn-leak-guard?src=ext-leak-guard-popup-fix",
    // 1.0.18: onboarding tab opened once on install (local page, no tracking call).
    proOnboarding: "https://pay.hostpilote.com/vpn-leak-guard?src=ext-leak-guard-onboarding",
    protonOnboarding:
      "https://go.getproton.me/aff_c?offer_id=26&aff_id=18294&aff_sub=vpnsmith&aff_sub2=ext-leak-guard&aff_sub3=onboarding",
    contaboOnboarding: "https://www.tkqlhce.com/click-101772413-12454592?sid=ext-leak-guard-onboard",
    // 1.0.22: our own WireGuard config pack (4.90 EUR, Stripe on packs.vpnsmith.com),
    // for users who run or plan their own WireGuard server. Own src per placement.
    packOnboarding: "https://packs.vpnsmith.com/wireguard-config-pack?src=ext-leak-guard-onboard-pack",
    packPopup: "https://packs.vpnsmith.com/wireguard-config-pack?src=ext-leak-guard-popup-pack",
    // 1.0.23: browsers in Chinese, Russian or Persian (countries where WireGuard is
    // blocked or throttled by DPI) get the VLESS + REALITY pack instead, our only
    // pack with paid sales, page served in their language (hl). Own src per placement.
    realityPopup: "https://packs.vpnsmith.com/vless-reality-config-pack?src=ext-leak-guard-popup-reality",
    realityOnboarding: "https://packs.vpnsmith.com/vless-reality-config-pack?src=ext-leak-guard-onboard-reality",
    verify: "https://pay.hostpilote.com/api/verify?key="
  }
};
// UI language that should see the REALITY pack (zh, ru, fa), or "" otherwise.
VLG.realityLang = function () {
  let l = "";
  try { l = (chrome.i18n.getUILanguage() || "").toLowerCase(); } catch (e) {}
  const base = l.split(/[-_]/)[0];
  return ["zh", "ru", "fa"].indexOf(base) >= 0 ? base : "";
};
if (typeof globalThis !== "undefined") globalThis.VLG = VLG;
