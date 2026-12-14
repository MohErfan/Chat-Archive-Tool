'use strict';

function utf8ToBase64(text) {
  const bytes = new TextEncoder().encode(text);
  const chunks = [];
  for (let i = 0; i < bytes.length; i += 0x8000) {
    chunks.push(String.fromCharCode(...bytes.subarray(i, i + 0x8000)));
  }
  return btoa(chunks.join(''));
}

function isAuthorizedSender(sender) {
  if (!sender || sender.id !== chrome.runtime.id) return false;
  const senderUrl = sender.url || '';
  if (senderUrl.startsWith(chrome.runtime.getURL(''))) return true;
  return /^https?:\/\//i.test(senderUrl);
}

chrome.action.onClicked.addListener(async tab => {
  if (!tab?.id || !/^https?:\/\//i.test(tab.url || '')) {
    await chrome.runtime.openOptionsPage();
    return;
  }
  try {
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      world: 'MAIN',
      files: ['page-bridge.js']
    });
    await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      files: ['core.js', 'dom.js', 'native-copy.js', 'save.js', 'capture.js']
    });
  } catch (error) {
    console.error('Chat Archive could not inject into tab:', error);
    await chrome.runtime.openOptionsPage();
  }
});

chrome.runtime.onMessage.addListener((message, sender, respond) => {
  if (!message || !['chat-archive-save', 'chat-archive-open-options', 'chat-archive-fetch-image'].includes(message.type)) {
    return;
  }
  (async () => {
    if (!isAuthorizedSender(sender)) {
      respond({ ok: false, error: 'صفحهٔ فرستنده مجاز نیست.' });
      return;
    }

    if (message.type === 'chat-archive-fetch-image') {
      const targetUrl = typeof message.url === 'string' ? message.url : '';
      if (!/^https:\/\/(images\.openai\.com|[^/]*\.oaiusercontent\.com|lh3\.googleusercontent\.com)\//i.test(targetUrl)) {
        respond({ ok: false, error: 'Image host not allowed.' });
        return;
      }
      try {
        const res = await fetch(targetUrl);
        if (!res.ok) { respond({ ok: false, error: 'HTTP ' + res.status }); return; }
        const mime = (res.headers.get('content-type') || 'image/png').split(';')[0].trim();
        if (!/^image\//i.test(mime)) { respond({ ok: false, error: 'Not an image' }); return; }
        const buf = new Uint8Array(await res.arrayBuffer());
        if (!buf.length || buf.length > 12_000_000) { respond({ ok: false, error: 'Invalid size' }); return; }
        let bin = '';
        for (let i = 0; i < buf.length; i += 0x8000) {
          bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
        }
        respond({ ok: true, dataUrl: 'data:' + mime + ';base64,' + btoa(bin) });
      } catch (error) {
        respond({ ok: false, error: error?.message || String(error) });
      }
      return;
    }

    if (message.type === 'chat-archive-open-options') {
      try {
        await chrome.runtime.openOptionsPage();
        respond({ ok: true });
      } catch (error) {
        respond({ ok: false, error: error?.message || String(error) });
      }
      return;
    }

    if (
      typeof message.text !== 'string' ||
      typeof message.filename !== 'string' ||
      !/\.(md|json|html)$/i.test(message.filename) ||
      /[\\/]/.test(message.filename)
    ) {
      respond({ ok: false, error: 'درخواست ذخیره معتبر نیست.' });
      return;
    }

    const lower = message.filename.toLowerCase();
    const ext = lower.endsWith('.json') ? '.json' : (lower.endsWith('.html') ? '.html' : '.md');
    const mime = ext === '.json' ? 'application/json' : (ext === '.html' ? 'text/html' : 'text/markdown');
    const url = 'data:' + mime + ';charset=utf-8;base64,' + utf8ToBase64(message.text);

    try {
      const downloadId = await chrome.downloads.download({
        url,
        filename: message.filename,
        saveAs: true
      });
      respond({ ok: true, downloadId });
    } catch (error) {
      const msg = error?.message || String(error);
      if (/invalid filename/i.test(msg)) {
        try {
          const fallbackName = 'Chat_Archive_' + Date.now() + ext;
          const retryId = await chrome.downloads.download({
            url,
            filename: fallbackName,
            saveAs: true
          });
          respond({ ok: true, downloadId: retryId });
          return;
        } catch (retryError) {
          respond({ ok: false, error: retryError?.message || String(retryError) });
          return;
        }
      }
      respond({ ok: false, error: msg });
    }
  })();
  return true;
});
