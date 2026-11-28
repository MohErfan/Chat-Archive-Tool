'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const bridgeSource = fs.readFileSync(path.join(root, 'page-bridge.js'), 'utf8');
const coreSource = fs.readFileSync(path.join(root, 'core.js'), 'utf8');
const domSource = fs.readFileSync(path.join(root, 'dom.js'), 'utf8');
const nativeSource = fs.readFileSync(path.join(root, 'native-copy.js'), 'utf8');
const saveSource = fs.readFileSync(path.join(root, 'save.js'), 'utf8');
const bgSource = fs.readFileSync(path.join(root, 'background.js'), 'utf8');

function setupBridge({ handler, fetchImpl, hostname = 'chatgpt.com', cookie = '' } = {}) {
  const events = new Map();
  const attributes = new Map();
  const copyResults = [];
  const apiResults = [];
  let timer = null;
  let systemWrites = 0;

  const clipboard = {
    writeText: async () => { systemWrites++; },
    write: async () => { systemWrites++; }
  };
  const original = { ...clipboard };

  const scroller = {
    scrollTop: 500,
    scrollLeft: 0,
    isConnected: true,
    parentElement: null
  };
  const button = {
    tagName: 'BUTTON',
    disabled: false,
    blurred: false,
    parentElement: scroller,
    getAttribute: k => (k === 'aria-label' ? 'Copy' : null),
    blur() { this.blurred = true; },
    click: () => {
      // Simulate Chrome jumping scrollTop when button is clicked/focused!
      scroller.scrollTop = 9999;
      doc.activeElement = button;
      if (handler) handler(clipboard);
    }
  };
  const doc = {
    cookie,
    activeElement: null,
    scrollingElement: scroller,
    documentElement: {
      hasAttribute: k => attributes.has(k),
      setAttribute: (k, v) => attributes.set(k, v)
    },
    querySelector: () => button,
    addEventListener: (name, fn) => events.set(name, fn),
    removeEventListener: (name, fn) => { if (events.get(name) === fn) events.delete(name); },
    dispatchEvent: event => {
      if (event.type === 'chat-archive-v3-copy-result') copyResults.push(JSON.parse(event.detail));
      else if (event.type === 'chat-archive-v3-api-result') apiResults.push(JSON.parse(event.detail));
      else return events.get(event.type)?.(event);
    }
  };
  class CustomEvent {
    constructor(type, options) { this.type = type; this.detail = options.detail; }
  }

  vm.runInNewContext(bridgeSource, {
    document: doc,
    location: { hostname },
    navigator: { clipboard },
    fetch: fetchImpl || (async () => ({ ok: false, status: 500 })),
    CustomEvent,
    console,
    setTimeout: fn => { timer = fn; return 1; },
    clearTimeout() {}
  });

  const requestCopy = () => doc.dispatchEvent(new CustomEvent('chat-archive-v3-copy-request', {
    detail: JSON.stringify({ token: '12345678-1234-1234-1234-123456789abc' })
  }));
  const requestApi = conversationId => doc.dispatchEvent(new CustomEvent('chat-archive-v3-api-request', {
    detail: JSON.stringify({ token: '12345678-1234-1234-1234-123456789abc', conversationId })
  }));

  return {
    requestCopy,
    requestApi,
    copyResults,
    apiResults,
    clipboard,
    original,
    scroller,
    button,
    writes: () => systemWrites,
    timeout: () => timer && timer()
  };
}

test('page-bridge captures native Copy without OS clipboard write and restores jumped scrollTop', () => {
  const text = 'متن فارسی\n\n```r\nx <- 1\n```\n\\[x^2\\]';
  const s = setupBridge({ handler: cb => cb.writeText(text) });
  s.requestCopy();
  assert.equal(s.copyResults[0].text, text);
  assert.equal(s.writes(), 0);
  assert.equal(s.clipboard.writeText, s.original.writeText);
  assert.equal(s.clipboard.write, s.original.write);
  assert.equal(s.scroller.scrollTop, 500);
  assert.equal(s.button.blurred, true);
});

test('page-bridge handles rich clipboard items and timeout cleanup', async () => {
  const s1 = setupBridge({
    handler: cb => cb.write([{ types: ['text/plain'], getType: async () => ({ text: async () => '**Rich**' }) }])
  });
  s1.requestCopy();
  await new Promise(r => setImmediate(r));
  assert.equal(s1.copyResults[0].text, '**Rich**');
  assert.equal(s1.writes(), 0);

  const s2 = setupBridge({ handler: () => {} });
  s2.requestCopy();
  s2.timeout();
  assert.ok(s2.copyResults[0].error);
  assert.equal(s2.clipboard.writeText, s2.original.writeText);
  assert.equal(s2.scroller.scrollTop, 500);
});

test('page-bridge API request attaches auth + workspace account and retries without account on 403', async () => {
  const calls = [];
  const s = setupBridge({
    cookie: '_account=ws-123; oai-did=dev-999',
    fetchImpl: async (url, opts) => {
      calls.push({ url, headers: opts?.headers || {} });
      if (url === '/api/auth/session') {
        return { ok: true, status: 200, json: async () => ({ accessToken: 'tok-abc' }) };
      }
      if (opts?.headers?.['ChatGPT-Account-Id']) {
        return { ok: false, status: 403 };
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({ title: 'Work', current_node: 'n1', mapping: { n1: { id: 'n1', parent: null, message: null } } })
      };
    }
  });
  await s.requestApi('conv_abc-123');
  assert.equal(calls.length, 3);
  assert.equal(calls[1].headers.Authorization, 'Bearer tok-abc');
  assert.equal(calls[1].headers['ChatGPT-Account-Id'], 'ws-123');
  assert.equal(calls[1].headers['oai-device-id'], 'dev-999');
  assert.equal(calls[2].headers['ChatGPT-Account-Id'], undefined);
  assert.equal(s.apiResults[0].ok, true);
  assert.equal(s.apiResults[0].conversation.title, 'Work');
});

test('dom.js detectPlatform identifies all supported LLM hosts', () => {
  const ctx = {};
  vm.runInNewContext(domSource, ctx);
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('chatgpt.com'), 'chatgpt');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('chat.openai.com'), 'chatgpt');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('gemini.google.com'), 'gemini');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('claude.ai'), 'claude');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('chat.deepseek.com'), 'deepseek');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('www.perplexity.ai'), 'perplexity');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('aistudio.google.com'), 'aistudio');
  assert.equal(ctx.ChatArchiveDOM.detectPlatform('example.org'), 'generic');
});

test('dom.js findScrollContainer selects message ancestor scroller, never taller sidebar or descendant code block', () => {
  const makeEl = (tag, props = {}) => ({
    nodeType: 1,
    tagName: tag.toUpperCase(),
    id: props.id || '',
    className: props.className || '',
    scrollHeight: props.scrollHeight || 0,
    clientHeight: props.clientHeight || 0,
    clientWidth: props.clientWidth ?? 800,
    scrollTop: 0,
    parentElement: props.parentElement || null,
    getBoundingClientRect: () => ({ width: props.clientWidth ?? 800, height: props.clientHeight || 600 }),
    getClientRects: () => [{}],
    getAttribute: () => null,
    querySelectorAll: () => [],
    contains(other) {
      let cur = other;
      while (cur) {
        if (cur === this) return true;
        cur = cur.parentElement;
      }
      return false;
    }
  });

  const htmlEl = makeEl('html', { scrollHeight: 800, clientHeight: 800 });
  const bodyEl = makeEl('body', { parentElement: htmlEl, scrollHeight: 800, clientHeight: 800 });
  const layoutEl = makeEl('div', { parentElement: bodyEl, scrollHeight: 800, clientHeight: 800 });
  const sidebarEl = makeEl('aside', { id: 'sidebar', parentElement: layoutEl, scrollHeight: 15000, clientHeight: 800, clientWidth: 260 });
  const chatScroller = makeEl('div', { id: 'chat-scroller', parentElement: layoutEl, scrollHeight: 6000, clientHeight: 700, clientWidth: 900 });
  const msgNode = makeEl('div', { id: 'msg1', parentElement: chatScroller, scrollHeight: 200, clientHeight: 200 });
  const codeBlockScroller = makeEl('pre', { id: 'code-pre', parentElement: msgNode, scrollHeight: 3000, clientHeight: 200, clientWidth: 700 });

  const ctx = {
    document: { documentElement: htmlEl, body: bodyEl, scrollingElement: htmlEl },
    getComputedStyle: el => ({
      display: 'block',
      visibility: 'visible',
      overflowY: [sidebarEl, chatScroller, codeBlockScroller].includes(el) ? 'auto' : 'visible'
    })
  };
  vm.runInNewContext(domSource, ctx);
  const chosen = ctx.ChatArchiveDOM.findScrollContainer(bodyEl, [{ node: msgNode, role: 'assistant' }]);
  assert.equal(chosen, chatScroller);
});

test('native-copy.js captureEntry falls back to DOM markdown when Copy button is absent', async () => {
  const ctx = {
    location: { hostname: 'gemini.google.com', pathname: '/app/123', href: 'https://gemini.google.com/app/123' },
    document: { documentElement: {} }
  };
  vm.runInNewContext(coreSource, ctx);
  vm.runInNewContext(domSource, ctx);
  vm.runInNewContext(nativeSource, ctx);

  // Override ChatArchiveDOM.markdown with simple mock element
  const fakeNode = {
    cloneNode: () => ({
      querySelectorAll: () => [],
      nodeType: 1,
      tagName: 'DIV',
      hasAttribute: () => false,
      getAttribute: () => null,
      classList: { contains: () => false },
      childNodes: [{ nodeType: 3, nodeValue: 'User prompt without Copy button' }]
    })
  };
  const res = await ctx.ChatArchiveNative.captureEntry(
    { node: fakeNode, button: null, role: 'user', id: 'user:q1', stable: true, turnIndex: 1, platform: 'gemini' },
    { preferNative: true }
  );
  assert.equal(res.source, 'dom');
  assert.equal(res.text, 'User prompt without Copy button');
  assert.equal(res.id, 'user:q1');
  assert.equal(res.turnIndex, 1);
});

test('native-copy.js scope excludes invisible retained ChatGPT timelines matching SPA navigation', () => {
  const makeRoot = (id, visible) => ({
    nodeType: 1,
    getBoundingClientRect: () => ({ width: visible ? 1000 : 0, height: visible ? 600 : 0 }),
    getClientRects: () => (visible ? [{}] : []),
    querySelectorAll: () => [{ getAttribute: () => id }]
  });
  const old = makeRoot('old', false);
  const current = makeRoot('current', true);
  const wrong = makeRoot('other', true);
  let roots = [old, current];

  const ctx = {
    location: { hostname: 'chatgpt.com', pathname: '/g/project/c/current' },
    document: {
      documentElement: {},
      body: {},
      querySelector: () => null,
      querySelectorAll: sel => (sel === '[data-app-action-timeline-scroll]' ? roots : [])
    },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' })
  };
  vm.runInNewContext(coreSource, ctx);
  vm.runInNewContext(domSource, ctx);
  vm.runInNewContext(nativeSource, ctx);

  assert.equal(ctx.ChatArchiveNative.scope().root, current);
  roots = [old, wrong];
  assert.throws(() => ctx.ChatArchiveNative.scope());
  roots = [current, makeRoot('current', true)];
  assert.throws(() => ctx.ChatArchiveNative.scope());
});

test('background.js uses base64 UTF-8 download URLs, allows multi-LLM origins, rejects path traversal, and retries invalid filenames', async () => {
  function setupBg(downloadImpl) {
    let messageListener;
    const downloadCalls = [];
    let optionsOpened = 0;
    const chrome = {
      runtime: {
        id: 'own-id',
        getURL: p => 'chrome-extension://own-id/' + p,
        openOptionsPage: async () => { optionsOpened++; },
        onMessage: { addListener: fn => { messageListener = fn; } }
      },
      action: { onClicked: { addListener() {} } },
      downloads: {
        download: async arg => {
          downloadCalls.push(arg);
          return downloadImpl(arg, downloadCalls.length);
        }
      }
    };
    vm.runInNewContext(bgSource, { chrome, console, TextEncoder, btoa });
    return {
      downloadCalls,
      optionsOpened: () => optionsOpened,
      send: (message, sender) => new Promise(resolve => {
        const kept = messageListener(message, sender, resolve);
        if (!kept) resolve(undefined);
      })
    };
  }

  // Multi-LLM origin + Persian base64 roundtrip
  const bg1 = setupBg(async () => 42);
  const res1 = await bg1.send(
    { type: 'chat-archive-save', filename: 'گفتگو.html', text: '<h1>سلام دنیا</h1>' },
    { id: 'own-id', url: 'https://gemini.google.com/app/xyz' }
  );
  assert.equal(res1.ok, true);
  assert.ok(bg1.downloadCalls[0].url.startsWith('data:text/html;charset=utf-8;base64,'));
  const decoded = Buffer.from(bg1.downloadCalls[0].url.split(',')[1], 'base64').toString('utf8');
  assert.equal(decoded, '<h1>سلام دنیا</h1>');
  assert.equal(bg1.downloadCalls[0].saveAs, true);

  // Invalid filename retries with ASCII fallback
  const bg2 = setupBg(async (_, count) => {
    if (count === 1) throw new Error('Invalid filename');
    return 99;
  });
  const res2 = await bg2.send(
    { type: 'chat-archive-save', filename: 'bad.md', text: 'ok' },
    { id: 'own-id', url: 'https://chatgpt.com/c/123' }
  );
  assert.equal(res2.ok, true);
  assert.equal(bg2.downloadCalls.length, 2);
  assert.match(bg2.downloadCalls[1].filename, /^Chat_Archive_\d+\.md$/);

  // Path traversal and foreign sender rejected
  const resTraversal = await bg1.send(
    { type: 'chat-archive-save', filename: '../evil.md', text: 'x' },
    { id: 'own-id', url: 'https://chatgpt.com/c/123' }
  );
  assert.equal(resTraversal.ok, false);

  const resForeign = await bg1.send(
    { type: 'chat-archive-save', filename: 'x.md', text: 'x' },
    { id: 'other-ext', url: 'https://chatgpt.com/c/123' }
  );
  assert.equal(resForeign.ok, false);

  // Open options action
  const resOpt = await bg1.send(
    { type: 'chat-archive-open-options' },
    { id: 'own-id', url: 'https://claude.ai/chat/1' }
  );
  assert.equal(resOpt.ok, true);
  assert.equal(bg1.optionsOpened(), 1);
});

test('save.js bypasses extension message channel for large (>1.35 MB) files and uses showSaveFilePicker', async () => {
  let msgSent = 0;
  const pickerCalls = [];
  const ctx = {
    TextEncoder,
    chrome: {
      runtime: {
        id: 'own-id',
        sendMessage: async () => { msgSent++; return { ok: true }; }
      }
    },
    window: {
      showSaveFilePicker: async arg => {
        pickerCalls.push(arg.suggestedName);
        return {
          createWritable: async () => ({
            write: async s => pickerCalls.push(s.length),
            close: async () => pickerCalls.push('closed')
          })
        };
      }
    }
  };
  vm.runInNewContext(saveSource, ctx);

  // Small file uses chrome.runtime.sendMessage
  await ctx.ChatArchiveSave.saveFile('small text', 'small.md');
  assert.equal(msgSent, 1);

  // Huge file (> 1.35 MB) skips sendMessage and uses showSaveFilePicker
  const huge = 'آ'.repeat(800_000); // ~1.6 MB UTF-8
  await ctx.ChatArchiveSave.saveFile(huge, 'huge.html');
  assert.equal(msgSent, 1);
  assert.deepEqual(pickerCalls, ['huge.html', huge.length, 'closed']);
});

test('dom.js entries() sorts Gemini nodes into interleaved DOM order and disambiguates turnIndex', () => {
  const makeMsg = (id, order, text, turnIdx) => ({
    nodeType: 1,
    id,
    order,
    textContent: text,
    getBoundingClientRect: () => ({ width: 500, height: 60 }),
    getClientRects: () => [{}],
    getAttribute: k => (k === 'data-turn-index' ? String(turnIdx) : null),
    closest: () => null,
    contains: () => false,
    compareDocumentPosition: other => (order < other.order ? 4 : order > other.order ? 2 : 0)
  });

  const u1 = makeMsg('u1', 1, 'P1', 1);
  const a1 = makeMsg('a1', 2, 'R1', 1);
  const u2 = makeMsg('u2', 3, 'P2', 2);
  const a2 = makeMsg('a2', 4, 'R2', 2);

  const scope = {
    querySelectorAll: sel => {
      if (sel.includes('user-query')) return [u1, u2];
      if (sel.includes('model-response')) return [a1, a2];
      return [];
    }
  };

  const ctx = {
    location: { hostname: 'gemini.google.com' },
    document: { documentElement: {} },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' })
  };
  vm.runInNewContext(coreSource, ctx);
  vm.runInNewContext(domSource, ctx);

  const list = ctx.ChatArchiveDOM.entries(scope, 'gemini');
  assert.deepEqual(Array.from(list.map(x => x.id)), ['user:u1', 'assistant:a1', 'user:u2', 'assistant:a2']);
  assert.deepEqual(Array.from(list.map(x => x.turnIndex)), [2, 3, 4, 5]);
});

test('dom.js markdown() extracts Gemini code-block language and data-math spans', () => {
  const createNode = (tag, opts = {}) => {
    const attrs = new Map(Object.entries(opts.attrs || {}));
    const classes = new Set(opts.classes || []);
    const node = {
      nodeType: opts.nodeType ?? 1,
      tagName: tag.toUpperCase(),
      nodeValue: opts.nodeValue ?? '',
      childNodes: opts.childNodes || [],
      textContent: opts.textContent ?? '',
      classList: {
        contains: c => classes.has(c),
        [Symbol.iterator]: () => classes.values()
      },
      hasAttribute: k => attrs.has(k),
      getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
      setAttribute: (k, v) => attrs.set(k, String(v)),
      closest: () => null,
      cloneNode: opts.cloneNode,
      ownerDocument: opts.ownerDocument,
      querySelectorAll: opts.querySelectorAll || (() => []),
      querySelector: opts.querySelector || (() => null),
      remove() {},
      replaceWith(rep) {
        if (opts.onReplace) opts.onReplace(rep);
      }
    };
    return node;
  };

  const ctx = { location: { href: 'https://gemini.google.com/app/1' }, document: { documentElement: {} } };
  vm.runInNewContext(coreSource, ctx);
  vm.runInNewContext(domSource, ctx);

  const inlineMath = createNode('span', {
    classes: ['math-inline'],
    attrs: { 'data-math': 'E=mc^2' },
    childNodes: []
  });
  const blockMath = createNode('div', {
    classes: ['math-block'],
    attrs: { 'data-math': '\\sum_{i=1}^n x_i' },
    childNodes: []
  });
  const preEl = createNode('pre', {
    attrs: { 'data-language': 'python' },
    childNodes: [{ nodeType: 3, nodeValue: 'print("ok")' }],
    textContent: 'print("ok")'
  });
  const codeText = createNode('code', { textContent: 'print("ok")', classes: [] });
  const decoSpan = createNode('div', {
    classes: ['code-block-decoration'],
    textContent: 'python',
    cloneNode: () => ({ querySelectorAll: () => [], textContent: 'python' })
  });
  let replacedWith = null;
  const codeBlock = createNode('code-block', {
    querySelector: s => (s === 'pre code' ? codeText : s.includes('.code-block-decoration') ? decoSpan : null),
    onReplace: rep => { replacedWith = rep; }
  });

  const children = [inlineMath, blockMath, preEl];
  const rootClone = createNode('div', {
    childNodes: children,
    ownerDocument: {
      createElement: () => preEl
    },
    querySelectorAll: sel => (sel === 'code-block' ? [codeBlock] : [])
  });
  const rootEl = { cloneNode: () => rootClone };

  const md = ctx.ChatArchiveDOM.markdown(rootEl);
  assert.ok(replacedWith === preEl);
  assert.ok(md.includes('$E=mc^2$'));
  assert.ok(md.includes('$$\n\\sum_{i=1}^n x_i\n$$'));
  assert.ok(md.includes('```python\nprint("ok")\n```'));
});

test('native-copy.js does not steal model-response Copy button for user-query in Gemini conversation-container', () => {
  const copyBtn = {
    tagName: 'BUTTON',
    disabled: false,
    getAttribute: k => (k === 'data-test-id' ? 'copy-button' : null),
    closest: () => null
  };
  const body = {};
  const html = {};
  const containsChain = (rootNode, target) => {
    let cur = target;
    while (cur) {
      if (cur === rootNode) return true;
      cur = cur.parentElement;
    }
    return false;
  };
  const makeBox = (id, parent, opts = {}) => ({
    nodeType: 1,
    id,
    parentElement: parent,
    textContent: opts.text || '',
    getBoundingClientRect: () => ({ width: 500, height: 60 }),
    getClientRects: () => [{}],
    getAttribute: k => (k === 'data-turn-index' ? opts.turnIndex || null : null),
    closest: sel => (sel.includes('user-query') && opts.userQuery ? opts.userQuery : sel.includes('model-response') && opts.modelResponse ? opts.modelResponse : null),
    contains(other) { return containsChain(this, other); },
    compareDocumentPosition: other => ((opts.order || 0) < (other._order || 0) ? 4 : (opts.order || 0) > (other._order || 0) ? 2 : 0),
    querySelectorAll: opts.querySelectorAll || (() => []),
    _order: opts.order || 0
  });

  const convContainer = makeBox('pair-1', body, {
    turnIndex: '1',
    querySelectorAll: sel => (sel.includes('copy-button') ? [copyBtn] : [])
  });
  const userQuery = makeBox('uq-1', convContainer, {
    querySelectorAll: () => []
  });
  const userQueryContent = makeBox('uqc-1', userQuery, {
    text: 'Gemini user prompt',
    userQuery,
    order: 1,
    querySelectorAll: () => []
  });
  const modelResponse = makeBox('mr-1', convContainer, {
    querySelectorAll: sel => (sel.includes('copy-button') ? [copyBtn] : [])
  });
  const messageContent = makeBox('mc-1', modelResponse, {
    text: 'Gemini model reply',
    modelResponse,
    order: 2,
    querySelectorAll: () => []
  });

  const rootScope = makeBox('root', body, {
    querySelectorAll: sel => {
      if (sel.includes('user-query')) return [userQueryContent];
      if (sel.includes('model-response')) return [messageContent];
      return [];
    }
  });

  const ctx = {
    location: { hostname: 'gemini.google.com', pathname: '/app/1' },
    document: { body, documentElement: html },
    getComputedStyle: () => ({ display: 'block', visibility: 'visible' })
  };
  vm.runInNewContext(coreSource, ctx);
  vm.runInNewContext(domSource, ctx);
  vm.runInNewContext(nativeSource, ctx);

  const list = ctx.ChatArchiveNative.entries(rootScope);
  assert.equal(list.length, 2);
  assert.equal(list[0].role, 'user');
  assert.equal(list[0].button, null);
  assert.equal(list[1].role, 'assistant');
  assert.equal(list[1].button, copyBtn);
});
