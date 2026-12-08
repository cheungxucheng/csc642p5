// WebAssist — Navigation content script.
// Big buttons & links, Big mouse cursor, Highlight interactive, and Find in page.
(() => {
  if (window.__webassistNavLoaded) return;
  window.__webassistNavLoaded = true;

  const KEY = "site:" + (location.hostname || "local-file"); // file:// pages have no hostname
  const STYLE_ID = "webassist-nav-style";

  const INTERACTIVE =
    'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"], summary, select, textarea, ' +
    'input:not([type="hidden"]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';
  const CLICKABLE =
    'a[href], button, [role="button"], [role="link"], [role="tab"], [role="menuitem"], summary, select, ' +
    'input:is([type="button"], [type="submit"], [type="reset"], [type="checkbox"], [type="radio"])';

  // A large, high-contrast pointer (black with a white edge) and a large hand for links.
  const svgCursor = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
  const ARROW = svgCursor(
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
      '<path d="M6 3 L6 39 L15 30.5 L21.5 45 L28 42 L21.8 28 L34 28 Z" fill="#000" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>'
  );
  const HAND = svgCursor(
    '<svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 48 48">' +
      '<path d="M17 22V8a3.5 3.5 0 0 1 7 0v11V6.5a3.5 3.5 0 0 1 7 0V20v-9a3.5 3.5 0 0 1 7 0v13c0 10-6 20-15 20-6 0-9-3-13-9l-5-8a3.3 3.3 0 0 1 5.5-3.6L17 29z" ' +
      'fill="#000" stroke="#fff" stroke-width="3" stroke-linejoin="round"/></svg>'
  );

  function buildCss(s) {
    let css =
      "::highlight(webassist-find){background-color:#ffe45c;color:#1f1a2e;}" +
      "::highlight(webassist-find-current){background-color:#ffb020;color:#1f1a2e;}";
    if (s.bigButtons) {
      css +=
        `:is(${CLICKABLE}){min-height:44px !important;min-width:44px !important;box-sizing:border-box !important;` +
        `font-size:max(1em, 17px) !important;}` +
        `:is(button, [role="button"], input:is([type="button"],[type="submit"],[type="reset"]), select, summary){padding:10px 18px !important;}` +
        `a[href]{display:inline-flex !important;align-items:center !important;padding:8px 10px !important;}` +
        `input:is([type="checkbox"],[type="radio"]){min-width:24px !important;min-height:24px !important;transform:scale(1.4);}`;
    }
    if (s.bigCursor) {
      css += `html, body, body *{cursor:${ARROW} 6 3, auto !important;}`;
      css += `:is(${CLICKABLE}), :is(${CLICKABLE}) *{cursor:${HAND} 20 4, pointer !important;}`;
      css += `input:not([type]), input:is([type="text"],[type="search"],[type="email"],[type="password"],[type="url"],[type="tel"],[type="number"]), textarea, [contenteditable="true"]{cursor:text !important;}`;
    }
    if (s.highlightInteractive) {
      css += `:is(${INTERACTIVE}){outline:3px solid #ff8a00 !important;outline-offset:2px !important;border-radius:4px;}`;
    }
    return css;
  }

  function apply(s) {
    s = s || {};
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.documentElement.appendChild(style);
    }
    style.textContent = buildCss(s);
    if (!s || !Object.keys(s).length) clearFind(); // "Reset all changes"
  }

  // ---------------------------------------------------------------- find in page
  const find = { query: "", ranges: [], index: 0 };

  function searchRanges(query) {
    const ranges = [];
    if (!query || !document.body) return ranges;
    const needle = query.toLowerCase();
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT, {
      acceptNode(n) {
        const p = n.parentElement;
        if (!p || p.closest("script, style, noscript, textarea, [aria-hidden='true'], #webassist-reader-host")) return NodeFilter.FILTER_REJECT;
        if (!n.nodeValue.trim()) return NodeFilter.FILTER_REJECT;
        const cs = getComputedStyle(p);
        if (cs.display === "none" || cs.visibility === "hidden") return NodeFilter.FILTER_REJECT;
        return NodeFilter.FILTER_ACCEPT;
      }
    });
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      const hay = n.nodeValue.toLowerCase();
      let i = hay.indexOf(needle);
      while (i !== -1) {
        const r = document.createRange();
        r.setStart(n, i);
        r.setEnd(n, i + needle.length);
        ranges.push(r);
        i = hay.indexOf(needle, i + needle.length);
      }
    }
    return ranges;
  }

  function paintFind() {
    if (!("highlights" in CSS)) return;
    if (!find.ranges.length) {
      CSS.highlights.delete("webassist-find");
      CSS.highlights.delete("webassist-find-current");
      return;
    }
    CSS.highlights.set("webassist-find", new Highlight(...find.ranges));
    const cur = find.ranges[find.index];
    CSS.highlights.set("webassist-find-current", new Highlight(cur));
    const el = cur.startContainer.parentElement;
    if (el) el.scrollIntoView({ behavior: "smooth", block: "center" });
  }

  function runFind(query) {
    find.query = (query || "").trim();
    find.ranges = searchRanges(find.query);
    find.index = 0;
    paintFind();
    return { ok: true, count: find.ranges.length, index: find.ranges.length ? 1 : 0, query: find.query };
  }

  function stepFind(dir) {
    if (!find.ranges.length) return { ok: true, count: 0, index: 0, query: find.query };
    find.index = (find.index + dir + find.ranges.length) % find.ranges.length;
    paintFind();
    return { ok: true, count: find.ranges.length, index: find.index + 1, query: find.query };
  }

  function clearFind() {
    find.query = "";
    find.ranges = [];
    find.index = 0;
    paintFind();
  }

  chrome.storage.local.get(KEY).then((data) => apply(data[KEY] || {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue);
  });

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("webassist:find")) return;
    if (msg.type === "webassist:find:run") reply(runFind(msg.query));
    else if (msg.type === "webassist:find:step") reply(stepFind(msg.dir));
    else if (msg.type === "webassist:find:clear") { clearFind(); reply({ ok: true }); }
    else if (msg.type === "webassist:find:state") reply({ ok: true, count: find.ranges.length, index: find.ranges.length ? find.index + 1 : 0, query: find.query });
  });
})();
