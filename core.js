(function (root) {
  'use strict';
  const clean = text => String(text ?? '').replace(/\r\n?/g, '\n').replace(/\u200b/g, '');

  function filename(title, ext = 'md') {
    const rawExt = String(ext || 'md').replace(/^\.+/, '').toLowerCase();
    const cleanExt = rawExt === 'html' ? 'html' : (rawExt === 'json' ? 'json' : (rawExt === 'zip' ? 'zip' : 'md'));
    const safe = clean(title)
      .normalize('NFC')
      .replace(/[\p{Cf}\p{Cs}]/gu, '')
      .replace(/[<>:"/\\|?*\x00-\x1f\x7f]/g, '_')
      .trim()
      .slice(0, 90)
      .replace(/[. ]+$/g, '') || 'Conversation';
    return (/^(CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\.|$)/i.test(safe) ? '_' : '') + safe + '.' + cleanExt;
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function detectDir(str) {
    const plain = String(str ?? '').replace(/```[\s\S]*?```/g, '').replace(/`[^`]*`/g, '');
    const rtl = (plain.match(/[\u0600-\u06FF\u0750-\u077F\u08A0-\u08FF\uFB50-\uFDFF\uFE70-\uFEFF]/g) || []).length;
    const ltr = (plain.match(/[A-Za-z]/g) || []).length;
    if (rtl === 0 && ltr === 0) return 'auto';
    return rtl >= ltr * 0.35 ? 'rtl' : 'ltr';
  }

  function highlightCode(code, lang = '') {
    const text = String(code ?? '');
    const l = String(lang || '').toLowerCase();
    const hashComment = /^(python|py|ruby|rb|shell|bash|sh|zsh|yaml|yml|r|perl|toml|ini|makefile)$/.test(l);
    const kw = /\b(?:const|let|var|function|return|if|else|elif|for|while|class|new|import|from|export|default|async|await|try|catch|finally|throw|typeof|instanceof|in|of|def|lambda|None|True|False|print|self|public|private|protected|static|void|int|float|double|string|bool|boolean|true|false|null|undefined|this|super|extends|implements|interface|enum|struct|switch|case|break|continue|do|yield|with|as|pass|raise|except|global|nonlocal|assert|del|is|not|and|or|echo|fn|mut|impl|trait|pub|use|mod|match|loop|move|ref|type|namespace|template|typename|virtual|override|final|abstract|synchronized|volatile|transient|package|throws)\b/;
    const commentPart = hashComment
      ? '\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|#[^\\n]*'
      : '\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*';
    const master = new RegExp(
      '(' + commentPart + ')|("(?:\\\\.|[^"\\\\])*"|\'(?:\\\\.|[^\'\\\\])*\'|`(?:\\\\.|[^`\\\\])*`)|(\\b\\d+(?:\\.\\d+)?\\b)|([A-Za-z_$][\\w$]*)',
      'g'
    );
    let out = '', last = 0, m;
    while ((m = master.exec(text))) {
      out += escapeHtml(text.slice(last, m.index));
      if (m[1] !== undefined) out += '<span class="tok-comment">' + escapeHtml(m[1]) + '</span>';
      else if (m[2] !== undefined) out += '<span class="tok-string">' + escapeHtml(m[2]) + '</span>';
      else if (m[3] !== undefined) out += '<span class="tok-number">' + escapeHtml(m[3]) + '</span>';
      else if (m[4] !== undefined) out += kw.test(m[4]) ? '<span class="tok-keyword">' + escapeHtml(m[4]) + '</span>' : escapeHtml(m[4]);
      last = m.index + m[0].length;
      if (m[0].length === 0) master.lastIndex++;
    }
    out += escapeHtml(text.slice(last));
    return out;
  }

  function renderInlineMarkdown(text) {
    const codeTokens = [];
    const mathTokens = [];
    let s = String(text ?? '');

    // Protect inline code spans before math and formatting passes.
    s = s.replace(/(`+)([\s\S]*?)\1/g, (_, ticks, code) => {
      const idx = codeTokens.length;
      const cleaned = code.startsWith(' ') && code.endsWith(' ') && code.length > 2 ? code.slice(1, -1) : code;
      codeTokens.push('<code dir="ltr">' + escapeHtml(cleaned) + '</code>');
      return '\u0000CODE' + idx + '\u0000';
    });

    // Display math: $$...$$ and \[...\]
    s = s.replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => {
      const idx = mathTokens.length;
      mathTokens.push({ display: true, tex });
      return '\u0000MATH' + idx + '\u0000';
    });
    s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => {
      const idx = mathTokens.length;
      mathTokens.push({ display: true, tex });
      return '\u0000MATH' + idx + '\u0000';
    });

    // Inline math: \(...\) and $...$ (with currency guard)
    s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => {
      const idx = mathTokens.length;
      mathTokens.push({ display: false, tex });
      return '\u0000MATH' + idx + '\u0000';
    });
    s = s.replace(/\$(?!\s)([^$\n]*?[^\s$])\$(?!\d)/g, (whole, tex) => {
      if (!/[\\^_{}=+<>\/]|[\u0370-\u03FF\u2200-\u22FF]/.test(tex)) return whole;
      const idx = mathTokens.length;
      mathTokens.push({ display: false, tex });
      return '\u0000MATH' + idx + '\u0000';
    });

    s = escapeHtml(s);
    s = s.replace(/!\[([^\]]*)\]\((https?:\/\/[^\s)]+)\)/g, (_, alt, url) =>
      '<img src="' + url + '" alt="' + alt + '" loading="lazy">'
    );
    s = s.replace(/\[([^\]]+)\]\(((?:https?:\/\/|mailto:|sandbox:)[^\s)]+)\)/g, (_, label, url) =>
      '<a href="' + url + '" target="_blank" rel="noopener noreferrer" dir="ltr">' + label + '</a>'
    );
    s = s.replace(/\*\*([^*]+?)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[^*])\*([^*\n]+?)\*(?!\*)/g, '$1<em>$2</em>');
    s = s.replace(/~~([^~]+?)~~/g, '<del>$1</del>');

    s = s.replace(/\u0000MATH(\d+)\u0000/g, (_, idx) => {
      const { display, tex } = mathTokens[Number(idx)];
      const safe = escapeHtml(tex.trim());
      return display
        ? '<div class="math-block" dir="ltr">$$' + safe + '$$</div>'
        : '<span class="math-inline" dir="ltr">$' + safe + '$</span>';
    });
    s = s.replace(/\u0000CODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)]);
    return s;
  }

  function buildListTree(items) {
    const rootNode = { indent: -1, children: [] };
    const stack = [rootNode];
    for (const it of items) {
      const node = { indent: it.indent, marker: it.marker, text: it.text, children: [] };
      while (stack.length > 1 && stack[stack.length - 1].indent >= it.indent) stack.pop();
      stack[stack.length - 1].children.push(node);
      stack.push(node);
    }
    return rootNode.children;
  }

  function renderListNodes(nodes) {
    if (!nodes.length) return '';
    const ordered = /^\d+\./.test(nodes[0].marker);
    const tag = ordered ? 'ol' : 'ul';
    let html = '<' + tag + ' dir="auto">';
    for (const n of nodes) {
      let text = n.text, taskHtml = '';
      const task = text.match(/^\[([ xX])\]\s+(.*)$/);
      if (task) {
        taskHtml = '<input type="checkbox" disabled' + (task[1].toLowerCase() === 'x' ? ' checked' : '') + '> ';
        text = task[2];
      }
      const inner = renderInlineMarkdown(text).replace(/\n/g, '<br>');
      const childHtml = n.children.length ? renderListNodes(n.children) : '';
      html += '<li dir="' + detectDir(text) + '">' + taskHtml + inner + childHtml + '</li>';
    }
    return html + '</' + tag + '>';
  }

  function renderListBlock(lines, start) {
    const itemRe = /^(\s*)([-*+]|\d+\.)\s+(.*)$/;
    const items = [];
    let i = start;
    while (i < lines.length) {
      const m = lines[i].match(itemRe);
      if (m) { items.push({ indent: m[1].length, marker: m[2], text: m[3] }); i++; continue; }
      if (
        items.length &&
        lines[i].trim() !== '' &&
        /^\s{2,}/.test(lines[i]) &&
        !/^(#{1,6}\s|```|~~~|---|\*\*\*|>)/.test(lines[i].trim()) &&
        !/^\s*\|/.test(lines[i])
      ) {
        items[items.length - 1].text += '\n' + lines[i].trim();
        i++;
        continue;
      }
      break;
    }
    return { html: renderListNodes(buildListTree(items)), next: i };
  }

  function markdownToHtml(md) {
    const text = clean(md);
    const fenceTokens = [];

    const pushFenceBlock = html => {
      const idx = fenceTokens.length;
      fenceTokens.push(html);
      return '\n\n\u0000FENCE' + idx + '\u0000\n\n';
    };

    // 1) Fenced code blocks (handles empty blocks, math fences, and blocks at EOF).
    let preprocessed = text.replace(/^(`{3,}|~{3,})([^\n]*)\n([\s\S]*?)(?:\n)?\1[ \t]*$/gm, (_, ticks, info, code) => {
      const lang = info.trim().split(/\s+/)[0] || 'text';
      const cleanedCode = code.replace(/\n$/, '');
      if (/^(?:math|latex|tex)$/i.test(lang)) {
        return pushFenceBlock('<div class="math-block" dir="ltr">$$\n' + escapeHtml(cleanedCode.trim()) + '\n$$</div>');
      }
      return pushFenceBlock(
        '<div class="code-card" dir="ltr">' +
        '<div class="code-header"><span class="code-lang">' + escapeHtml(lang) + '</span>' +
        '<button type="button" class="copy-code-btn" onclick="copyCodeBlock(this)">Copy code</button></div>' +
        '<pre><code>' + highlightCode(cleanedCode, lang) + '</code></pre></div>'
      );
    });

    // 2) Standalone multi-line display math blocks ($$...$$ or \[...\]) outside code fences.
    preprocessed = preprocessed.replace(/^[ \t]*(?:\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\])[ \t]*$/gm, (_, dollarTex, bracketTex) => {
      const tex = (dollarTex ?? bracketTex ?? '').trim();
      return pushFenceBlock('<div class="math-block" dir="ltr">$$\n' + escapeHtml(tex) + '\n$$</div>');
    });

    const lines = preprocessed.split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      if (!line.trim()) { i++; continue; }

      const fenceMatch = line.trim().match(/^\u0000FENCE(\d+)\u0000$/);
      if (fenceMatch) {
        out.push(fenceTokens[Number(fenceMatch[1])]);
        i++;
        continue;
      }

      if (/^(?:---|\*\*\*|___)\s*$/.test(line.trim())) {
        out.push('<hr>');
        i++;
        continue;
      }

      const hMatch = line.match(/^(#{1,6})\s+(.*)$/);
      if (hMatch) {
        const level = hMatch[1].length;
        const content = hMatch[2].trim();
        out.push('<h' + level + ' dir="' + detectDir(content) + '">' + renderInlineMarkdown(content) + '</h' + level + '>');
        i++;
        continue;
      }

      if (line.includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1])) {
        const parseRow = r => r.trim().replace(/^\|/, '').replace(/\|$/, '').split(/(?<!\\)\|/).map(c => c.trim().replace(/\\\|/g, '|'));
        const headers = parseRow(lines[i]);
        i += 2;
        const rows = [];
        while (i < lines.length && lines[i].includes('|') && lines[i].trim() !== '') {
          rows.push(parseRow(lines[i]));
          i++;
        }
        let tableHtml = '<div class="table-wrap"><table dir="auto"><thead><tr>' +
          headers.map(h => '<th dir="' + detectDir(h) + '">' + renderInlineMarkdown(h) + '</th>').join('') +
          '</tr></thead><tbody>';
        for (const r of rows) {
          tableHtml += '<tr>' + headers.map((_, colIdx) => {
            const cell = r[colIdx] ?? '';
            return '<td dir="' + detectDir(cell) + '">' + renderInlineMarkdown(cell) + '</td>';
          }).join('') + '</tr>';
        }
        tableHtml += '</tbody></table></div>';
        out.push(tableHtml);
        continue;
      }

      if (/^\s*>\s?/.test(line)) {
        const qLines = [];
        while (i < lines.length && /^\s*>\s?/.test(lines[i])) {
          qLines.push(lines[i].replace(/^\s*>\s?/, ''));
          i++;
        }
        const qText = qLines.join('\n');
        out.push('<blockquote dir="' + detectDir(qText) + '">' + markdownToHtml(qText) + '</blockquote>');
        continue;
      }

      if (/^(\s*)([-*+]|\d+\.)\s+/.test(line)) {
        const block = renderListBlock(lines, i);
        out.push(block.html);
        i = block.next;
        continue;
      }

      const pLines = [];
      while (
        i < lines.length &&
        lines[i].trim() !== '' &&
        !/^\u0000FENCE\d+\u0000$/.test(lines[i].trim()) &&
        !/^(#{1,6})\s+/.test(lines[i]) &&
        !/^(?:---|\*\*\*|___)\s*$/.test(lines[i].trim()) &&
        !/^\s*>\s?/.test(lines[i]) &&
        !/^\s*([-*+]|\d+\.)\s+/.test(lines[i]) &&
        !(lines[i].includes('|') && i + 1 < lines.length && /^\s*\|?\s*:?-{2,}:?\s*(\|\s*:?-{2,}:?\s*)+\|?\s*$/.test(lines[i + 1]))
      ) {
        pLines.push(lines[i]);
        i++;
      }
      const pText = pLines.join('\n');
      out.push('<p dir="' + detectDir(pText) + '">' + renderInlineMarkdown(pText).replace(/\n/g, '<br>') + '</p>');
    }
    return out.join('\n');
  }

  function parseLegacyMarkdown(mdText, defaultTitle = 'Conversation') {
    const normalized = clean(mdText);
    const sepRegex = /^={40,}\s*\n+\s*(Prompt|Response)\s*:\s*\n+/gm;
    const matches = [...normalized.matchAll(sepRegex)];
    if (matches.length) {
      const messages = [];
      for (let i = 0; i < matches.length; i++) {
        const role = matches[i][1].toLowerCase() === 'prompt' ? 'user' : 'assistant';
        const start = matches[i].index + matches[i][0].length;
        const end = i + 1 < matches.length ? matches[i + 1].index : normalized.length;
        const text = normalized.slice(start, end).replace(/\n+$/, '');
        messages.push({ id: role + ':' + (i + 1), role, text, stable: true });
      }
      return { title: defaultTitle, url: '', source: 'Imported Markdown Archive (Separator format)', messages, warnings: [] };
    }
    const h2Regex = /^##\s+(Prompt|Response)\s+\d+\s*\n+/gm;
    const h2Matches = [...normalized.matchAll(h2Regex)];
    if (h2Matches.length) {
      const titleMatch = normalized.match(/^#\s+(.+)$/m);
      const title = titleMatch ? titleMatch[1].trim() : defaultTitle;
      const messages = [];
      for (let i = 0; i < h2Matches.length; i++) {
        const role = h2Matches[i][1].toLowerCase() === 'prompt' ? 'user' : 'assistant';
        const start = h2Matches[i].index + h2Matches[i][0].length;
        const end = i + 1 < h2Matches.length ? h2Matches[i + 1].index : normalized.length;
        const text = normalized.slice(start, end).replace(/\n+---\s*$/, '').trim();
        messages.push({ id: role + ':' + (i + 1), role, text, stable: true });
      }
      return { title, url: '', source: 'Imported Markdown Archive (Heading format)', messages, warnings: [] };
    }
    throw new Error('ساختار فایل Markdown شناخته نشد. فایل باید شامل جداکنندهٔ Prompt:/Response: یا ## Prompt باشد.');
  }

  function render({ title, url = '', messages, source, warnings = [], exportedAt = new Date().toISOString() }) {
    const parts = ['# ' + clean(title).replace(/\n/g, ' '), '', '- Source: ' + source, '- Exported: ' + exportedAt,
      '- Messages: ' + messages.length];
    if (url) parts.push('- Conversation: ' + url);
    warnings.forEach(w => parts.push('- Archive note: ' + w));
    parts.push('', '---', '');
    messages.forEach((m, i) => {
      parts.push('## ' + (m.role === 'user' ? 'Prompt' : 'Response') + ' ' + (i + 1), '', clean(m.text).trim(), '', '---', '');
    });
    return parts.join('\n');
  }

  function renderHTML({ title, url = '', messages, source = 'Chat Archive', warnings = [], exportedAt = new Date().toISOString(), preferDomHtml = false, extraCss = '', autoPrint = false }) {
    const safeTitle = clean(title || 'Conversation').replace(/\n/g, ' ');
    const promptsCount = messages.filter(m => m.role === 'user').length;
    const responsesCount = messages.length - promptsCount;
    const totalChars = messages.reduce((acc, m) => acc + String(m.text || '').length, 0);

    const tocItems = [];
    const cardsHtml = [];
    let pIndex = 0, rIndex = 0;

    messages.forEach((m, idx) => {
      const isUser = m.role === 'user';
      const num = isUser ? (++pIndex) : (++rIndex);
      const label = isUser ? ('Prompt ' + num) : ('Response ' + num);
      const badgeFa = isUser ? 'پرسش کاربری' : 'پاسخ مدل';
      const anchor = 'msg-' + (idx + 1);
      const rawText = String(m.text ?? '');
      const strippedText = stripWidgets(rawText);
      const previewSnippet = clean(strippedText).replace(/\s+/g, ' ').trim().slice(0, 68) || label;

      tocItems.push(
        '<a class="toc-item toc-' + (isUser ? 'user' : 'assistant') + '" href="#' + anchor + '" data-role="' + m.role + '">' +
        '<span class="toc-badge">' + (isUser ? 'P' + num : 'R' + num) + '</span>' +
        '<span class="toc-text" dir="auto">' + escapeHtml(previewSnippet) + '</span></a>'
      );

      const bodyHtml = (preferDomHtml && m.html && String(m.html).trim()) ? m.html : markdownToHtml(strippedText);
      const cardDir = detectDir(rawText);

      cardsHtml.push(
        '<article id="' + anchor + '" class="turn-card role-' + (isUser ? 'user' : 'assistant') + '" data-role="' + m.role + '" data-index="' + (idx + 1) + '">' +
        '<header class="turn-header">' +
        '<div class="turn-meta">' +
        '<span class="role-badge ' + (isUser ? 'badge-user' : 'badge-assistant') + '">' + label + ' · ' + badgeFa + '</span>' +
        '<a class="turn-anchor" href="#' + anchor + '" title="لینک مستقیم به این پیام">#' + (idx + 1) + '</a>' +
        '</div>' +
        '<div class="turn-actions">' +
        '<button type="button" class="action-btn" onclick="copyRawMessage(this)">کپی متن خام (Markdown)</button>' +
        '<button type="button" class="action-btn" onclick="toggleRawView(this)">نمایش خام / رندر</button>' +
        '</div>' +
        '</header>' +
        '<div class="turn-body rendered-view" dir="' + cardDir + '">' + bodyHtml + '</div>' +
        '<pre class="turn-raw" dir="auto" hidden>' + escapeHtml(rawText) + '</pre>' +
        '</article>'
      );
    });

    const warningsHtml = warnings.length
      ? '<div class="archive-warnings"><strong>یادداشت‌های آرشیو:</strong><ul>' + warnings.map(w => '<li dir="auto">' + escapeHtml(w) + '</li>').join('') + '</ul></div>'
      : '';

    return `<!doctype html>
<html lang="fa" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(safeTitle)} — Chat Archive</title>
<style>
:root {
  --bg: #f4f6f9;
  --surface: #ffffff;
  --surface-alt: #f8fafc;
  --text: #111827;
  --text-muted: #4b5563;
  --border: #dde3ea;
  --accent: #0f766e;
  --accent-soft: #ccfbf1;
  --user-bg: #f0fdf4;
  --user-border: #86efac;
  --user-badge: #166534;
  --assistant-bg: #ffffff;
  --assistant-border: #cbd5e1;
  --assistant-badge: #1e40af;
  --code-bg: #0f172a;
  --code-header: #1e293b;
  --code-text: #f8fafc;
  --shadow: 0 4px 18px rgba(15, 23, 42, 0.06);
  --spacing: 0.25rem;
  --color-border: #e2e8f0;
  --color-surface-elevated: #ffffff;
  --color-surface-tertiary: #f1f5f9;
  --color-text-secondary: #52606d;
  --color-text-tertiary: #7b8794;
  --dil-radius-xl: 14px;
  --gray-75: #f1f5f9;
}
html[data-theme="dark"] {
  --bg: #0b1120;
  --surface: #111827;
  --surface-alt: #1e293b;
  --text: #f1f5f9;
  --text-muted: #94a3b8;
  --border: #334155;
  --accent: #14b8a6;
  --accent-soft: #134e4a;
  --user-bg: #06281e;
  --user-border: #047857;
  --user-badge: #6ee7b7;
  --assistant-bg: #111827;
  --assistant-border: #334155;
  --assistant-badge: #93c5fd;
  --code-bg: #020617;
  --code-header: #0f172a;
  --code-text: #e2e8f0;
  --shadow: 0 6px 24px rgba(0, 0, 0, 0.35);
  --color-border: #334155;
  --color-surface-elevated: #1e293b;
  --color-surface-tertiary: #0f172a;
  --color-text-secondary: #94a3b8;
  --color-text-tertiary: #64748b;
  --gray-75: #1f2937;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  background: var(--bg);
  color: var(--text);
  font-family: Vazirmatn, Tahoma, "Segoe UI", Roboto, system-ui, -apple-system, sans-serif;
  line-height: 1.85;
  font-size: 15.5px;
}
.layout {
  display: grid;
  grid-template-columns: 300px 1fr;
  min-height: 100vh;
}
.sidebar {
  position: sticky;
  top: 0;
  height: 100vh;
  overflow-y: auto;
  background: var(--surface);
  border-left: 1px solid var(--border);
  padding: 18px 14px;
  display: flex;
  flex-direction: column;
  gap: 10px;
}
.brand {
  font-weight: 700;
  font-size: 16px;
  color: var(--accent);
  display: flex;
  justify-content: space-between;
  align-items: center;
}
.search-box {
  width: 100%;
  padding: 8px 10px;
  border: 1px solid var(--border);
  border-radius: 8px;
  background: var(--surface-alt);
  color: var(--text);
  font: inherit;
  font-size: 13.5px;
}
.search-count {
  font-size: 12px;
  color: var(--text-muted);
}
.toolbar-btns {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}
.btn {
  font: inherit;
  font-size: 12.5px;
  padding: 6px 10px;
  border-radius: 7px;
  border: 1px solid var(--border);
  background: var(--surface-alt);
  color: var(--text);
  cursor: pointer;
  transition: background 0.15s;
}
.btn:hover { background: var(--accent-soft); }
.toc-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  overflow-y: auto;
  flex: 1;
}
.toc-item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 6px 8px;
  border-radius: 7px;
  text-decoration: none;
  color: var(--text);
  font-size: 13px;
  border: 1px solid transparent;
}
.toc-item:hover {
  background: var(--surface-alt);
  border-color: var(--border);
}
.toc-badge {
  font-size: 11px;
  font-weight: 700;
  padding: 2px 6px;
  border-radius: 5px;
  flex-shrink: 0;
}
.toc-user .toc-badge { background: var(--user-border); color: #064e3b; }
.toc-assistant .toc-badge { background: var(--assistant-border); color: #0f172a; }
.toc-text {
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.content-area {
  max-width: 980px;
  width: 100%;
  margin: 0 auto;
  padding: 28px 24px 80px;
}
.doc-header {
  background: var(--surface);
  border: 1px solid var(--border);
  border-radius: 14px;
  padding: 22px 24px;
  margin-bottom: 24px;
  box-shadow: var(--shadow);
}
.doc-title {
  margin: 0 0 12px;
  font-size: 24px;
  line-height: 1.4;
}
.doc-stats {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 18px;
  font-size: 13.5px;
  color: var(--text-muted);
}
.doc-stats a { color: var(--accent); text-decoration: none; }
.archive-warnings {
  margin-top: 14px;
  padding: 12px 16px;
  background: var(--surface-alt);
  border-right: 4px solid var(--accent);
  border-radius: 8px;
  font-size: 13.5px;
}
.turn-card {
  background: var(--assistant-bg);
  border: 1px solid var(--assistant-border);
  border-radius: 14px;
  margin-bottom: 22px;
  box-shadow: var(--shadow);
  overflow: hidden;
}
.turn-card.role-user {
  background: var(--user-bg);
  border-color: var(--user-border);
}
.turn-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
  padding: 10px 18px;
  background: var(--surface-alt);
  border-bottom: 1px solid var(--border);
}
.turn-meta {
  display: flex;
  align-items: center;
  gap: 10px;
}
.role-badge {
  font-weight: 700;
  font-size: 13px;
  padding: 3px 10px;
  border-radius: 999px;
}
.badge-user { background: var(--user-border); color: #064e3b; }
.badge-assistant { background: #dbeafe; color: #1e3a8a; }
.turn-anchor {
  color: var(--text-muted);
  text-decoration: none;
  font-size: 12.5px;
  font-family: monospace;
}
.turn-actions {
  display: flex;
  gap: 6px;
}
.action-btn {
  font: inherit;
  font-size: 12px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--border);
  background: var(--surface);
  color: var(--text);
  cursor: pointer;
}
.action-btn:hover { background: var(--accent-soft); }
.turn-body {
  padding: 20px 24px;
  overflow-wrap: anywhere;
}
.turn-body > *:first-child { margin-top: 0; }
.turn-body > *:last-child { margin-bottom: 0; }
.turn-body p { margin: 12px 0; }
.turn-body h1, .turn-body h2, .turn-body h3, .turn-body h4 {
  margin: 22px 0 10px;
  line-height: 1.45;
}
.turn-body ul, .turn-body ol {
  margin: 12px 0;
  padding-inline-start: 26px;
}
.turn-body li { margin: 6px 0; }
.turn-body blockquote {
  margin: 14px 0;
  padding: 10px 16px;
  border-inline-start: 4px solid var(--accent);
  background: var(--surface-alt);
  border-radius: 6px;
}
.turn-body code {
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-size: 0.9em;
  background: rgba(148, 163, 184, 0.2);
  padding: 2px 6px;
  border-radius: 5px;
}
.code-card, .turn-body pre {
  direction: ltr;
  text-align: left;
  background: var(--code-bg);
  color: var(--code-text);
  border-radius: 10px;
  margin: 16px 0;
  overflow: hidden;
  border: 1px solid #334155;
}
.code-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 7px 14px;
  background: var(--code-header);
  font-size: 12px;
  color: #cbd5e1;
  font-family: monospace;
}
.copy-code-btn {
  background: #334155;
  color: #f8fafc;
  border: 0;
  border-radius: 5px;
  padding: 3px 9px;
  font-size: 11.5px;
  cursor: pointer;
}
.copy-code-btn:hover { background: #475569; }
.code-card pre, .turn-body pre {
  margin: 0;
  padding: 14px 16px;
  overflow-x: auto;
  font-family: "JetBrains Mono", Consolas, Monaco, monospace;
  font-size: 13.5px;
  line-height: 1.65;
}
.code-card pre code, .turn-body pre code {
  background: transparent;
  padding: 0;
  color: inherit;
  white-space: pre;
}
.tok-comment { color: #7c8ba1; font-style: italic; }
.tok-string { color: #86efac; }
.tok-number { color: #fca5a5; }
.tok-keyword { color: #93c5fd; font-weight: 600; }
.math-inline { font-family: "JetBrains Mono", Consolas, monospace; background: rgba(148,163,184,0.15); padding: 1px 5px; border-radius: 4px; }
.table-wrap {
  overflow-x: auto;
  margin: 16px 0;
}
table {
  width: 100%;
  border-collapse: collapse;
  font-size: 14px;
}
th, td {
  border: 1px solid var(--border);
  padding: 9px 12px;
  text-align: start;
}
th {
  background: var(--surface-alt);
  font-weight: 700;
}
.turn-raw {
  margin: 0;
  padding: 18px 22px;
  background: var(--surface-alt);
  color: var(--text);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: "JetBrains Mono", Consolas, Tahoma, monospace;
  font-size: 13.5px;
  line-height: 1.75;
  border-top: 1px dashed var(--border);
}
.math-block {
  padding: 10px 14px;
  margin: 12px 0;
  background: var(--surface-alt);
  border-radius: 8px;
  overflow-x: auto;
  font-family: "JetBrains Mono", Consolas, monospace;
  white-space: pre-wrap;
}
.turn-body img, .captured-media {
  max-width: 100%;
  height: auto;
  border-radius: 10px;
  margin: 8px 0;
  display: block;
}
.turn-body svg {
  max-width: 100%;
  height: auto;
  display: block;
  margin: 10px auto;
}
/* Preserve ChatGPT generative-UI component layouts (cards, rows, grids, badges, dividers) */
.turn-body [data-d-component="card"],
.turn-body [data-d-component="box"] {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.turn-body [data-d-component="card"] {
  margin: 12px 0;
}
.turn-body [data-d-component="row"],
.turn-body [data-d-direction="row"] {
  display: flex;
  flex-direction: row;
  flex-wrap: wrap;
  gap: 12px;
  min-width: 0;
}
.turn-body [data-d-align="center"] { align-items: center; }
.turn-body [data-d-align="start"] { align-items: flex-start; }
.turn-body [data-d-align="end"] { align-items: flex-end; }
.turn-body [data-d-component="grid"] {
  display: grid;
  min-width: 0;
}
.turn-body [data-d-component="grid-item"] {
  display: flex;
  flex-direction: column;
  min-width: 0;
}
.turn-body [data-d-component="divider"] {
  height: var(--divider-size, 1px);
  background: var(--divider-color, var(--color-border));
  width: 100%;
  margin: 4px 0;
}
.turn-body [data-d-component="caption"] {
  font-size: 12.5px;
  color: var(--color-text-secondary);
  display: block;
}
.turn-body [data-d-component="badge"] {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 2px 9px;
  border-radius: 9999px;
  font-size: 12px;
  font-weight: 500;
  width: fit-content;
  background: var(--gray-75);
  color: var(--color-text-secondary);
}
.turn-body [data-d-component="badge"][data-color="success"] {
  background: #dcfce7;
  color: #166534;
}
.turn-body [data-d-component="badge"][data-color="danger"] {
  background: #fee2e2;
  color: #991b1b;
}
.turn-body [data-d-component="favicon"] {
  display: inline-flex;
  align-items: center;
  vertical-align: middle;
}
.turn-body [data-d-component="favicon"] img {
  margin: 0;
  width: 12px;
  height: 12px;
  border-radius: 2px;
}
.turn-body [data-d-image-loading],
.turn-body [data-d-component="loading-block"] {
  display: none !important;
}
.turn-body [data-d-component="image"] img {
  margin: 0;
}
.attached-badge {
  display: inline-block;
  padding: 2px 8px;
  border-radius: 6px;
  background: var(--surface-alt);
  border: 1px solid var(--border);
  font-size: 12.5px;
  margin: 2px 0;
}
@media (max-width: 900px) {
  .layout { grid-template-columns: 1fr; }
  .sidebar {
    position: static;
    height: auto;
    max-height: 340px;
    border-left: 0;
    border-bottom: 1px solid var(--border);
  }
  .content-area { padding: 18px 12px 50px; }
}
@media print {
  body { background: #fff; color: #111; }
  .sidebar, .turn-actions, .copy-code-btn { display: none !important; }
  .layout { display: block; }
  .content-area { max-width: 100%; padding: 0; }
  .turn-card { break-inside: auto; box-shadow: none; border-color: #d1d5db; }
  .turn-header { break-after: avoid; }
  .turn-body img, .turn-body svg {
    max-height: 145mm !important;
    width: auto !important;
    max-width: 100% !important;
    object-fit: contain;
    margin-inline: auto;
    break-inside: avoid;
  }
  .turn-body [data-d-component="card"] { break-inside: auto; }
  .turn-body [data-d-component="row"] { break-inside: avoid; }
  .code-card, .table-wrap, .math-block { break-inside: avoid; }
}
${extraCss || ''}
</style>
</head>
<body>
<div class="layout">
  <aside class="sidebar">
    <div class="brand">
      <span>فهرست پیام‌ها (${messages.length})</span>
      <button type="button" class="btn" onclick="toggleTheme()">تغییر تم 🌓</button>
    </div>
    <input type="search" id="searchInput" class="search-box" placeholder="جست‌وجو در کل متن گفتگو..." oninput="filterMessages()">
    <div id="searchCount" class="search-count">نمایش ${messages.length} از ${messages.length} پیام</div>
    <div class="toolbar-btns">
      <button type="button" class="btn" onclick="filterRole('all')">همه (${messages.length})</button>
      <button type="button" class="btn" onclick="filterRole('user')">پرسش‌ها (${promptsCount})</button>
      <button type="button" class="btn" onclick="filterRole('assistant')">پاسخ‌ها (${responsesCount})</button>
      <button type="button" class="btn" onclick="exportFullMarkdown()">دانلود کل .md</button>
      <button type="button" class="btn" onclick="window.print()">چاپ / ذخیره PDF</button>
    </div>
    <nav class="toc-list" id="tocList">
      ${tocItems.join('\n      ')}
    </nav>
  </aside>
  <main class="content-area">
    <section class="doc-header">
      <h1 class="doc-title" dir="auto">${escapeHtml(safeTitle)}</h1>
      <div class="doc-stats">
        <span><strong>تعداد کل پیام‌ها:</strong> ${messages.length} (${promptsCount} پرسش · ${responsesCount} پاسخ)</span>
        <span><strong>حجم متن:</strong> ${totalChars.toLocaleString()} نویسه</span>
        <span><strong>منبع:</strong> <span dir="ltr">${escapeHtml(source)}</span></span>
        <span><strong>تاریخ استخراج:</strong> <span dir="ltr">${escapeHtml(exportedAt)}</span></span>
        ${url ? `<span><a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" dir="ltr">لینک گفت‌وگوی اصلی ↗</a></span>` : ''}
      </div>
      ${warningsHtml}
    </section>
    <div id="messagesContainer">
      ${cardsHtml.join('\n      ')}
    </div>
  </main>
</div>
<script>
function toggleTheme() {
  const html = document.documentElement;
  html.setAttribute('data-theme', html.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
}
async function copyText(text, btn, okLabel) {
  let ok = false;
  if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
    try { await navigator.clipboard.writeText(text); ok = true; } catch {}
  }
  if (!ok) {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.cssText = 'position:fixed;left:-9999px;top:0;opacity:0';
    document.body.appendChild(ta);
    ta.select();
    try { ok = document.execCommand('copy'); } catch {}
    ta.remove();
  }
  if (ok && btn) {
    const old = btn.textContent;
    btn.textContent = okLabel;
    setTimeout(() => { btn.textContent = old; }, 1500);
  }
}
function copyRawMessage(btn) {
  const card = btn.closest('.turn-card');
  const raw = card.querySelector('.turn-raw').textContent;
  copyText(raw, btn, 'کپی شد ✓');
}
function toggleRawView(btn) {
  const card = btn.closest('.turn-card');
  const rawEl = card.querySelector('.turn-raw');
  const bodyEl = card.querySelector('.turn-body');
  const showingRaw = !rawEl.hidden;
  rawEl.hidden = showingRaw;
  bodyEl.hidden = !showingRaw;
}
function copyCodeBlock(btn) {
  const code = btn.closest('.code-card').querySelector('pre code').textContent;
  copyText(code, btn, 'Copied ✓');
}
let activeRoleFilter = 'all';
function filterRole(role) {
  activeRoleFilter = role;
  filterMessages();
}
function filterMessages() {
  const q = (document.getElementById('searchInput').value || '').toLocaleLowerCase();
  const cards = document.querySelectorAll('.turn-card');
  const tocLinks = document.querySelectorAll('.toc-item');
  let visible = 0;
  cards.forEach((card, i) => {
    const roleMatch = activeRoleFilter === 'all' || card.dataset.role === activeRoleFilter;
    const textMatch = !q || card.textContent.toLocaleLowerCase().includes(q);
    const show = roleMatch && textMatch;
    if (show) visible++;
    card.style.display = show ? '' : 'none';
    if (tocLinks[i]) tocLinks[i].style.display = show ? '' : 'none';
  });
  const countEl = document.getElementById('searchCount');
  if (countEl) countEl.textContent = 'نمایش ' + visible + ' از ' + cards.length + ' پیام';
}
function exportFullMarkdown() {
  const cards = [...document.querySelectorAll('.turn-card')];
  const sep = '='.repeat(78);
  const out = cards.map(c => {
    const roleHeader = c.dataset.role === 'user' ? 'Prompt:' : 'Response:';
    const raw = c.querySelector('.turn-raw').textContent;
    return sep + '\\n\\n' + roleHeader + '\\n\\n' + raw;
  }).join('\\n\\n');
  const blob = new Blob([out], { type: 'text/markdown;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (${JSON.stringify(filename(safeTitle, 'md'))});
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
${autoPrint ? "window.addEventListener('load', () => setTimeout(() => window.print(), 250));\n" : ''}</script>
</body>
</html>`;
  }

  function textPart(part) {
    if (typeof part === 'string') return clean(part);
    if (!part || typeof part !== 'object') return '';
    if (part.content_type === 'image_asset_pointer' || part.asset_pointer) return '[Image attachment: original file not included]';
    if (typeof part.text === 'string') return clean(part.text);
    if (/audio|video/.test(part.content_type || '')) return '[Audio/video attachment: original file not included]';
    return '[Non-text content: ' + (part.content_type || 'unrecognized type') + ']';
  }

  function resolveCitations(text, metadata) {
    let out = String(text ?? '');
    const refs = metadata?.content_references;
    if (Array.isArray(refs)) {
      for (const ref of refs) {
        if (ref && typeof ref.matched_text === 'string' && ref.matched_text) {
          out = out.split(ref.matched_text).join(typeof ref.alt === 'string' ? ref.alt : '');
        }
      }
    }
    return out.replace(/\uE200[^\uE201]*\uE201/g, '').replace(/[\uE200-\uE20F]/g, '');
  }

  function conversations(payload) {
    const rows = Array.isArray(payload)
      ? payload
      : (Array.isArray(payload?.conversations) ? payload.conversations : (payload?.mapping ? [payload] : []));
    return rows.filter(row => row?.mapping && typeof row.mapping === 'object');
  }

  function endpoints(conversation) {
    const map = conversation.mapping;
    if (conversation.current_node && map[conversation.current_node]) return [conversation.current_node];
    const parents = new Set(Object.values(map).map(n => n?.parent).filter(Boolean));
    return Object.keys(map).filter(id => !parents.has(id));
  }

  function fromConversation(conversation, endpoint) {
    const map = conversation.mapping;
    const leaves = endpoints(conversation);
    let id = endpoint || (leaves.length === 1 ? leaves[0] : null);
    if (!id) throw new Error('این گفت‌وگو چند شاخه دارد. ابتدا شاخهٔ مورد نظر را انتخاب کن.');
    if (!map[id]) throw new Error('شاخهٔ انتخاب‌شده در فایل وجود ندارد.');
    const chain = [], seen = new Set();
    let truncated = false;
    while (id) {
      if (seen.has(id)) throw new Error('ساختار JSON چرخه دارد؛ خروجی قابل اعتماد ساخته نشد.');
      seen.add(id);
      if (!map[id]) { truncated = true; break; }
      chain.push(map[id]);
      id = map[id].parent;
    }
    chain.reverse();

    const messages = [];
    const warnings = ['Only the selected conversation branch is included. Attachment binaries and tool execution history are not included.'];
    if (truncated) warnings.push('A parent node is missing in the input JSON. The beginning may be incomplete.');

    for (const node of chain) {
      const msg = node.message;
      const role = msg?.author?.role;
      if (!['user', 'assistant'].includes(role)) continue;
      if (msg.metadata?.is_visually_hidden_from_conversation) continue;
      if (['analysis', 'commentary', 'justify', 'confidence'].includes(msg.channel)) continue;
      if (role === 'assistant' && msg.recipient && msg.recipient !== 'all') continue;

      const content = msg.content || {};
      if (['thoughts', 'reasoning_recap', 'system_error'].includes(content.content_type)) continue;

      let text = '';
      if (content.content_type === 'code' && typeof content.text === 'string') {
        text = content.text.trim() ? fence(content.text, content.language || '').trim() : '';
      } else if (Array.isArray(content.parts)) {
        text = content.parts.map(textPart).filter(Boolean).join('\n\n');
      } else {
        text = textPart(content.text);
      }

      text = resolveCitations(text, msg.metadata);

      const attachments = msg.metadata?.attachments;
      if (Array.isArray(attachments)) {
        text += attachments.map(a => '\n\n[Attachment: ' + (a.name || a.filename || 'file') + ' — original file not included]').join('');
      }
      if (text.trim()) {
        messages.push({ id: msg.id || node.id, role, text, stable: true, source: 'api' });
      }
    }

    const cid = conversation.conversation_id || conversation.id;
    return {
      title: conversation.title || 'Conversation',
      url: cid ? 'https://chatgpt.com/c/' + encodeURIComponent(cid) : '',
      source: 'Provided conversation JSON, selected parent chain',
      messages,
      warnings
    };
  }

  const SOURCE_RANK = { dom: 1, 'native-copy': 2, api: 3 };

  class Collector {
    constructor() {
      this.records = new Map();
      this.order = [];
      this.unstable = false;
    }

    add(batch, direction = 'down') {
      const unique = batch.filter((m, i) => m && m.id && batch.findIndex(x => x && x.id === m.id) === i);
      let lastAnchorId = null;

      for (let i = 0; i < unique.length; i++) {
        const msg = unique[i];
        if (!msg.stable) this.unstable = true;

        if (this.records.has(msg.id)) {
          const prev = this.records.get(msg.id);
          const prevRank = SOURCE_RANK[prev.source] || (prev.source ? 1 : 0);
          const nextRank = SOURCE_RANK[msg.source] || (msg.source ? 1 : 0);
          const useNewText = nextRank >= prevRank && typeof msg.text === 'string' && msg.text.length > 0;
          this.records.set(msg.id, {
            ...prev,
            ...(useNewText ? { text: msg.text, source: msg.source ?? prev.source } : {}),
            html: msg.html || prev.html,
            media: (Array.isArray(msg.media) && msg.media.length) ? msg.media : prev.media,
            stable: Boolean(prev.stable || msg.stable),
            turnIndex: Number.isFinite(msg.turnIndex) ? msg.turnIndex : prev.turnIndex
          });
          lastAnchorId = msg.id;
          continue;
        }

        if (lastAnchorId && this.order.includes(lastAnchorId)) {
          this.order.splice(this.order.indexOf(lastAnchorId) + 1, 0, msg.id);
          this.records.set(msg.id, msg);
          lastAnchorId = msg.id;
          continue;
        }

        const nextAnchor = unique.slice(i + 1).find(x => this.records.has(x.id));
        if (nextAnchor) {
          this.order.splice(this.order.indexOf(nextAnchor.id), 0, msg.id);
          this.records.set(msg.id, msg);
          lastAnchorId = msg.id;
          continue;
        }

        if (direction === 'up') {
          const pending = unique.slice(i).filter(x => !this.records.has(x.id));
          this.order.unshift(...pending.map(x => x.id));
          pending.forEach(x => this.records.set(x.id, x));
          break;
        }

        this.order.push(msg.id);
        this.records.set(msg.id, msg);
        lastAnchorId = msg.id;
      }
    }

    values() {
      const list = this.order.map((id, idx) => ({ item: this.records.get(id), idx })).filter(x => x.item);
      if (list.length > 1 && list.every(x => Number.isFinite(x.item.turnIndex))) {
        list.sort((a, b) => (a.item.turnIndex - b.item.turnIndex) || (a.idx - b.idx));
      }
      return list.map(x => x.item);
    }

    stats() {
      const all = this.values();
      let prompts = 0, responses = 0, chars = 0;
      const bySource = { api: 0, 'native-copy': 0, dom: 0 };
      for (const m of all) {
        if (m.role === 'user') prompts++;
        else responses++;
        chars += String(m.text || '').length;
        if (m.source === 'api') bySource.api++;
        else if (m.source === 'native-copy') bySource['native-copy']++;
        else bySource.dom++;
      }
      return { total: all.length, prompts, responses, chars, bySource };
    }
  }

  function fence(code, language = '') {
    const runs = String(code).match(/`+/g) || [];
    const marker = '`'.repeat(Math.max(3, ...runs.map(s => s.length + 1)));
    return '\n\n' + marker + language.replace(/[^\w+-]/g, '') + '\n' + clean(code).replace(/\n$/, '') + '\n' + marker + '\n\n';
  }

  function splitFenceSegments(text) {
    const lines = String(text ?? '').split('\n');
    const segments = [];
    let buf = [];
    let openFence = null;
    for (const line of lines) {
      if (!openFence) {
        const m = line.match(/^\s*(`{3,}|~{3,})/);
        if (m) {
          if (buf.length) { segments.push({ fence: false, text: buf.join('\n') }); buf = []; }
          openFence = { char: m[1][0], len: m[1].length };
          buf.push(line);
          continue;
        }
        buf.push(line);
      } else {
        buf.push(line);
        const closeRe = new RegExp('^\\s*' + openFence.char + '{' + openFence.len + ',}\\s*$');
        if (closeRe.test(line)) {
          segments.push({ fence: true, text: buf.join('\n') });
          buf = [];
          openFence = null;
        }
      }
    }
    if (buf.length) segments.push({ fence: Boolean(openFence), text: buf.join('\n') });
    return segments;
  }

  // shortcut: fixed tag list from ChatGPT generative-UI output; extend if new widget tags appear.
  function stripWidgets(text) {
    const BLOCK = 'box|grid|grid-item|row|col|column|stack|card|list|list-item';
    const openRe = new RegExp('<(?:' + BLOCK + ')\\b[^>]*>', 'gi');
    const closeRe = new RegExp('<\\/(?:' + BLOCK + ')\\s*>', 'gi');
    const knownTagRe = new RegExp('<\\/?(?:' + BLOCK + '|badge|title|text|divider|icon|AsyncImage)\\b[^>]*>', 'i');
    const lines = clean(text).split('\n');
    const out = [];
    let openFence = null;
    let depth = 0;
    let lastWasWidgetBlank = false;

    for (const line of lines) {
      if (!openFence) {
        const fm = line.match(/^\s*(`{3,}|~{3,})/);
        if (fm) {
          openFence = { char: fm[1][0], len: fm[1].length };
          lastWasWidgetBlank = false;
          out.push(line);
          continue;
        }
      } else {
        out.push(line);
        const closeFenceRe = new RegExp('^\\s*' + openFence.char + '{' + openFence.len + ',}\\s*$');
        if (closeFenceRe.test(line)) openFence = null;
        lastWasWidgetBlank = false;
        continue;
      }

      const depthBefore = depth;
      const opens = (line.match(openRe) || []).filter(t => !/\/\s*>$/.test(t)).length;
      const closes = (line.match(closeRe) || []).length;
      depth = Math.max(0, depth + opens - closes);

      if (depthBefore > 0 || depth > 0 || knownTagRe.test(line)) {
        let s = line
          .replace(/<AsyncImage\b[^>]*?query="([^"]*)"[^>]*\/>/gi, '*[Image: $1]*')
          .replace(/<AsyncImage\b[^>]*\/>/gi, '')
          .replace(/<icon\b[^>]*\/>/gi, '')
          .replace(/<divider\b[^>]*\/>/gi, '')
          .replace(/<badge\b[^>]*>([\s\S]*?)<\/badge>/gi, '**$1**')
          .replace(/<title\b[^>]*>([\s\S]*?)<\/title>/gi, '**$1**')
          .replace(/<text\b[^>]*>([\s\S]*?)<\/text>/gi, '$1')
          .replace(openRe, '')
          .replace(closeRe, '');
        if (depthBefore > 0 || opens > 0) s = s.trimStart();
        if (!s.trim()) {
          if (!lastWasWidgetBlank) {
            out.push('');
            lastWasWidgetBlank = true;
          }
        } else {
          lastWasWidgetBlank = false;
          out.push(s);
        }
      } else {
        lastWasWidgetBlank = false;
        out.push(line);
      }
    }
    return out.join('\n');
  }

  function toDollarMath(text) {
    return splitFenceSegments(text).map(seg => {
      if (seg.fence) return seg.text;
      const codeTokens = [];
      let s = seg.text.replace(/(`+)([\s\S]*?)\1/g, whole => {
        const idx = codeTokens.length;
        codeTokens.push(whole);
        return '\u0000ICODE' + idx + '\u0000';
      });
      s = s.replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => {
        const trimmed = tex.trim();
        return tex.includes('\n') ? '\n$$\n' + trimmed + '\n$$\n' : '$$' + trimmed + '$$';
      });
      s = s.replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => '$' + tex.trim() + '$');
      // Trim outer spaces inside single-$ math for MarkText & Obsidian compatibility (currency-safe).
      s = s.replace(/(?<!\$)\$(?!\$)([ \t]+)([^$\n]+?)([ \t]+)\$(?!\$)/g, (whole, _s1, inner) => {
        const trimmed = inner.trim();
        if (!trimmed || !/[\\^_{}=+<>\/]|[\u0370-\u03FF\u2200-\u22FF]/.test(trimmed)) return whole;
        return '$' + trimmed + '$';
      });
      s = s.replace(/\n{3,}/g, '\n\n');
      return s.replace(/\u0000ICODE(\d+)\u0000/g, (_, idx) => codeTokens[Number(idx)]);
    }).join('\n');
  }

  function portableMarkdown(text) {
    return toDollarMath(stripWidgets(clean(text)));
  }

  function prepareMessages(messages, { assistantOnly = false, portable = false } = {}) {
    return messages
      .filter(m => !assistantOnly || m.role !== 'user')
      .map(m => (portable ? { ...m, text: portableMarkdown(m.text) } : m));
  }

  const CRC32_TABLE = (() => {
    const t = new Uint32Array(256);
    for (let i = 0; i < 256; i++) {
      let c = i;
      for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
      t[i] = c >>> 0;
    }
    return t;
  })();

  function crc32(bytes) {
    let c = 0xffffffff;
    for (let i = 0; i < bytes.length; i++) c = CRC32_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return (c ^ 0xffffffff) >>> 0;
  }

  function dataUrlToBytes(dataUrl) {
    const m = String(dataUrl || '').match(/^data:([^;,]+);base64,([\s\S]+)$/);
    if (!m) return null;
    const mime = m[1].toLowerCase();
    const ext = mime.includes('png') ? 'png'
      : (mime.includes('jpeg') || mime.includes('jpg')) ? 'jpg'
      : mime.includes('webp') ? 'webp'
      : mime.includes('gif') ? 'gif'
      : mime.includes('svg') ? 'svg' : 'bin';
    const b64 = m[2].replace(/\s+/g, '');
    let bytes;
    if (typeof Buffer !== 'undefined') {
      bytes = new Uint8Array(Buffer.from(b64, 'base64'));
    } else {
      const bin = atob(b64);
      bytes = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    }
    return { bytes, ext, mime };
  }

  // Zero-dependency ZIP (STORE / method 0, UTF-8 names) — opens natively on Windows/macOS/Linux.
  function buildZip(entries) {
    const enc = new TextEncoder();
    const parts = [];
    const central = [];
    let offset = 0;

    for (const entry of entries) {
      const nameBytes = enc.encode(String(entry.name || 'file').replace(/^\/+/, ''));
      const dataBytes = entry.data instanceof Uint8Array ? entry.data : enc.encode(String(entry.data ?? ''));
      const crc = crc32(dataBytes);
      const size = dataBytes.length;

      const local = new Uint8Array(30 + nameBytes.length);
      const lv = new DataView(local.buffer);
      lv.setUint32(0, 0x04034b50, true);
      lv.setUint16(4, 20, true);
      lv.setUint16(6, 0x0800, true);
      lv.setUint16(8, 0, true);
      lv.setUint32(14, crc, true);
      lv.setUint32(18, size, true);
      lv.setUint32(22, size, true);
      lv.setUint16(26, nameBytes.length, true);
      local.set(nameBytes, 30);

      const cd = new Uint8Array(46 + nameBytes.length);
      const cv = new DataView(cd.buffer);
      cv.setUint32(0, 0x02014b50, true);
      cv.setUint16(4, 20, true);
      cv.setUint16(6, 20, true);
      cv.setUint16(8, 0x0800, true);
      cv.setUint16(10, 0, true);
      cv.setUint32(16, crc, true);
      cv.setUint32(20, size, true);
      cv.setUint32(24, size, true);
      cv.setUint16(28, nameBytes.length, true);
      cv.setUint32(42, offset, true);
      cd.set(nameBytes, 46);

      parts.push(local, dataBytes);
      central.push(cd);
      offset += local.length + dataBytes.length;
    }

    const cdSize = central.reduce((s, b) => s + b.length, 0);
    const eocd = new Uint8Array(22);
    const ev = new DataView(eocd.buffer);
    ev.setUint32(0, 0x06054b50, true);
    ev.setUint16(8, entries.length, true);
    ev.setUint16(10, entries.length, true);
    ev.setUint32(12, cdSize, true);
    ev.setUint32(16, offset, true);

    const out = new Uint8Array(offset + cdSize + 22);
    let pos = 0;
    for (const p of parts) { out.set(p, pos); pos += p.length; }
    for (const c of central) { out.set(c, pos); pos += c.length; }
    out.set(eocd, pos);
    return out;
  }

  function buildMarkdownBundle({ title, messages, portable = true }) {
    const zipEntries = [];
    let imgCounter = 0;
    const enriched = messages.map(m => {
      let text = portable ? portableMarkdown(m.text) : clean(m.text);
      const media = Array.isArray(m.media) ? m.media : [];
      const links = [];
      for (const item of media) {
        const alt = String(item?.alt || 'Image').replace(/[\[\]\r\n]/g, ' ').trim() || 'Image';
        const decoded = dataUrlToBytes(item?.dataUrl);
        if (decoded) {
          imgCounter++;
          const num = String(imgCounter).padStart(2, '0');
          const relPath = 'assets/img-' + num + '.' + decoded.ext;
          zipEntries.push({ name: relPath, data: decoded.bytes });
          links.push('![' + alt + '](' + relPath + ')');
        } else if (item?.url && /^https?:\/\//i.test(item.url) && !text.includes(item.url)) {
          links.push('![' + alt + '](' + item.url + ')');
        }
      }
      if (links.length) {
        text = (text.trim() ? text.trim() + '\n\n' : '') + links.join('\n\n');
      }
      return { ...m, text };
    });

    const mdBody = enriched.map(m =>
      '='.repeat(78) + '\n\n' + (m.role === 'user' ? 'Prompt:' : 'Response:') + '\n\n' + m.text
    ).join('\n\n');

    const mdName = filename(title, 'md');
    zipEntries.unshift({ name: mdName, data: mdBody });
    return { bytes: buildZip(zipEntries), mdName, assetCount: imgCounter };
  }

  const api = {
    clean,
    filename,
    escapeHtml,
    detectDir,
    highlightCode,
    markdownToHtml,
    parseLegacyMarkdown,
    render,
    renderHTML,
    conversations,
    endpoints,
    fromConversation,
    Collector,
    fence,
    stripWidgets,
    toDollarMath,
    portableMarkdown,
    prepareMessages,
    dataUrlToBytes,
    buildZip,
    buildMarkdownBundle
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChatArchive = api;
})(globalThis);
