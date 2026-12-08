// WebAssist — Accessibility scan content script.
// Injected on demand (after vendor/axe.min.js) when the user clicks "Scan this page".
// Runs axe-core in three steps, turns the results into plain-language issues,
// and can apply (and undo) on-screen fixes for the issues it knows how to fix.
(() => {
  if (window.__webassistScan) return;

  const MARK_ATTR = "data-webassist-fixed";
  const LOCATE_ID = "webassist-locate";
  const FLASH_STYLE_ID = "webassist-flash-style";

  // The three checklist steps shown in the popup while scanning.
  const STEPS = [
    {
      label: "Checking text…",
      rules: ["color-contrast"]
    },
    {
      label: "Checking images…",
      rules: ["image-alt", "role-img-alt", "svg-img-alt", "input-image-alt", "area-alt", "object-alt"]
    },
    {
      label: "Checking buttons & links…",
      // Everything else in WCAG 2.x A/AA, plus touch-target size.
      tags: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"],
      extraRules: ["target-size"]
    }
  ];

  // Plain-language wording for common rules. `fix` names an on-screen fix we can apply.
  const COPY = {
    "color-contrast": {
      title: "Some text is hard to read",
      desc: (n) => `${n} piece${n === 1 ? "" : "s"} of text blend${n === 1 ? "s" : ""} into the background.`,
      fix: "contrast", applied: "Text is darker and easier to read"
    },
    "image-alt": {
      title: "Photos aren’t described",
      desc: (n) => `Screen readers can’t tell people what the ${n} photo${n === 1 ? "" : "s"} show${n === 1 ? "s" : ""}.`,
      fix: "alt", applied: "Photos now have descriptions"
    },
    "role-img-alt": {
      title: "Some images aren’t described",
      desc: (n) => `${n} image${n === 1 ? " has" : "s have"} no description for screen readers.`,
      fix: "alt", applied: "Images now have descriptions"
    },
    "svg-img-alt": {
      title: "Some graphics aren’t described",
      desc: (n) => `${n} graphic${n === 1 ? " has" : "s have"} no description for screen readers.`,
      fix: "alt", applied: "Graphics now have descriptions"
    },
    "target-size": {
      title: "Links are hard to tap",
      desc: (n) => `${n} link${n === 1 ? " or button is" : "s or buttons are"} small and easy to miss.`,
      fix: "target", applied: "Links have bigger tap areas"
    },
    "link-name": {
      title: "Some links don’t say where they go",
      desc: (n) => `${n} link${n === 1 ? " has" : "s have"} no text a screen reader can read out.`,
      fix: "name", applied: "Links now say where they go"
    },
    "button-name": {
      title: "Some buttons have no name",
      desc: (n) => `${n} button${n === 1 ? " has" : "s have"} no text a screen reader can read out.`,
      fix: "name", applied: "Buttons now have names"
    },
    "label": {
      title: "Form fields aren’t labeled",
      desc: (n) => `${n} field${n === 1 ? " doesn’t" : "s don’t"} say what to type.`,
      fix: "label", applied: "Form fields now have labels"
    },
    "html-has-lang": {
      title: "The page language isn’t set",
      desc: () => "Screen readers may read the page with the wrong accent.",
      fix: "lang", applied: "Page language is set"
    },
    "document-title": {
      title: "The page has no title",
      desc: () => "People using screen readers can’t tell which page they’re on.",
      fix: "title", applied: "Page has a title"
    },
    "aria-prohibited-attr": {
      title: "Some labels can’t be read aloud",
      desc: (n) => `${n} element${n === 1 ? " has" : "s have"} a label that screen readers ignore.`
    },
    "heading-order": {
      title: "Headings skip levels",
      desc: () => "The page outline jumps around, which makes it harder to skim."
    },
    "list": {
      title: "Some lists are built wrong",
      desc: () => "Screen readers can’t count the items in these lists."
    }
  };

  const IMPACT_WEIGHT = { critical: 15, serious: 10, moderate: 6, minor: 3 };

  let lastResult = null;    // { violations, passesCount }
  let undoStack = [];       // functions that restore the page
  let cancelled = false;

  // ---------- Scoring ----------
  function score(violations) {
    let total = 0;
    for (const v of violations) {
      const base = IMPACT_WEIGHT[v.impact] || 4;
      total += base + Math.min(v.nodes.length - 1, 5);
    }
    return Math.max(0, Math.min(100, Math.round(100 - total)));
  }

  function toIssue(v) {
    const copy = COPY[v.id];
    const n = v.nodes.length;
    return {
      id: v.id,
      impact: v.impact,
      count: n,
      title: copy ? copy.title : v.help,
      desc: copy ? copy.desc(n) : `${n} part${n === 1 ? "" : "s"} of the page: ${v.description}`,
      fixable: !!(copy && copy.fix),
      applied: copy && copy.applied,
      helpUrl: v.helpUrl,
      wcag: v.tags
        .filter((t) => /^wcag\d{3,4}$/.test(t))
        .map((t) => t.slice(4).split("").join("."))
        .map((c) => c.replace(/^(\d)\.(\d)\.(\d)\.(\d)$/, "$1.$2.$3$4"))
    };
  }

  function summarize(violations) {
    const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
    const sorted = [...violations].sort(
      (a, b) => (order[a.impact] ?? 4) - (order[b.impact] ?? 4) || b.nodes.length - a.nodes.length
    );
    const issues = sorted.map(toIssue);
    const fixableIds = new Set(issues.filter((i) => i.fixable).map((i) => i.id));
    return {
      score: score(violations),
      projected: score(violations.filter((v) => !fixableIds.has(v.id))),
      issues
    };
  }

  // ---------- Running axe ----------
  function axeOptions(step) {
    if (step.rules) return { runOnly: { type: "rule", values: step.rules }, resultTypes: ["violations"] };
    return { runOnly: { type: "tag", values: step.tags }, rules: Object.fromEntries(step.extraRules.map((r) => [r, { enabled: true }])), resultTypes: ["violations"] };
  }

  async function runAll(onProgress) {
    cancelled = false;
    const all = [];
    const seen = new Set();
    for (let i = 0; i < STEPS.length; i++) {
      if (cancelled) throw new Error("cancelled");
      onProgress(i, STEPS[i].label);
      // Skip WebAssist's own on-page elements.
      const res = await window.axe.run({ exclude: [["#" + LOCATE_ID]] }, axeOptions(STEPS[i]));
      for (const v of res.violations) {
        if (!seen.has(v.id)) {
          seen.add(v.id);
          all.push(v);
        }
      }
    }
    lastResult = all;
    return summarize(all);
  }

  // ---------- Finding elements ----------
  function nodesFor(ruleId) {
    const v = (lastResult || []).find((x) => x.id === ruleId);
    if (!v) return [];
    return v.nodes
      .map((n) => {
        try {
          return document.querySelector(n.target[n.target.length - 1]);
        } catch {
          return null;
        }
      })
      .filter(Boolean);
  }

  function locate(ruleId, index = 0) {
    const els = nodesFor(ruleId);
    const el = els[Math.min(index, els.length - 1)];
    if (!el) return false;
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    let box = document.getElementById(LOCATE_ID);
    if (!box) {
      box = document.createElement("div");
      box.id = LOCATE_ID;
      box.setAttribute("aria-hidden", "true");
      document.body.appendChild(box);
    }
    const place = () => {
      const r = el.getBoundingClientRect();
      box.style.cssText =
        `position:fixed!important;z-index:2147483647!important;pointer-events:none!important;` +
        `left:${r.left - 6}px;top:${r.top - 6}px;width:${r.width + 12}px;height:${r.height + 12}px;` +
        `border:3px solid #7147c6!important;border-radius:8px!important;` +
        `box-shadow:0 0 0 4px rgba(113,71,198,.25)!important;transition:all .2s;`;
    };
    place();
    const follow = setInterval(place, 50);
    setTimeout(() => {
      clearInterval(follow);
      box.remove();
    }, 2600);
    return true;
  }

  // ---------- Fixes ----------
  function setStyle(el, prop, value) {
    const prev = el.style.getPropertyValue(prop);
    const prio = el.style.getPropertyPriority(prop);
    el.style.setProperty(prop, value, "important");
    undoStack.push(() => (prev ? el.style.setProperty(prop, prev, prio) : el.style.removeProperty(prop)));
  }

  function setAttr(el, name, value) {
    const had = el.hasAttribute(name);
    const prev = el.getAttribute(name);
    el.setAttribute(name, value);
    undoStack.push(() => (had ? el.setAttribute(name, prev) : el.removeAttribute(name)));
  }

  function mark(el) {
    if (el.hasAttribute(MARK_ATTR)) return;
    el.setAttribute(MARK_ATTR, "");
    undoStack.push(() => el.removeAttribute(MARK_ATTR));
  }

  function luminance(rgb) {
    const [r, g, b] = rgb.map((c) => {
      c /= 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  }

  function parseRgb(str) {
    const m = str.match(/[\d.]+/g);
    return m ? m.slice(0, 3).map(Number) : [0, 0, 0];
  }

  function describeImage(el) {
    const src = el.currentSrc || el.src || el.getAttribute("data-src") || "";
    const file = decodeURIComponent(src.split("/").pop().split("?")[0] || "")
      .replace(/\.[a-z0-9]+$/i, "")
      .replace(/[-_]+/g, " ")
      .trim();
    const near = el.closest("figure")?.querySelector("figcaption")?.textContent?.trim();
    return el.getAttribute("title") || near || (file && !/^\d+$/.test(file) ? file : "") || "Image";
  }

  const FIXERS = {
    contrast(els) {
      for (const el of els) {
        // Use dark text on light backgrounds and light text on dark backgrounds.
        let bgEl = el;
        let bg = "rgba(0, 0, 0, 0)";
        while (bgEl && /rgba\(0, 0, 0, 0\)|transparent/.test(bg)) {
          bg = getComputedStyle(bgEl).backgroundColor;
          bgEl = bgEl.parentElement;
        }
        const dark = /rgba\(0, 0, 0, 0\)|transparent/.test(bg) ? false : luminance(parseRgb(bg)) < 0.4;
        setStyle(el, "color", dark ? "#ffffff" : "#1f1a2e");
        mark(el);
      }
    },
    alt(els) {
      for (const el of els) {
        if (el.tagName === "IMG" || el.tagName === "AREA" || el.tagName === "INPUT") {
          setAttr(el, "alt", describeImage(el));
        } else {
          setAttr(el, "aria-label", el.getAttribute("title") || "Image");
          if (el.tagName.toLowerCase() === "svg" && !el.getAttribute("role")) setAttr(el, "role", "img");
        }
        mark(el);
      }
    },
    target(els) {
      for (const el of els) {
        const cs = getComputedStyle(el);
        if (cs.display === "inline") setStyle(el, "display", "inline-block");
        setStyle(el, "min-width", "24px");
        setStyle(el, "min-height", "24px");
        setStyle(el, "padding", "6px 8px");
        mark(el);
      }
    },
    name(els) {
      for (const el of els) {
        let label = el.getAttribute("title") || el.querySelector("img[alt]")?.alt || "";
        if (!label && el.href) {
          try {
            const u = new URL(el.href, location.href);
            label = (u.pathname.split("/").filter(Boolean).pop() || u.hostname).replace(/[-_]+/g, " ");
          } catch { /* ignore */ }
        }
        setAttr(el, "aria-label", label || (el.tagName === "A" ? "Link" : "Button"));
        mark(el);
      }
    },
    label(els) {
      for (const el of els) {
        setAttr(el, "aria-label", el.getAttribute("placeholder") || el.getAttribute("name") || el.type || "Field");
        mark(el);
      }
    },
    lang() {
      setAttr(document.documentElement, "lang", navigator.language || "en");
    },
    title() {
      const h1 = document.querySelector("h1")?.textContent?.trim();
      const prev = document.title;
      document.title = h1 || location.hostname;
      undoStack.push(() => (document.title = prev));
    }
  };

  function flash() {
    document.getElementById(LOCATE_ID)?.remove();
    let style = document.getElementById(FLASH_STYLE_ID);
    if (!style) {
      style = document.createElement("style");
      style.id = FLASH_STYLE_ID;
      document.documentElement.appendChild(style);
    }
    style.textContent =
      `[${MARK_ATTR}]{outline:3px solid #2f7d4f!important;outline-offset:2px!important;` +
      `animation:webassist-fade 3s ease-in forwards!important;}` +
      `@keyframes webassist-fade{0%,70%{outline-color:#2f7d4f}100%{outline-color:transparent}}`;
    const first = document.querySelector(`[${MARK_ATTR}]`);
    if (first) first.scrollIntoView({ behavior: "smooth", block: "center" });
    clearTimeout(flash.timer);
    flash.timer = setTimeout(() => style.remove(), 3200);
  }

  async function applyFixes(ids, quiet = false) {
    const applied = [];
    for (const id of ids) {
      const copy = COPY[id];
      if (!copy || !FIXERS[copy.fix]) continue;
      FIXERS[copy.fix](nodesFor(id));
      applied.push(copy.applied);
    }
    if (!quiet) flash();
    return applied;
  }

  function undo() {
    while (undoStack.length) undoStack.pop()();
    document.getElementById(FLASH_STYLE_ID)?.remove();
  }

  window.__webassistScan = true;

  chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
    if (!msg || typeof msg.type !== "string" || !msg.type.startsWith("webassist:scan")) return;

    if (msg.type === "webassist:scan:ping") {
      reply({ ok: true, fixed: undoStack.length > 0 });
      return;
    }
    if (msg.type === "webassist:scan:run") {
      runAll((step, label) => {
        chrome.runtime.sendMessage({ type: "webassist:scan:progress", step, label }).catch(() => {});
      })
        .then((summary) => reply({ ok: true, title: document.title, ...summary }))
        .catch((e) => reply({ ok: false, error: String(e.message || e) }));
      return true; // async reply
    }
    if (msg.type === "webassist:scan:cancel") {
      cancelled = true;
      reply({ ok: true });
      return;
    }
    if (msg.type === "webassist:scan:locate") {
      reply({ ok: locate(msg.id, msg.index || 0) });
      return;
    }
    if (msg.type === "webassist:scan:fix") {
      applyFixes(msg.ids)
        .then(async (applied) => {
          // Re-scan so the new score is real, not an estimate.
          const after = await runAll(() => {});
          reply({ ok: true, applied, after });
        })
        .catch((e) => reply({ ok: false, error: String(e.message || e) }));
      return true;
    }
    if (msg.type === "webassist:scan:autofix") {
      // One-click "Make this page accessible": scan, then quietly apply every fix we can.
      if (undoStack.length) {
        reply({ ok: true, applied: [], already: true });
        return;
      }
      runAll(() => {})
        .then(async (summary) => {
          const ids = summary.issues.filter((i) => i.fixable).map((i) => i.id);
          const applied = await applyFixes(ids, true);
          reply({ ok: true, applied });
        })
        .catch((e) => reply({ ok: false, error: String(e.message || e) }));
      return true;
    }
    if (msg.type === "webassist:scan:show") {
      flash();
      reply({ ok: true });
      return;
    }
    if (msg.type === "webassist:scan:undo") {
      undo();
      reply({ ok: true });
      return;
    }
  });
})();
