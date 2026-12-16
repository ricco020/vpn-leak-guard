// Service worker: free "VPN drop" watch.
importScripts("config.js");

const ALARM = "vlg-watch";

async function getPublicIp() {
  try {
    const r = await fetch(VLG.IP_API, { cache: "no-store" });
    const j = await r.json();
    if (j && j.ip) return j.ip;
  } catch (e) {}
  try {
    const r = await fetch(VLG.IP_API_FALLBACK, { cache: "no-store" });
    const j = await r.json();
    return j.ip || null;
  } catch (e) {
    return null;
  }
}

async function isPaid() {
  // 1.0.15: Pro = license key verified against pay.hostpilote.com (result cached 6 h;
  // offline keeps the last known state). The key is stored locally only, never sent
  // anywhere else.
  const { license = null, paidOk = false, paidCheckedAt = 0 } = await chrome.storage.local.get([
    "license", "paidOk", "paidCheckedAt"
  ]);
  if (!license) return false;
  if (paidOk && Date.now() - paidCheckedAt < 6 * 3600 * 1000) return true;
  try {
    const r = await fetch(VLG.links.verify + encodeURIComponent(license), { cache: "no-store" });
    const j = await r.json();
    // Server could not verify (Stripe unreadable): keep the last known state, never revoke on that.
    if (j && j.unavailable) return paidOk;
    const ok = !!(j && j.ok);
    await chrome.storage.local.set({ paidOk: ok, paidCheckedAt: Date.now() });
    return ok;
  } catch (e) {
    return paidOk;
  }
}

async function applyWatchState() {
  const { watchEnabled = false, watchMinutes = VLG.WATCH_MINUTES_DEFAULT, homeIp = null } =
    await chrome.storage.local.get(["watchEnabled", "watchMinutes", "homeIp"]);
  const paid = await isPaid();
  await chrome.alarms.clear(ALARM);
  if (watchEnabled && paid && homeIp) {
    chrome.alarms.create(ALARM, { periodInMinutes: Math.max(1, Number(watchMinutes) || 2) });
  }
}

chrome.runtime.onInstalled.addListener((details) => {
  applyWatchState();
  if (details && details.reason === "install") {
    // 1.0.18: local onboarding tab (no data sent). It carries the full-test link
    // (utm_content=welcome), the Pro pay page and the affiliate links.
    chrome.tabs.create({ url: chrome.runtime.getURL("onboarding.html") });
  }
});
// Fixed URL, set at every service worker start (cheap, idempotent).
chrome.runtime.setUninstallURL(VLG.links.uninstall);
chrome.runtime.onStartup.addListener(() => {
  applyWatchState();
});
chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local") return;
  // A renewed or newly activated licence must restart an already enabled watch.
  // Ignore revocations here: the alarm handler clears the watch itself.
  if (changes.watchEnabled || changes.watchMinutes || changes.homeIp ||
      (changes.paidOk && changes.paidOk.newValue === true)) applyWatchState();
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM) return;
  // Recheck the cached subscription as it expires, even if the worker stays alive.
  if (!(await isPaid())) {
    await chrome.alarms.clear(ALARM);
    return;
  }
  const { homeIp, lastWatchIp = null, lastAlertAt = 0 } = await chrome.storage.local.get([
    "homeIp",
    "lastWatchIp",
    "lastAlertAt"
  ]);
  const ip = await getPublicIp();
  if (!ip) return;
  const exposed = homeIp && ip === homeIp;
  const wasExposed = homeIp && lastWatchIp === homeIp;
  await chrome.storage.local.set({ lastWatchIp: ip, lastWatchAt: Date.now() });
  // Alert on the transition to the home IP, and at most once every 10 minutes while it lasts.
  if (exposed && (!wasExposed || Date.now() - lastAlertAt > 10 * 60 * 1000)) {
    await chrome.storage.local.set({ lastAlertAt: Date.now() });
    chrome.notifications.create("vlg-drop-" + Date.now(), {
      type: "basic",
      iconUrl: "icons/icon-128.png",
      title: "VPN Leak Guard: your real IP is visible",
      message: `Your public IP (${ip}) is the home IP you saved. Your VPN looks disconnected.`,
      priority: 2
    });
    chrome.action.setBadgeText({ text: "!" });
    chrome.action.setBadgeBackgroundColor({ color: "#FF6A3D" });
  } else if (!exposed) {
    chrome.action.setBadgeText({ text: "" });
  }
});
