// Runs in the page's MAIN world. Handles:
// 1. Safe native Copy interception without touching the system clipboard or jumping scroll.
// 2. Same-origin ChatGPT conversation API fetch when the user clicks API export.
(() => {
  'use strict';
  const GUARD_ATTR = 'data-chat-archive-bridge-v3';
  if (document.documentElement.hasAttribute(GUARD_ATTR)) return;
  document.documentElement.setAttribute(GUARD_ATTR, '');

  let copyBusy = false;

  function snapshotScroll(el) {
    const snapshots = [];
    const seen = new Set();
    let cur = el;
    while (cur) {
      if (!seen.has(cur) && typeof cur.scrollTop === 'number') {
        seen.add(cur);
        snapshots.push({ el: cur, top: cur.scrollTop, left: cur.scrollLeft || 0 });
      }
      cur = cur.parentElement;
    }
    const se = document.scrollingElement;
    if (se && !seen.has(se) && typeof se.scrollTop === 'number') {
      snapshots.push({ el: se, top: se.scrollTop, left: se.scrollLeft || 0 });
    }
    return snapshots;
  }

  function restoreScroll(snapshots, targetButton) {
    try {
      if (targetButton && document.activeElement === targetButton && typeof targetButton.blur === 'function') {
        targetButton.blur();
      }
    } catch {}
    for (const s of snapshots) {
      try {
        if (s.el && (s.el.isConnected === undefined || s.el.isConnected)) {
          if (Math.abs(s.el.scrollTop - s.top) > 1) s.el.scrollTop = s.top;
          if (typeof s.el.scrollLeft === 'number' && Math.abs(s.el.scrollLeft - s.left) > 1) s.el.scrollLeft = s.left;
        }
      } catch {}
    }
  }

  document.addEventListener('chat-archive-v3-copy-request', event => {
    let request;
    try { request = JSON.parse(event.detail); } catch { return; }
    const token = request?.token;
    if (!/^[a-f0-9-]{36}$/i.test(token || '')) return;

    const reply = data => document.dispatchEvent(
      new CustomEvent('chat-archive-v3-copy-result', { detail: JSON.stringify({ token, ...data }) })
    );

    if (copyBusy) {
      reply({ error: 'Another Copy operation is still running.' });
      return;
    }

    const button = document.querySelector('[data-chat-archive-copy-target="' + token + '"]');
    const isButtonLike = button && (button.tagName === 'BUTTON' || button.getAttribute('role') === 'button');
    const isDisabled = !button || button.disabled || button.getAttribute('aria-disabled') === 'true';
    if (!isButtonLike || isDisabled) {
      reply({ error: 'The native message Copy button is unavailable.' });
      return;
    }

    copyBusy = true;
    const clipboard = navigator.clipboard;
    const originalText = clipboard?.writeText;
    const originalWrite = clipboard?.write;
    const scrollSnapshots = snapshotScroll(button);
    let done = false;
    let timer;

    const finish = data => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      try {
        if (clipboard?.writeText === captureText) clipboard.writeText = originalText;
        if (clipboard?.write === captureItems) clipboard.write = originalWrite;
      } catch {}
      document.removeEventListener('copy', copyEvent);
      restoreScroll(scrollSnapshots, button);
      copyBusy = false;
      reply(data);
    };

    const captureText = text => {
      finish(typeof text === 'string' && text.length ? { text } : { error: 'Native Copy returned empty text.' });
      return Promise.resolve();
    };

    const captureItems = async items => {
      try {
        const item = Array.from(items).find(x => x.types.includes('text/plain'));
        if (!item) throw new Error('Native Copy did not provide plain text.');
        const blob = await item.getType('text/plain');
        captureText(await blob.text());
      } catch (error) {
        finish({ error: error?.message || String(error) });
      }
    };

    const copyEvent = e => {
      const text = e.clipboardData?.getData('text/plain');
      if (text) {
        e.preventDefault();
        finish({ text });
      }
    };

    try {
      if (!clipboard || typeof originalText !== 'function') {
        throw new Error('Native clipboard writing is unavailable on this page.');
      }
      clipboard.writeText = captureText;
      if (originalWrite) clipboard.write = captureItems;
      if (clipboard.writeText !== captureText) {
        throw new Error('Cannot capture native Copy output.');
      }
      document.addEventListener('copy', copyEvent);
      timer = setTimeout(() => finish({ error: 'Native Copy did not return text within 3.5 seconds.' }), 3500);
      button.click();
      restoreScroll(scrollSnapshots, button);
    } catch (error) {
      finish({ error: error?.message || String(error) });
    }
  });

  function getCookie(name) {
    try {
      const prefix = name + '=';
      const parts = String(document.cookie || '').split(';');
      for (const part of parts) {
        const trimmed = part.trim();
        if (trimmed.startsWith(prefix)) {
          return decodeURIComponent(trimmed.slice(prefix.length));
        }
      }
    } catch {}
    return '';
  }

  function isChatGPTHost() {
    const host = String(location.hostname || '');
    if (/(^|\.)chatgpt\.com$|^chat\.openai\.com$/i.test(host)) return true;
    if (/^(localhost|127\.0\.0\.1)$/i.test(host) && document.documentElement.hasAttribute('data-chat-archive-test-api')) {
      return true;
    }
    return false;
  }

  document.addEventListener('chat-archive-v3-api-request', async event => {
    let request;
    try { request = JSON.parse(event.detail); } catch { return; }
    const token = request?.token;
    const conversationId = request?.conversationId;
    if (!/^[a-f0-9-]{36}$/i.test(token || '')) return;

    const reply = data => document.dispatchEvent(
      new CustomEvent('chat-archive-v3-api-result', { detail: JSON.stringify({ token, ...data }) })
    );

    if (!isChatGPTHost()) {
      reply({ ok: false, status: 400, error: 'دریافت مستقیم API فقط در ChatGPT فعال است.' });
      return;
    }
    if (!/^[a-zA-Z0-9_-]{4,128}$/.test(conversationId || '')) {
      reply({ ok: false, status: 400, error: 'شناسهٔ گفت‌وگو معتبر نیست.' });
      return;
    }

    try {
      const sessionRes = await fetch('/api/auth/session', { credentials: 'include' });
      if (!sessionRes.ok) {
        reply({ ok: false, status: sessionRes.status, error: 'دریافت نشست کاربری ممکن نشد (HTTP ' + sessionRes.status + ').' });
        return;
      }
      const session = await sessionRes.json();
      const accessToken = session?.accessToken;
      if (!accessToken) {
        reply({ ok: false, status: 401, error: 'توکن نشست ChatGPT در دسترس نیست؛ ممکن است نیاز به ورود یا رفرش صفحه باشد.' });
        return;
      }

      const headers = {
        Authorization: 'Bearer ' + accessToken,
        Accept: 'application/json'
      };
      const oaiDid = getCookie('oai-did');
      if (oaiDid) headers['oai-device-id'] = oaiDid;

      const cookieAccount = getCookie('_account');
      const sessionAccount = session?.account?.id;
      const accountId = (cookieAccount && cookieAccount !== 'personal')
        ? cookieAccount
        : ((sessionAccount && sessionAccount !== 'personal') ? sessionAccount : '');
      if (accountId) headers['ChatGPT-Account-Id'] = accountId;

      const endpoint = '/backend-api/conversation/' + encodeURIComponent(conversationId);
      let convRes = await fetch(endpoint, { credentials: 'include', headers });
      if (!convRes.ok && accountId && (convRes.status === 403 || convRes.status === 404)) {
        const retryHeaders = { ...headers };
        delete retryHeaders['ChatGPT-Account-Id'];
        convRes = await fetch(endpoint, { credentials: 'include', headers: retryHeaders });
      }

      if (!convRes.ok) {
        reply({ ok: false, status: convRes.status, error: 'پاسخ API گفت‌وگو ناموفق بود (HTTP ' + convRes.status + '). از اسکرول خودکار یا ضبط زنده استفاده کن.' });
        return;
      }

      const conversation = await convRes.json();
      if (!conversation || typeof conversation.mapping !== 'object') {
        reply({ ok: false, status: 500, error: 'ساختار mapping در پاسخ API یافت نشد.' });
        return;
      }
      reply({ ok: true, conversation });
    } catch (error) {
      reply({ ok: false, status: 0, error: 'خطا در ارتباط با API صفحه: ' + (error?.message || String(error)) });
    }
  });
})();
