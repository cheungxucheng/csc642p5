// WebAssist — Layout settings content script (Mobile layout, Page zoom).
// Reads this site's saved settings ("site:<hostname>") and applies them to the page.
(() => {
  if (window.__webassistLayoutLoaded) return;
  window.__webassistLayoutLoaded = true;

  const KEY = "site:" + location.hostname;
  const STYLE_ID = "webassist-layout-style";
  const MOBILE_CLASS = "webassist-mobile";

  // Stacks the page into one narrow, easy-to-scroll column.
  const MOBILE_CSS = `
    html.${MOBILE_CLASS} body {
      max-width: 480px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      overflow-x: hidden !important;
    }
    html.${MOBILE_CLASS} body * {
      float: none !important;
      max-width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    html.${MOBILE_CLASS} body :is(div, section, main, article, aside, header, footer, nav, form, ul, ol, figure) {
      flex-direction: column !important;
      flex-wrap: wrap !important;
      grid-template-columns: minmax(0, 1fr) !important;
      grid-template-areas: none !important;
      column-count: 1 !important;
    }
    html.${MOBILE_CLASS} body :is(div, section, main, article, aside, header, footer, nav, form, figure) {
      width: auto !important;
    }
    html.${MOBILE_CLASS} body :is(img, video, canvas, iframe, svg, picture) {
      height: auto !important;
    }
    html.${MOBILE_CLASS} body table {
      display: block !important;
      overflow-x: auto !important;
    }
    html.${MOBILE_CLASS} body :is(h1, h2, h3, p, li, a, span) {
      overflow-wrap: anywhere !important;
    }
  `;

  function apply(s) {
    const zoom = Number(s.zoom) || 100;
    const mobile = !!s.mobileLayout;

    root().classList.toggle(MOBILE_CLASS, mobile);

    let css = "";
    if (zoom !== 100) css += `html{zoom:${zoom / 100}!important;}`;
    if (mobile) css += MOBILE_CSS;

    let style = document.getElementById(STYLE_ID);
    if (!css) {
      if (style) style.remove();
      return;
    }
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      root().appendChild(style);
    }
    style.textContent = css;
  }

  function root() {
    return document.documentElement;
  }

  chrome.storage.local.get(KEY).then((data) => apply(data[KEY] || {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue || {});
  });
})();
