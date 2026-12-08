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
  brightness: 100,
  mobileLayout: false,
  zoom: 100,
  textSize: "m",
  font: "default",
  textColor: "default",
  lineSpacing: "1",
  bold: false,
  italic: false,
  underline: false,
  highlighter: "off",
  bigButtons: false,
  bigCursor: false,
  highlightInteractive: false,
  quickFix: false
};

const HL_NAMES = { yellow: "Yellow", blue: "Blue", purple: "Purple", green: "Green" };
const FONT_NAMES = { default: "Site default", atkinson: "Atkinson Hyperlegible", inter: "Inter" };
let siteFontName = "";
let readingActive = false;

const LABELS = {
  textSize: { s: "Text size: small", m: "Text size: medium", l: "Text size: large", xl: "Text size: extra large" },
  lineSpacing: { 1: "Line spacing: 1×", 1.5: "Line spacing: 1.5×", 2: "Line spacing: 2×" },
  textColor: { default: "Text color: site default", black: "Text color: black", navy: "Text color: navy", brown: "Text color: brown", purple: "Text color: purple", white: "Text color: white" },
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
  $$(".segmented, .swatches, .hl-colors").forEach((group) => {
    const key = group.dataset.setting;
    $$("button", group).forEach((btn) => {
      btn.setAttribute("aria-checked", String(btn.dataset.value === String(settings[key])));
    });
  });

  $$(".style-btn").forEach((b) => b.setAttribute("aria-pressed", String(!!settings[b.dataset.setting])));

  const hl = settings.highlighter;
  $("#hlStatus").textContent = HL_NAMES[hl]
    ? `${HL_NAMES[hl]} highlighter is on. Select text on the page. Tap the color again to turn it off.`
    : "Choose a color to highlight text.";

  const fontLabel = (f) => (f === "default" && siteFontName ? `Site default (${siteFontName})` : FONT_NAMES[f]);
  $("#fontValue").textContent = fontLabel(settings.font);
  $("#fontDefaultOpt").textContent = fontLabel("default");
  $$("#fontMenu li").forEach((li) => li.setAttribute("aria-selected", String(li.dataset.value === settings.font)));

  $("#readAloud").setAttribute("aria-checked", String(readingActive));

  const qf = $("#oneClick");
  if (!qf.disabled) {
    qf.setAttribute("aria-pressed", String(!!settings.quickFix));
    qf.textContent = settings.quickFix ? "On  ·  Turn off" : "Make this page accessible";
  }

  $$(".toggle[data-setting]").forEach((t) => {
    t.setAttribute("aria-checked", String(!!settings[t.dataset.setting]));
  });

  $$(".stepper").forEach((st) => {
    const steps = JSON.parse(st.dataset.steps);
    const v = settings[st.dataset.setting];
    $(".step-value", st).textContent = v + "%";
    const [minus, plus] = $$(".step-btn", st);
    minus.disabled = v <= steps[0];
    plus.disabled = v >= steps[steps.length - 1];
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
  await chrome.tabs.sendMessage(tab.id, { type: "webassist:scan:undo" }).catch(() => {});
  $("#oneClickNote").hidden = true;
  if (readingActive) {
    await chrome.tabs.sendMessage(tab.id, { type: "webassist:reading:stop" }).catch(() => {});
    readingActive = false;
  }
  $("#summary").hidden = true;
  showFind(null);
  $("#findInput").value = "";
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
      const cat = h.closest(".category").dataset.cat;
      chrome.storage.local.get("openCats").then(({ openCats = [] }) => {
        const set = new Set(openCats);
        open ? set.add(cat) : set.delete(cat);
        chrome.storage.local.set({ openCats: [...set] });
      });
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

  $$(".toggle[data-setting]").forEach((t) => {
    t.addEventListener("click", () => {
      const key = t.dataset.setting;
      const on = !settings[key];
      const name = t.dataset.name || key;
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

  wireReading();
  wireFind();

  $$(".stepper").forEach((st) => {
    const key = st.dataset.setting;
    const steps = JSON.parse(st.dataset.steps);
    $$(".step-btn", st).forEach((b) =>
      b.addEventListener("click", () => {
        let i = steps.indexOf(settings[key]);
        if (i < 0) i = steps.indexOf(100);
        const next = steps[Math.min(steps.length - 1, Math.max(0, i + Number(b.dataset.dir)))];
        save(key, next, `Page zoom: ${next}%`);
      })
    );
  });

  $("#resetAll").addEventListener("click", resetAll);
  $("#resetFooter").addEventListener("click", resetAll);

  $("#oneClick").addEventListener("click", toggleQuickFix);
  wireSettingsMenu();
  wireReport();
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
  $("#siteHost").textContent = url.hostname || "Local file";

  // Make sure the content script is running (e.g. tab opened before install).
  try {
    await chrome.tabs.sendMessage(tab.id, { type: "webassist:ping" });
    canEdit = true;
  } catch {
    try {
      await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ["content/color.js", "content/layout.js", "content/reading.js", "content/navigation.js"] });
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

  if (canEdit) {
    const fs = await chrome.tabs.sendMessage(tab.id, { type: "webassist:find:state" }).catch(() => null);
    if (fs && fs.ok && fs.query) {
      $("#findInput").value = fs.query;
      showFind(fs);
    }
    const st = await chrome.tabs.sendMessage(tab.id, { type: "webassist:reading:state" }).catch(() => null);
    if (st && st.ok) {
      readingActive = st.reading;
      siteFontName = st.font || "";
    }
  }
}

// ---------- Start ----------
(async () => {
  wire();
  const iconsReady = loadIcons();
  const prefs = await chrome.storage.local.get(["lastPanel", "colorOpen", "openCats", "mode"]);
  setMode(prefs.mode || "user", false);
  await showPanel(prefs.lastPanel || "user");
  const openCats = prefs.openCats || (prefs.colorOpen ? ["color"] : []);
  openCats.forEach((cat) => {
    const h = $(`.category[data-cat="${cat}"] .cat-header`);
    if (!h) return;
    h.setAttribute("aria-expanded", "true");
    h.nextElementSibling.hidden = false;
  });
  await connect();
  render();
  await restoreReport();
  await iconsReady;
})();


// =====================================================================
// Settings menu: switch between User mode and Developer mode
// =====================================================================
function setMode(mode, persist = true) {
  document.body.dataset.mode = mode;
  $$(".menu-item").forEach((m) => m.setAttribute("aria-checked", String(m.dataset.mode === mode)));
  $("#thisPage").textContent = mode === "developer" ? "DEVELOPER MODE · THIS PAGE" : "THIS PAGE";
  $("#privacyText").textContent =
    mode === "developer" ? "On-device scan · Your data stays here" : "On-device · Your data stays here";
  if (persist) chrome.storage.local.set({ mode });
}

function wireSettingsMenu() {
  const btn = $("#settingsBtn");
  const menu = $("#settingsMenu");
  const close = () => {
    menu.hidden = true;
    btn.setAttribute("aria-expanded", "false");
  };
  btn.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    btn.setAttribute("aria-expanded", String(!menu.hidden));
    if (!menu.hidden) $('.menu-item[aria-checked="true"]', menu)?.focus();
  });
  $$(".menu-item", menu).forEach((item) =>
    item.addEventListener("click", () => {
      setMode(item.dataset.mode);
      close();
      toast(item.dataset.mode === "developer" ? "Developer mode" : "User mode");
    })
  );
  document.addEventListener("click", (e) => {
    if (!menu.hidden && !menu.contains(e.target)) close();
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && !menu.hidden) {
      close();
      btn.focus();
    }
  });
}

// =====================================================================
// Developer mode: Accessibility Report
// =====================================================================
const STEP_PCT = [12, 45, 78];
let report = null; // { url, screen, before, after, applied, title }

function reportKey() {
  return "scan:" + (tab && tab.id);
}

async function saveReport() {
  if (!tab) return;
  if (report) await chrome.storage.session.set({ [reportKey()]: report });
  else await chrome.storage.session.remove(reportKey());
}

function showScreen(name) {
  $("#devPanel").dataset.screen = name;
  $("#devPanel").scrollTop = 0;
}

function ringSvg(score, color) {
  const r = 38;
  const c = 2 * Math.PI * r;
  const off = c * (1 - score / 100);
  return (
    `<svg width="84" height="84" viewBox="0 0 84 84" aria-hidden="true">` +
    `<circle cx="42" cy="42" r="${r}" fill="none" stroke="#eee8fc" stroke-width="8"/>` +
    `<circle class="ring-arc" cx="42" cy="42" r="${r}" fill="none" stroke="${color}" stroke-width="8" ` +
    `stroke-linecap="round" stroke-dasharray="${c}" stroke-dashoffset="${off}"/></svg>` +
    `<div class="score-num"><b>${score}</b><small>out of 100</small></div>`
  );
}

function pillFor(score) {
  if (score >= 90) return { text: "Easy to use", cls: "pill good" };
  if (score >= 50) return { text: "Could be easier to use", cls: "pill" };
  return { text: "Hard to use for some people", cls: "pill bad" };
}

function escapeHtml(str) {
  return String(str).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[ch]);
}

function renderResults() {
  const b = report.before;
  const n = b.issues.length;
  $("#resultHeadline").textContent =
    n === 0 ? "No problems found" : `We found ${n} thing${n === 1 ? "" : "s"} to improve`;
  $("#ringBefore").innerHTML = ringSvg(b.score, "#7147c6");
  $("#ringBefore").setAttribute("role", "img");
  $("#ringBefore").setAttribute("aria-label", `Accessibility score ${b.score} out of 100`);
  const pill = pillFor(b.score);
  $("#scorePill").className = pill.cls;
  $("#scorePill").textContent = pill.text;

  const fixable = b.issues.filter((i) => i.fixable);
  $("#scoreNote").textContent =
    n === 0
      ? "Nice work. Nothing to fix on this page."
      : fixable.length
      ? `Fixing these raises it to about ${b.projected}.`
      : "These need a developer to fix in the site's code.";

  $("#issues").innerHTML = b.issues
    .map(
      (i, k) => `<li><button class="issue" type="button" data-rule="${escapeHtml(i.id)}">
        <span class="badge">${k + 1}</span>
        <span class="issue-text">
          <span class="issue-title">${escapeHtml(i.title)}</span>
          <span class="issue-desc">${escapeHtml(i.desc)}</span>
          <span class="issue-meta">${i.wcag && i.wcag.length ? "WCAG " + escapeHtml(i.wcag[0]) + " · " : ""}Show on page${i.fixable ? "" : ' · <span class="manual">Needs a developer</span>'}</span>
        </span></button></li>`
    )
    .join("");
  $$("#issues .issue").forEach((el) =>
    el.addEventListener("click", async () => {
      const res = await sendToTab({ type: "webassist:scan:locate", id: el.dataset.rule });
      if (!res || !res.ok) toast("Couldn't find it on the page");
    })
  );

  $("#fixBtn").hidden = fixable.length === 0;
  $("#fixBtn").textContent = fixable.length === n ? "Fix these for me" : `Fix ${fixable.length} of these for me`;
}

function renderFixed() {
  const { before, after, applied } = report;
  $("#ringAfter").innerHTML = ringSvg(after.score, "#2f7d4f");
  $("#ringAfter").setAttribute("role", "img");
  $("#ringAfter").setAttribute("aria-label", `Accessibility score ${after.score} out of 100`);
  const gain = after.score - before.score;
  $("#gainPill").textContent = gain > 0 ? `+${gain} points` : "No change";
  $("#gainPill").className = gain > 0 ? "pill good" : "pill";
  $("#gainNote").textContent = `Up from ${before.score}. Green outlines briefly show what changed.`;
  if (gain <= 0) $("#gainNote").textContent = `Was ${before.score}. Green outlines briefly show what changed.`;
  $("#applied").innerHTML = applied
    .map((t, k) => `<li><span class="badge green">${k + 1}</span><span>${escapeHtml(t)}</span></li>`)
    .join("");
}

async function sendToTab(msg) {
  try {
    return await chrome.tabs.sendMessage(tab.id, msg);
  } catch {
    return null;
  }
}

async function ensureScanner() {
  const ping = await sendToTab({ type: "webassist:scan:ping" });
  if (ping && ping.ok) return true;
  await chrome.scripting.executeScript({
    target: { tabId: tab.id },
    files: ["vendor/axe.min.js", "content/scan.js"]
  });
  return true;
}

function setProgress(step, label) {
  const pct = STEP_PCT[step] ?? 100;
  $("#progLabel").textContent = label;
  $("#progPct").textContent = pct + "%";
  $("#progFill").style.width = pct + "%";
  $$("#checklist li").forEach((li, i) => {
    li.dataset.state = i < step ? "done" : i === step ? "working" : "todo";
  });
}

let scanRun = 0;
async function startScan() {
  if (!canEdit) {
    toast("WebAssist can't scan this page");
    return;
  }
  const run = ++scanRun;
  const title = (tab.title || host || "this page").trim();
  $("#scanTitle").textContent = `Checking ${title.length > 40 ? title.slice(0, 38) + "…" : title}…`;
  setProgress(0, "Checking text…");
  showScreen("scanning");

  try {
    await ensureScanner();
  } catch {
    toast("WebAssist can't scan this page");
    showScreen("intro");
    return;
  }

  const res = await sendToTab({ type: "webassist:scan:run" });
  if (run !== scanRun) return; // cancelled or restarted
  if (!res || !res.ok) {
    toast("The scan didn't finish. Try again.");
    showScreen("intro");
    return;
  }
  setProgress(3, "Done");
  $("#progLabel").textContent = "Done";
  await new Promise((r) => setTimeout(r, 500));
  if (run !== scanRun) return;

  report = { url: tab.url, screen: "results", before: res };
  await saveReport();
  renderResults();
  showScreen("results");
}

async function fixIssues() {
  const ids = report.before.issues.filter((i) => i.fixable).map((i) => i.id);
  const btn = $("#fixBtn");
  btn.disabled = true;
  btn.textContent = "Fixing…";
  const res = await sendToTab({ type: "webassist:scan:fix", ids });
  btn.disabled = false;
  if (!res || !res.ok) {
    toast("Couldn't apply fixes. Try scanning again.");
    renderResults();
    return;
  }
  report = { ...report, screen: "fixed", after: res.after, applied: res.applied };
  await saveReport();
  renderFixed();
  showScreen("fixed");
}

async function undoFixes() {
  await sendToTab({ type: "webassist:scan:undo" });
  report = { ...report, screen: "results", after: null, applied: null };
  await saveReport();
  renderResults();
  showScreen("results");
  toast("Changes undone");
}

async function resetReport() {
  scanRun++;
  await sendToTab({ type: "webassist:scan:undo" });
  report = null;
  await saveReport();
  showScreen("intro");
}

function wireReport() {
  $("#scanBtn").addEventListener("click", startScan);
  $("#rescanBtn").addEventListener("click", startScan);
  $("#cancelScan").addEventListener("click", async () => {
    scanRun++;
    await sendToTab({ type: "webassist:scan:cancel" });
    showScreen(report ? report.screen : "intro");
    toast("Scan cancelled");
  });
  $("#fixBtn").addEventListener("click", fixIssues);
  $("#undoBtn").addEventListener("click", undoFixes);
  $("#showBtn").addEventListener("click", () => sendToTab({ type: "webassist:scan:show" }));

  chrome.runtime.onMessage.addListener((msg, sender) => {
    if (msg && msg.type === "webassist:scan:progress" && sender.tab && tab && sender.tab.id === tab.id) {
      setProgress(msg.step, msg.label);
    }
  });

  // In Developer mode, the footer Reset clears the report and undoes fixes.
  const footerReset = $("#resetFooter");
  footerReset.addEventListener(
    "click",
    (e) => {
      if (document.body.dataset.mode !== "developer") return;
      e.stopImmediatePropagation();
      resetReport();
      toast("Report cleared");
    },
    true
  );
}

// Reopening the popup shows the last report for this tab, as long as the page
// hasn't been reloaded or changed (a reload wipes on-page fixes and results).
async function restoreReport() {
  showScreen("intro");
  if (!tab) return;
  const saved = (await chrome.storage.session.get(reportKey()))[reportKey()];
  if (!saved || saved.url !== tab.url) return;
  const ping = await sendToTab({ type: "webassist:scan:ping" });
  if (!ping || !ping.ok) {
    await chrome.storage.session.remove(reportKey());
    return;
  }
  report = saved;
  if (report.screen === "fixed" && ping.fixed) {
    renderFixed();
    showScreen("fixed");
  } else {
    report.screen = "results";
    renderResults();
    showScreen("results");
  }
}


// =====================================================================
// Text & Reading
// =====================================================================
function wireReading() {
  // Highlighter colors: tap a color to turn it on, tap it again to turn it off.
  $$(".hl-colors button").forEach((b) =>
    b.addEventListener("click", () => {
      const next = settings.highlighter === b.dataset.value ? "off" : b.dataset.value;
      save("highlighter", next, next === "off" ? "Highlighter off" : `${HL_NAMES[next]} highlighter on`);
    })
  );

  // Text color swatches
  $$(".swatches button").forEach((b) =>
    b.addEventListener("click", () => save("textColor", b.dataset.value, LABELS.textColor[b.dataset.value]))
  );

  // Bold / Italic / Underline
  $$(".style-btn").forEach((b) =>
    b.addEventListener("click", () => {
      const key = b.dataset.setting;
      const on = !settings[key];
      save(key, on, `${b.getAttribute("aria-label")} ${on ? "on" : "off"}`);
    })
  );

  // Font menu
  const sel = $("#fontSelect");
  const menu = $("#fontMenu");
  const closeMenu = () => {
    menu.hidden = true;
    sel.setAttribute("aria-expanded", "false");
  };
  sel.addEventListener("click", (e) => {
    e.stopPropagation();
    menu.hidden = !menu.hidden;
    sel.setAttribute("aria-expanded", String(!menu.hidden));
    if (!menu.hidden) ($('li[aria-selected="true"]', menu) || $("li", menu)).focus();
  });
  $$("li", menu).forEach((li) => {
    li.tabIndex = -1;
    const choose = () => {
      save("font", li.dataset.value, `Font: ${FONT_NAMES[li.dataset.value]}`);
      closeMenu();
      sel.focus();
    };
    li.addEventListener("click", choose);
    li.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); choose(); }
      if (e.key === "ArrowDown") { e.preventDefault(); (li.nextElementSibling || li).focus(); }
      if (e.key === "ArrowUp") { e.preventDefault(); (li.previousElementSibling || li).focus(); }
      if (e.key === "Escape") { closeMenu(); sel.focus(); }
    });
  });
  document.addEventListener("click", (e) => {
    if (!menu.hidden && !menu.contains(e.target)) closeMenu();
  });

  // Read aloud (an action on the page, not a saved setting)
  $("#readAloud").addEventListener("click", async () => {
    if (!canEdit) return toast("WebAssist can't change this page");
    const type = readingActive ? "webassist:reading:stop" : "webassist:reading:start";
    const res = await chrome.tabs.sendMessage(tab.id, { type }).catch(() => null);
    if (!res || !res.ok) {
      toast(res && res.error === "no-text" ? "No text to read on this page" : "Couldn't start reading");
      return;
    }
    readingActive = !readingActive;
    render();
    toast(readingActive ? "Reading aloud. Press Esc on the page to stop." : "Stopped reading");
  });

  $("#summarizeBtn").addEventListener("click", summarize);
}

// Summarize with Chrome's built-in on-device AI when available;
// otherwise fall back to picking the page's most important sentences.
async function summarize() {
  if (!canEdit) return toast("WebAssist can't read this page");
  const btn = $("#summarizeBtn");
  const out = $("#summary");
  const label = $("span", btn);
  btn.disabled = true;
  label.textContent = "Summarizing…";
  out.hidden = true;

  // Chrome's Summarizer must be told which language to write in (English, Spanish or
  // Japanese); leaving it out makes Chrome log an error. Create it first, while the
  // click still counts as a user action (needed if Chrome has to download the model).
  const lang = ["en", "es", "ja"].find((l) => (navigator.language || "en").startsWith(l)) || "en";
  const options = {
    type: "key-points",
    format: "plain-text",
    length: "short",
    expectedInputLanguages: [lang],
    expectedContextLanguages: [lang],
    outputLanguage: lang
  };
  // Only use the AI when its model is already on this computer. If Chrome would have
  // to download it first (several GB), don't make the user wait: use the quick summary.
  let summarizer = null;
  let aiState = "none";
  try {
    if ("Summarizer" in self) {
      aiState = await withTimeout(Summarizer.availability(options), 3000);
      if (aiState === "available") summarizer = await withTimeout(Summarizer.create(options), 8000);
    }
  } catch {
    summarizer = null;
  }

  const page = await chrome.tabs.sendMessage(tab.id, { type: "webassist:reading:text" }).catch(() => null);
  if (!page || !page.ok || !page.text.trim()) {
    summarizer?.destroy?.();
    btn.disabled = false;
    label.textContent = "Summarize page";
    return toast("No text to summarize on this page");
  }

  let points = null;
  let note = "";
  if (summarizer) {
    try {
      label.textContent = "Summarizing…";
      const text = await withTimeout(
        summarizer.summarize(page.text.slice(0, 6000), { context: `A web page titled "${page.title}".` }),
        20000
      );
      points = text.split(/\n+/).map((l) => l.replace(/^[-*•\d.)\s]+/, "").trim()).filter(Boolean);
      note = "Summarized on your device with Chrome's built-in AI.";
    } catch {
      points = null;
    } finally {
      summarizer.destroy?.();
    }
  }
  if (!points || !points.length) {
    points = extractiveSummary(page.text, 3);
    note =
      aiState === "downloadable" || aiState === "downloading"
        ? "Quick summary: the page's key sentences. (Chrome's built-in AI isn't downloaded on this computer yet.)"
        : "Quick summary: the page's key sentences.";
  }

  out.innerHTML = `<ul>${points.map((p) => `<li>${escapeHtml(p)}</li>`).join("")}</ul><p class="sum-note">${escapeHtml(note)}</p>`;
  out.hidden = false;
  btn.disabled = false;
  label.textContent = "Summarize page";
}

function extractiveSummary(text, n) {
  // Split block by block first so headings don't run into the next paragraph.
  const sentences = text
    .split(/\n+/)
    .flatMap((line) => line.replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+|$)/g) || [])
    .map((s) => s.replace(/\s*[→›»]+\s*$/, "").trim())
    .filter((s) => s.split(" ").length >= 6);
  if (sentences.length <= n) return sentences.length ? sentences : [text.slice(0, 200).trim() + "…"];
  const stop = new Set("the a an and or but of to in on for with is are was were be been it this that as at by from your you our we they their its".split(" "));
  const freq = {};
  for (const w of text.toLowerCase().match(/[a-z']+/g) || []) if (!stop.has(w) && w.length > 2) freq[w] = (freq[w] || 0) + 1;
  const scored = sentences.map((s, i) => {
    const words = s.toLowerCase().match(/[a-z']+/g) || [];
    const score = words.reduce((t, w) => t + (freq[w] || 0), 0) / Math.max(words.length, 1);
    return { s, i, score: score + (i === 0 ? 1 : 0) };
  });
  return scored
    .sort((a, b) => b.score - a.score)
    .slice(0, n)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.s);
}


// =====================================================================
// Navigation: Find in page
// =====================================================================
function showFind(res) {
  const box = $("#findResult");
  if (!res || !res.query) {
    box.hidden = true;
    return;
  }
  box.hidden = false;
  box.classList.toggle("none", res.count === 0);
  $("#findText").textContent =
    res.count === 0
      ? `No matches for "${res.query}"`
      : res.count === 1
      ? "1 match highlighted on this page"
      : `${res.count} matches highlighted on this page · ${res.index} of ${res.count}`;
  $("#findPrev").disabled = $("#findNext").disabled = res.count < 2;
}

function wireFind() {
  const send = (msg) => chrome.tabs.sendMessage(tab.id, msg).catch(() => null);
  $("#findForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!canEdit) return toast("WebAssist can't search this page");
    const q = $("#findInput").value.trim();
    if (!q) {
      await send({ type: "webassist:find:clear" });
      return showFind(null);
    }
    showFind(await send({ type: "webassist:find:run", query: q }));
  });
  $("#findNext").addEventListener("click", async () => showFind(await send({ type: "webassist:find:step", dir: 1 })));
  $("#findPrev").addEventListener("click", async () => showFind(await send({ type: "webassist:find:step", dir: -1 })));
  $("#findClear").addEventListener("click", async () => {
    await send({ type: "webassist:find:clear" });
    $("#findInput").value = "";
    showFind(null);
    $("#findInput").focus();
  });
}


// =====================================================================
// User mode: one-click "Make this page accessible"
// Runs the same scan + fixes as Developer mode, without showing the details.
// Stays on for this site (the background worker re-applies it on each page load).
// =====================================================================
async function toggleQuickFix() {
  if (!canEdit) return toast("WebAssist can't change this page");
  const btn = $("#oneClick");
  const note = $("#oneClickNote");

  if (settings.quickFix) {
    await sendToTab({ type: "webassist:scan:undo" });
    await save("quickFix", false, "Turned off");
    note.hidden = true;
    if (report) { report = null; await saveReport(); }
    return;
  }

  btn.disabled = true;
  btn.textContent = "Making this page easier…";
  let res = null;
  try {
    await ensureScanner();
    res = await sendToTab({ type: "webassist:scan:autofix" });
  } catch {
    res = null;
  }
  btn.disabled = false;
  if (!res || !res.ok) {
    render();
    return toast("Couldn't fix this page. Try again.");
  }
  await save("quickFix", true);
  note.hidden = false;
  note.textContent =
    res.applied.length || res.already
      ? "This page is easier to use now. It stays on for this site."
      : "This page already looks good. WebAssist will keep checking pages on this site.";
}

// Rejects if a promise takes too long, so the Summarize button can never get stuck.
function withTimeout(promise, ms) {
  return Promise.race([promise, new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);
}
