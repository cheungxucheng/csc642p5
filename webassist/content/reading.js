// WebAssist — Text & Reading content script.
// Text size, font, text color, line spacing, bold/italic/underline, the highlighter,
// read aloud (with word-by-word highlighting) and page text for Summarize.
(() => {
  if (window.__webassistReadingLoaded) return;
  window.__webassistReadingLoaded = true;

  const KEY = "site:" + (location.hostname || "local-file"); // file:// pages have no hostname
  const STYLE_ID = "webassist-reading-style";
  const HOST_ID = "webassist-reader-host";
  const MARK_CLASS = "webassist-hl";

  const SIZE_FACTOR = { s: 0.9, m: 1, l: 1.2, xl: 1.4 };
  const COLORS = {
    black: "#000000",
    navy: "#1b2a5a",
    brown: "#5c3a21",
    purple: "#5b2a86",
    white: "#ffffff"
  };
  const HIGHLIGHTS = { yellow: "#ffdb47", blue: "#91ccff", purple: "#c9adfa", green: "#94d6a8" };
  const FONT_URL = (file) => chrome.runtime.getURL("fonts/" + file);

  // Elements that hold icons: never change their font.
  const NOT_ICON =
    ':not(svg):not(svg *):not(i):not([class*="icon" i]):not([class*="fa-"]):not([class*="material-"]):not([class*="glyph" i])';

  let settings = {};

  // ---------------------------------------------------------------- text styles
  function buildCss(s) {
    let css = "";
    if (s.font === "atkinson" || s.font === "inter") {
      css +=
        `@font-face{font-family:"WebAssist Atkinson";font-weight:400;src:url("${FONT_URL("atkinson-hyperlegible-latin-400-normal.woff2")}") format("woff2");}` +
        `@font-face{font-family:"WebAssist Atkinson";font-weight:700;src:url("${FONT_URL("atkinson-hyperlegible-latin-700-normal.woff2")}") format("woff2");}` +
        `@font-face{font-family:"WebAssist Inter";font-weight:400;src:url("${FONT_URL("inter-latin-400-normal.woff2")}") format("woff2");}` +
        `@font-face{font-family:"WebAssist Inter";font-weight:700;src:url("${FONT_URL("inter-latin-700-normal.woff2")}") format("woff2");}`;
      const fam = s.font === "atkinson" ? '"WebAssist Atkinson", "Atkinson Hyperlegible"' : '"WebAssist Inter", Inter';
      css += `body, body *${NOT_ICON}{font-family:${fam}, system-ui, sans-serif !important;}`;
    }
    if (COLORS[s.textColor]) {
      css += `body, body *:not(svg *):not(.${MARK_CLASS}){color:${COLORS[s.textColor]} !important;}`;
    }
    if (s.lineSpacing === "1.5" || s.lineSpacing === "2") {
      css += `body, body *:not(svg *){line-height:${s.lineSpacing} !important;}`;
    }
    if (s.bold) css += `body, body *${NOT_ICON}{font-weight:700 !important;}`;
    if (s.italic) css += `body, body *${NOT_ICON}{font-style:italic !important;}`;
    if (s.underline) css += `body{text-decoration:underline !important;}body a{text-decoration:underline !important;}`;
    if (s.highlighter && HIGHLIGHTS[s.highlighter]) css += `body{cursor:text;}`;
    css +=
      `.${MARK_CLASS}{color:inherit !important;border-radius:2px;padding:0 1px;}` +
      `::highlight(webassist-word){background-color:#ffdb47;color:#1f1a2e;}` +
      `::highlight(webassist-block){background-color:rgba(201,173,250,.35);}`;
    return css;
  }

  function applyStyles(s) {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = STYLE_ID;
      document.documentElement.appendChild(style);
    }
    style.textContent = buildCss(s);
  }

  // Text size: scale each element that holds text from its own original size,
  // so nested elements don't compound.
  const originalSize = new Map();
  let currentFactor = 1;

  function applyTextSize(factor) {
    if (!document.body) return;
    if (factor === currentFactor) return;
    // restore first
    for (const [el, orig] of originalSize) {
      if (orig.value) el.style.setProperty("font-size", orig.value, orig.priority);
      else el.style.removeProperty("font-size");
    }
    originalSize.clear();
    currentFactor = factor;
    if (factor === 1) return;

    const targets = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_ELEMENT);
    for (let el = walker.currentNode; el; el = walker.nextNode()) {
      if (el.id === HOST_ID || el.closest("svg, script, style, noscript")) continue;
      const hasText = [...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim());
      if (hasText || /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(el.tagName)) {
        targets.push([el, parseFloat(getComputedStyle(el).fontSize)]);
      }
    }
    for (const [el, px] of targets) {
      originalSize.set(el, {
        value: el.style.getPropertyValue("font-size"),
        priority: el.style.getPropertyPriority("font-size")
      });
      el.style.setProperty("font-size", Math.round(px * factor * 10) / 10 + "px", "important");
    }
  }

  // ---------------------------------------------------------------- highlighter
  function wrapSelection(color) {
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return;
    const range = sel.getRangeAt(0);
    if (document.getElementById(HOST_ID)?.contains(range.commonAncestorContainer)) return;

    const nodes = [];
    const root = range.commonAncestorContainer.nodeType === 3 ? range.commonAncestorContainer.parentNode : range.commonAncestorContainer;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (range.intersectsNode(n) && n.nodeValue.trim()) nodes.push(n);
    }
    if (range.commonAncestorContainer.nodeType === 3 && !nodes.length) nodes.push(range.commonAncestorContainer);

    for (const node of nodes) {
      let start = node === range.startContainer ? range.startOffset : 0;
      let end = node === range.endContainer ? range.endOffset : node.nodeValue.length;
      if (end <= start) continue;
      let target = node;
      if (start > 0) target = target.splitText(start);
      if (end - start < target.nodeValue.length) target.splitText(end - start);
      const mark = document.createElement("mark");
      mark.className = MARK_CLASS;
      mark.style.setProperty("background-color", color, "important");
      target.parentNode.insertBefore(mark, target);
      mark.appendChild(target);
    }
    sel.removeAllRanges();
  }

  function clearHighlights() {
    document.querySelectorAll("mark." + MARK_CLASS).forEach((m) => {
      m.replaceWith(...m.childNodes);
    });
    document.body && document.body.normalize();
  }

  document.addEventListener("mouseup", () => {
    const color = HIGHLIGHTS[settings.highlighter];
    if (color) setTimeout(() => wrapSelection(color), 0);
  });

  // ---------------------------------------------------------------- readable text
  const BLOCK_SEL = "h1,h2,h3,h4,h5,h6,p,li,blockquote,figcaption,dt,dd,td,th";
  const SKIP_SEL = "nav,footer,aside,script,style,noscript,[aria-hidden='true'],#" + HOST_ID;

  function readableBlocks() {
    const all = [...document.querySelectorAll(BLOCK_SEL)].filter((el) => {
      if (el.closest(SKIP_SEL)) return false;
      if (!el.textContent.trim() || el.textContent.trim().length < 2) return false;
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== "hidden";
    });
    // Drop blocks that sit inside another block (e.g. a <p> inside an <li>).
    return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
  }

  function pageText(limit = 12000) {
    let out = "";
    for (const b of readableBlocks()) {
      out += b.textContent.replace(/\s+/g, " ").trim() + "\n";
      if (out.length > limit) break;
    }
    return out.slice(0, limit);
  }

  // ---------------------------------------------------------------- read aloud
  const RATES = [1, 1.25, 1.5, 0.75];
  const reader = { active: false, paused: false, blocks: [], index: 0, rate: 1, map: null, host: null, ui: null };

  function textMap(block) {
    const parts = [];
    let text = "";
    const walker = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let n = walker.nextNode(); n; n = walker.nextNode()) {
      if (n.parentElement && n.parentElement.closest("script,style,noscript")) continue;
      parts.push({ node: n, start: text.length, end: text.length + n.nodeValue.length });
      text += n.nodeValue;
    }
    return { text, parts };
  }

  function rangeFor(map, start, end) {
    const a = map.parts.find((p) => start >= p.start && start < p.end);
    const b = map.parts.find((p) => end > p.start && end <= p.end) || a;
    if (!a || !b) return null;
    const r = document.createRange();
    r.setStart(a.node, start - a.start);
    r.setEnd(b.node, Math.min(end - b.start, b.node.nodeValue.length));
    return r;
  }

  function setHighlight(name, range) {
    if (!("highlights" in CSS)) return;
    if (range) CSS.highlights.set(name, new Highlight(range));
    else CSS.highlights.delete(name);
  }

  function pickVoice() {
    const voices = speechSynthesis.getVoices();
    const lang = (document.documentElement.lang || navigator.language || "en").slice(0, 2);
    // Local voices report word boundaries, so the word highlight can follow along.
    return (
      voices.find((v) => v.localService && v.lang.startsWith(lang) && v.default) ||
      voices.find((v) => v.localService && v.lang.startsWith(lang)) ||
      voices.find((v) => v.lang.startsWith(lang)) ||
      null
    );
  }

  function buildPlayer() {
    if (reader.host) return;
    const host = document.createElement("div");
    host.id = HOST_ID;
    const shadow = host.attachShadow({ mode: "open" });
    shadow.innerHTML = `
      <style>
        :host { all: initial; }
        @font-face { font-family: "WA Inter"; font-weight: 500; src: url("${FONT_URL("inter-latin-500-normal.woff2")}") format("woff2"); }
        @font-face { font-family: "WA Inter"; font-weight: 600; src: url("${FONT_URL("inter-latin-600-normal.woff2")}") format("woff2"); }
        .player {
          position: fixed; left: 50%; bottom: 24px; transform: translateX(-50%);
          z-index: 2147483647; box-sizing: border-box;
          width: min(984px, calc(100vw - 32px));
          display: flex; align-items: center; gap: 16px;
          padding: 12px 24px 12px 12px; border-radius: 100px;
          background: #29213e; box-shadow: 0 8px 24px rgba(26, 13, 51, .3);
          font-family: "WA Inter", Inter, system-ui, sans-serif; -webkit-font-smoothing: antialiased;
        }
        button { font: inherit; border: 0; cursor: pointer; }
        .play {
          width: 44px; height: 44px; border-radius: 100px; flex-shrink: 0;
          background: #7147c6; color: #fff; display: flex; align-items: center; justify-content: center;
        }
        .play svg { width: 18px; height: 18px; }
        .play:focus-visible, .speed:focus-visible { outline: 2px solid #cfc6f5; outline-offset: 2px; }
        .now { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 4px; }
        .label { font-weight: 600; font-size: 12px; color: #cfc6f5; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .caption { font-weight: 500; font-size: 14px; color: #fff; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
        .speed { background: none; color: #fff; font-weight: 600; font-size: 14px; padding: 4px 2px; flex-shrink: 0; }
      </style>
      <div class="player" role="region" aria-label="WebAssist read aloud">
        <button class="play" type="button" aria-label="Pause"></button>
        <div class="now">
          <div class="label"></div>
          <div class="caption" aria-live="off"></div>
        </div>
        <button class="speed" type="button" aria-label="Reading speed">1×</button>
      </div>`;
    document.body.appendChild(host);
    reader.host = host;
    reader.ui = {
      play: shadow.querySelector(".play"),
      label: shadow.querySelector(".label"),
      caption: shadow.querySelector(".caption"),
      speed: shadow.querySelector(".speed")
    };
    reader.ui.label.textContent = "Reading aloud · " + (document.title || location.hostname);
    reader.ui.play.addEventListener("click", togglePause);
    reader.ui.speed.addEventListener("click", () => {
      reader.rate = RATES[(RATES.indexOf(reader.rate) + 1) % RATES.length];
      reader.ui.speed.textContent = reader.rate + "×";
      if (!reader.paused) speakBlock(reader.index); // restart the current block at the new speed
    });
    updatePlayIcon();
  }

  const PAUSE_SVG = '<svg viewBox="0 0 24 24" fill="#fff"><rect x="6" y="4" width="4" height="16" rx="1"/><rect x="14" y="4" width="4" height="16" rx="1"/></svg>';
  const PLAY_SVG = '<svg viewBox="0 0 24 24" fill="#fff"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12-7.5a1 1 0 0 0 0-1.72l-12-7.5A1 1 0 0 0 7 4.5z"/></svg>';

  function updatePlayIcon() {
    if (!reader.ui) return;
    reader.ui.play.innerHTML = reader.paused ? PLAY_SVG : PAUSE_SVG;
    reader.ui.play.setAttribute("aria-label", reader.paused ? "Play" : "Pause");
  }

  function speakBlock(i) {
    speechSynthesis.cancel();
    if (!reader.active) return;
    if (i >= reader.blocks.length) {
      stopReading();
      return;
    }
    reader.index = i;
    const block = reader.blocks[i];
    const map = textMap(block);
    reader.map = map;
    block.scrollIntoView({ behavior: "smooth", block: "center" });
    setHighlight("webassist-block", rangeFor(map, 0, map.text.length));
    setHighlight("webassist-word", null);
    reader.ui.caption.textContent = map.text.replace(/\s+/g, " ").trim();

    const u = new SpeechSynthesisUtterance(map.text);
    u.rate = reader.rate;
    const voice = pickVoice();
    if (voice) u.voice = voice;
    u.onboundary = (e) => {
      if (e.name !== "word" || reader.map !== map) return;
      const len = e.charLength || (map.text.slice(e.charIndex).match(/^\S+/) || [""])[0].length;
      setHighlight("webassist-word", rangeFor(map, e.charIndex, e.charIndex + len));
    };
    u.onend = () => {
      if (reader.active && !reader.paused && reader.map === map) speakBlock(i + 1);
    };
    // Chrome can drop very short pauses between utterances; a small delay keeps it steady.
    setTimeout(() => {
      if (reader.active && reader.map === map) speechSynthesis.speak(u);
    }, 60);
  }

  function togglePause() {
    if (!reader.active) return;
    reader.paused = !reader.paused;
    if (reader.paused) speechSynthesis.cancel();
    else speakBlock(reader.index);
    updatePlayIcon();
  }

  function startReading() {
    if (!("speechSynthesis" in window)) return { ok: false, error: "no-speech" };
    reader.blocks = readableBlocks();
    if (!reader.blocks.length) return { ok: false, error: "no-text" };
    reader.active = true;
    reader.paused = false;
    buildPlayer();
    updatePlayIcon();
    // Start from the first block that's on screen, so it reads what you're looking at.
    const first = reader.blocks.findIndex((b) => b.getBoundingClientRect().bottom > 0);
    speakBlock(Math.max(0, first));
    return { ok: true };
  }

  function stopReading() {
    reader.active = false;
    reader.paused = false;
    reader.map = null;
    speechSynthesis.cancel();
    setHighlight("webassist-word", null);
    setHighlight("webassist-block", null);
    reader.host?.remove();
    reader.host = null;
    reader.ui = null;
  }

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && reader.active) stopReading();
  });

  // ---------------------------------------------------------------- settings
  function apply(s) {
    const prev = settings;
    settings = s || {};
    applyStyles(settings);
    const doSize = () => applyTextSize(SIZE_FACTOR[settings.textSize] || 1);
    if (document.body) doSize();
    else document.addEventListener("DOMContentLoaded", doSize, { once: true });
    // "Reset all changes" removes the site's settings: clear highlights too.
    if (!s && prev && Object.keys(prev).length) clearHighlights();
  }

  chrome.storage.local.get(KEY).then((data) => apply(data[KEY] || {}));
  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes[KEY]) apply(changes[KEY].newValue);
  });

  function siteFont() {
    const fam = getComputedStyle(document.body || document.documentElement).fontFamily || "";
    return fam.split(",")[0].replace(/["']/g, "").trim();
  }

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("webassist:reading")) return;
    switch (msg.type) {
      case "webassist:reading:state":
        // Report the site's own font without our override.
        {
          const style = document.getElementById(STYLE_ID);
          const saved = style ? style.textContent : "";
          if (style) style.textContent = "";
          const font = siteFont();
          if (style) style.textContent = saved;
          reply({ ok: true, reading: reader.active, font, highlights: document.querySelectorAll("mark." + MARK_CLASS).length });
        }
        return;
      case "webassist:reading:start":
        reply(startReading());
        return;
      case "webassist:reading:stop":
        stopReading();
        reply({ ok: true });
        return;
      case "webassist:reading:text":
        reply({ ok: true, title: document.title, text: pageText() });
        return;
      case "webassist:reading:clear":
        clearHighlights();
        reply({ ok: true });
        return;
    }
  });
})();
