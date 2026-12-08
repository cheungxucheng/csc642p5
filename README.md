# WebAssist

WebAssist is a Chrome extension that makes the web easier to see, use and understand. It was built for the CSC 642 HCI project (Phase 5) from our revised high-fidelity Figma prototype.

## Setup (about 2 minutes)

You need Google Chrome. There is no build step and nothing to install.

1. **Get the code.** Clone this repo, or on GitHub click **Code → Download ZIP** and unzip it.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the **`webassist`** folder inside this repo (the folder that contains `manifest.json`).
5. Click the puzzle-piece icon in Chrome's toolbar and **pin WebAssist**.
6. Open any website (or the demo page, below), then click the WebAssist icon.

### Demo page

`webassist/demo/index.html` is a small test website with colored status labels, a bar chart and low-contrast text, so the Color settings are easy to see.

To open it, either:
- run `python3 -m http.server 8000` inside the `webassist/demo` folder and visit `http://localhost:8000`, **or**
- open the file directly, after turning on **Allow access to file URLs** in WebAssist's **Details** page in `chrome://extensions`.

## Implemented features

### Quick fix → "Make this page accessible" (one click)

In User mode, one click runs the same scan and fixes as Developer mode, without the technical details: image descriptions, darker text, bigger tap areas, link and field labels, page language and title. The button then shows **On · Turn off**.
- It **stays on for that website**. Every page you open on the site is fixed automatically when it loads.
- **Turn off** (or **Reset**) undoes the fixes right away.

### Flow 1: Customize → Color

**User Mode → Customize → Color → options**

| Setting | What it does |
|---|---|
| Light / Dark mode | Dark mode inverts the page's colors and keeps photos and videos in their real colors |
| Grayscale | Shows the page in black and white |
| Color temperature | Off, Warm or Cool tint over the whole page |
| Color blind mode | Off, Red (protanopia), Green (deuteranopia) or Blue (tritanopia) color correction |
| Night mode | Blue-light (warm) filter for evenings |
| Contrast | Low, Default or High |
| Brightness | 70%, 100% or 130% |
| Reset all changes / Reset | Restores the site to its original look |

- Changes apply **instantly** to the page you're on, and a short confirmation message appears in the popup.
- Settings are **saved per website**. They stay applied when you reload or come back later, and they don't affect other sites.
- Everything runs on your device. No data leaves the browser.
- The popup is keyboard accessible: arrow keys work on the choice groups and sliders.

### Customize → Layout

| Setting | What it does |
|---|---|
| Mobile layout | Stacks the page into one narrow, easy-to-scroll column |
| Page zoom | Makes the whole page bigger or smaller (60% to 200%) |

Like Color, Layout settings apply instantly and are saved per website.

### Customize → Text & Reading

| Setting | What it does |
|---|---|
| Read aloud | Reads the page out loud with a player at the bottom of the screen. The current sentence and each word light up as they're read. Pause/play, change speed (0.75×–1.5×), or press Esc to stop |
| Highlighter | Pick a color (yellow, blue, purple, green), then select text on the page to highlight it. Tap the color again to turn it off |
| Summarize | Gives a short summary of the page. It uses Chrome's built-in on-device AI when available; otherwise it picks out the page's key sentences |
| Text size | S, M, L or XL |
| Font | Site default, Atkinson Hyperlegible (designed for low vision) or Inter |
| Text color | Site default, black, navy, brown, purple or white |
| Line spacing | 1×, 1.5× or 2× |
| Bold / Italic / Underline | Makes all text bold, italic or underlined |

### Customize → Navigation

| Setting | What it does |
|---|---|
| Big buttons & links | Makes everything you can click at least 44×44 px with more padding |
| Big mouse cursor | A large black pointer with a white edge, plus a large hand over links and buttons |
| Find in page | Type a word and press Find: every match is highlighted in yellow, the current one in orange. Step through matches with ↑ ↓, or clear with × |
| Highlight interactive | Draws an orange outline around every link, button and form field |

### Flow 2: Developer mode → Accessibility Report

**Settings → Developer → Scan this page → Scan results → Fix these for me → Improvements applied**

Switch to Developer mode from the **Settings** menu. (User mode doesn't include the scan.)

1. **Scan this page** runs a real accessibility audit of the current page with [axe-core](https://github.com/dequelabs/axe-core), checking it against WCAG 2.x A/AA. Progress goes through three steps: text, images, then buttons & links.
2. **Scan results** shows an accessibility score out of 100 and each problem in plain language, with its WCAG criterion (e.g. WCAG 1.4.3).
   - Click an issue to scroll to it on the page and highlight it.
   - Issues WebAssist can't fix on screen are labeled "Needs a developer."
3. **Fix these for me** applies on-screen fixes for the issues it can handle:
   - darker text for low contrast
   - descriptions for images
   - bigger tap areas for small links
   - names for unlabeled links, buttons and form fields
   - page language and page title

   It then **re-scans** the page, so the new score is measured, not estimated. Green outlines briefly show what changed.
4. **Undo changes** puts the page back exactly as it was. **Show changes again** replays the green outlines. **Reset** in the footer clears the report.

Fixes only affect your screen. Reloading the page removes them. If you close and reopen the popup, the last report for that tab comes back.

The demo page has built-in problems (photos without descriptions, light gray text, tiny page links, a mislabeled chart), so the report always has something to show.

## Project structure

```
webassist/           The extension (load this folder in Chrome)
  manifest.json        Chrome extension manifest (Manifest V3)
  background.js        Keeps the one-click fix on for a site across page loads
  popup/               The WebAssist popup (HTML, CSS, JS)
  content/color.js     Applies the Color settings to web pages
  content/layout.js    Applies the Layout settings (mobile layout, page zoom)
  content/reading.js   Text & Reading: text styles, highlighter, read aloud, page text for summaries
  content/navigation.js  Navigation: big buttons, big cursor, interactive outlines, find in page
  content/scan.js      Runs the accessibility scan and applies/undoes fixes
  vendor/axe.min.js    axe-core 4.14.1 accessibility engine (MPL-2.0)
  icons/               Toolbar icons and Lucide UI icons
  fonts/               Inter font (bundled so the popup matches the design)
  demo/                Demo website for testing
```

## Limitations

- Chrome blocks all extensions on its own pages (`chrome://` pages, the new tab page, the Chrome Web Store) and in its built-in PDF viewer, so WebAssist can't change those.
- Dark mode works by inverting colors. Sites with unusual styling, embedded frames (ads, video players) or canvas graphics may look slightly off.
- Chrome limits extension popups to 600px tall, so the Customize panel scrolls. In the Figma prototype it is 857px tall.
- The accessibility score is WebAssist's own summary, based on how many issues axe-core finds and how serious they are. It isn't an official WCAG score.
- Automated scanning catches only part of WCAG. Some problems (like whether a description is accurate) still need a person to check.
- Fixes are temporary, on-screen patches for the person using the extension. They don't change the website's code.
- Mobile layout works best on simple, article-style pages. Sites with complex layouts may look cramped or have overlapping parts.
- Read aloud uses the voices installed on your computer. With some online voices, the word-by-word highlight may not follow along (the sentence highlight still works).
- Highlights are cleared when the page reloads.
- Summarize uses Chrome's built-in AI (Summarizer API) only on supported Chrome versions and computers. Otherwise it shows a simpler key-sentence summary.
- Text size changes apply to text already on the page. Content that loads later may need the setting toggled again.
- Big buttons & links can shift some sites' layouts slightly, since clickable items get bigger.
- Language is shown but isn't functional yet.

## Credits

- Accessibility engine: [axe-core](https://github.com/dequelabs/axe-core) by Deque (MPL-2.0)
- Icons: [Lucide](https://lucide.dev) (ISC license)
- Fonts: [Inter](https://rsms.me/inter/) and [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) (SIL Open Font License), via Fontsource
