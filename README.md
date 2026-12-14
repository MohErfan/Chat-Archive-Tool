# Chat Archive — HTML, PDF & Markdown (v4.0)

> [راهنمای فارسی (Persian Guide)](README_FA.md)

## What's New in 4.0

- **Visual HTML Snapshot & 1-Click Print / Save as PDF:** Preserves the real rendered appearance of ChatGPT, Gemini, and Claude conversations — including inlined offline images (`<img>`), charts/plots (`<canvas>` and meaningful `<svg>`), rendered KaTeX math styles, and UI widgets — plus a dedicated **Print / Save PDF** button with clean print CSS (no sidebars or repetitive banners).
- **Markdown + Images `.zip` Bundle (MarkText & Obsidian Ready):** Exports a clean `.zip` containing `<Title>.md` + `assets/img-01.png`, ... linked via standard relative Markdown paths `![alt](assets/img-01.png)` that work seamlessly in both **MarkText** and **Obsidian**.
- **Stricter MarkText / Obsidian Math Compatibility:** Normalizes `\[ ... \]` → `$$...$$`, `\( ... \)` → `$...$`, and trims stray inner spaces like `$ x_i $` → `$x_i$` (currency-safe) while leaving code blocks untouched.

## What's New in 3.1

- **Obsidian / Typora-Ready Markdown (`.md`):** Converts ChatGPT's `\[ ... \]` and `\( ... \)` math into standard `$$...$$` / `$...$` (outside code blocks) and strips ChatGPT generative-UI widget tags (`<box>`, `<grid>`, `<badge>`, `<divider>`, `<icon>`, `<AsyncImage>`, `<list>`, etc.) with proper dedenting so Obsidian renders math and cards cleanly instead of code blocks.
- **Model Responses Only Option:** Optionally exclude your own prompts and export only the model's responses (available in the capture panel and the offline converter).
- **Offline `.md` Fixer:** In Options (`archive.html`), upload any older `.md` archive and click **Download Obsidian-ready .md** to convert math and widget tags offline.

A privacy-first Chrome/Edge (Manifest V3) extension to archive long, virtualized AI conversations from **ChatGPT** (including Projects / Work Mode), **Google Gemini**, **Claude**, **DeepSeek**, **Perplexity**, **Google AI Studio**, and other chat pages into **standalone offline HTML** or **clean Markdown**.

It also includes a 100% local, offline converter (`archive.html` / Extension Options) to turn ChatGPT's exported `conversations.json` or legacy `.md` archives into interactive HTML.

---

## Key Features

- **Direct ChatGPT API Capture (`Fetch Full via API`):**
  - Fetches the full active conversation branch directly from your browser session on `chatgpt.com` / `chat.openai.com` (including Projects / Work Mode) without scrolling.
  - Resolves `content_references` citations cleanly and strips internal `thoughts` / `commentary` blocks.
- **Resilient Virtualized-DOM Auto-Scroll:**
  - Dynamically locates the true message scroll container from message ancestors (never getting stuck on sidebars or code blocks).
  - Locks/restores scroll position during native `Copy` button capture and uses gentle top-nudging + spinner detection so older messages load completely.
  - Automatically falls back to DOM Markdown extraction if a native `Copy` button is unavailable, and preserves collected messages if paused or stopped mid-run.
- **Live Manual Watch (`Live Watch`):**
  - Scroll manually at your own pace while a `MutationObserver` + scroll listener captures messages in exact order and upgrades them via native `Copy` when scrolling pauses.
- **Multi-Platform Support:**
  - Works on ChatGPT (`chatgpt.com`, `chat.openai.com`), Google Gemini (`gemini.google.com`), Claude (`claude.ai`), DeepSeek (`chat.deepseek.com`), Perplexity (`perplexity.ai`), Google AI Studio (`aistudio.google.com`), and generic chat pages.
- **Standalone Offline HTML & Clean Markdown:**
  - Renders headings, syntax-highlighted code blocks, tables, task lists, blockquotes, and math (`$...$`, `$$...$$`, `\(...\)`, `\[...\]`, ```` ```math ````) with automatic RTL/LTR direction detection, search, role filtering, dark/light theme, and print-friendly layout.
  - Handles large archives (> 1.35 MB) smoothly without Chrome URL-length limits.
- **Privacy-First:**
  - Runs **only** when you click the extension icon on the active tab (`activeTab`, `scripting`, `downloads`). No data is sent to any external server.

---

## Installation (Chrome / Edge)

1. Download or clone this repository.
2. Open `chrome://extensions` (or `edge://extensions`).
3. Enable **Developer mode**.
4. Click **Load unpacked** and select the `Chat_Archive_Tool` folder.

---

## Usage

1. Open a conversation on ChatGPT, Gemini, Claude, or another supported LLM page and click the extension icon.
2. Choose one of the capture modes:
   - **Fetch Full via API** *(ChatGPT — fastest and most complete)*
   - **Auto-scroll whole thread** *(all platforms)*
   - **Live Watch (manual scroll)** *(scroll manually while the extension captures)*
3. Click **Download .html** (recommended) or **Download .md**.

To convert existing `.md` archives or ChatGPT's `conversations.json` export offline, open the **Options** page (right-click the extension icon → **Options**, or click the converter button in the panel).

---

## Running Tests

Requires Node.js (v18+ built-in test runner):

```bash
# Unit & integration tests
npm test

# Headless Chrome E2E tests (requires Chrome/Edge installed locally)
npm run test:e2e
```

---

## License

[MIT](LICENSE)
