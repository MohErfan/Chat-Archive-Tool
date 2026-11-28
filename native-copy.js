(function (root) {
  'use strict';

  function conversationId(scopeEl = document) {
    if (typeof location !== 'undefined') {
      const m = String(location.pathname || '').match(/\/c\/([^/?#]+)/);
      if (m) return m[1];
    }
    try {
      const els = [...scopeEl.querySelectorAll('[data-chatgpt-selection-conversation-id]')];
      const ids = new Set(els.map(n => n.getAttribute('data-chatgpt-selection-conversation-id')).filter(Boolean));
      if (ids.size === 1) return [...ids][0];
    } catch {}
    return null;
  }

  function scope() {
    const platform = ChatArchiveDOM.detectPlatform();
    const urlConvId = typeof location !== 'undefined'
      ? (String(location.pathname || '').match(/\/c\/([^/?#]+)/)?.[1] || null)
      : null;

    if (platform === 'chatgpt' && urlConvId) {
      const timelines = [...document.querySelectorAll('[data-app-action-timeline-scroll]')].filter(el =>
        ChatArchiveDOM.isVisible(el)
      );
      const precise = timelines.filter(el => {
        const ids = new Set(
          [...el.querySelectorAll('[data-chatgpt-selection-conversation-id]')]
            .map(n => n.getAttribute('data-chatgpt-selection-conversation-id'))
            .filter(Boolean)
        );
        return ids.size === 1 && ids.has(urlConvId);
      });
      if (precise.length === 1) {
        return { root: precise[0], conversationId: urlConvId, platform };
      }
      if (timelines.length) {
        throw new Error('شناسهٔ گفت‌وگوی قابل‌مشاهده هنوز تأیید نشده؛ منتظر بارگذاری صفحه بمان و دوباره شروع کن.');
      }
    }

    const found = ChatArchiveDOM.entries(document, platform);
    if (found.length) {
      const container = ChatArchiveDOM.findScrollContainer(document, found);
      return { root: container || document.querySelector('main') || document.body, conversationId: urlConvId || conversationId(), platform };
    }

    const fallbackRoot = document.querySelector('main') || document.body || document.documentElement;
    return { root: fallbackRoot, conversationId: urlConvId || conversationId(), platform };
  }

  function copySelectorFor(platform, role) {
    switch (platform) {
      case 'chatgpt':
        return role === 'user'
          ? 'button[aria-label="Copy message"]'
          : 'button[data-testid="copy-turn-action-button"],button[aria-label="Copy"]';
      case 'gemini':
        return 'button[data-test-id="copy-button"],copy-button button,button[aria-label="Copy"],button[aria-label*="Copy response" i],button[aria-label*="Copy prompt" i]';
      case 'claude':
        return 'button[data-testid="action-bar-copy"],button[aria-label="Copy"]';
      default:
        return 'button[data-testid="copy-button"],button[aria-label="Copy"],button[aria-label="Copy message"],button[aria-label="Copy response"]';
    }
  }

  function isMessageCopyButton(btn) {
    if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return false;
    if (typeof btn.closest === 'function' && btn.closest('pre,code,code-block,[data-code-block],.code-card')) return false;
    const label = (btn.getAttribute('aria-label') || '').trim();
    if (/^copy code$/i.test(label)) return false;
    return true;
  }

  function findCopyButton(node, role, rootEl, platform = ChatArchiveDOM.detectPlatform(), used = null, allEntries = null) {
    const baseSelector = copySelectorFor(platform, role);
    const roleBoundary = platform === 'gemini' && typeof node.closest === 'function'
      ? node.closest(role === 'user' ? 'user-query,[data-test-id="user-query"]' : 'model-response,[data-test-id="model-response"]')
      : null;
    const containsNode = (anc, target) => (typeof anc.contains === 'function' ? anc.contains(target) : false);
    let ancestor = node;
    while (ancestor && ancestor !== rootEl && ancestor !== document.body && ancestor !== document.documentElement) {
      let selector = baseSelector;
      if (ancestor !== node && Array.isArray(allEntries)) {
        if (allEntries.some(other => other.node !== node && other.role === role && containsNode(ancestor, other.node))) {
          break;
        }
        const hasOpposite = allEntries.some(other => other.node !== node && other.role !== role && containsNode(ancestor, other.node));
        if (hasOpposite) {
          if (platform !== 'chatgpt') break;
          selector = role === 'user' ? 'button[aria-label="Copy message"]' : 'button[aria-label="Copy"]';
        }
      }
      let matches = [];
      try {
        matches = [...ancestor.querySelectorAll(selector)].filter(isMessageCopyButton);
      } catch {}
      if (matches.length === 1) {
        const candidate = matches[0];
        if (used && used.has(candidate)) return null;
        return candidate;
      }
      if (matches.length > 1) return null;
      if (roleBoundary && ancestor === roleBoundary) break;
      ancestor = ancestor.parentElement;
    }
    return null;
  }

  function entries(rootEl) {
    let resolvedRoot = rootEl;
    let platform = ChatArchiveDOM.detectPlatform();
    if (!resolvedRoot) {
      const sc = scope();
      resolvedRoot = sc.root;
      platform = sc.platform;
    }
    const found = ChatArchiveDOM.entries(resolvedRoot, platform);
    const used = new Set();
    return found.map(item => {
      const button = findCopyButton(item.node, item.role, resolvedRoot, platform, used, found);
      if (button) used.add(button);
      return {
        node: item.node,
        button,
        role: item.role,
        id: item.id,
        stable: Boolean(item.stable),
        turnIndex: item.turnIndex,
        platform
      };
    });
  }

  function copyViaBridge(button) {
    return new Promise((resolve, reject) => {
      if (!button) {
        reject(new Error('دکمهٔ Copy پیام در دسترس نیست.'));
        return;
      }
      const token = crypto.randomUUID();
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        document.removeEventListener('chat-archive-v3-copy-result', receive);
        if (button.getAttribute('data-chat-archive-copy-target') === token) {
          button.removeAttribute('data-chat-archive-copy-target');
        }
      };
      const receive = event => {
        let result;
        try { result = JSON.parse(event.detail); } catch { return; }
        if (result.token !== token) return;
        cleanup();
        if (result.error || typeof result.text !== 'string' || !result.text.length) {
          reject(new Error(result.error || 'Copy متن خالی برگرداند.'));
        } else {
          resolve(result.text);
        }
      };
      document.addEventListener('chat-archive-v3-copy-result', receive);
      button.setAttribute('data-chat-archive-copy-target', token);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error('ارتباط با Copy صفحه برقرار نشد.'));
      }, 4500);
      document.dispatchEvent(new CustomEvent('chat-archive-v3-copy-request', { detail: JSON.stringify({ token }) }));
    });
  }

  async function captureEntry(entry, { preferNative = true, rootEl = null } = {}) {
    if (!entry || !entry.node) return null;
    const platform = entry.platform || ChatArchiveDOM.detectPlatform();
    let button = entry.button;

    if (preferNative) {
      if (!button && platform === 'chatgpt') {
        const hoverTarget = entry.node.closest?.('article, [data-turn-key], [data-content-search-unit-key]') || entry.node;
        try {
          hoverTarget.dispatchEvent(new MouseEvent('pointerenter', { bubbles: true }));
          hoverTarget.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          hoverTarget.dispatchEvent(new MouseEvent('mouseenter', { bubbles: false }));
        } catch {}
        const scopeRoot = rootEl || document.body;
        let allEntries = null;
        try { allEntries = ChatArchiveDOM.entries(scopeRoot, platform); } catch {}
        button = findCopyButton(entry.node, entry.role, hoverTarget.parentElement || scopeRoot, platform, null, allEntries);
      }
      if (button) {
        try {
          const text = await copyViaBridge(button);
          if (typeof text === 'string' && text.length) {
            return {
              id: entry.id,
              role: entry.role,
              text,
              stable: Boolean(entry.stable),
              turnIndex: entry.turnIndex,
              source: 'native-copy'
            };
          }
        } catch {
          // Fall back gracefully to DOM Markdown extraction
        }
      }
    }

    const domText = ChatArchiveDOM.markdown(entry.node);
    if (!domText || !domText.trim()) return null;
    return {
      id: entry.id,
      role: entry.role,
      text: domText,
      stable: Boolean(entry.stable),
      turnIndex: entry.turnIndex,
      source: 'dom'
    };
  }

  async function copy(entry) {
    const res = await captureEntry(entry, { preferNative: true });
    if (!res) throw new Error('متن پیام خالی است.');
    return res;
  }

  function fetchConversationAPI(convId) {
    return new Promise((resolve, reject) => {
      const targetId = convId || conversationId();
      if (!targetId) {
        reject(new Error('شناسهٔ گفت‌وگو در آدرس صفحه یافت نشد.'));
        return;
      }
      const token = crypto.randomUUID();
      let timer;
      const cleanup = () => {
        clearTimeout(timer);
        document.removeEventListener('chat-archive-v3-api-result', receive);
      };
      const receive = event => {
        let res;
        try { res = JSON.parse(event.detail); } catch { return; }
        if (res.token !== token) return;
        cleanup();
        if (!res.ok || !res.conversation) {
          reject(new Error(res.error || 'دریافت گفت‌وگو از API ناموفق بود.'));
          return;
        }
        try {
          const extracted = ChatArchive.fromConversation(res.conversation);
          resolve({
            ...extracted,
            source: 'ChatGPT API'
          });
        } catch (err) {
          reject(err);
        }
      };
      document.addEventListener('chat-archive-v3-api-result', receive);
      timer = setTimeout(() => {
        cleanup();
        reject(new Error('پاسخی از پل ارتباطی صفحه دریافت نشد؛ صفحه را Refresh و افزونه را دوباره باز کن.'));
      }, 15000);
      document.dispatchEvent(new CustomEvent('chat-archive-v3-api-request', {
        detail: JSON.stringify({ token, conversationId: targetId })
      }));
    });
  }

  function render(messages) {
    return messages.map(message =>
      '='.repeat(78) + '\n\n' + (message.role === 'user' ? 'Prompt:' : 'Response:') + '\n\n' + message.text
    ).join('\n\n');
  }

  const api = {
    conversationId,
    scope,
    entries,
    findCopyButton,
    copyViaBridge,
    captureEntry,
    copy,
    fetchConversationAPI,
    render,
    isScrollableEl: (...args) => ChatArchiveDOM.isScrollableEl(...args),
    scrollCandidates: (...args) => ChatArchiveDOM.scrollCandidates(...args),
    scrollInfo: (...args) => ChatArchiveDOM.scrollInfo(...args)
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChatArchiveNative = api;
})(globalThis);
