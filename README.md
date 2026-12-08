# WebAssist

WebAssist is a Chrome extension that makes the web easier to see, use and understand. It was built for the CSC 642 HCI project (Phase 5) from our revised high-fidelity Figma prototype.

It has two modes, switched from the **Settings** menu in the popup:
- **User mode** is for everyday browsing. **Quick fix** makes a page more accessible in one click, and **Customize** lets you adjust Layout, Color, Text & Reading, and Navigation.
- **Developer mode** runs an **Accessibility Report**: it scans the page against WCAG, explains each issue, and can fix what it finds.

## Setup (about 2 minutes)

You need Google Chrome. There is no build step and nothing to install.

1. **Get the code.** Clone this repo, or on GitHub click **Code → Download ZIP** and unzip it.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the **`webassist`** folder inside this repo (the folder that contains `manifest.json`).
5. Click the puzzle-piece icon in Chrome's toolbar and **pin WebAssist**.
6. Open any website (or the demo page, below), then click the WebAssist icon.

After pulling new code, click **reload ↻** on the WebAssist card in `chrome://extensions`, then refresh the tab you're testing on.

## Core user flows (Phase 5)

These two flows work end to end and are the focus of the implementation:

1. **Customize → Color.** User mode → Customize → Color → pick an option. The page changes instantly, the setting is saved for that website, and a confirmation message appears.
2. **Developer mode → Accessibility Report.** Settings → Developer → Scan this page → Scan results → Fix these for me → Improvements applied (with Undo).

Everything below is also implemented, except **Language** (see [Not implemented yet](#not-implemented-yet)).

## Features

All Customize settings apply **instantly**, are **saved per website** (still applied after a reload, with no effect on other sites), and are cleared by **Reset all changes** or **Reset**. Everything runs on your device, and the popup works with the keyboard alone.

### User mode → Quick fix: "Make this page accessible"

One click runs the same scan and fixes as the Accessibility Report, without the technical details. The button then shows **On · Turn off**.
- It **stays on for that website**: every page you open on the site is fixed automatically when it loads.
- **Turn off** (or **Reset**) undoes the fixes right away.

### Customize → Layout

| Setting | What it does |
|---|---|
| Mobile layout | Stacks the page into one narrow, easy-to-scroll column |
| Page zoom | Makes the whole page bigger or smaller (60% to 200%) |

### Customize → Color

| Setting | What it does |
|---|---|
| Light / Dark mode | Dark mode inverts the page's colors and keeps photos and videos in their real colors |
| Grayscale | Shows the page in black and white |
| Color temperature | Off, Warm or Cool tint over the whole page |
| Color blind mode | Off, Red (protanopia), Green (deuteranopia) or Blue (tritanopia) color correction |
| Night mode | Blue-light (warm) filter for evenings |
| Contrast | Low, Default or High |
| Brightness | 70%, 100% or 130% |

### Customize → Text & Reading

| Setting | What it does |
|---|---|
| Read aloud | Reads the page aloud with a player at the bottom of the screen. The current sentence and each word light up as they're read. Pause/play, change speed (0.75×–1.5×), or press Esc to stop |
| Highlighter | Pick a color (yellow, blue, purple, green), then select text on the page to highlight it. Tap the color again to turn it off |
| Summarize | Three key points about the page. It uses Chrome's built-in on-device AI if it's already on the computer; otherwise it shows the page's key sentences instantly |
| Text size | S, M, L or XL |
| Font | Site default (shows the site's own font), Atkinson Hyperlegible (designed for low vision) or Inter |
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

### Developer mode → Accessibility Report

Switch to Developer mode from the **Settings** menu. (User mode doesn't include the scan.)

1. **Scan this page** runs a real accessibility audit with [axe-core](https://github.com/dequelabs/axe-core) against WCAG 2.x A/AA. Progress goes through three steps: text, images, then buttons & links. You can cancel it.
2. **Scan results** shows an accessibility score out of 100 and each problem in plain language, with its WCAG criterion (e.g. WCAG 1.4.3).
   - Click an issue to scroll to it on the page and outline it.
   - Issues WebAssist can't fix on screen are labeled "Needs a developer."
3. **Fix these for me** applies on-screen fixes for the issues it can handle:
   - darker text for low contrast
   - descriptions for images
   - bigger tap areas for small links
   - names for unlabeled links, buttons and form fields
   - page language and page title

   It then **re-scans**, so the new score is measured, not estimated. Green outlines briefly show what changed.
4. **Undo changes** restores the page exactly. **Show changes again** replays the green outlines. **Reset** in the footer clears the report.

If you close and reopen the popup, the last report for that tab comes back (until the page is reloaded).

## Not implemented yet

**Customize → Language** (Translate, Revert, Auto-translate) appears in the popup as "Coming soon."

Translating pages reliably needs either:
- **Chrome's built-in on-device translator**, which downloads a model for each language and isn't available on every computer or Chrome version, or
- **a cloud translation service**, which would send page content off the device and break WebAssist's "your data stays here" privacy design.

We chose to leave it out of this version rather than ship something that wouldn't work the same on every machine.

## Development tools

- **Plain HTML, CSS and JavaScript** on Chrome's Manifest V3 extension platform. There's no framework or build step, so anyone (including graders) can load the folder directly and read the code.
- **axe-core** (Deque), an open-source accessibility testing engine, powers the scan and the one-click fix.
- **Chrome extension APIs:** `storage` for per-site settings, `scripting` to run the scanner on demand, a background service worker to keep Quick fix on for a site, and content scripts to apply settings to pages.
- **Web platform features:** CSS filters and SVG color matrices (color settings), the CSS Custom Highlight API (read-aloud word highlighting, Find in page), the Web Speech API (Read aloud), and Chrome's built-in Summarizer API where available.
- **Figma** (with Figma's developer tools): the popup was built to match the "Merging (Latest)" frames of the hi-fi prototype, using the same colors, spacing, type and icons.

## Project structure

```
webassist/             The extension (load this folder in Chrome)
  manifest.json          Chrome extension manifest (Manifest V3)
  background.js          Keeps the one-click fix on for a site across page loads
  popup/                 The WebAssist popup (HTML, CSS, JS)
  content/color.js       Color settings
  content/layout.js      Layout settings (mobile layout, page zoom)
  content/reading.js     Text & Reading: text styles, highlighter, read aloud, page text for Summarize
  content/navigation.js  Navigation: big buttons, big cursor, interactive outlines, find in page
  content/scan.js        Accessibility scan; applies and undoes fixes
  vendor/axe.min.js      axe-core 4.14.1 accessibility engine (MPL-2.0)
  icons/                 Toolbar icons and Lucide UI icons
  fonts/                 Inter and Atkinson Hyperlegible fonts
  demo/                  Demo website for testing
```

## Limitations

- Chrome blocks all extensions on its own pages (`chrome://` pages, the new tab page, the Chrome Web Store) and in its built-in PDF viewer, so WebAssist can't change those.
- Chrome limits extension popups to 600 px tall, so the Customize panel scrolls. In the Figma prototype it is 857 px tall.
- Dark mode works by inverting colors. Sites with unusual styling, embedded frames (ads, video players) or canvas graphics may look slightly off.
- Mobile layout works best on simple, article-style pages. Sites with complex layouts may look cramped.
- Big buttons & links can shift some sites' layouts slightly, since clickable items get bigger.
- Text size changes apply to text already on the page. Content that loads later may need the setting toggled again.
- Read aloud uses the voices installed on the computer. With some online voices, the word-by-word highlight may not follow along (the sentence highlight still works).
- Highlights are cleared when the page reloads.
- Summarize uses Chrome's built-in AI only if its model is already downloaded on that computer. Otherwise it shows a key-sentence summary.
- The accessibility score is WebAssist's own summary, based on how many issues axe-core finds and how serious they are. It isn't an official WCAG score.
- Automated scanning catches only part of WCAG. Some problems (like whether an image description is accurate) still need a person to check.
- Fixes are on-screen patches for the person using the extension. They don't change the website's code.

## Credits

- Accessibility engine: [axe-core](https://github.com/dequelabs/axe-core) by Deque (MPL-2.0)
- Icons: [Lucide](https://lucide.dev) (ISC license)
- Fonts: [Inter](https://rsms.me/inter/) and [Atkinson Hyperlegible](https://www.brailleinstitute.org/freefont/) (SIL Open Font License), via Fontsource
