// Single place for every outbound link and identifier.
// Affiliate links go through vpnsmith.com/go/<slug> (302 + server-side click log),
// never to the partner directly, so attribution stays measurable per source.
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
  // Review invite: shown from this popup opening on, until clicked or closed.
  RATE_AFTER_OPENS: 3,
  // Last day (local time, inclusive) the Black Friday link is shown.
  SEASON_UNTIL: "2026-12-02",
  links: {
    fullTest:
      "https://www.vpnsmith.com/en/tools/ip-leak-test?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard",
    wireguard:
      "https://www.vpnsmith.com/en/tools/wireguard-config-generator?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard",
    compare:
      "https://www.vpnsmith.com/en/blog/self-hosted-vpn-vs-paid-vpn-2026?utm_source=chrome-extension&utm_medium=extension&utm_campaign=vpn-leak-guard&utm_content=leak-compare",
    protonvpn: "https://www.vpnsmith.com/go/proton-vpn?src=ext-leak-guard&pos=leak",
    // 1.0.11: same offer, shown on a clean result (no leak found).
    protonvpnCalm: "https://www.vpnsmith.com/go/proton-vpn?src=ext-leak-guard&pos=noleak",
    contabo: "https://www.vpnsmith.com/go/contabo-vps-2y?src=ext-leak-guard&pos=selfhost",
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
    // 1.0.7: review page of this item, offered from the 3rd popup opening, once.
    review: "https://chromewebstore.google.com/detail/dlpikagegmmcphbaalmcedldgpnononn/reviews",
    privacy: "https://github.com/ricco020/vpn-leak-guard/blob/main/PRIVACY.md"
  }
};
if (typeof globalThis !== "undefined") globalThis.VLG = VLG;
