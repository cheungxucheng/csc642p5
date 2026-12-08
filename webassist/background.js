// WebAssist — background service worker.
// Keeps the one-click "Make this page accessible" fix turned on for a site:
// when a page on that site finishes loading, it runs the scan and applies the fixes.

async function autoFix(tabId, url) {
  let host;
  try {
    const u = new URL(url);
    if (!/^https?:$|^file:$/.test(u.protocol)) return;
    host = u.hostname || "local-file";
  } catch {
    return;
  }
  const key = "site:" + host;
  const settings = (await chrome.storage.local.get(key))[key];
  if (!settings || !settings.quickFix) return;
  try {
    await chrome.scripting.executeScript({ target: { tabId }, files: ["vendor/axe.min.js", "content/scan.js"] });
    await chrome.tabs.sendMessage(tabId, { type: "webassist:scan:autofix" });
  } catch {
    // Page can't be scripted (e.g. Chrome's own pages); nothing to do.
  }
}

chrome.tabs.onUpdated.addListener((tabId, info, tab) => {
  if (info.status === "complete" && tab.url) autoFix(tabId, tab.url);
});
