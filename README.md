# WebAssist

WebAssist is a Chrome extension that makes the web easier to see, use and understand. It was built for the CSC 642 HCI project (Phase 5) from our revised high-fidelity Figma prototype.

## Setup (about 2 minutes)

You need Google Chrome. There is no build step and nothing to install.

1. **Get the code.** Clone this repo, or on GitHub click **Code → Download ZIP** and unzip it.
2. Open Chrome and go to `chrome://extensions`.
3. Turn on **Developer mode** (toggle in the top-right corner).
4. Click **Load unpacked** and select the folder that contains `manifest.json`.
5. Click the puzzle-piece icon in Chrome's toolbar and **pin WebAssist**.
6. Open any website (or the demo page, below), then click the WebAssist icon.

### Demo page

`demo/index.html` is a small test website with colored status labels, a bar chart and low-contrast text, so the Color settings are easy to see.

To open it, either:
- run `python3 -m http.server 8000` inside the `demo` folder and visit `http://localhost:8000`, **or**
- open the file directly, after turning on **Allow access to file URLs** in WebAssist's **Details** page in `chrome://extensions`.

## Implemented features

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

### Flow 2: Accessibility Report

*In progress.*

## Project structure

```
manifest.json        Chrome extension manifest (Manifest V3)
popup/               The WebAssist popup (HTML, CSS, JS)
content/color.js     Applies the Color settings to web pages
icons/               Toolbar icons and Lucide UI icons
fonts/               Inter font (bundled so the popup matches the design)
demo/                Demo website for testing
```

## Limitations

- Chrome blocks all extensions on its own pages (`chrome://` pages, the new tab page, the Chrome Web Store) and in its built-in PDF viewer, so WebAssist can't change those.
- Dark mode works by inverting colors. Sites with unusual styling, embedded frames (ads, video players) or canvas graphics may look slightly off.
- Chrome limits extension popups to 600px tall, so the Customize panel scrolls. In the Figma prototype it is 857px tall.
- Layout, Language, Text & Reading, Navigation, the one-click "Make this page accessible" button and Settings are shown, but they aren't functional yet.

## Credits

- Icons: [Lucide](https://lucide.dev) (ISC license)
- Font: [Inter](https://rsms.me/inter/) (SIL Open Font License), via Fontsource
