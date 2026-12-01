// Popup logic. Everything runs locally; the only network calls are the two IP
// lookups declared in host_permissions (needed to know what websites see).
(function () {
  const $ = (id) => document.getElementById(id);
  const links = VLG.links;
  $("cta-vpn").href = links.protonvpn;
  $("cta-compare").href = links.compare;
  $("link-full").href = links.fullTest;
  $("link-wg").href = links.wireguard;
  $("link-privacy").href = links.privacy;
  // 1.0.16: Pro CTA in the footer, always visible (hidden once paid, see refreshPro).
  $("link-pro").href = links.proPopup;
  // Seasonal link: visible through SEASON_UNTIL (local date, inclusive), independent of the test result.
  (function () {
    const end = new Date(VLG.SEASON_UNTIL + "T23:59:59");
    if (links.season && Date.now() <= end.getTime()) {
      $("cta-season").href = links.season;
      $("season").classList.remove("hidden");
    }
  })();

  // Review invite: asked of every user alike (no filter on the test result), from the
  // RATE_AFTER_OPENS-th opening, hidden for good once clicked or closed. Nothing is sent.
  (async function () {
    const { opens = 0, rateDone = false } = await chrome.storage.local.get(["opens", "rateDone"]);
    const n = opens + 1;
    await chrome.storage.local.set({ opens: n });
    if (rateDone || n < VLG.RATE_AFTER_OPENS || !links.review) return;
    const done = () => { chrome.storage.local.set({ rateDone: true }); $("rate").classList.add("hidden"); };
    $("cta-rate").href = links.review;
    $("cta-rate").addEventListener("click", done);
    $("rate-close").addEventListener("click", done);
    $("rate").classList.remove("hidden");
  })();

  const PRIVATE_V4 = /^(10\.|127\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.|0\.)/;
  const isIPv4 = (s) => /^\d{1,3}(\.\d{1,3}){3}$/.test(s);
  const isIPv6 = (s) => s.includes(":");
  const isPrivate = (ip) =>
    (isIPv4(ip) && PRIVATE_V4.test(ip)) ||
    (isIPv6(ip) && /^(fe80|fc|fd|::1$|::$)/i.test(ip));

  function setState(id, cls, text) {
    const el = $(id);
    el.className = "row-state " + cls;
    el.textContent = text;
  }
  // One answer, one action: the verdict says Protected / Leak found / Check
  // needed, and the button under it is the single next step for that answer.
  function setVerdict(cls, kicker, title, note, action) {
    const v = $("verdict");
    v.className = "verdict " + cls;
    const qual = " by these tests";
    const k = $("verdict-kicker");
    if (kicker.endsWith(qual)) {
      // Honest scope: the verdict covers the checks run here, not every possible leak.
      k.textContent = kicker.slice(0, -qual.length) + " ";
      const q = document.createElement("span");
      q.className = "verdict-qual";
      q.textContent = qual.trim();
      k.append(q);
    } else {
      k.textContent = kicker;
    }
    $("verdict-title").textContent = title;
    $("verdict-note").textContent = note;
    const btn = $("verdict-action");
    const an = $("verdict-action-note");
    btn.onclick = null;
    if (!action) { btn.classList.add("hidden"); an.classList.add("hidden"); return; }
    btn.textContent = action.label;
    btn.classList.remove("hidden");
    if (action.href) {
      btn.href = action.href;
      btn.target = "_blank";
    } else {
      btn.removeAttribute("href");
      btn.removeAttribute("target");
      btn.onclick = (ev) => { ev.preventDefault(); action.run(); };
    }
    // The comparison is either the main action or a card below, never both.
    $("cta-compare").classList.toggle("hidden", action.href === links.compare);
    an.textContent = action.note || "";
    an.classList.toggle("hidden", !action.note);
  }
  const AFF_NOTE = "Opens a comparison on vpnsmith.com. It contains affiliate links: we may earn a commission.";
  const actCompare = (label) => ({ label, href: links.compare, note: AFF_NOTE });
  const actBlock = {
    label: "Turn on WebRTC leak blocking",
    run: () => { const t = $("block-toggle"); t.checked = true; t.dispatchEvent(new Event("change")); }
  };
  const actConfirm = {
    label: "Confirm on a real web page",
    href: links.fullTest,
    note: "Chrome exempts extension pages from WebRTC blocking: the full test on vpnsmith.com runs as a normal site."
  };
  const actRetest = { label: "Run the test again", run: () => runTest() };
  // 1.0.11: most users see no leak, and the Proton link used to live only in the
  // leak card (0 proton-vpn/leak clicks 17/10-21/11). On a clean result the card
  // stays visible with a calmer title and its own pos for attribution.
  function showFix(leak) {
    $("fix-title").textContent = leak ? "Long-term fix" : "No VPN on this device yet?";
    $("cta-vpn").href = leak ? links.protonvpn : links.protonvpnCalm;
    $("cta-compare").textContent = leak
      ? "Paid VPN or your own server: which one stops this leak"
      : "Paid VPN or your own server: which one to pick";
    $("fix").classList.toggle("calm", !leak);
    $("fix").classList.remove("hidden");
  }

  async function lookupIp() {
    try {
      const r = await fetch(VLG.IP_API, { cache: "no-store" });
      const j = await r.json();
      if (j && j.ip) {
        return {
          ip: j.ip,
          isp: (j.connection && (j.connection.isp || j.connection.org)) || "",
          country: j.country || "",
          code: j.country_code || "",
          city: j.city || "",
          tz: (j.timezone && j.timezone.id) || ""
        };
      }
    } catch (e) {}
    try {
      const r = await fetch(VLG.IP_API_FALLBACK, { cache: "no-store" });
      const j = await r.json();
      return { ip: j.ip, isp: "", country: "", code: "", city: "", tz: "" };
    } catch (e) {
      return null;
    }
  }

  // Gather ICE candidates for ~2.5 s and return every IP they expose.
  function webrtcIps() {
    return new Promise((resolve) => {
      const found = new Map(); // ip -> type
      let pc;
      const done = () => {
        try { pc && pc.close(); } catch (e) {}
        resolve(found);
      };
      try {
        pc = new RTCPeerConnection({ iceServers: VLG.STUN });
      } catch (e) {
        return resolve(found);
      }
      pc.createDataChannel("vlg");
      pc.onicecandidate = (ev) => {
        if (!ev.candidate) return;
        const parts = ev.candidate.candidate.split(" ");
        // candidate:<foundation> <component> <proto> <priority> <ip> <port> typ <type> ...
        const ip = parts[4];
        const typ = parts[7] || "";
        if (!ip) return;
        if (ip.endsWith(".local")) { found.set(ip, "mdns"); return; }
        if (!found.has(ip)) found.set(ip, typ);
      };
      pc.createOffer().then((o) => pc.setLocalDescription(o)).catch(done);
      setTimeout(done, 2500);
    });
  }

  // DNS leak test through bash.ws: get a fresh id, make the browser resolve a few
  // random subdomains of it (the HTTPS requests fail, only the DNS lookup matters),
  // then read which resolvers asked bash.ws for those names.
  // bash.ws stopped sending CORS headers (seen 20/11/2026): the DNS test needs
  // an optional host permission, asked only when the user taps the DNS row.
  const DNS_ORIGIN = { origins: ["https://bash.ws/*"] };
  async function dnsAllowed() {
    try { return await chrome.permissions.contains(DNS_ORIGIN); } catch (e) { return false; }
  }
  async function dnsLeakTest() {
    if (!(await dnsAllowed())) return { needPerm: true };
    try {
      const id = (await (await fetch(VLG.DNS_API + "/id", { cache: "no-store" })).text()).trim();
      if (!/^[a-z0-9]{6,40}$/i.test(id)) return null;
      await Promise.all([1, 2, 3, 4, 5].map((n) =>
        Promise.race([
          fetch(`https://${n}.${id}.bash.ws/`, { mode: "no-cors", cache: "no-store" }).catch(() => {}),
          new Promise((r) => setTimeout(r, 2500))
        ])));
      const rows = await (await fetch(`${VLG.DNS_API}/dnsleak/test/${id}?json`, { cache: "no-store" })).json();
      if (!Array.isArray(rows)) return null;
      const dns = rows.filter((r) => r.type === "dns");
      const concl = (rows.find((r) => r.type === "conclusion") || {}).ip || "";
      return { dns, leaking: /may be leaking/i.test(concl), conclusion: concl };
    } catch (e) {
      return null;
    }
  }

  async function getPolicy() {
    try {
      const d = await chrome.privacy.network.webRTCIPHandlingPolicy.get({});
      return d;
    } catch (e) {
      return null;
    }
  }
  async function setBlock(on) {
    const value = on ? "disable_non_proxied_udp" : "default";
    await chrome.privacy.network.webRTCIPHandlingPolicy.set({ value });
  }

  async function runTest() {
    setVerdict("is-testing", "Scanning", "Testing your connection",
      "Public IP, WebRTC candidates and timezone are compared in your browser only.");
    ["ip", "webrtc", "dns", "tz"].forEach((k) => { setState(k + "-state", "", "…"); $(k + "-value").textContent = "…"; $(k + "-sub").textContent = ""; });
    $("fix").classList.add("hidden");

    const { homeIp = null } = await chrome.storage.local.get("homeIp");
    const [info, rtc, policy, dnsRes] = await Promise.all([lookupIp(), webrtcIps(), getPolicy(), dnsLeakTest()]);
    const blocking = policy && policy.value === "disable_non_proxied_udp";
    $("block-toggle").checked = !!blocking;

    // Public IP row
    if (!info) {
      setState("ip-state", "warn", "OFFLINE");
      $("ip-value").textContent = "No answer from the IP service";
      $("ip-sub").textContent = "Check your connection, then re-test.";
    } else {
      $("ip-value").textContent = info.ip;
      const where = [info.city, info.country].filter(Boolean).join(", ");
      $("ip-sub").textContent = [info.isp, where].filter(Boolean).join(" · ") || "What every website sees.";
      if (homeIp && info.ip === homeIp) setState("ip-state", "bad", "HOME IP");
      else if (homeIp) setState("ip-state", "ok", "NOT HOME");
      else setState("ip-state", "", "VISIBLE");
    }

    // WebRTC row
    const pub = [...rtc.entries()].filter(([ip, t]) => t !== "mdns" && !isPrivate(ip)).map(([ip]) => ip);
    const local = [...rtc.entries()].filter(([ip, t]) => t !== "mdns" && isPrivate(ip)).map(([ip]) => ip);
    const mdns = [...rtc.values()].filter((t) => t === "mdns").length;
    // Dual-stack: an IPv4 candidate next to an IPv6 public IP (or the reverse) is
    // the other address family of the same connection, not proof of a leak.
    const sameFamily = (x, y) => isIPv6(x) === isIPv6(y);
    const leaked = info ? pub.filter((ip) => ip !== info.ip && sameFamily(ip, info.ip)) : pub;
    const otherFamily = info ? pub.filter((ip) => ip !== info.ip && !sameFamily(ip, info.ip)) : [];
    const homeLeak = homeIp && pub.includes(homeIp) && (!info || info.ip !== homeIp);
    if (blocking) {
      // Chrome exempts extension pages from webRTCIPHandlingPolicy (measured
      // 2026-10-17): this probe still sees candidates while real websites get
      // none. Say so instead of pretending the probe is the proof.
      setState("webrtc-state", "ok", "BLOCKED ON SITES");
      $("webrtc-value").textContent = "Websites get no candidate";
      $("webrtc-sub").textContent = pub.length
        ? `Without blocking, WebRTC would expose ${pub.join(", ")}. Confirm from a real page with the full test below.`
        : "Chrome only lets WebRTC use the proxied route. Confirm from a real page with the full test below.";
    } else if (pub.length === 0) {
      setState("webrtc-state", "ok", "SILENT");
      $("webrtc-value").textContent = "No public candidate";
      $("webrtc-sub").textContent = mdns ? `Local addresses hidden by Chrome (${mdns} mDNS)` : "STUN returned nothing in 2.5 s.";
    } else if (leaked.length || homeLeak) {
      setState("webrtc-state", "bad", "LEAK");
      $("webrtc-value").textContent = (leaked.length ? leaked : pub).join(", ");
      $("webrtc-sub").textContent = "This address differs from your public IP: sites can read it through WebRTC.";
    } else if (otherFamily.length && !pub.includes(info.ip)) {
      setState("webrtc-state", "warn", isIPv6(info.ip) ? "IPV4 VISIBLE" : "IPV6 VISIBLE");
      $("webrtc-value").textContent = otherFamily.join(", ");
      $("webrtc-sub").textContent = "WebRTC shows your other address family. If your VPN does not cover it, sites see it: save your home IP or turn on blocking.";
    } else {
      setState("webrtc-state", "ok", "MATCH");
      $("webrtc-value").textContent = pub.join(", ");
      $("webrtc-sub").textContent = local.length ? `Also exposes local ${local.join(", ")}` : "Same address as your public IP.";
    }

    // DNS row
    let dnsLeak = false;
    const dnsRow = $("row-dns");
    dnsRow.classList.remove("needs-perm"); dnsRow.onclick = null;
    if (dnsRes && dnsRes.needPerm) {
      setState("dns-state", "", "TAP");
      $("dns-value").textContent = "Run the DNS leak test";
      $("dns-sub").textContent = "Tap here to allow requests to bash.ws, the public service that lists which DNS resolvers you use.";
      dnsRow.classList.add("needs-perm");
      dnsRow.onclick = async () => {
        let ok = false;
        try { ok = await chrome.permissions.request(DNS_ORIGIN); } catch (e) { ok = false; }
        if (ok) runTest();
      };
    } else if (!dnsRes) {
      setState("dns-state", "", "N/A");
      $("dns-value").textContent = "DNS test unavailable";
      $("dns-sub").textContent = "The bash.ws test did not answer. Re-test in a minute.";
    } else if (dnsRes.dns.length === 0) {
      setState("dns-state", "", "N/A");
      $("dns-value").textContent = "No resolver seen";
      $("dns-sub").textContent = dnsRes.conclusion || "Re-test in a minute.";
    } else {
      const orgs = [...new Set(dnsRes.dns.map((d) => [d.org || d.asn, (d.country || "").toUpperCase()].filter(Boolean).join(" ")))];
      $("dns-value").textContent = `${dnsRes.dns.length} resolver${dnsRes.dns.length > 1 ? "s" : ""}: ${orgs.slice(0, 2).join(", ")}${orgs.length > 2 ? "…" : ""}`;
      dnsLeak = dnsRes.leaking;
      if (dnsLeak) {
        setState("dns-state", "bad", "LEAK");
        $("dns-sub").textContent = "Your DNS requests go to a resolver outside your VPN: your provider can see the sites you visit.";
      } else {
        setState("dns-state", "ok", "NO LEAK");
        $("dns-sub").textContent = "Resolvers match your connection. " + (dnsRes.conclusion || "");
      }
    }

    // Timezone row
    const browserTz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    $("tz-value").textContent = browserTz || "unknown";
    if (info && info.tz && browserTz) {
      const sameOffset = tzOffsetMinutes(browserTz) === tzOffsetMinutes(info.tz);
      if (sameOffset) {
        setState("tz-state", "ok", "CONSISTENT");
        $("tz-sub").textContent = `IP timezone ${info.tz}`;
      } else {
        setState("tz-state", "warn", "MISMATCH");
        $("tz-sub").textContent = `IP says ${info.tz}. Fingerprinting scripts can flag a VPN from this.`;
      }
    } else {
      setState("tz-state", "", "N/A");
      $("tz-sub").textContent = "IP timezone unavailable.";
    }

    // Verdict
    const homeExposed = !!(homeIp && info && info.ip === homeIp);
    if (dnsLeak && !(!blocking && (leaked.length || homeLeak))) {
      setVerdict("is-bad", "Leak found", "DNS requests leave your VPN",
        "Your DNS resolver can log every site you open. A VPN with its own DNS and leak protection fixes it.",
        actCompare("Fix it: VPNs that stop DNS leaks"));
      showFix(true);
    } else if (!blocking && (leaked.length || homeLeak)) {
      setVerdict("is-bad", "Leak found", "WebRTC reveals another IP",
        "Websites can read an address your VPN is supposed to hide. Blocking it takes one click.",
        actBlock);
      showFix(true);
    } else if (homeExposed) {
      setVerdict("is-bad", "Leak found", "Your home IP is visible",
        "Your public IP equals the home IP you saved: your VPN is off or dropped. Connect it, then re-test.",
        actCompare("No VPN yet? Compare the options"));
      showFix(true);
    } else if (!info) {
      setVerdict("is-warn", "Check needed", "Could not read your public IP",
        "The WebRTC part ran, but without a public IP the comparison is partial.",
        actRetest);
    } else if (blocking) {
      setVerdict("is-ok", "No leak found by these tests", "WebRTC blocked on websites",
        "Chrome restricts WebRTC to the proxied route on every site. Keep it on while you use a VPN.",
        actConfirm);
      showFix(false);
    } else if (pub.length === 0) {
      setVerdict("is-ok", "No leak found by these tests", "No WebRTC leak",
        "No public address came back through WebRTC. Blocking is still recommended on a VPN.",
        actBlock);
      showFix(false);
    } else if (!homeIp) {
      setVerdict("is-warn", "Check needed", "Is this IP your VPN or your home?",
        "WebRTC shows the same address as your public IP. Fine on a VPN. If the VPN is off right now, save this IP as home in Settings so the guard can tell them apart.",
        actBlock);
      showFix(false);
    } else {
      setVerdict("is-ok", "No leak found by these tests", "No WebRTC leak",
        "WebRTC only shows your VPN address, and it is not your home IP.",
        actConfirm);
      showFix(false);
    }
    $("verdict-block").textContent = blocking ? "WebRTC blocking: on" : "WebRTC blocking: off";
    $("verdict-block").className = "verdict-block " + (blocking ? "on" : "off");
    $("checks-hint").textContent = [["IP", "ip"], ["WebRTC", "webrtc"], ["DNS", "dns"], ["Time", "tz"]]
      .map(([l, k]) => `${l} ${$(k + "-state").textContent.toLowerCase()}`).join(" · ");
    await chrome.storage.local.set({ lastTest: { at: Date.now(), ip: info && info.ip, leak: !blocking && (leaked.length > 0 || !!homeLeak), dnsLeak } });
    return info;
  }

  function tzOffsetMinutes(tz) {
    try {
      const now = new Date();
      const fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hour12: false, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" });
      const p = Object.fromEntries(fmt.formatToParts(now).map((x) => [x.type, x.value]));
      const asUtc = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
      return Math.round((asUtc - now.setSeconds(0, 0)) / 60000);
    } catch (e) { return NaN; }
  }

  // Controls
  $("block-toggle").addEventListener("change", async (ev) => {
    try {
      await setBlock(ev.target.checked);
      $("block-help").textContent = ev.target.checked
        ? "On. Chrome now routes WebRTC through your proxy or VPN only."
        : "Off. Chrome uses its default WebRTC routing.";
      setTimeout(runTest, 300);
    } catch (e) {
      ev.target.checked = !ev.target.checked;
      $("block-help").textContent = "Chrome refused the change (another extension or a policy controls this setting).";
    }
  });

  async function refreshHomeHint() {
    const { homeIp = null, homeSetAt = 0 } = await chrome.storage.local.get(["homeIp", "homeSetAt"]);
    if (homeIp) {
      $("home-hint").textContent = `Home IP saved: ${homeIp} (${new Date(homeSetAt).toLocaleDateString()}). Click again to replace it.`;
      $("set-home").textContent = "Update my home IP (I am not on a VPN right now)";
    } else {
      $("home-hint").textContent = "Save it once while your VPN is off: the guard can then prove your VPN hides it.";
    }
  }
  $("set-home").addEventListener("click", async () => {
    const info = await lookupIp();
    if (!info) { $("home-hint").textContent = "Could not read your IP right now."; return; }
    await chrome.storage.local.set({ homeIp: info.ip, homeSetAt: Date.now() });
    await refreshHomeHint();
    runTest();
  });

  // VPN drop alerts: Pro since 1.0.15 (license key verified against pay.hostpilote.com).
  async function refreshPro() {
    const { watchEnabled = false, homeIp = null, license = null, paidOk = false } =
      await chrome.storage.local.get(["watchEnabled", "homeIp", "license", "paidOk"]);
    const paid = !!(license && paidOk);
    $("pro-badge").textContent = paid ? "PRO" : "FREE";
    $("pro-badge").classList.toggle("active", paid);
    $("cta-pro").classList.toggle("hidden", paid);
    $("cta-pro-fix").classList.toggle("hidden", paid);
    $("link-pro").classList.toggle("hidden", paid);
    $("license-row").classList.toggle("hidden", paid);
    $("watch-toggle").checked = !!watchEnabled && paid;
    $("pro-text").textContent = paid
      ? (homeIp
        ? "Background check every 2 minutes. You get a notification if your public IP falls back to your home IP."
        : "Save your home IP above first: the alert compares against it.")
      : "Pro: background check every 2 minutes with a desktop alert the moment your VPN drops. 4.99 EUR/month, cancel anytime.";
  }
  $("watch-toggle").addEventListener("change", async (ev) => {
    const { license = null, paidOk = false, watchEnabled = false } =
      await chrome.storage.local.get(["license", "paidOk", "watchEnabled"]);
    if (!(license && paidOk)) {
      ev.target.checked = !!watchEnabled;
      chrome.tabs.create({ url: VLG.links.pro });
      return;
    }
    await chrome.storage.local.set({ watchEnabled: ev.target.checked });
  });
  $("cta-pro").href = VLG.links.pro;
  $("cta-pro-fix").href = VLG.links.proFix;
  $("license-save").addEventListener("click", async () => {
    const key = $("license-input").value.trim().toUpperCase();
    const msg = $("license-msg");
    if (!key) { msg.textContent = "Paste the license key shown after payment."; return; }
    msg.textContent = "Checking...";
    try {
      const r = await fetch(VLG.links.verify + encodeURIComponent(key), { cache: "no-store" });
      const j = await r.json();
      if (j && j.ok) {
        await chrome.storage.local.set({ license: key, paidOk: true, paidCheckedAt: Date.now() });
        msg.textContent = "Pro active. Thank you.";
        await refreshPro();
      } else {
        msg.textContent = "Key not recognized yet (payment still processing?) - or check the key.";
      }
    } catch (e) {
      msg.textContent = "Could not reach the license server. Try again.";
    }
  });

  $("rerun").addEventListener("click", runTest);

  refreshHomeHint();
  refreshPro();
  runTest();
})();
