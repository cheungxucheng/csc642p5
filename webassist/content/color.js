// WebAssist — Color settings content script.
// Reads this site's saved Color settings and applies them to the page.
// Runs at document_start so saved settings apply before the page paints.
(() => {
  if (window.__webassistColorLoaded) return;
  window.__webassistColorLoaded = true;

  const KEY = "site:" + (location.hostname || "local-file"); // file:// pages have no hostname
  const STYLE_ID = "webassist-color-style";
  const SVG_ID = "webassist-color-filters";
  const TINT_ID = "webassist-tint";
  const NIGHT_ID = "webassist-night";

  const DEFAULTS = {
    theme: "light",          // "light" | "dark"
    grayscale: false,
    temperature: "off",      // "off" | "warm" | "cool"
    colorBlind: "off",       // "off" | "protanopia" | "deuteranopia" | "tritanopia"
    night: false,
    contrast: "default",     // "low" | "default" | "high"
    brightness: 100          // 70 | 100 | 130
  };

  // Color-blind assist filters. Each one moves information from the colors a person
  // has trouble seeing into colors they can see: for red/green types, reds gain blue
  // (turning pink/magenta) so they no longer look like greens; for the blue type,
  // blues gain red (turning violet) so they no longer look like yellows/greens.
  // Rows are R', G', B', A' as in an SVG feColorMatrix.
  const MATRICES = {
    // Every row adds up to 1, so white, black and grays stay exactly the same.
    protanopia:   "1 0 0 0 0  0.3 0.7 0 0 0  0.6 -0.6 1 0 0  0 0 0 1 0",
    deuteranopia: "1 0 0 0 0  0 1 0 0 0  0.7 -0.7 1 0 0  0 0 0 1 0",
    tritanopia:   "1 -0.4 0.4 0 0  -0.3 1 0.3 0 0  0 0 1 0 0  0 0 0 1 0"
  };

  const CONTRAST = { low: 0.8, default: 1, high: 1.35 };
  const TINTS = {
    warm: "rgba(255, 176, 92, 0.18)",
    cool: "rgba(110, 168, 255, 0.18)"
  };
  const NIGHT_TINT = "rgba(255, 140, 40, 0.28)";

  let current = { ...DEFAULTS };

  function root() {
    return document.documentElement;
  }

  function ensureSvgFilters() {
    if (document.getElementById(SVG_ID)) return;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.id = SVG_ID;
    svg.setAttribute("aria-hidden", "true");
    svg.style.cssText = "position:absolute;width:0;height:0;overflow:hidden";
    for (const [name, values] of Object.entries(MATRICES)) {
      const filter = document.createElementNS(ns, "filter");
      filter.id = "webassist-" + name;
      filter.setAttribute("color-interpolation-filters", "sRGB");
      const m = document.createElementNS(ns, "feColorMatrix");
      m.setAttribute("type", "matrix");
      m.setAttribute("values", values);
      filter.appendChild(m);
      svg.appendChild(filter);
    }
    (document.body || root()).appendChild(svg);
  }

  function overlay(id, color) {
    let el = document.getElementById(id);
    if (!color) {
      if (el) el.remove();
      return;
    }
    if (!el) {
      el = document.createElement("div");
      el.id = id;
      el.setAttribute("aria-hidden", "true");
      (document.body || root()).appendChild(el);
    }
    el.style.cssText =
      "position:fixed!important;inset:0!important;pointer-events:none!important;" +
      "z-index:2147483646!important;mix-blend-mode:multiply!important;" +
      "background:" + color + "!important;";
  }

  function apply(s) {
    current = { ...DEFAULTS, ...s };
    const filters = [];
    if (current.theme === "dark") filters.push("invert(1) hue-rotate(180deg)");
    if (current.colorBlind !== "off" && MATRICES[current.colorBlind]) {
      ensureSvgFilters();
      filters.push(`url(#webassist-${current.colorBlind})`);
    }
    if (current.grayscale) filters.push("grayscale(1)");
    if (CONTRAST[current.contrast] !== 1) filters.push(`contrast(${CONTRAST[current.contrast]})`);
    if (current.brightness !== 100) filters.push(`brightness(${current.brightness / 100})`);

    let css = "";
    if (filters.length) {
      css += `html{filter:${filters.join(" ")}!important;}`;
    }
    if (current.theme === "dark") {
      // Give the page a solid base so inverting turns it dark, then flip
      // photos and videos back so they keep their real colors.
      css +=
        "html{background-color:#fff!important;}" +
        "img,video,picture,canvas,iframe,embed,object,svg image," +
        "[style*='background-image']{filter:invert(1) hue-rotate(180deg)!important;}";
    }

    let style = document.getElementById(STYLE_ID);
    if (!css) {
      if (style) style.remove();
    } else {
      if (!style) {
        style = document.createElement("style");
        style.id = STYLE_ID;
        root().appendChild(style);
      }
      style.textContent = css;
    }

    const placeOverlays = () => {
      overlay(TINT_ID, TINTS[current.temperature] || null);
      overlay(NIGHT_ID, current.night ? NIGHT_TINT : null);
    };
    if (document.body) placeOverlays();
    else document.addEventListener("DOMContentLoaded", placeOverlays, { once: true });
  }

  chrome.storage.local.get(KEY).then((data) => apply(data[KEY] || {}));

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue || {});
  });

  // Lets the popup check that WebAssist can work on this page.
  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (msg && msg.type === "webassist:ping") {
      reply({ ok: true, host: location.hostname, settings: current });
    }
  });
})();
