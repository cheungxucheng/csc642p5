// WebAssist — Layout settings content script (Mobile layout, Page zoom).
// Reads this site's saved settings ("site:<hostname>") and applies them to the page.
(() => {
  if (window.__webassistLayoutLoaded) return;
  window.__webassistLayoutLoaded = true;

  const KEY = "site:" + (location.hostname || "local-file"); // file:// pages have no hostname
  const STYLE_ID = "webassist-layout-style";
  

  // Stacks the page into one narrow, easy-to-scroll column.
  const MOBILE_CSS = `
    html body {
      max-width: 480px !important;
      margin-left: auto !important;
      margin-right: auto !important;
      overflow-x: hidden !important;
    }
    html body * {
      float: none !important;
      max-width: 100% !important;
      min-width: 0 !important;
      box-sizing: border-box !important;
    }
    html body :is(div, section, main, article, aside, header, footer, nav, form, ul, ol, figure) {
      flex-direction: column !important;
      flex-wrap: wrap !important;
      grid-template-columns: minmax(0, 1fr) !important;
      grid-template-areas: none !important;
      column-count: 1 !important;
    }
    html body :is(div, section, main, article, aside, header, footer, nav, form, figure) {
      width: auto !important;
    }
    html body :is(img, video, canvas, iframe, svg, picture) {
      height: auto !important;
    }
    html body table {
      display: block !important;
      overflow-x: auto !important;
    }
    html body :is(h1, h2, h3, p, li, a, span) {
      overflow-wrap: anywhere !important;
    }
  `;

  function apply(s) {
    last = s;
    const zoom = Number(s.zoom) || 100;
    const mobile = !!s.mobileLayout;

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

  let last = {};
  new MutationObserver(() => {
    if ((last.mobileLayout || (Number(last.zoom) || 100) !== 100) && !document.getElementById(STYLE_ID)) apply(last);
  }).observe(document.documentElement, { childList: true });

  chrome.storage.local.get(KEY).then((data) => apply(data[KEY] || {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue || {});
  });
})();
