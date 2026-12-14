'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const C = require('../core.js');

test('filename sanitizes illegal chars and truncates', () => {
  const name = C.filename('a<b>c:d"e/f\\g|h?i*j', 'md');
  assert.ok(name.endsWith('.md'));
  assert.ok(!/[<>:"/\\|?*]/.test(name));
  assert.ok(name.length <= 94);
});

test('filename prefixes Windows reserved device names', () => {
  assert.ok(C.filename('CON', 'md').startsWith('_'));
  assert.ok(C.filename('nul.txt', 'html').startsWith('_'));
  assert.ok(!C.filename('CONversation', 'md').startsWith('_'));
});

test('filename falls back to Conversation for empty title', () => {
  assert.strictEqual(C.filename('', 'md'), 'Conversation.md');
  assert.strictEqual(C.filename('...', 'json'), 'Conversation.json');
});

test('escapeHtml escapes all special chars', () => {
  assert.strictEqual(C.escapeHtml('<a href="x">&\''), '&lt;a href=&quot;x&quot;&gt;&amp;&#39;');
});

test('detectDir distinguishes rtl, ltr and auto', () => {
  assert.strictEqual(C.detectDir('سلام دنیا'), 'rtl');
  assert.strictEqual(C.detectDir('hello world'), 'ltr');
  assert.strictEqual(C.detectDir('12345'), 'auto');
});

test('markdownToHtml renders headings, bold, italic and hr', () => {
  const html = C.markdownToHtml('# Title\n\nSome **bold** and *italic* text.\n\n---\n');
  assert.ok(html.includes('<h1'));
  assert.ok(html.includes('<strong>bold</strong>'));
  assert.ok(html.includes('<em>italic</em>'));
  assert.ok(html.includes('<hr>'));
});

test('markdownToHtml renders fenced code with syntax highlighting and empty fences', () => {
  const html = C.markdownToHtml('```js\nconst x = 1; // note\n```\n\n```python\n```');
  assert.ok(html.includes('code-card'));
  assert.ok(html.includes('tok-keyword'));
  assert.ok(html.includes('tok-comment'));
  assert.ok(html.includes('Copy code'));
  assert.ok(html.includes('>python<'));
});

test('markdownToHtml renders math fences as math blocks instead of code cards', () => {
  const html = C.markdownToHtml('```math\nE \\in \\mathbb{R}^{100 \\times 27612}\n```\n');
  assert.ok(html.includes('class="math-block"'));
  assert.ok(!html.includes('class="code-card"'));
});

test('highlightCode escapes HTML inside code', () => {
  const html = C.highlightCode('const s = "<b>";', 'js');
  assert.ok(html.includes('&lt;b&gt;'));
  assert.ok(!html.includes('<b>'));
});

test('markdownToHtml renders tables', () => {
  const html = C.markdownToHtml('| a | b |\n| --- | --- |\n| 1 | 2 |\n');
  assert.ok(html.includes('<table'));
  assert.ok(html.includes('<th'));
  assert.ok(html.includes('<td'));
});

test('markdownToHtml renders nested and task lists', () => {
  const html = C.markdownToHtml('- a\n  - b\n- [x] done\n- [ ] todo\n');
  assert.ok(/<ul[^>]*><li[^>]*>a<ul/.test(html));
  assert.ok(html.includes('type="checkbox" disabled checked'));
  assert.ok(html.includes('type="checkbox" disabled>'));
});

test('markdownToHtml supports $, $$, \\(...\\), \\[...\\] math and protects currency', () => {
  const html = C.markdownToHtml('Inline $x^2$ and \\(a + b = c\\) and $$E=mc^2$$ here.\n\n\\[\n\\sum_{i=1}^n x_i\n\\]');
  assert.ok(html.includes('math-inline'));
  assert.ok(html.includes('math-block'));
  assert.ok(html.includes('a + b = c'));
  assert.ok(html.includes('\\sum_{i=1}^n x_i'));
  const currency = C.markdownToHtml('It costs $5 and $10 total.');
  assert.ok(!currency.includes('math-inline'));
});

test('markdownToHtml renders blockquote and links', () => {
  const html = C.markdownToHtml('> quoted\n\n[site](https://example.com)\n');
  assert.ok(html.includes('<blockquote'));
  assert.ok(html.includes('href="https://example.com"'));
});

test('parseLegacyMarkdown handles separator format', () => {
  const md = '='.repeat(40) + '\n\nPrompt:\n\nhello\n\n' + '='.repeat(40) + '\n\nResponse:\n\nhi\n';
  const out = C.parseLegacyMarkdown(md, 'T');
  assert.strictEqual(out.messages.length, 2);
  assert.strictEqual(out.messages[0].role, 'user');
  assert.strictEqual(out.messages[1].role, 'assistant');
  assert.strictEqual(out.messages[0].text, 'hello');
});

test('parseLegacyMarkdown handles heading format and rejects unknown', () => {
  const md = '# T\n\n## Prompt 1\n\nhello\n\n---\n\n## Response 1\n\nhi\n';
  const out = C.parseLegacyMarkdown(md);
  assert.strictEqual(out.title, 'T');
  assert.strictEqual(out.messages.length, 2);
  assert.throws(() => C.parseLegacyMarkdown('no structure here'));
});

test('render produces separator markdown with metadata', () => {
  const md = C.render({ title: 'T', source: 's', messages: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] });
  assert.ok(md.includes('# T'));
  assert.ok(md.includes('## Prompt 1'));
  assert.ok(md.includes('## Response 2'));
  assert.ok(md.includes('Messages: 2'));
});

test('renderHTML defaults to clean markdown rendering, escapes title, and emits offline copyText', () => {
  const html = C.renderHTML({
    title: '<script>x</script>',
    messages: [{ role: 'user', text: 'hi', html: '<img src=x onerror=alert(1)>' }],
    source: 's'
  });
  assert.ok(!html.includes('<script>x</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(!html.includes('onerror=alert(1)'));
  assert.ok(html.includes('toc-list'));
  assert.ok(html.includes('copyRawMessage'));
  assert.ok(html.includes('copyText('));
  assert.ok(html.includes('searchCount'));
  assert.ok(html.includes('exportFullMarkdown'));
});

test('conversations + endpoints + fromConversation walk a branch', () => {
  const conv = {
    title: 'T',
    conversation_id: 'c1',
    current_node: 'n3',
    mapping: {
      n1: { id: 'n1', parent: null, message: { id: 'm1', author: { role: 'user' }, content: { parts: ['hello'] } } },
      n2: { id: 'n2', parent: 'n1', message: { id: 'm2', author: { role: 'assistant' }, content: { parts: ['hi'] } } },
      n3: { id: 'n3', parent: 'n2', message: { id: 'm3', author: { role: 'user' }, content: { parts: ['again'] } } }
    }
  };
  assert.deepStrictEqual(C.conversations([conv]), [conv]);
  assert.deepStrictEqual(C.endpoints(conv), ['n3']);
  const out = C.fromConversation(conv);
  assert.strictEqual(out.messages.length, 3);
  assert.strictEqual(out.url, 'https://chatgpt.com/c/c1');
  assert.strictEqual(out.messages[0].source, 'api');
});

test('fromConversation skips hidden/thoughts/commentary, resolves citations, and fences code content', () => {
  const conv = {
    title: 'Cite & Code',
    current_node: 'n5',
    mapping: {
      n1: { id: 'n1', parent: null, message: { id: 'm1', author: { role: 'user' }, content: { parts: ['question'] } } },
      n2: { id: 'n2', parent: 'n1', message: { id: 'm2', author: { role: 'assistant' }, channel: 'commentary', content: { content_type: 'thoughts', thoughts: ['secret'] } } },
      n3: { id: 'n3', parent: 'n2', message: { id: 'm3', author: { role: 'assistant' }, content: { content_type: 'thoughts', parts: ['hidden reasoning'] } } },
      n4: {
        id: 'n4',
        parent: 'n3',
        message: {
          id: 'm4',
          author: { role: 'assistant' },
          content: { parts: ['Fact \uE200cite\uE202turn0search1\uE201 and stray\uE205.'] },
          metadata: {
            content_references: [{ matched_text: '\uE200cite\uE202turn0search1\uE201', alt: '([Source](https://example.com))' }]
          }
        }
      },
      n5: {
        id: 'n5',
        parent: 'n4',
        message: {
          id: 'm5',
          author: { role: 'assistant' },
          recipient: 'all',
          content: { content_type: 'code', language: 'python', text: 'print(42)' }
        }
      }
    }
  };
  const out = C.fromConversation(conv);
  assert.strictEqual(out.messages.length, 3);
  assert.strictEqual(out.messages[1].text, 'Fact ([Source](https://example.com)) and stray.');
  assert.ok(out.messages[2].text.includes('```python\nprint(42)\n```'));
});

test('fromConversation skips visually hidden nodes and detects cycles', () => {
  const hidden = {
    title: 'T',
    current_node: 'n2',
    mapping: {
      n1: { id: 'n1', parent: null, message: { id: 'm1', author: { role: 'user' }, content: { parts: ['a'] }, metadata: { is_visually_hidden_from_conversation: true } } },
      n2: { id: 'n2', parent: 'n1', message: { id: 'm2', author: { role: 'assistant' }, content: { parts: ['b'] } } }
    }
  };
  assert.strictEqual(C.fromConversation(hidden).messages.length, 1);
  const cyclic = { title: 'T', current_node: 'n1', mapping: { n1: { id: 'n1', parent: 'n2', message: null }, n2: { id: 'n2', parent: 'n1', message: null } } };
  assert.throws(() => C.fromConversation(cyclic));
});

test('Collector dedups, orders down/up, upgrades dom->native-copy, respects turnIndex, and reports stats', () => {
  const c = new C.Collector();
  c.add([
    { id: 'c', role: 'user', text: 'dom C', stable: true, source: 'dom', turnIndex: 3 },
    { id: 'd', role: 'assistant', text: 'dom D', stable: true, source: 'dom', turnIndex: 4 }
  ], 'down');
  c.add([
    { id: 'a', role: 'user', text: 'native A', stable: true, source: 'native-copy', turnIndex: 1 },
    { id: 'b', role: 'assistant', text: 'native B', stable: true, source: 'native-copy', turnIndex: 2 },
    { id: 'c', role: 'user', text: 'native C upgraded', stable: true, source: 'native-copy', turnIndex: 3 }
  ], 'up');
  // Attempting to downgrade native-copy back to dom must NOT overwrite native text
  c.add([
    { id: 'a', role: 'user', text: 'inferior dom A', stable: true, source: 'dom', turnIndex: 1 }
  ], 'down');

  const vals = c.values();
  assert.deepStrictEqual(vals.map(m => m.id), ['a', 'b', 'c', 'd']);
  assert.strictEqual(vals[0].text, 'native A');
  assert.strictEqual(vals[2].text, 'native C upgraded');
  assert.strictEqual(vals[2].source, 'native-copy');

  const st = c.stats();
  assert.strictEqual(st.total, 4);
  assert.strictEqual(st.prompts, 2);
  assert.strictEqual(st.responses, 2);
  assert.strictEqual(st.bySource['native-copy'], 3);
  assert.strictEqual(st.bySource.dom, 1);

  // Disjoint jump with turnIndex sorts accurately
  const jumped = new C.Collector();
  jumped.add([{ id: 't5', role: 'user', text: '5', stable: true, turnIndex: 5, source: 'dom' }], 'down');
  jumped.add([{ id: 't1', role: 'user', text: '1', stable: true, turnIndex: 1, source: 'dom' }], 'down');
  jumped.add([{ id: 't3', role: 'user', text: '3', stable: true, turnIndex: 3, source: 'dom' }], 'up');
  assert.deepStrictEqual(jumped.values().map(m => m.id), ['t1', 't3', 't5']);
});

test('fence escapes embedded backtick runs', () => {
  const out = C.fence('code with ``` inside', 'js');
  assert.ok(out.startsWith('\n\n````js'));
  assert.ok(out.includes('code with ``` inside'));
});

test('Legacy RTL Markdown archive with math and code parses and converts cleanly to standalone HTML', () => {
  const sampleMd = [
    '==============================================================================',
    '',
    'Prompt:',
    '',
    'این فرمول در تحلیل داده‌ها چطور کار می‌کند؟',
    '',
    '==============================================================================',
    '',
    'Response:',
    '',
    'این یک نمونه پاسخ فارسی همراه با English terms، فرمول ریاضی و کد است:',
    '',
    '```math',
    'E = m c^2',
    '```',
    '',
    '```python',
    'def square(x):',
    '    return x * x',
    '```',
    ''
  ].join('\n');

  const parsed = C.parseLegacyMarkdown(sampleMd, 'Sample Archive');
  assert.strictEqual(parsed.messages.length, 2);
  const html = C.renderHTML(parsed);
  assert.ok(html.includes('turn-card'));
  assert.ok(html.includes('dir="rtl"'));
  assert.ok(html.includes('math-block'));
});

test('toDollarMath converts \\[...\\] and \\(...\\) to $$ and $ while preserving code', () => {
  const input = [
    'a \\(x_i\\) b',
    '\\[',
    'Y_i=\\beta_1',
    '\\]',
    'inline `\\[x\\]` code',
    '```python',
    's = "\\[keep\\] \\(y\\)"',
    '```'
  ].join('\n');
  const out = C.toDollarMath(input);
  assert.ok(out.includes('a $x_i$ b'));
  assert.ok(out.includes('$$\nY_i=\\beta_1\n$$'));
  assert.ok(out.includes('inline `\\[x\\]` code'));
  assert.ok(out.includes('s = "\\[keep\\] \\(y\\)"'));
});

test('stripWidgets cleans ChatGPT generative-UI tags, dedents, and preserves tables', () => {
  const input = [
    '<box border radius="lg" padding={3} gap={3}>',
    '  <box gap={1}>',
    '    <badge color="success">وضعیت اول: تعادل</badge>',
    '    \\[',
    '    L=J',
    '    \\]',
    '    <text color="secondary">نشت = تزریق</text>',
    '  </box>',
    '  <divider color="subtle"/>',
    '  <icon name="users" size="xl"/>',
    '  <title size="lg">مدل</title>',
    '  <AsyncImage query="circular flow diagram" width="100%"/>',
    '</box>',
    '| پس‌انداز | <badge color="danger">نشت</badge> | S |'
  ].join('\n');
  const out = C.stripWidgets(input);
  assert.ok(!/<(?:box|badge|divider|icon|title|text|AsyncImage)\b/i.test(out));
  assert.ok(out.includes('**وضعیت اول: تعادل**'));
  assert.ok(out.includes('**مدل**'));
  assert.ok(out.includes('*[Image: circular flow diagram]*'));
  assert.ok(out.includes('| پس‌انداز | **نشت** | S |'));
  assert.ok(out.split('\n').every(l => !/^ {4,}/.test(l)), 'No >=4 space indentation left');
});

test('portableMarkdown converts widget + math snippet to Obsidian-ready $$ blocks', () => {
  const input = '<box>\n  <badge color="success">تعادل</badge>\n  \\[\n  L=J\n  \\]\n</box>';
  const out = C.portableMarkdown(input);
  assert.ok(out.includes('**تعادل**'));
  assert.ok(out.includes('$$\nL=J\n$$'));
});

test('prepareMessages filters user prompts when assistantOnly and applies portableMarkdown', () => {
  const out = C.prepareMessages(
    [{ role: 'user', text: 'q' }, { role: 'assistant', text: '\\(a\\)' }],
    { assistantOnly: true, portable: true }
  );
  assert.strictEqual(out.length, 1);
  assert.strictEqual(out[0].role, 'assistant');
  assert.strictEqual(out[0].text, '$a$');
});

test('renderHTML strips widget tags from rendered turn-body', () => {
  const html = C.renderHTML({
    title: 'Widget Test',
    messages: [{ role: 'assistant', text: '<box><badge color="x">B</badge></box>' }]
  });
  const bodyPart = html.split('class="turn-body')[1].split('<pre class="turn-raw"')[0];
  assert.ok(!bodyPart.includes('&lt;badge'));
  assert.ok(!bodyPart.includes('&lt;box'));
  assert.ok(bodyPart.includes('<strong>B</strong>'));
});

test('toDollarMath trims MarkText-breaking spaces inside $ math $ without touching currency', () => {
  const out = C.toDollarMath('Formula $ E = mc^2 $ and price $ 50 to 60 $');
  assert.ok(out.includes('$E = mc^2$'));
  assert.ok(out.includes('$ 50 to 60 $'));
});

test('buildMarkdownBundle produces a valid ZIP with .md and assets/img-01.png', () => {
  const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';
  const bundle = C.buildMarkdownBundle({
    title: 'Plot Chat',
    messages: [
      { role: 'user', text: 'Show plot', media: [{ dataUrl: tinyPng, alt: 'Input screenshot' }] },
      { role: 'assistant', text: 'Result: \\(x_1 + x_2\\)' }
    ],
    portable: true
  });
  assert.strictEqual(bundle.mdName, 'Plot Chat.md');
  assert.strictEqual(bundle.assetCount, 1);
  assert.ok(bundle.bytes instanceof Uint8Array);
  assert.strictEqual(bundle.bytes[0], 0x50); // P
  assert.strictEqual(bundle.bytes[1], 0x4b); // K
  const text = Buffer.from(bundle.bytes).toString('utf8');
  assert.ok(text.includes('Plot Chat.md'));
  assert.ok(text.includes('assets/img-01.png'));
  assert.ok(text.includes('![Input screenshot](assets/img-01.png)'));
  assert.ok(text.includes('$x_1 + x_2$'));
});

test('Collector preserves media across dom -> native-copy upgrade', () => {
  const col = new C.Collector();
  const media = [{ dataUrl: 'data:image/png;base64,AAAA', alt: 'Chart' }];
  col.add([{ id: 'm1', role: 'assistant', text: 'dom text', html: '<img src="x">', media, stable: true, source: 'dom' }], 'down');
  col.add([{ id: 'm1', role: 'assistant', text: 'copy text', stable: true, source: 'native-copy' }], 'down');
  const [m] = col.values();
  assert.strictEqual(m.text, 'copy text');
  assert.strictEqual(m.html, '<img src="x">');
  assert.deepStrictEqual(m.media, media);
});

test('renderHTML supports preferDomHtml, extraCss, and autoPrint', () => {
  const html = C.renderHTML({
    title: 'Visual Print',
    messages: [{ role: 'assistant', text: 'plain', html: '<div class="katex">x</div>' }],
    preferDomHtml: true,
    extraCss: '.katex{font-size:1.1em}',
    autoPrint: true
  });
  assert.ok(html.includes('<div class="katex">x</div>'));
  assert.ok(html.includes('.katex{font-size:1.1em}'));
  assert.ok(html.includes('window.print()'));
});
