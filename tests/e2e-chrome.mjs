import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const extRoot = path.resolve(__dirname, '..');

const CHROME_PATH = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

function readExtFile(name) {
  return fs.readFileSync(path.join(extRoot, name), 'utf8');
}

function makeChatGPTPageHtml() {
  return `<!doctype html>
<html lang="en" data-chat-archive-platform="chatgpt" data-chat-archive-test-api="1">
<head>
<meta charset="utf-8">
<title>Mock Virtualized ChatGPT — ChatGPT</title>
<style>
  * { box-sizing: border-box; }
  html, body { margin: 0; height: 100%; overflow: hidden; font-family: sans-serif; }
  .app { display: flex; height: 100vh; width: 100vw; }
  #decoy-sidebar { width: 260px; height: 100vh; overflow-y: auto; background: #f3f4f6; border-right: 1px solid #d1d5db; flex-shrink: 0; }
  .sidebar-inner { height: 12000px; padding: 12px; }
  #chat-scroller { flex: 1; height: 100vh; overflow-y: auto; position: relative; padding: 16px; background: #fff; }
  .turn { border: 1px solid #e5e7eb; border-radius: 10px; padding: 14px; margin: 12px 0; min-height: 150px; }
  .turn pre { max-height: 120px; overflow-y: auto; background: #111827; color: #f8fafc; padding: 10px; }
  .tall-code { height: 2600px; }
  .toolbar { margin-top: 8px; display: flex; gap: 6px; }
  #spinner { padding: 12px; text-align: center; background: #fef3c7; border-radius: 8px; margin-bottom: 10px; font-weight: bold; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<div class="app">
  <aside id="decoy-sidebar"><div class="sidebar-inner">Decoy Sidebar (12000px)</div></aside>
  <main id="chat-scroller" data-app-action-timeline-scroll="1">
    <div id="spinner" role="progressbar" hidden>Loading older messages…</div>
    <div id="top-spacer"></div>
    <div id="turns-host"></div>
    <div id="bottom-spacer"></div>
  </main>
</div>
<script>
(() => {
  // Ensure navigator.clipboard exists in headless http://127.0.0.1
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => {}, write: async () => {} },
      configurable: true
    });
  } else {
    try { navigator.clipboard.writeText = async () => {}; } catch {}
  }

  const TOTAL = 60; // 30 prompts + 30 responses
  const allMessages = [];
  for (let i = 1; i <= TOTAL; i++) {
    const role = i % 2 === 1 ? 'user' : 'assistant';
    const pairIdx = Math.ceil(i / 2);
    const label = role === 'user' ? ('Prompt #' + pairIdx) : ('Response #' + pairIdx);
    const body = label + ' — message index ' + i + ' متن فارسی ' + (i === 58 ? 'with long code block' : '');
    allMessages.push({ index: i, id: 'msg-' + i, role, text: body });
  }

  let loadedStart = 53; // Initially only last 8 messages (53..60) are loaded!
  let loading = false;
  const scroller = document.getElementById('chat-scroller');
  const host = document.getElementById('turns-host');
  const topSpacer = document.getElementById('top-spacer');
  const bottomSpacer = document.getElementById('bottom-spacer');
  const spinner = document.getElementById('spinner');

  const ITEM_EST_HEIGHT = 175;
  let visibleStart = 53;
  let visibleEnd = 60;

  function renderWindow() {
    const loadedCount = TOTAL - loadedStart + 1;
    // Virtualize: keep up to 18 items mounted around scroll window
    const scrollRatio = scroller.scrollHeight > scroller.clientHeight
      ? Math.max(0, Math.min(1, scroller.scrollTop / Math.max(1, scroller.scrollHeight - scroller.clientHeight)))
      : 1;
    const centerOffset = Math.round(scrollRatio * Math.max(0, loadedCount - 1));
    const centerIdx = loadedStart + centerOffset;
    visibleStart = Math.max(loadedStart, centerIdx - 9);
    visibleEnd = Math.min(TOTAL, visibleStart + 17);
    if (visibleEnd - visibleStart < 17) visibleStart = Math.max(loadedStart, visibleEnd - 17);

    topSpacer.style.height = ((visibleStart - loadedStart) * ITEM_EST_HEIGHT) + 'px';
    bottomSpacer.style.height = ((TOTAL - visibleEnd) * ITEM_EST_HEIGHT) + 'px';

    host.innerHTML = '';
    for (let i = visibleStart; i <= visibleEnd; i++) {
      const m = allMessages[i - 1];
      const art = document.createElement('article');
      art.className = 'turn';
      art.setAttribute('data-testid', 'conversation-turn-' + i);
      art.setAttribute('data-chatgpt-selection-conversation-id', 'test-conv-30');
      art.setAttribute('data-chatgpt-selection-message-id', m.id);

      const content = document.createElement('div');
      content.setAttribute('data-message-author-role', m.role);
      content.setAttribute('data-message-id', m.id);
      if (m.role === 'assistant') content.className = 'markdown';
      const p = document.createElement('p');
      p.textContent = m.text;
      content.appendChild(p);

      // Tall scrollable code block inside message 58 to ensure code-block scroller is ignored
      if (i === 58) {
        const pre = document.createElement('pre');
        const code = document.createElement('code');
        code.className = 'language-python';
        code.innerHTML = '<div class="tall-code">print("hello world")</div>';
        pre.appendChild(code);
        content.appendChild(pre);
      }

      art.appendChild(content);

      const toolbar = document.createElement('div');
      toolbar.className = 'toolbar';

      const makeCopyBtn = () => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.setAttribute('aria-label', m.role === 'user' ? 'Copy message' : 'Copy');
        btn.setAttribute('data-testid', 'copy-turn-action-button');
        btn.textContent = 'Copy';
        btn.onclick = () => {
          navigator.clipboard.writeText(m.text);
        };
        return btn;
      };

      // Turn 55 has NO Copy button at all -> tests DOM fallback
      // Turns 50..60 (except 55) have hover-only Copy button -> tests pointerenter trigger
      if (i >= 50 && i <= 60 && i !== 55) {
        art.addEventListener('pointerenter', () => {
          if (!toolbar.querySelector('button')) toolbar.appendChild(makeCopyBtn());
        }, { once: true });
      } else if (i !== 55) {
        toolbar.appendChild(makeCopyBtn());
      }

      art.appendChild(toolbar);
      host.appendChild(art);
    }
  }

  function loadOlderIfNeeded() {
    if (loading || loadedStart <= 1 || scroller.scrollTop > 180) return;
    loading = true;
    spinner.hidden = false;
    setTimeout(() => {
      const prevHeight = scroller.scrollHeight;
      const nextStart = Math.max(1, loadedStart - 14);
      loadedStart = nextStart;
      spinner.hidden = true;
      renderWindow();
      const added = scroller.scrollHeight - prevHeight;
      if (added > 0) scroller.scrollTop += added;
      loading = false;
    }, 180);
  }

  let rafPending = false;
  scroller.addEventListener('scroll', () => {
    loadOlderIfNeeded();
    if (!rafPending) {
      rafPending = true;
      requestAnimationFrame(() => {
        rafPending = false;
        renderWindow();
      });
    }
  });

  renderWindow();
  scroller.scrollTop = scroller.scrollHeight;
  renderWindow();
})();
</script>
</body>
</html>`;
}

function makeChatGPTApiJson() {
  const mapping = {};
  let prevId = null;
  for (let i = 1; i <= 60; i++) {
    const id = 'node-' + i;
    const role = i % 2 === 1 ? 'user' : 'assistant';
    const pairIdx = Math.ceil(i / 2);
    const label = role === 'user' ? ('Prompt #' + pairIdx) : ('Response #' + pairIdx);

    if (i === 4) {
      // Insert an internal hidden thoughts node before node-4
      const thoughtId = 'node-thought';
      mapping[thoughtId] = {
        id: thoughtId,
        parent: prevId,
        message: {
          id: 'm-thought',
          author: { role: 'assistant' },
          channel: 'commentary',
          content: { content_type: 'thoughts', parts: ['Internal reasoning should be skipped'] }
        }
      };
      prevId = thoughtId;
    }

    const parts = i === 10
      ? [label + ' — message index 10 \uE200cite\uE202turn0search1\uE201']
      : [label + ' — message index ' + i];
    const metadata = i === 10
      ? { content_references: [{ matched_text: '\uE200cite\uE202turn0search1\uE201', alt: '([Source](https://example.com))' }] }
      : {};

    mapping[id] = {
      id,
      parent: prevId,
      message: {
        id: 'api-msg-' + i,
        author: { role },
        content: { parts },
        metadata
      }
    };
    prevId = id;
  }
  return {
    title: 'API Mock Conversation',
    conversation_id: 'test-conv-30',
    current_node: prevId,
    mapping
  };
}

function makeGeminiPageHtml() {
  return `<!doctype html>
<html lang="en" data-chat-archive-platform="gemini">
<head>
<meta charset="utf-8">
<title>Mock Gemini Thread — Gemini</title>
<style>
  html, body { margin: 0; height: 100%; overflow: hidden; font-family: sans-serif; }
  infinite-scroller { display: block; height: 100vh; overflow-y: auto; padding: 20px; }
  .conversation-container { border: 1px solid #d1d5db; border-radius: 10px; padding: 14px; margin: 14px 0; min-height: 160px; }
  user-query, model-response { display: block; margin: 8px 0; }
  user-query-content, message-content { display: block; }
  code-block { display: block; border: 1px solid #334155; border-radius: 8px; margin: 8px 0; }
  .code-block-decoration { background: #1e293b; color: #cbd5e1; padding: 4px 10px; font-size: 12px; display: flex; justify-content: space-between; }
  mat-progress-spinner { display: block; padding: 12px; text-align: center; background: #dbeafe; border-radius: 8px; }
  [hidden] { display: none !important; }
</style>
</head>
<body>
<infinite-scroller id="gemini-scroller">
  <mat-progress-spinner id="g-spinner" hidden>Loading Gemini history…</mat-progress-spinner>
  <div id="g-host"></div>
</infinite-scroller>
<script>
(() => {
  if (!navigator.clipboard) {
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText: async () => {}, write: async () => {} },
      configurable: true
    });
  } else {
    try { navigator.clipboard.writeText = async () => {}; } catch {}
  }

  const PAIRS = 16; // 16 user + 16 model = 32 messages
  let loadedPairStart = 14; // Start at bottom with only last 3 pairs (6 messages)
  let loading = false;
  const scroller = document.getElementById('gemini-scroller');
  const host = document.getElementById('g-host');
  const spinner = document.getElementById('g-spinner');

  function renderPairs() {
    host.innerHTML = '';
    for (let p = loadedPairStart; p <= PAIRS; p++) {
      const wrap = document.createElement('div');
      wrap.className = 'conversation-container';
      wrap.id = 'pair-' + p;
      wrap.setAttribute('data-turn-index', String(p));

      // User query WITHOUT Copy button
      const uq = document.createElement('user-query');
      const uqc = document.createElement('user-query-content');
      uqc.textContent = 'Gemini Prompt #' + p;
      uq.appendChild(uqc);
      wrap.appendChild(uq);

      // Model response WITH Copy button, <code-block>, and [data-math]
      const mr = document.createElement('model-response');
      const mc = document.createElement('message-content');
      const respText = 'Gemini Response #' + p + ' text';
      const para = document.createElement('p');
      para.textContent = respText + ' ';
      if (p === 16) {
        const mathSpan = document.createElement('span');
        mathSpan.className = 'math-inline';
        mathSpan.setAttribute('data-math', 'E=mc^2');
        mathSpan.textContent = 'E=mc2';
        para.appendChild(mathSpan);
      }
      mc.appendChild(para);
      if (p === 15) {
        const cb = document.createElement('code-block');
        cb.innerHTML = '<div class="code-block-decoration"><span>python</span><button type="button">Copy</button></div><pre><code>print("gemini")</code></pre>';
        mc.appendChild(cb);
      }
      mr.appendChild(mc);

      const copyWrap = document.createElement('copy-button');
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('data-test-id', 'copy-button');
      btn.textContent = 'Copy';
      btn.onclick = () => {
        let nativeText = respText;
        if (p === 16) nativeText += ' $E=mc^2$';
        if (p === 15) nativeText += '\\n\\n\`\`\`python\\nprint("gemini")\\n\`\`\`';
        navigator.clipboard.writeText(nativeText);
      };
      copyWrap.appendChild(btn);
      mr.appendChild(copyWrap);

      wrap.appendChild(mr);
      host.appendChild(wrap);
    }
  }

  scroller.addEventListener('scroll', () => {
    if (loading || loadedPairStart <= 1 || scroller.scrollTop > 140) return;
    loading = true;
    spinner.hidden = false;
    setTimeout(() => {
      const prevH = scroller.scrollHeight;
      loadedPairStart = Math.max(1, loadedPairStart - 5);
      spinner.hidden = true;
      renderPairs();
      const added = scroller.scrollHeight - prevH;
      if (added > 0) scroller.scrollTop += added;
      loading = false;
    }, 160);
  });

  renderPairs();
  scroller.scrollTop = scroller.scrollHeight;
})();
</script>
</body>
</html>`;
}

class CDPClient {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.nextId = 1;
    this.pending = new Map();
    this.eventListeners = new Map();
  }
  async connect() {
    await new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve, { once: true });
      this.ws.addEventListener('error', reject, { once: true });
    });
    this.ws.addEventListener('message', ev => {
      const msg = JSON.parse(String(ev.data));
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message || JSON.stringify(msg.error)));
        else resolve(msg.result);
      } else if (msg.method) {
        const key = (msg.sessionId || '') + ':' + msg.method;
        const handlers = this.eventListeners.get(key) || [];
        for (const h of handlers) h(msg.params);
      }
    });
  }
  on(method, fn, sessionId = '') {
    const key = sessionId + ':' + method;
    if (!this.eventListeners.has(key)) this.eventListeners.set(key, []);
    this.eventListeners.get(key).push(fn);
  }
  send(method, params = {}, sessionId = undefined) {
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      const payload = { id, method, params };
      if (sessionId) payload.sessionId = sessionId;
      this.ws.send(JSON.stringify(payload));
    });
  }
  close() {
    try { this.ws.close(); } catch {}
  }
}

async function launchChrome() {
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ca-e2e-'));
  const proc = spawn(CHROME_PATH, [
    '--headless=new',
    '--disable-gpu',
    '--no-sandbox',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--user-data-dir=' + userDataDir,
    'about:blank'
  ], { stdio: ['ignore', 'pipe', 'pipe'] });

  const wsUrl = await new Promise((resolve, reject) => {
    let stderr = '';
    const timer = setTimeout(() => reject(new Error('Timed out waiting for Chrome DevTools WS. Stderr:\n' + stderr)), 15000);
    proc.stderr.on('data', chunk => {
      stderr += chunk.toString();
      const m = stderr.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timer);
        resolve(m[1]);
      }
    });
    proc.once('exit', code => {
      clearTimeout(timer);
      reject(new Error('Chrome exited prematurely with code ' + code + '\n' + stderr));
    });
  });

  return { proc, wsUrl, userDataDir };
}

async function evalInPage(cdp, sessionId, expression, awaitPromise = true) {
  const res = await cdp.send('Runtime.evaluate', {
    expression,
    awaitPromise,
    returnByValue: true
  }, sessionId);
  if (res.exceptionDetails) {
    throw new Error('Page evaluation error: ' + JSON.stringify(res.exceptionDetails));
  }
  return res.result?.value;
}

async function injectExtensionIntoPage(cdp, sessionId) {
  // Mock window.__capturedSave so clicking Download in E2E stores the saved file cleanly without native Save dialog
  await evalInPage(cdp, sessionId, `
    window.__capturedSaves = [];
    window.showSaveFilePicker = async ({ suggestedName }) => ({
      createWritable: async () => {
        let buf = '';
        return {
          write: async s => { buf += s; },
          close: async () => { window.__capturedSaves.push({ filename: suggestedName, content: buf }); }
        };
      }
    });
  `, false);

  for (const file of ['page-bridge.js', 'core.js', 'dom.js', 'native-copy.js', 'save.js', 'capture.js']) {
    await evalInPage(cdp, sessionId, readExtFile(file), false);
  }
}

async function waitForPanelCondition(cdp, sessionId, predicateExpr, timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const val = await evalInPage(cdp, sessionId, predicateExpr, false);
    if (val) return val;
    await new Promise(r => setTimeout(r, 250));
  }
  const statusText = await evalInPage(cdp, sessionId, `document.getElementById('chat-archive-panel')?.shadowRoot?.getElementById('status')?.textContent`, false);
  throw new Error('Timed out waiting for condition. Current panel status: ' + statusText);
}

async function main() {
  let renderedHtmlToServe = '<!doctype html><html><body>empty</body></html>';

  const server = http.createServer((req, res) => {
    const urlPath = (req.url || '/').split('?')[0];
    if (urlPath === '/c/test-conv-30') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(makeChatGPTPageHtml());
      return;
    }
    if (urlPath === '/api/auth/session') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ accessToken: 'mock-access-token', account: { id: 'ws-e2e' } }));
      return;
    }
    if (urlPath === '/backend-api/conversation/test-conv-30') {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(makeChatGPTApiJson()));
      return;
    }
    if (urlPath === '/app/gemini-thread') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(makeGeminiPageHtml());
      return;
    }
    if (urlPath === '/rendered.html') {
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end(renderedHtmlToServe);
      return;
    }
    res.writeHead(404);
    res.end('Not found');
  });

  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  const baseUrl = 'http://127.0.0.1:' + port;

  let chrome;
  let cdp;
  try {
    chrome = await launchChrome();
    cdp = new CDPClient(chrome.wsUrl);
    await cdp.connect();

    const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
    await cdp.send('Page.enable', {}, sessionId);
    await cdp.send('Runtime.enable', {}, sessionId);

    const navigateAndWait = async url => {
      const loadPromise = new Promise(resolve => {
        const handler = () => resolve();
        cdp.on('Page.loadEventFired', handler, sessionId);
      });
      await cdp.send('Page.navigate', { url }, sessionId);
      await loadPromise;
      await new Promise(r => setTimeout(r, 200));
    };

    // --- Scenario 1A: Virtualized ChatGPT Auto-Scroll (60 messages) ---
    console.log('Running Scenario 1A: Mock Virtualized ChatGPT Auto-Scroll...');
    await navigateAndWait(baseUrl + '/c/test-conv-30');
    await injectExtensionIntoPage(cdp, sessionId);

    await evalInPage(cdp, sessionId, `
      document.getElementById('chat-archive-panel').shadowRoot.getElementById('start').click();
    `, false);

    await waitForPanelCondition(cdp, sessionId, `(() => {
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      return !sr.getElementById('save').disabled && sr.getElementById('stop').disabled;
    })()`, 45000);

    await evalInPage(cdp, sessionId, `(() => {
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      sr.getElementById('save').click();
      sr.getElementById('saveHtml').click();
    })()`, false);
    await waitForPanelCondition(cdp, sessionId, `window.__capturedSaves.length >= 2`, 5000);

    const res1A = await evalInPage(cdp, sessionId, `({
      saves: window.__capturedSaves,
      sidebarTop: document.getElementById('decoy-sidebar').scrollTop,
      status: document.getElementById('chat-archive-panel').shadowRoot.getElementById('status').textContent
    })`, false);

    assert.equal(res1A.sidebarTop, 0, 'Decoy sidebar must not be scrolled');
    const md1A = res1A.saves.find(s => s.filename.endsWith('.md')).content;
    const html1A = res1A.saves.find(s => s.filename.endsWith('.html')).content;
    renderedHtmlToServe = html1A;

    const blocks1A = md1A.split('='.repeat(78)).map(s => s.trim()).filter(Boolean);
    assert.equal(blocks1A.length, 60, 'Expected 60 messages in ChatGPT Auto-Scroll, got ' + blocks1A.length);
    for (let i = 1; i <= 60; i++) {
      assert.ok(blocks1A[i - 1].includes('message index ' + i), 'Out of order or missing message index ' + i);
    }
    console.log('  PASS Scenario 1A (60/60 messages in exact order, decoy sidebar untouched)');

    // --- Scenario 1B: ChatGPT Direct API ---
    console.log('Running Scenario 1B: Mock ChatGPT Direct API...');
    await evalInPage(cdp, sessionId, `(() => {
      window.__capturedSaves = [];
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      if (sr.getElementById('apiBtn').hidden) throw new Error('API button should be visible on ChatGPT');
      sr.getElementById('apiBtn').click();
    })()`, false);

    await waitForPanelCondition(cdp, sessionId, `(() => {
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      return !sr.getElementById('save').disabled && sr.getElementById('status').textContent.includes('API:60');
    })()`, 10000);

    await evalInPage(cdp, sessionId, `
      document.getElementById('chat-archive-panel').shadowRoot.getElementById('save').click();
    `, false);
    await waitForPanelCondition(cdp, sessionId, `window.__capturedSaves.length >= 1`, 5000);

    const md1B = await evalInPage(cdp, sessionId, `window.__capturedSaves[0].content`, false);
    const blocks1B = md1B.split('='.repeat(78)).map(s => s.trim()).filter(Boolean);
    assert.equal(blocks1B.length, 60, 'API should yield 60 messages (skipping thoughts)');
    assert.ok(!md1B.includes('Internal reasoning should be skipped'), 'Thoughts must be excluded');
    assert.ok(md1B.includes('([Source](https://example.com))'), 'Citation reference should be resolved');
    console.log('  PASS Scenario 1B (60/60 via API, thoughts skipped, citations resolved)');

    // --- Scenario 1C: Live Manual Watch ---
    console.log('Running Scenario 1C: Mock ChatGPT Live Manual Watch...');
    await navigateAndWait(baseUrl + '/c/test-conv-30');
    await injectExtensionIntoPage(cdp, sessionId);
    await evalInPage(cdp, sessionId, `
      document.getElementById('chat-archive-panel').shadowRoot.getElementById('watch').click();
    `, false);

    // Simulate user manually scrolling from bottom up to top, loading all batches
    await evalInPage(cdp, sessionId, `(async () => {
      const scroller = document.getElementById('chat-scroller');
      for (let step = 0; step < 30; step++) {
        const beforeH = scroller.scrollHeight;
        scroller.scrollTop = Math.max(0, scroller.scrollTop - 450);
        await new Promise(r => setTimeout(r, 250));
        if (scroller.scrollTop === 0 && scroller.scrollHeight === beforeH) {
          // settle a moment to ensure lazy loader ran
          await new Promise(r => setTimeout(r, 300));
          if (scroller.scrollTop === 0) break;
        }
      }
      // Also scroll partway down once to ensure everything settled
      await new Promise(r => setTimeout(r, 700));
    })()`, true);

    await evalInPage(cdp, sessionId, `(() => {
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      sr.getElementById('watch').click(); // stop watch
      sr.getElementById('save').click();
    })()`, false);
    await waitForPanelCondition(cdp, sessionId, `window.__capturedSaves.length >= 1`, 5000);

    const md1C = await evalInPage(cdp, sessionId, `window.__capturedSaves[0].content`, false);
    const blocks1C = md1C.split('='.repeat(78)).map(s => s.trim()).filter(Boolean);
    assert.equal(blocks1C.length, 60, 'Expected 60 messages in Live Watch, got ' + blocks1C.length);
    for (let i = 1; i <= 60; i++) {
      assert.ok(blocks1C[i - 1].includes('message index ' + i), 'Live Watch missing/out-of-order message index ' + i);
    }
    console.log('  PASS Scenario 1C (60/60 via manual scroll Live Watch in exact order)');

    // --- Scenario 2: Mock Virtualized Gemini (32 messages) ---
    console.log('Running Scenario 2: Mock Virtualized Gemini Auto-Scroll...');
    await navigateAndWait(baseUrl + '/app/gemini-thread');
    await injectExtensionIntoPage(cdp, sessionId);
    await evalInPage(cdp, sessionId, `
      document.getElementById('chat-archive-panel').shadowRoot.getElementById('start').click();
    `, false);

    await waitForPanelCondition(cdp, sessionId, `(() => {
      const sr = document.getElementById('chat-archive-panel').shadowRoot;
      return !sr.getElementById('save').disabled && sr.getElementById('stop').disabled;
    })()`, 30000);

    await evalInPage(cdp, sessionId, `
      document.getElementById('chat-archive-panel').shadowRoot.getElementById('save').click();
    `, false);
    await waitForPanelCondition(cdp, sessionId, `window.__capturedSaves.length >= 1`, 5000);

    const md2 = await evalInPage(cdp, sessionId, `window.__capturedSaves[0].content`, false);
    const blocks2 = md2.split('='.repeat(78)).map(s => s.trim()).filter(Boolean);
    assert.equal(blocks2.length, 32, 'Expected 32 messages in Gemini Auto-Scroll, got ' + blocks2.length);
    for (let p = 1; p <= 16; p++) {
      assert.ok(blocks2[(p - 1) * 2].includes('Gemini Prompt #' + p), 'Missing Gemini Prompt #' + p);
      assert.ok(blocks2[(p - 1) * 2 + 1].includes('Gemini Response #' + p), 'Missing Gemini Response #' + p);
    }
    assert.ok(md2.includes('```python\nprint("gemini")\n```'), 'Gemini code block must be preserved');
    console.log('  PASS Scenario 2 (32/32 Gemini messages in exact order)');

    // --- Scenario 3: Standalone Offline HTML Interactivity & Zero Console Errors ---
    console.log('Running Scenario 3: Standalone Offline HTML Interactive Verification...');
    const consoleErrors = [];
    const pageExceptions = [];
    cdp.on('Runtime.consoleAPICalled', params => {
      if (params.type === 'error') consoleErrors.push(params);
    }, sessionId);
    cdp.on('Runtime.exceptionThrown', params => {
      pageExceptions.push(params);
    }, sessionId);

    await navigateAndWait(baseUrl + '/rendered.html');
    const htmlChecks = await evalInPage(cdp, sessionId, `(() => {
      const cards = document.querySelectorAll('.turn-card').length;
      const search = document.getElementById('searchInput');
      search.value = 'message index 25';
      search.dispatchEvent(new Event('input'));
      const afterSearchVisible = [...document.querySelectorAll('.turn-card')].filter(c => c.style.display !== 'none').length;
      const countText = document.getElementById('searchCount').textContent;

      search.value = '';
      search.dispatchEvent(new Event('input'));
      filterRole('user');
      const afterRoleVisible = [...document.querySelectorAll('.turn-card')].filter(c => c.style.display !== 'none').length;

      toggleTheme();
      const theme = document.documentElement.getAttribute('data-theme');

      const firstBtn = document.querySelectorAll('.turn-card .action-btn')[1];
      toggleRawView(firstBtn);
      const rawHiddenAfterToggle = document.querySelector('.turn-card .turn-raw').hidden;

      // Test exportFullMarkdown executes cleanly without throwing
      exportFullMarkdown();

      return { cards, afterSearchVisible, countText, afterRoleVisible, theme, rawHiddenAfterToggle };
    })()`, false);

    assert.equal(consoleErrors.length, 0, 'Console errors found: ' + JSON.stringify(consoleErrors));
    assert.equal(pageExceptions.length, 0, 'Page exceptions found: ' + JSON.stringify(pageExceptions));
    assert.equal(htmlChecks.cards, 60);
    assert.equal(htmlChecks.afterSearchVisible, 1);
    assert.ok(htmlChecks.countText.includes('1'));
    assert.equal(htmlChecks.afterRoleVisible, 30);
    assert.equal(htmlChecks.theme, 'dark');
    assert.equal(htmlChecks.rawHiddenAfterToggle, false);
    console.log('  PASS Scenario 3 (Standalone HTML works offline with 0 errors)');

    console.log('\nALL E2E SCENARIOS PASSED!');
  } finally {
    if (cdp) cdp.close();
    if (chrome?.proc) {
      try { chrome.proc.kill('SIGKILL'); } catch {}
    }
    if (chrome?.userDataDir) {
      try { fs.rmSync(chrome.userDataDir, { recursive: true, force: true }); } catch {}
    }
    server.close();
  }
}

main().catch(err => {
  console.error(err);
  process.exitCode = 1;
});
