(function (root) {
  'use strict';

  const PLATFORMS = ['chatgpt', 'gemini', 'claude', 'deepseek', 'perplexity', 'aistudio', 'generic'];

  function detectPlatform(hostname) {
    const host = String(hostname ?? (typeof location !== 'undefined' ? location.hostname : '')).toLowerCase();
    if (/(^|\.)chatgpt\.com$|^chat\.openai\.com$/.test(host)) return 'chatgpt';
    if (/(^|\.)gemini\.google\.com$/.test(host)) return 'gemini';
    if (/(^|\.)claude\.ai$/.test(host)) return 'claude';
    if (/(^|\.)deepseek\.com$/.test(host)) return 'deepseek';
    if (/(^|\.)perplexity\.ai$/.test(host)) return 'perplexity';
    if (/(^|\.)aistudio\.google\.com$/.test(host)) return 'aistudio';
    if (/^(localhost|127\.0\.0\.1)$/.test(host) && typeof document !== 'undefined') {
      const override = document.documentElement?.getAttribute?.('data-chat-archive-platform');
      if (override && PLATFORMS.includes(override)) return override;
    }
    return 'generic';
  }

  function isVisible(el) {
    if (!el || el.nodeType !== 1) return false;
    if (typeof getComputedStyle === 'function') {
      try {
        const cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') return false;
      } catch {}
    }
    if (typeof el.getClientRects === 'function' && el.getClientRects().length === 0) return false;
    if (typeof el.getBoundingClientRect === 'function') {
      const rect = el.getBoundingClientRect();
      if (rect && (rect.width <= 0 || rect.height <= 0)) return false;
    }
    return true;
  }

  function hash(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
    return (h >>> 0).toString(36);
  }

  function extractCodeBlockLang(codeBlockEl, codeEl) {
    if (codeEl?.classList) {
      const cls = [...codeEl.classList].find(c => c.startsWith('language-'));
      if (cls) return cls.slice(9);
    }
    const attrLang = codeBlockEl.getAttribute?.('data-language') || codeEl?.getAttribute?.('data-language');
    if (attrLang) return attrLang;
    const deco = codeBlockEl.querySelector?.('.code-block-decoration, .code-header, [data-testid="code-language"]');
    if (deco) {
      const cloned = deco.cloneNode(true);
      cloned.querySelectorAll?.('button, svg, mat-icon').forEach(x => x.remove());
      const firstWord = (cloned.textContent || '').trim().split(/\s+/)[0];
      if (firstWord && !/^copy$/i.test(firstWord)) return firstWord;
    }
    return '';
  }

  function markdown(element) {
    const clone = element.cloneNode(true);
    clone.querySelectorAll('button[aria-label^="Open preview of "]').forEach(n => {
      const label = n.getAttribute('aria-label').replace(/^Open preview of /, '');
      n.replaceWith(clone.ownerDocument.createTextNode('[Attached source: ' + label + ']'));
    });

    // Normalize Gemini <code-block> before stripping buttons inside .code-block-decoration
    clone.querySelectorAll('code-block').forEach(cb => {
      const codeEl = cb.querySelector('pre code') || cb.querySelector('pre') || cb.querySelector('code');
      if (!codeEl) return;
      const lang = extractCodeBlockLang(cb, codeEl);
      const pre = clone.ownerDocument.createElement('pre');
      pre.setAttribute('data-language', lang);
      pre.textContent = codeEl.textContent || '';
      cb.replaceWith(pre);
    });

    clone.querySelectorAll(
      'script,style,button,svg,nav,mat-icon,tts-control,message-actions,response-footer,model-thoughts,copy-button,[data-code-block-controls],[data-test-id="thoughts-header"],[aria-hidden="true"],[role="tooltip"]'
    ).forEach(n => n.remove());

    function convert(n, depth = 0) {
      if (n.nodeType === 3) return n.nodeValue;
      if (n.nodeType !== 1) return '';
      const tag = n.tagName.toLowerCase();

      if (n.hasAttribute('data-math-source')) {
        const latex = n.getAttribute('data-math-source');
        return n.getAttribute('data-math-display') === 'true'
          ? '\n\n$$\n' + latex + '\n$$\n\n'
          : '$' + latex + '$';
      }
      if (n.hasAttribute('data-math')) {
        const latex = n.getAttribute('data-math');
        if (latex) {
          return n.classList.contains('math-block')
            ? '\n\n$$\n' + latex + '\n$$\n\n'
            : '$' + latex + '$';
        }
      }
      if (n.hasAttribute('data-code-block')) {
        const source = n.querySelector('[data-code-block-source]');
        if (source) {
          return ChatArchive.fence(
            source.textContent,
            n.querySelector('[data-language]')?.getAttribute('data-language') || ''
          );
        }
      }
      if (n.classList.contains('katex')) {
        const latex = n.querySelector('annotation[encoding="application/x-tex"]')?.textContent;
        if (latex) return n.closest('.katex-display') ? '\n\n$$\n' + latex + '\n$$\n\n' : '$' + latex + '$';
      }
      if (tag === 'pre' || n.hasAttribute('data-code-block-source')) {
        const code = n.querySelector('code') || n;
        const lang = [...(code.classList || [])].find(c => c.startsWith('language-'))?.slice(9) ||
          n.dataset?.language ||
          n.getAttribute('data-language') ||
          n.closest('[data-language]')?.getAttribute('data-language') || '';
        return ChatArchive.fence(code.textContent, lang);
      }
      if (tag === 'code' || n.getAttribute('data-markdown-copy') === 'inline-code') {
        const ticks = '`'.repeat(Math.max(1, ...(n.textContent.match(/`+/g) || []).map(s => s.length + 1)));
        return ticks + (n.textContent.includes('`') ? ' ' : '') + n.textContent + (n.textContent.includes('`') ? ' ' : '') + ticks;
      }
      if (tag === 'table') {
        const rows = [...n.querySelectorAll('tr')].map(tr =>
          [...tr.children]
            .filter(c => ['TH', 'TD'].includes(c.tagName))
            .map(c => [...c.childNodes].map(x => convert(x)).join('').trim().replace(/\n+/g, '<br>').replace(/\|/g, '\\|'))
        );
        if (!rows.length) return '';
        const width = Math.max(...rows.map(r => r.length));
        const row = r => '| ' + Array.from({ length: width }, (_, i) => r[i] || '').join(' | ') + ' |';
        return '\n\n' + row(rows[0]) + '\n' + row(Array(width).fill('---')) + '\n' + rows.slice(1).map(row).join('\n') + '\n\n';
      }
      if (tag === 'ul' || tag === 'ol') {
        const start = Number(n.getAttribute('start')) || 1;
        return '\n' + [...n.children].filter(c => c.tagName === 'LI').map((li, i) => {
          const value = [...li.childNodes].map(c => convert(c, depth + 1)).join('').trim();
          const marker = tag === 'ol' ? (start + i) + '. ' : '- ';
          return '  '.repeat(depth) + marker + value;
        }).join('\n') + '\n';
      }
      if (tag === 'img') {
        const alt = n.getAttribute('alt') || 'image';
        const src = n.getAttribute('src') || '';
        if (/^https?:\/\//.test(src)) {
          return '![' + alt.replace(/\]/g, '\\]') + '](' + encodeURI(src).replace(/\(/g, '%28').replace(/\)/g, '%29') + ')';
        }
        return '[Image: ' + alt + ' — original file not included]';
      }
      const inner = [...n.childNodes].map(c => convert(c, depth)).join('');
      if (tag === 'a') {
        const href = n.getAttribute('href');
        if (!href) return inner;
        let parsed;
        try { parsed = new URL(href, typeof location !== 'undefined' ? location.href : 'https://localhost/'); } catch { return inner; }
        if (!['https:', 'http:', 'mailto:'].includes(parsed.protocol)) return inner;
        const url = parsed.href.replace(/\(/g, '%28').replace(/\)/g, '%29');
        return '[' + inner.trim().replace(/\]/g, '\\]') + '](' + url + ')';
      }
      if (tag === 'br') return '\n';
      if (tag === 'hr') return '\n\n---\n\n';
      if (/^h[1-6]$/.test(tag)) return '\n\n' + '#'.repeat(Number(tag[1])) + ' ' + inner.trim() + '\n\n';
      if (tag === 'strong' || tag === 'b') return '**' + inner + '**';
      if (tag === 'em' || tag === 'i') return '*' + inner + '*';
      if (tag === 'del' || tag === 's') return '~~' + inner + '~~';
      if (tag === 'blockquote') return '\n\n' + inner.trim().split('\n').map(l => '> ' + l).join('\n') + '\n\n';
      if (['p', 'div', 'section', 'article', 'details', 'summary'].includes(tag)) return '\n\n' + inner.trim() + '\n\n';
      return inner;
    }
    return convert(clone).trim();
  }

  function utf8BytesToBase64(text) {
    const bytes = new TextEncoder().encode(String(text ?? ''));
    let bin = '';
    for (let i = 0; i < bytes.length; i += 0x8000) {
      bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
    }
    return btoa(bin);
  }

  async function imageToDataUrl(img) {
    if (!img) return null;
    const src = img.currentSrc || img.getAttribute('src') || img.src || '';
    if (!src) return null;
    if (/^data:image\//i.test(src)) return src;
    try {
      if (img.complete && img.naturalWidth > 0 && img.naturalHeight > 0) {
        const c = document.createElement('canvas');
        c.width = img.naturalWidth;
        c.height = img.naturalHeight;
        const ctx = c.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          return c.toDataURL('image/png');
        }
      }
    } catch {}
    if (typeof fetch === 'function' && typeof FileReader !== 'undefined') {
      try {
        const res = await fetch(src, { credentials: 'include' });
        if (res.ok) {
          const blob = await res.blob();
          if (blob && blob.size > 0 && blob.size <= 12_000_000) {
            return await new Promise((resolve, reject) => {
              const r = new FileReader();
              r.onload = () => resolve(typeof r.result === 'string' ? r.result : null);
              r.onerror = () => reject(r.error);
              r.readAsDataURL(blob);
            });
          }
        }
      } catch {}
    }
    if (typeof chrome !== 'undefined' && chrome.runtime?.id && chrome.runtime?.sendMessage && /^https?:\/\//i.test(src)) {
      try {
        const res = await chrome.runtime.sendMessage({ type: 'chat-archive-fetch-image', url: src });
        if (res?.ok && typeof res.dataUrl === 'string' && res.dataUrl.startsWith('data:image/')) {
          return res.dataUrl;
        }
      } catch {}
    }
    return null;
  }

  function svgToDataUrl(svgEl) {
    try {
      const clone = svgEl.cloneNode(true);
      if (!clone.getAttribute('xmlns')) clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
      const rect = typeof svgEl.getBoundingClientRect === 'function' ? svgEl.getBoundingClientRect() : null;
      if (rect && rect.width > 0 && rect.height > 0) {
        if (!clone.getAttribute('width')) clone.setAttribute('width', String(Math.round(rect.width)));
        if (!clone.getAttribute('height')) clone.setAttribute('height', String(Math.round(rect.height)));
      }
      const xml = typeof XMLSerializer !== 'undefined' ? new XMLSerializer().serializeToString(clone) : (clone.outerHTML || '');
      if (!xml) return null;
      return 'data:image/svg+xml;base64,' + utf8BytesToBase64(xml);
    } catch {
      return null;
    }
  }

  async function captureVisual(element) {
    if (!element || typeof element.cloneNode !== 'function') return { html: '', media: [] };
    const clone = element.cloneNode(true);
    const media = [];
    const seenDataUrls = new Set();

    const liveCanvases = typeof element.querySelectorAll === 'function' ? [...element.querySelectorAll('canvas')] : [];
    const cloneCanvases = typeof clone.querySelectorAll === 'function' ? [...clone.querySelectorAll('canvas')] : [];
    for (let i = 0; i < Math.min(liveCanvases.length, cloneCanvases.length); i++) {
      const lc = liveCanvases[i];
      const cc = cloneCanvases[i];
      try {
        if (lc.width > 0 && lc.height > 0) {
          const dataUrl = lc.toDataURL('image/png');
          if (dataUrl && dataUrl.startsWith('data:image/')) {
            const img = clone.ownerDocument.createElement('img');
            img.src = dataUrl;
            img.alt = lc.getAttribute('aria-label') || 'Chart';
            img.className = 'captured-media';
            cc.replaceWith(img);
            if (!seenDataUrls.has(dataUrl)) {
              seenDataUrls.add(dataUrl);
              media.push({ dataUrl, alt: img.alt });
            }
          }
        }
      } catch {}
    }

    const liveImgs = typeof element.querySelectorAll === 'function' ? [...element.querySelectorAll('img')] : [];
    const cloneImgs = typeof clone.querySelectorAll === 'function' ? [...clone.querySelectorAll('img')] : [];
    for (let i = 0; i < Math.min(liveImgs.length, cloneImgs.length); i++) {
      const li = liveImgs[i];
      const ci = cloneImgs[i];
      if (ci.classList?.contains('captured-media')) continue;
      if (typeof li.closest === 'function' && li.closest('button[aria-label*="avatar" i], [data-testid*="avatar" i], [data-d-component="favicon"]')) continue;
      const src = li.currentSrc || li.getAttribute('src') || li.src || '';
      if (/google\.com\/s2\/favicons/i.test(src)) continue;
      const w = li.naturalWidth || (typeof li.getBoundingClientRect === 'function' ? li.getBoundingClientRect().width : 0);
      const h = li.naturalHeight || (typeof li.getBoundingClientRect === 'function' ? li.getBoundingClientRect().height : 0);
      if (w > 0 && h > 0 && w < 36 && h < 36) continue;
      const alt = (li.getAttribute('alt') || 'Image').trim() || 'Image';
      const dataUrl = await imageToDataUrl(li);
      if (dataUrl) {
        ci.setAttribute('src', dataUrl);
        ci.removeAttribute('srcset');
        ci.classList?.add('captured-media');
        if (!seenDataUrls.has(dataUrl)) {
          seenDataUrls.add(dataUrl);
          media.push({ dataUrl, alt });
        }
      } else if (/^https?:\/\//i.test(src) && !seenDataUrls.has(src)) {
        seenDataUrls.add(src);
        media.push({ url: src, alt });
      }
    }

    const liveSvgs = typeof element.querySelectorAll === 'function' ? [...element.querySelectorAll('svg')] : [];
    const cloneSvgs = typeof clone.querySelectorAll === 'function' ? [...clone.querySelectorAll('svg')] : [];
    for (let i = 0; i < Math.min(liveSvgs.length, cloneSvgs.length); i++) {
      const ls = liveSvgs[i];
      const cs = cloneSvgs[i];
      const inBtn = typeof ls.closest === 'function' && Boolean(ls.closest('button, nav, [data-code-block-controls]'));
      const rect = typeof ls.getBoundingClientRect === 'function' ? ls.getBoundingClientRect() : { width: 0, height: 0 };
      const vb = (ls.getAttribute('viewBox') || '').trim().split(/[\s,]+/).map(Number);
      const vbW = vb.length === 4 && Number.isFinite(vb[2]) ? vb[2] : 0;
      const vbH = vb.length === 4 && Number.isFinite(vb[3]) ? vb[3] : 0;
      const effW = Math.max(rect.width, vbW, Number(ls.getAttribute('width')) || 0);
      const effH = Math.max(rect.height, vbH, Number(ls.getAttribute('height')) || 0);
      const isMeaningful = !inBtn && (effW >= 48 || effH >= 48 || Boolean(ls.closest?.('.mermaid, [data-chart], figure')));
      if (!isMeaningful) {
        cs.remove();
        continue;
      }
      if (effW >= 80 && effH >= 60) {
        const dataUrl = svgToDataUrl(ls);
        if (dataUrl && !seenDataUrls.has(dataUrl)) {
          seenDataUrls.add(dataUrl);
          media.push({ dataUrl, alt: ls.getAttribute('aria-label') || 'Diagram' });
        }
      }
    }

    clone.querySelectorAll('h1,h2,h3,h4,h5,h6,[class~="sr-only"]').forEach(h => {
      if (/^(You said|You|ChatGPT said|ChatGPT|Assistant|شما گفتید|شما|دستیار گفت|دستیار)\s*[:：]?$/i.test(h.textContent.trim())) h.remove();
    });
    clone.querySelectorAll('button[aria-label^="Open preview of "]').forEach(n => {
      const label = n.getAttribute('aria-label').replace(/^Open preview of /, '');
      const badge = clone.ownerDocument.createElement('span');
      badge.className = 'attached-badge';
      badge.textContent = '[پیوست: ' + label + ']';
      n.replaceWith(badge);
    });
    clone.querySelectorAll('pre').forEach(pre => {
      const codeEl = pre.querySelector('code') || pre;
      const lang = [...(codeEl.classList || [])].find(c => c.startsWith('language-'))?.slice(9) ||
        pre.getAttribute('data-language') ||
        pre.closest('[data-language]')?.getAttribute('data-language') || 'code';
      const rawCode = codeEl.textContent || '';
      const wrapper = clone.ownerDocument.createElement('div');
      wrapper.className = 'code-card';
      wrapper.setAttribute('dir', 'ltr');
      wrapper.innerHTML =
        '<div class="code-header"><span class="code-lang">' + ChatArchive.escapeHtml(lang) + '</span>' +
        '<button type="button" class="copy-code-btn" onclick="copyCodeBlock(this)">Copy code</button></div>' +
        '<pre><code>' + (typeof ChatArchive.highlightCode === 'function' ? ChatArchive.highlightCode(rawCode, lang) : ChatArchive.escapeHtml(rawCode)) + '</code></pre>';
      const outerCodeBlock = pre.closest('[data-code-block]');
      if (outerCodeBlock && clone.contains(outerCodeBlock)) outerCodeBlock.replaceWith(wrapper);
      else pre.replaceWith(wrapper);
    });
    clone.querySelectorAll('script,style,button:not(.copy-code-btn),nav,[data-code-block-controls],[role="tooltip"],[data-d-image-loading],[data-d-component="loading-block"]').forEach(n => n.remove());
    clone.querySelectorAll('table').forEach(tbl => {
      if (!tbl.parentElement || !tbl.parentElement.classList.contains('table-wrap')) {
        const wrap = clone.ownerDocument.createElement('div');
        wrap.className = 'table-wrap';
        tbl.replaceWith(wrap);
        wrap.appendChild(tbl);
      }
    });
    clone.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th').forEach(el => {
      if (!el.hasAttribute('dir')) el.setAttribute('dir', ChatArchive.detectDir(el.textContent || ''));
    });
    return { html: clone.innerHTML.trim(), media };
  }

  function collectPageStyles() {
    if (typeof document === 'undefined' || !document.styleSheets) return '';
    const rules = [];
    const walk = ruleList => {
      if (!ruleList) return;
      for (const rule of [...ruleList]) {
        if (rule.cssRules && rule.cssRules.length && !rule.selectorText) {
          walk(rule.cssRules);
          continue;
        }
        const isKatexSelector = typeof rule.selectorText === 'string' && rule.selectorText.includes('.katex');
        const isFontFace = rule.type === 5;
        if (!isKatexSelector && !isFontFace) continue;
        const css = rule.cssText || '';
        if (css.length > 4000) continue;
        if (isKatexSelector || /KaTeX/i.test(css)) {
          rules.push(css);
        }
      }
    };
    for (const sheet of [...document.styleSheets]) {
      try { walk(sheet.cssRules); } catch {}
    }
    return rules.join('\n');
  }

  function cleanHTML(element) {
    if (!element || typeof element.cloneNode !== 'function') return '';
    const clone = element.cloneNode(true);
    clone.querySelectorAll('h1,h2,h3,h4,h5,h6,[class~="sr-only"]').forEach(h => {
      if (/^(You said|You|ChatGPT said|ChatGPT|Assistant|شما گفتید|شما|دستیار گفت|دستیار)\s*[:：]?$/i.test(h.textContent.trim())) h.remove();
    });
    clone.querySelectorAll('button[aria-label^="Open preview of "]').forEach(n => {
      const label = n.getAttribute('aria-label').replace(/^Open preview of /, '');
      const badge = clone.ownerDocument.createElement('span');
      badge.className = 'attached-badge';
      badge.textContent = '[پیوست: ' + label + ']';
      n.replaceWith(badge);
    });
    clone.querySelectorAll('pre').forEach(pre => {
      const codeEl = pre.querySelector('code') || pre;
      const lang = [...(codeEl.classList || [])].find(c => c.startsWith('language-'))?.slice(9) ||
        pre.getAttribute('data-language') ||
        pre.closest('[data-language]')?.getAttribute('data-language') || 'code';
      const rawCode = codeEl.textContent || '';
      const wrapper = clone.ownerDocument.createElement('div');
      wrapper.className = 'code-card';
      wrapper.setAttribute('dir', 'ltr');
      wrapper.innerHTML =
        '<div class="code-header"><span class="code-lang">' + ChatArchive.escapeHtml(lang) + '</span>' +
        '<button type="button" class="copy-code-btn" onclick="copyCodeBlock(this)">Copy code</button></div>' +
        '<pre><code>' + (typeof ChatArchive.highlightCode === 'function' ? ChatArchive.highlightCode(rawCode, lang) : ChatArchive.escapeHtml(rawCode)) + '</code></pre>';
      const outerCodeBlock = pre.closest('[data-code-block]');
      if (outerCodeBlock && clone.contains(outerCodeBlock)) outerCodeBlock.replaceWith(wrapper);
      else pre.replaceWith(wrapper);
    });
    clone.querySelectorAll('script,style,button:not(.copy-code-btn),svg,nav,[data-code-block-controls],[role="tooltip"]').forEach(n => n.remove());
    clone.querySelectorAll('table').forEach(tbl => {
      if (!tbl.parentElement || !tbl.parentElement.classList.contains('table-wrap')) {
        const wrap = clone.ownerDocument.createElement('div');
        wrap.className = 'table-wrap';
        tbl.replaceWith(wrap);
        wrap.appendChild(tbl);
      }
    });
    clone.querySelectorAll('p,li,h1,h2,h3,h4,h5,h6,blockquote,td,th').forEach(el => {
      if (!el.hasAttribute('dir')) el.setAttribute('dir', ChatArchive.detectDir(el.textContent || ''));
    });
    return clone.innerHTML.trim();
  }

  const roleAttributes = ['data-message-author-role', 'data-turn', 'data-author-role', 'data-author', 'data-conversation-role'];
  const explicitSelectors = roleAttributes.flatMap(a => ['user', 'assistant'].map(r => '[' + a + '="' + r + '"]')).join(',') +
    ',[data-user-message-bubble],[data-markdown-text-style="assistant-message"]';
  const turnSelector = 'article[data-testid^="conversation-turn"],article[data-turn-id],[id^="conversation-turn-"],[data-turn-key],[data-content-search-turn-key]';

  function normalizeRole(val) {
    const v = String(val || '').toLowerCase();
    if (['user', 'human'].includes(v)) return 'user';
    if (['assistant', 'model', 'bot', 'ai'].includes(v)) return 'assistant';
    return null;
  }

  function explicitRole(n) {
    for (const a of roleAttributes) {
      const r = normalizeRole(n.getAttribute(a));
      if (r) return r;
    }
    if (n.hasAttribute('data-user-message-bubble') && n.getAttribute('data-user-message-bubble') !== 'false') return 'user';
    if (n.getAttribute('data-markdown-text-style') === 'assistant-message') return 'assistant';
    return null;
  }

  function roleOf(n) {
    const direct = explicitRole(n);
    if (direct) return direct;
    const labels = [...n.querySelectorAll('h1,h2,h3,h4,h5,h6,[class~="sr-only"]')].map(h => h.textContent.trim());
    if (labels.some(t => /^(You said|You|شما گفتید|شما)\s*[:：]$/i.test(t))) return 'user';
    if (labels.some(t => /^(ChatGPT said|ChatGPT|Assistant|دستیار گفت|دستیار)\s*[:：]$/i.test(t))) return 'assistant';
    return null;
  }

  function dedupeCandidates(candidates) {
    const seen = [];
    for (const c of candidates) {
      if (!c || !c.node || !c.role) continue;
      if (!isVisible(c.node)) continue;
      if (!seen.some(other => other.node === c.node && other.role === c.role)) {
        seen.push(c);
      }
    }
    const filtered = seen.filter(e => !seen.some(other => other !== e && e.node.contains(other.node) && e.role === other.role));
    filtered.sort((a, b) => {
      if (a.node === b.node) return 0;
      if (typeof a.node.compareDocumentPosition === 'function') {
        const pos = a.node.compareDocumentPosition(b.node);
        if (pos & 4) return -1;
        if (pos & 2) return 1;
      }
      return 0;
    });
    return filtered;
  }

  function collectChatGPT(scope) {
    const raw = [...scope.querySelectorAll(explicitSelectors + ',' + turnSelector)].map(n => {
      const role = roleOf(n);
      if (/^H[1-6]$/.test(n.tagName) && role) {
        const unit = n.closest('[data-content-search-unit-key]') || n.parentElement;
        const body = role === 'assistant'
          ? unit?.querySelector('[data-markdown-text-style="assistant-message"]')
          : unit?.querySelector('[data-user-message-bubble]');
        if (body) return { node: body, role };
        if (unit && unit.textContent.trim() !== n.textContent.trim()) return { node: unit, role };
        return null;
      }
      return { node: n, role };
    });
    return dedupeCandidates(raw).map(({ node, role }) => {
      const unit = node.closest('[data-content-search-unit-key]');
      const turn = node.closest(turnSelector);
      const rawId =
        node.getAttribute('data-message-id') ||
        node.closest('[data-message-id]')?.getAttribute('data-message-id') ||
        node.getAttribute('data-chatgpt-selection-message-id') ||
        node.closest('[data-chatgpt-selection-message-id]')?.getAttribute('data-chatgpt-selection-message-id') ||
        node.closest('[data-chatgpt-search-message-ids]')?.getAttribute('data-chatgpt-search-message-ids')?.split(' ')[0] ||
        unit?.getAttribute('data-content-search-unit-key') ||
        turn?.getAttribute('data-turn-key') ||
        turn?.getAttribute('data-content-search-turn-key') ||
        node.getAttribute('data-turn-id') ||
        turn?.getAttribute('data-turn-id') ||
        turn?.getAttribute('data-testid') ||
        turn?.id;
      const testId = turn?.getAttribute('data-testid') || '';
      const turnMatch = testId.match(/^conversation-turn-(\d+)$/) || (node.getAttribute('data-turn-index') || '').match(/^(\d+)$/);
      const turnIndex = turnMatch ? Number.parseInt(turnMatch[1], 10) : undefined;
      return { node, role, id: rawId ? role + ':' + rawId : null, stable: Boolean(rawId), turnIndex };
    });
  }

  function fallbackId(node, role) {
    const txt = (node.textContent || '').trim();
    const raw =
      node.getAttribute('data-message-id') ||
      node.getAttribute('data-turn-id') ||
      node.id ||
      node.closest('[data-message-id]')?.getAttribute('data-message-id') ||
      node.closest('.conversation-container[id]')?.id;
    if (raw) return { id: role + ':' + raw, stable: true };
    return { id: role + ':h:' + hash(txt.slice(0, 800) + ':' + txt.length), stable: false };
  }

  function collectGemini(scope) {
    const raw = [];
    scope.querySelectorAll('user-query-content, user-query, [data-test-id="user-query"]').forEach(n => raw.push({ node: n, role: 'user' }));
    scope.querySelectorAll('message-content, model-response, [data-test-id="model-response"]').forEach(n => {
      if (n.closest('model-thoughts')) return;
      raw.push({ node: n, role: 'assistant' });
    });
    return dedupeCandidates(raw).map(({ node, role }) => {
      const container = node.closest('.conversation-container, [data-turn-index]');
      const idxAttr = container?.getAttribute('data-turn-index') || node.getAttribute('data-turn-index');
      const turnIndex = idxAttr && /^\d+$/.test(idxAttr) ? Number.parseInt(idxAttr, 10) * 2 + (role === 'assistant' ? 1 : 0) : undefined;
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable, turnIndex };
    });
  }

  function collectClaude(scope) {
    const raw = [];
    scope.querySelectorAll('[data-testid="user-message"], .font-user-message').forEach(n => raw.push({ node: n, role: 'user' }));
    scope.querySelectorAll('[data-testid="assistant-message"], .font-claude-message, .font-claude-response, .standard-markdown').forEach(n => {
      if (n.closest('[data-testid="user-message"]')) return;
      raw.push({ node: n, role: 'assistant' });
    });
    return dedupeCandidates(raw).map(({ node, role }) => {
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable };
    });
  }

  function collectDeepSeek(scope) {
    const raw = [];
    scope.querySelectorAll('[data-role="user"], [data-message-author-role="user"], .ds-message').forEach(n => {
      if (n.querySelector('.ds-markdown')) return;
      raw.push({ node: n, role: 'user' });
    });
    scope.querySelectorAll('.ds-markdown, [data-role="assistant"], [data-message-author-role="assistant"]').forEach(n => {
      raw.push({ node: n, role: 'assistant' });
    });
    return dedupeCandidates(raw).map(({ node, role }) => {
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable };
    });
  }

  function collectPerplexity(scope) {
    const raw = [];
    scope.querySelectorAll('[data-testid="thread-title"], .query-text, h1').forEach(n => raw.push({ node: n, role: 'user' }));
    scope.querySelectorAll('[id^="markdown-content-"], .prose').forEach(n => raw.push({ node: n, role: 'assistant' }));
    return dedupeCandidates(raw).map(({ node, role }) => {
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable };
    });
  }

  function collectAIStudio(scope) {
    const raw = [];
    scope.querySelectorAll('[data-turn-role="User"], .user-prompt-container').forEach(n => raw.push({ node: n, role: 'user' }));
    scope.querySelectorAll('[data-turn-role="Model"], .model-prompt-container').forEach(n => raw.push({ node: n, role: 'assistant' }));
    return dedupeCandidates(raw).map(({ node, role }) => {
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable };
    });
  }

  function collectGeneric(scope) {
    const raw = [];
    scope.querySelectorAll('[data-message-author-role], [data-role="user"], [data-role="assistant"], [data-author-role], [data-author], [data-turn]').forEach(n => {
      const r = normalizeRole(
        n.getAttribute('data-message-author-role') ||
        n.getAttribute('data-role') ||
        n.getAttribute('data-author-role') ||
        n.getAttribute('data-author') ||
        n.getAttribute('data-turn')
      );
      if (r) raw.push({ node: n, role: r });
    });
    if (!raw.length) {
      scope.querySelectorAll('article, .markdown, .prose').forEach(n => {
        const r = roleOf(n) || 'assistant';
        raw.push({ node: n, role: r });
      });
    }
    return dedupeCandidates(raw).map(({ node, role }) => {
      const meta = fallbackId(node, role);
      return { node, role, id: meta.id, stable: meta.stable };
    });
  }

  function entries(scope = document, platform = detectPlatform()) {
    let list;
    switch (platform) {
      case 'chatgpt': list = collectChatGPT(scope); break;
      case 'gemini': list = collectGemini(scope); break;
      case 'claude': list = collectClaude(scope); break;
      case 'deepseek': list = collectDeepSeek(scope); break;
      case 'perplexity': list = collectPerplexity(scope); break;
      case 'aistudio': list = collectAIStudio(scope); break;
      default: list = collectGeneric(scope); break;
    }
    // Cross-platform fallback on generic/unknown structures inside ChatGPT Work/Canvas or updated UIs
    if (!list.length && platform !== 'generic') {
      list = collectGeneric(scope);
    }
    return list;
  }

  function read(scope = document) {
    const found = entries(scope);
    const occurrences = new Map();
    return found.map(({ node: n, role, id: entryId, stable, turnIndex }) => {
      const prepared = n.cloneNode(true);
      prepared.querySelectorAll('h1,h2,h3,h4,h5,h6,[class~="sr-only"]').forEach(h => {
        if (/^(You said|You|ChatGPT said|ChatGPT|Assistant|شما گفتید|شما|دستیار گفت|دستیار)\s*[:：]?$/i.test(h.textContent.trim())) h.remove();
      });
      const blocks = [...prepared.querySelectorAll('.markdown')].filter(b => !b.parentElement.closest('.markdown'));
      const text = blocks.length ? blocks.map(markdown).join('\n\n') : markdown(prepared);
      const html = cleanHTML(n);
      const key = role + ':' + hash(text);
      const occurrence = occurrences.get(key) || 0;
      occurrences.set(key, occurrence + 1);
      const id = entryId || (key + ':' + occurrence);
      return { id, role, text, html, stable: Boolean(stable), turnIndex, source: 'dom' };
    }).filter(m => m.text.trim());
  }

  function isScrollableEl(el) {
    if (!el || el.nodeType !== 1) return false;
    if (!(el.scrollHeight > el.clientHeight + 4)) return false;
    const se = typeof document !== 'undefined' ? document.scrollingElement : null;
    const isRootScroll = el === se || el === document?.documentElement || el === document?.body;
    if (!isRootScroll) {
      if ((el.clientWidth > 0 && el.clientWidth < 200) || (el.clientHeight > 0 && el.clientHeight < 150)) {
        return false;
      }
      let oy = '';
      try { oy = getComputedStyle(el).overflowY; } catch { return false; }
      return /(auto|scroll|overlay)/.test(oy);
    }
    return true;
  }

  function ancestorDepth(el) {
    let d = 0, cur = el;
    while (cur && cur.parentElement) { d++; cur = cur.parentElement; }
    return d;
  }

  function scrollCandidates(rootEl, entryList) {
    const list = Array.isArray(entryList) && entryList.length
      ? entryList
      : entries(rootEl || document);
    const counts = new Map();
    for (const item of list) {
      let cur = item.node?.parentElement;
      const visitedForNode = new Set();
      while (cur && cur.nodeType === 1) {
        if (!visitedForNode.has(cur) && isScrollableEl(cur)) {
          visitedForNode.add(cur);
          counts.set(cur, (counts.get(cur) || 0) + 1);
        }
        cur = cur.parentElement;
      }
    }
    if (rootEl && isScrollableEl(rootEl) && !counts.has(rootEl)) {
      counts.set(rootEl, 0);
    }
    const se = typeof document !== 'undefined' ? document.scrollingElement : null;
    if (se && isScrollableEl(se) && !counts.has(se)) {
      counts.set(se, list.length ? 0 : 0);
    }
    const ranked = [...counts.entries()].sort((a, b) => {
      if (b[1] !== a[1]) return b[1] - a[1];
      const depthDiff = ancestorDepth(b[0]) - ancestorDepth(a[0]);
      if (depthDiff !== 0) return depthDiff;
      return (b[0].scrollHeight - b[0].clientHeight) - (a[0].scrollHeight - a[0].clientHeight);
    }).map(x => x[0]);

    if (!ranked.length && se) ranked.push(se);
    return ranked;
  }

  function findScrollContainer(rootEl, entryList) {
    const list = scrollCandidates(rootEl, entryList);
    return list[0] || document.scrollingElement || document.documentElement;
  }

  function scrollInfo(el) {
    if (!el || el.nodeType !== 1) return null;
    let oy = '';
    try { oy = getComputedStyle(el).overflowY; } catch {}
    return {
      tag: el.tagName.toLowerCase(),
      id: el.id || '',
      classes: String(el.className || '').slice(0, 120),
      overflowY: oy,
      scrollHeight: el.scrollHeight,
      clientHeight: el.clientHeight,
      clientWidth: el.clientWidth,
      scrollTop: Math.round(el.scrollTop),
      scrollableRange: el.scrollHeight - el.clientHeight
    };
  }

  function isPageLoading(container) {
    const selector = '[role="progressbar"],[aria-busy="true"],mat-progress-spinner,.loading-spinner,[data-testid*="loading"],svg.animate-spin';
    const roots = [container, container?.parentElement].filter(Boolean);
    for (const r of roots) {
      try {
        const hits = r.querySelectorAll(selector);
        for (const el of hits) {
          if (isVisible(el)) return true;
        }
      } catch {}
    }
    return false;
  }

  function diagnostics(scope = document) {
    const platform = detectPlatform();
    const selectors = [
      '[data-message-author-role]', '[data-turn]', '[data-author-role]', '[data-author]',
      '[data-conversation-role]', '[data-user-message-bubble]', turnSelector,
      'user-query', 'model-response', '[data-testid="user-message"]', '[data-testid="assistant-message"]',
      '.ds-markdown', 'ms-chat-turn', 'article', 'main', '.markdown', 'iframe'
    ];
    const counts = Object.fromEntries(selectors.map(s => [s, scope.querySelectorAll(s).length]));
    const attributes = {};
    scope.querySelectorAll('main *, article').forEach(n => {
      for (const name of n.getAttributeNames()) {
        if (name.startsWith('data-')) attributes[name] = (attributes[name] || 0) + 1;
      }
    });
    const roleValues = {};
    scope.querySelectorAll('[data-conversation-role]').forEach(n => {
      const value = n.getAttribute('data-conversation-role');
      const safe = ['user', 'assistant', 'human', 'model'].includes(value) ? value : 'unrecognized';
      roleValues[safe] = (roleValues[safe] || 0) + 1;
    });
    return {
      toolVersion: '4.0.0',
      platform,
      counts,
      dataAttributeCounts: attributes,
      conversationRoleCounts: roleValues,
      recognizedMessages: entries(scope, platform).length,
      note: 'No conversation text, URL, account information, or attribute values are included.'
    };
  }

  const api = {
    detectPlatform,
    isVisible,
    markdown,
    cleanHTML,
    captureVisual,
    collectPageStyles,
    read,
    entries,
    isScrollableEl,
    scrollCandidates,
    findScrollContainer,
    scrollInfo,
    isPageLoading,
    diagnostics
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChatArchiveDOM = api;
})(globalThis);
