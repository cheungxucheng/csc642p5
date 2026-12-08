// WebAssist popup — User Mode → Customize → Color flow.
// Settings are saved per website in chrome.storage.local under "site:<hostname>".
// The content script (content/color.js) watches storage and updates the page live.

const DEFAULTS = {
  theme: "light",
  grayscale: false,
  temperature: "off",
  colorBlind: "off",
  night: false,
  contrast: "default",
  brightness: 100
};

const LABELS = {
  theme: { light: "Light mode", dark: "Dark mode" },
  temperature: { off: "Color temperature off", warm: "Warm tint on", cool: "Cool tint on" },
  colorBlind: {
    off: "Color blind mode off",
    protanopia: "Red color blind mode on",
    deuteranopia: "Green color blind mode on",
    tritanopia: "Blue color blind mode on"
  }
};

// Slider geometry from the Figma frame: tick centers along the 296px rail.
const STOP_CENTERS = [23.68, 148, 272.32];

let tab = null;
let host = null;
let settings = { ...DEFAULTS };
let canEdit = false;

const $ = (sel, el = document) => el.querySelector(sel);
const $$ = (sel, el = document) => [...el.querySelectorAll(sel)];

// ---------- Icons ----------
async function loadIcons() {
  const cache = {};
  await Promise.all(
    $$("i[data-icon]").map(async (el) => {
      const name = el.dataset.icon;
      if (!cache[name]) {
        cache[name] = fetch(`../icons/${name}.svg`).then((r) => r.text());
      }
      el.innerHTML = (await cache[name]).replace(/<!--[\s\S]*?-->/, "");
      el.setAttribute("aria-hidden", "true");
    })
  );
}

// ---------- Panels ----------
async function showPanel(name) {
  document.body.dataset.panel = name;
  $("#tabQuick").setAttribute("aria-selected", String(name === "user"));
  $("#tabCustomize").setAttribute("aria-selected", String(name === "customize"));
  await chrome.storage.local.set({ lastPanel: name });
}

// ---------- Rendering ----------
function render() {
  $$(".segmented").forEach((group) => {
    const key = group.dataset.setting;
    $$("button", group).forEach((btn) => {
      btn.setAttribute("aria-checked", String(btn.dataset.value === String(settings[key])));
    });
  });

  $$(".toggle").forEach((t) => {
    t.setAttribute("aria-checked", String(!!settings[t.dataset.setting]));
  });

  $$(".slider").forEach((s) => {
    const steps = JSON.parse(s.dataset.steps);
    const labels = JSON.parse(s.dataset.labels);
    const i = Math.max(0, steps.indexOf(settings[s.dataset.setting]));
    const center = STOP_CENTERS[i];
    $(".fill", s).style.width = center + "px";
    $(".handle", s).style.left = center - 9 + "px";
    $$(".tick", s).forEach((tick, n) => tick.classList.toggle("on", n < i));
    $(".value", s).textContent = labels[i];
    s.setAttribute("aria-valuemin", "0");
    s.setAttribute("aria-valuemax", String(steps.length - 1));
    s.setAttribute("aria-valuenow", String(i));
    s.setAttribute("aria-valuetext", labels[i]);
  });
}

// ---------- Saving ----------
async function save(key, value, message) {
  if (!canEdit) {
    toast("WebAssist can't change this page");
    return;
  }
  settings = { ...settings, [key]: value };
  render();
  await chrome.storage.local.set({ ["site:" + host]: settings });
  if (message) toast(message);
}

async function resetAll() {
  if (!canEdit) return;
  settings = { ...DEFAULTS };
  render();
  await chrome.storage.local.remove("site:" + host);
  toast("All changes reset");
}

let toastTimer;
function toast(text) {
  const el = $("#toast");
  el.textContent = text;
  el.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => el.classList.remove("show"), 1600);
}

function notice(text) {
  const el = $("#notice");
  el.textContent = text;
  el.hidden = !text;
}

// ---------- Wiring ----------
function wire() {
  $$(".mode-option").forEach((b) => b.addEventListener("click", () => showPanel(b.dataset.go)));

  $$(".cat-header").forEach((h) => {
    h.addEventListener("click", () => {
      const open = h.getAttribute("aria-expanded") !== "true";
      h.setAttribute("aria-expanded", String(open));
      h.nextElementSibling.hidden = !open;
      if (h.closest(".category").dataset.cat === "color") {
        chrome.storage.local.set({ colorOpen: open });
      }
    });
  });

  $$(".segmented").forEach((group) => {
    const key = group.dataset.setting;
    $$("button", group).forEach((btn) => {
      btn.addEventListener("click", () => {
        const v = btn.dataset.value;
        save(key, v, LABELS[key] && LABELS[key][v]);
      });
    });
    // Arrow keys move between options, like a native radio group.
    group.addEventListener("keydown", (e) => {
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      const btns = $$("button", group);
      const i = btns.findIndex((b) => b.dataset.value === String(settings[key]));
      const next = btns[(i + (e.key === "ArrowRight" ? 1 : btns.length - 1)) % btns.length];
      next.focus();
      next.click();
    });
  });

  $$(".toggle").forEach((t) => {
    t.addEventListener("click", () => {
      const key = t.dataset.setting;
      const on = !settings[key];
      const name = key === "grayscale" ? "Grayscale" : "Night mode";
      save(key, on, `${name} ${on ? "on" : "off"}`);
    });
  });

  $$(".slider").forEach((s) => {
    const key = s.dataset.setting;
    const steps = JSON.parse(s.dataset.steps);
    const labels = JSON.parse(s.dataset.labels);
    const name = key === "contrast" ? "Contrast" : "Brightness";
    const setIndex = (i) => {
      i = Math.min(steps.length - 1, Math.max(0, i));
      save(key, steps[i], `${name}: ${labels[i]}`);
    };
    // Click anywhere on the rail: snap to the nearest of the three stops.
    s.addEventListener("click", (e) => {
      const x = e.clientX - s.getBoundingClientRect().left;
      let best = 0;
      STOP_CENTERS.forEach((c, i) => {
        if (Math.abs(x - c) < Math.abs(x - STOP_CENTERS[best])) best = i;
      });
      setIndex(best);
    });
    s.addEventListener("keydown", (e) => {
      const i = steps.indexOf(settings[key]);
      if (e.key === "ArrowRight" || e.key === "ArrowUp") { e.preventDefault(); setIndex(i + 1); }
      if (e.key === "ArrowLeft" || e.key === "ArrowDown") { e.preventDefault(); setIndex(i - 1); }
    });
  });

  $("#resetAll").addEventListener("click", resetAll);
  $("#resetFooter").addEventListener("click", resetAll);

  $("#oneClick").addEventListener("click", () => {
    $("#oneClickNote").hidden = false;
  });
  $("#settingsBtn").addEventListener("click", () => toast("Settings are coming soon"));
}

// ---------- Connect to the current tab ----------
async function connect() {
  [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  let url;
  try {
    url = new URL(tab.url);
  } catch {
    url = null;
  }

  if (!url || !/^https?:$|^file:$/.test(url.protocol)) {
    $("#siteHost").textContent = url ? url.protocol.replace(":", "") + " page" : "this page";
    notice("WebAssist can't change this page. Chrome blocks extensions on its own pages. Open any website to try it.");
    canEdit = false;
    return;
  }

  host = url.hostname || "local-file";
  $("#siteHost").textContent = host;

  // Make sure the content script is running (e.g. tab opened before install).
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "webassist:ping" });
    canEdit = true;
  } catch {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/color.js"] });
      canEdit = true;
    } catch {
      canEdit = false;
      notice(
        url.protocol === "file:"
          ? "To use WebAssist on local files, turn on “Allow access to file URLs” for WebAssist in chrome://extensions."
          : "WebAssist can't reach this page. Try reloading it."
      );
    }
  }

  const data = await chrome.storage.local.get("site:" + host);
  settings = { ...DEFAULTS, ...(data["site:" + host] || {}) };
}

// ---------- Start ----------
(async () => {
  wire();
  const iconsReady = loadIcons();
  const prefs = await chrome.storage.local.get(["lastPanel", "colorOpen"]);
  await showPanel(prefs.lastPanel || "user");
  if (prefs.colorOpen) {
    const h = $('.category[data-cat="color"] .cat-header');
    h.setAttribute("aria-expanded", "true");
    h.nextElementSibling.hidden = false;
  }
  await connect();
  render();
  await iconsReady;
})();
