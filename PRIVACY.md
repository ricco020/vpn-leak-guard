# VPN Leak Guard: Privacy Policy

Last updated: 2026-10-17

VPN Leak Guard is a Chrome extension published by Eric Gerard (vpnsmith.com).

## What the extension does with data

- **Public IP lookup.** When you open the popup or run a test, the extension asks `https://ipwho.is/` (fallback `https://api.ipify.org`) for your public IP address, ISP and timezone. That request necessarily sends your IP to that service, exactly as visiting any website does. We do not receive or store it on our servers; we have no servers.
- **WebRTC test.** The extension opens a local RTCPeerConnection to public STUN servers (Google, Cloudflare) to see which addresses WebRTC would expose. Results are shown to you and never sent anywhere.
- **Local storage only.** Your saved home IP, the last test result, your settings and a count of popup openings (used only to offer, once, a link to the review page) are stored in Chrome's local extension storage on your device. They are never uploaded.
- **Chrome WebRTC policy.** With your consent (the toggle), the extension changes Chrome's `webRTCIPHandlingPolicy` setting. You can revert it at any time from the popup.
- **DNS leak test (optional).** It runs only after you tap the DNS row and allow access to `bash.ws` (optional permission, revocable in chrome://extensions). Each test then asks `https://bash.ws/` (a public DNS leak test service) for a random test id, makes your browser look up a few random subdomains of `bash.ws`, then reads back the list of DNS resolvers that performed those lookups. bash.ws therefore sees your public IP and your resolvers' IPs, as any website would. Nothing else is sent.
- **Pro subscription (since 1.0.15).** The optional "VPN drop alerts" watch is a paid Pro feature (4.99 EUR/month, billed by Stripe). Payment happens only on our pay page `https://pay.hostpilote.com/vpn-leak-guard`, never inside the extension. After payment that page shows a license key; you paste it in the popup, and the extension sends only that key to `https://pay.hostpilote.com/api/verify`, which checks the key and the live subscription status on our server. The key is stored in Chrome local storage on your device only. The leak test itself stays free.
- **Notifications.** The Pro "VPN drop alerts" feature (paid since 1.0.15) checks your public IP in the background every 2 minutes and shows a desktop notification when it matches your saved home IP. Nothing leaves your device except that IP lookup and the license-key check above.

## What we do not do

- No analytics, no tracking pixels, no fingerprinting.
- No browsing history access: the extension does not read page content and has no content scripts at all.
- No selling or sharing of data.

## Pages opened by the extension

- **On first install only** (not on updates), one tab opens the full leak test on vpnsmith.com, because Chrome exempts extension pages from the WebRTC policy and a regular tab is the only real check.
- **After removal**, Chrome opens a vpnsmith.com page comparing VPN options. The address is fixed: nothing about you or your test results is added to it.

## Affiliate links

Links in the popup to vpnsmith.com, Surfshark (Proton VPN in versions 1.0.6 to 1.0.24, NordVPN up to 1.0.5) and Contabo are affiliate links: if you buy through them we may earn a commission at no cost to you. Clicking is always your choice. In versions up to 1.0.13 the popup could also show one seasonal link to a Black Friday VPN price comparison on vpnsmith.com (a page with affiliate links). That offer ended on November 30, 2026 and the link is no longer shown from version 1.0.14 on (it disappears by itself after its end date). The link was fixed, carried nothing about you.

## Contact

Questions: open an issue on https://github.com/ricco020/vpn-leak-guard
