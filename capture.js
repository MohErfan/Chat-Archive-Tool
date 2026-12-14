(function () {
  'use strict';
  const existing = document.getElementById('chat-archive-panel');
  if (existing) existing.dispatchEvent(new Event('chat-archive-close'));
  existing?.remove();

  const host = document.createElement('div');
  host.id = 'chat-archive-panel';
  const shadow = host.attachShadow({ mode: 'open' });
  shadow.innerHTML = `<style>
  :host{all:initial;position:fixed;right:18px;top:18px;z-index:2147483647;width:min(445px,94vw);font:13.5px/1.65 Tahoma,Arial,sans-serif;color:#172d35}
  section{direction:rtl;background:#fff;border:1px solid #b8cbd0;border-radius:14px;box-shadow:0 8px 40px #0003;padding:16px;max-height:88vh;overflow:auto}
  .head{display:flex;align-items:center;justify-content:space-between;gap:6px;margin-bottom:6px}
  .head-left{display:flex;align-items:center;gap:4px}
  h2{font-size:16px;margin:0}
  .badge{display:inline-block;padding:2px 8px;border-radius:999px;font-size:11px;font-weight:bold;background:#e0f2fe;color:#0369a1;border:1px solid #bae6fd}
  p{margin:7px 0}
  button{font:inherit;border:1px solid #abc0c6;border-radius:7px;padding:6px 10px;background:#eef4f5;color:#17323a;cursor:pointer;margin:2px}
  button.primary{background:#0f766e;color:white;border-color:#0f766e;font-weight:bold}
  button.accent{background:#7c3aed;color:white;border-color:#7c3aed;font-weight:bold}
  button.secondary{background:#1e3a8a;color:white;border-color:#1e3a8a}
  button.active{background:#b45309;color:white;border-color:#b45309;font-weight:bold}
  button:disabled{opacity:.45;cursor:default}
  label{display:block;margin:8px 0}
  input[type=text]{box-sizing:border-box;width:100%;padding:6px 8px;font:inherit;border:1px solid #abc0c6;border-radius:6px}
  small{display:block;color:#50666e;font-size:11.5px}
  pre{white-space:pre-wrap;overflow-wrap:anywhere;max-height:84px;overflow:auto;font:12px/1.6 Tahoma;margin:4px 0;padding:6px;background:#f2f5f6;border-radius:6px;direction:auto}
  .row{display:flex;flex-wrap:wrap;gap:4px;margin:6px 0}
  .opt{display:flex;align-items:center;gap:6px;margin:4px 0;font-size:12px}
  .note{font-size:12px;color:#334155}
  .close{padding:2px 8px}
  [hidden]{display:none !important}
  </style><section aria-label="Chat Archive">
  <div class="head">
    <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
      <h2 data-pl="title">ذخیرهٔ گفت‌وگو به HTML و Markdown</h2>
      <span id="platformBadge" class="badge">ChatGPT</span>
    </div>
    <div class="head-left">
      <button class="close" id="panelLang">EN</button>
      <button class="close" id="close">×</button>
    </div>
  </div>
  <small data-pl="version">نسخهٔ 4.0.0 · ذخیرهٔ تصویری (HTML/PDF با عکس و نمودار)، پکیج .zip برای MarkText/Obsidian و پشتیبانی چندپلتفرمی</small>
  <label><span data-pl="fileLabel">نام فایل</span><input id="title" type="text"></label>
  <div class="row">
    <button id="apiBtn" class="accent" hidden data-pl="apiBtn">⚡ دریافت کامل از API</button>
    <button id="start" class="primary" data-pl="start">🔄 اسکرول خودکار کل مسیر</button>
    <button id="watch" data-pl="watch">👁️ ضبط زنده (اسکرول دستی)</button>
    <button id="visible" data-pl="visible">پیام‌های فعلی</button>
    <button id="stop" disabled data-pl="stop">توقف</button>
    <button id="clear" data-pl="clear">پاک‌سازی</button>
  </div>
  <p id="status" role="status" aria-live="polite"></p>
  <p class="note" data-pl="note">در حالت ضبط زنده، کافی است خودت در صفحه به بالا و پایین اسکرول کنی تا تمام پیام‌ها خودکار جمع و ارتقا یابند.</p>
  <label><span data-pl="firstLabel">اولین پیام</span><pre id="first">—</pre></label>
  <label><span data-pl="lastLabel">آخرین پیام</span><pre id="last">—</pre></label>
  <p id="warning" class="note"></p>
  <label class="opt"><input type="checkbox" id="optVisual" checked> <span data-pl="optVisual">حفظ ظاهر صفحه در HTML / PDF (عکس‌ها، نمودارها و ویجت‌ها)</span></label>
  <label class="opt"><input type="checkbox" id="optPortable" checked> <span data-pl="optPortable">فرمول‌ها و ویجت‌ها سازگار با MarkText / Obsidian (برای .md)</span></label>
  <label class="opt"><input type="checkbox" id="optAssistantOnly"> <span data-pl="optAssistantOnly">فقط پاسخ‌های مدل (حذف پرامپت‌های من)</span></label>
  <div class="row">
    <button id="saveHtml" class="primary" disabled data-pl="saveHtml">دانلود فایل .html (پیشنهادی)</button>
    <button id="printPdf" class="accent" disabled data-pl="printPdf">🖨️ چاپ / ذخیره PDF</button>
    <button id="saveZip" class="secondary" hidden disabled data-pl="saveZip">📦 دانلود .zip (MD + عکس‌ها)</button>
    <button id="save" class="secondary" disabled data-pl="save">دانلود فایل .md</button>
    <button id="diagnostic" data-pl="diagnostic">گزارش تشخیصی</button>
    <button id="openOptions" data-pl="openOptions">مبدل فایل‌ها</button>
  </div>
  <small data-pl="diagNote">گزارش تشخیصی فقط ساختار صفحه را ثبت می‌کند؛ متن گفتگو داخل آن نیست.</small>
  </section>`;

  document.documentElement.append(host);
  const $ = id => shadow.getElementById(id);

  function cleanDocTitle() {
    return (document.title || '')
      .replace(/\s*[-–|]\s*(ChatGPT|Google Gemini|Gemini|Claude|DeepSeek|Perplexity|Google AI Studio)\s*$/i, '')
      .trim() || 'Conversation';
  }
  $('title').value = cleanDocTitle();

  const PLATFORM_NAMES = {
    chatgpt: 'ChatGPT',
    gemini: 'Gemini',
    claude: 'Claude',
    deepseek: 'DeepSeek',
    perplexity: 'Perplexity',
    aistudio: 'AI Studio',
    generic: 'Generic Web'
  };

  const PL = {
    fa: {
      title: 'ذخیرهٔ گفت‌وگو به HTML و Markdown',
      version: 'نسخهٔ 4.0.0 · ذخیرهٔ تصویری (HTML/PDF با عکس و نمودار)، پکیج .zip برای MarkText/Obsidian و پشتیبانی چندپلتفرمی',
      fileLabel: 'نام فایل',
      apiBtn: '⚡ دریافت کامل از API',
      start: '🔄 اسکرول خودکار کل مسیر',
      watch: '👁️ ضبط زنده (اسکرول دستی)',
      watchActive: '⏹️ توقف ضبط زنده',
      visible: 'پیام‌های فعلی',
      stop: 'توقف',
      clear: 'پاک‌سازی',
      note: 'در حالت ضبط زنده، کافی است خودت در صفحه به بالا و پایین اسکرول کنی تا تمام پیام‌ها خودکار جمع و ارتقا یابند.',
      firstLabel: 'اولین پیام',
      lastLabel: 'آخرین پیام',
      saveHtml: 'دانلود فایل .html (پیشنهادی)',
      printPdf: '🖨️ چاپ / ذخیره PDF',
      saveZip: '📦 دانلود .zip (MD + عکس‌ها)',
      save: 'دانلود فایل .md',
      diagnostic: 'گزارش تشخیصی',
      openOptions: 'مبدل فایل‌ها',
      diagNote: 'گزارش تشخیصی فقط ساختار صفحه را ثبت می‌کند؛ متن گفتگو داخل آن نیست.',
      optVisual: 'حفظ ظاهر صفحه در HTML / PDF (عکس‌ها، نمودارها و ویجت‌ها)',
      optPortable: 'فرمول‌ها و ویجت‌ها سازگار با MarkText / Obsidian (برای .md)',
      optAssistantOnly: 'فقط پاسخ‌های مدل (حذف پرامپت‌های من)',
      noAssistantMsgs: 'هیچ پاسخ مدلی برای ذخیره وجود ندارد.',
      pdfOpened: 'صفحهٔ آمادهٔ چاپ باز شد؛ در پنجرهٔ چاپ «Save as PDF» را انتخاب کن.',
      pdfBlocked: 'مرورگر باز شدن تب چاپ را مسدود کرد؛ فایل .html را دانلود کن و دکمهٔ «چاپ / ذخیره PDF» داخل آن را بزن.',
      statusIdle: 'یکی از روش‌های جمع‌آوری را انتخاب کن (API، اسکرول خودکار، یا ضبط زنده).',
      counts: '{p} پرسش و {r} پاسخ — {c} نویسه ({src})',
      srcFmt: 'API:{api} · Copy:{cp} · DOM:{dom}',
      sweepUp: 'بارگذاری پیام‌های قدیمی',
      sweepDown: 'پیمایش و جمع‌آوری',
      apiFetching: 'در حال دریافت مستقیم گفت‌وگو از API…',
      apiDone: 'کل گفت‌وگو با موفقیت از API دریافت شد؛ اکنون فایل .html یا .md را دانلود کن.',
      doneBoth: 'هر دو انتهای قابل دسترس صفحه بررسی شد؛ اکنون می‌توانی فایل .html یا .md را دانلود کنی.',
      stoppedKeep: 'متوقف شد؛ {n} پیام جمع‌آوری‌شده حفظ شد و قابل دانلود است.',
      errKeep: 'خطا: {msg} ({n} پیام جمع‌آوری‌شده قابل دانلود است)',
      watching: 'ضبط زنده فعال است؛ در صفحه اسکرول کن تا پیام‌ها جمع شوند',
      watchStopped: 'ضبط زنده متوقف شد',
      cleared: 'فهرست پیام‌ها پاک شد؛ آمادهٔ شروع مجدد.',
      ready: 'آمادهٔ بررسی و ذخیره',
      empty: 'پیامی جمع‌آوری نشد',
      visibleOnly: 'فقط پیام‌های فعلاً بارگذاری‌شده ذخیره می‌شوند.',
      visibleMid: ' این خروجی ممکن است از میانهٔ گفتگو شروع شود.',
      stopping: 'در حال توقف…',
      cancel: 'ذخیره لغو شد.',
      saveFail: 'ذخیره انجام نشد: ',
      navReset: 'گفت‌وگو عوض شد؛ دادهٔ قبلی پاک شد. پس از بارگذاری صفحه، دوباره جمع‌آوری را بزن.',
      newConv: 'گفت‌وگوی جدید؛ آمادهٔ شروع'
    },
    en: {
      title: 'Save chat as HTML & Markdown',
      version: 'v4.0.0 · Visual HTML/PDF (images, charts & widgets), MarkText/Obsidian .zip bundle & multi-LLM capture',
      fileLabel: 'File name',
      apiBtn: '⚡ Fetch Full via API',
      start: '🔄 Auto-scroll whole thread',
      watch: '👁️ Live Watch (manual scroll)',
      watchActive: '⏹️ Stop Live Watch',
      visible: 'Loaded only',
      stop: 'Stop',
      clear: 'Clear',
      note: 'In Live Watch mode, simply scroll up and down yourself; every visible message is captured and upgraded automatically.',
      firstLabel: 'First message',
      lastLabel: 'Last message',
      saveHtml: 'Download .html (recommended)',
      printPdf: '🖨️ Print / Save PDF',
      saveZip: '📦 Download .zip (MD + images)',
      save: 'Download .md',
      diagnostic: 'Diagnostic report',
      openOptions: 'File converter',
      diagNote: 'The diagnostic records page structure only; no conversation text is included.',
      optVisual: 'Preserve page visuals in HTML / PDF (images, charts & widgets)',
      optPortable: 'MarkText / Obsidian-compatible math & widgets (.md)',
      optAssistantOnly: 'Model responses only (drop my prompts)',
      noAssistantMsgs: 'No model responses to save.',
      pdfOpened: 'Print preview opened; choose "Save as PDF" in the print dialog.',
      pdfBlocked: 'Popup blocked; download .html and click "Print / Save PDF" inside it.',
      statusIdle: 'Choose a capture mode (API, Auto-scroll, or Live Watch).',
      counts: '{p} prompts · {r} responses · {c} chars ({src})',
      srcFmt: 'API:{api} · Copy:{cp} · DOM:{dom}',
      sweepUp: 'Loading older messages',
      sweepDown: 'Scrolling & collecting',
      apiFetching: 'Fetching full conversation via API…',
      apiDone: 'Full conversation fetched via API; you can now download .html or .md.',
      doneBoth: 'Both accessible ends traversed; you can now download .html or .md.',
      stoppedKeep: 'Stopped; {n} collected messages were preserved and can be downloaded.',
      errKeep: 'Warning: {msg} ({n} collected messages preserved)',
      watching: 'Live Watch active — scroll the page to capture messages',
      watchStopped: 'Live Watch stopped',
      cleared: 'Cleared collected messages; ready to start.',
      ready: 'Ready to review & save',
      empty: 'No messages collected',
      visibleOnly: 'Only currently loaded messages are saved.',
      visibleMid: ' This output may start mid-conversation.',
      stopping: 'Stopping…',
      cancel: 'Save cancelled.',
      saveFail: 'Save failed: ',
      navReset: 'Conversation changed; previous data cleared. After the page loads, start collecting again.',
      newConv: 'New conversation; ready to start'
    }
  };

  let panelLang = localStorage.getItem('ca-panel-lang') || 'fa';
  function pt(key, vars) {
    let s = (PL[panelLang] && PL[panelLang][key]) || PL.fa[key] || key;
    if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
    return s;
  }

  let collector = new ChatArchive.Collector();
  let running = false;
  let stopped = false;
  let watchActive = false;
  let watchCleanups = [];
  let upgrading = false;
  let capturedURL = location.href;
  let mode = 'not-started';
  let activeContainer = null;

  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));

  function updatePlatformUI() {
    const platform = ChatArchiveDOM.detectPlatform();
    $('platformBadge').textContent = PLATFORM_NAMES[platform] || platform;
    const convId = ChatArchiveNative.conversationId();
    $('apiBtn').hidden = !(platform === 'chatgpt' && convId);
  }

  function applyPanelLang() {
    shadow.querySelectorAll('[data-pl]').forEach(el => {
      if (el.id === 'watch' && watchActive) {
        el.textContent = pt('watchActive');
      } else {
        el.textContent = pt(el.dataset.pl);
      }
    });
    shadow.querySelector('section').style.direction = panelLang === 'fa' ? 'rtl' : 'ltr';
    $('panelLang').textContent = panelLang === 'fa' ? 'EN' : 'فا';
    if (!running && !watchActive && !collector.order.length) {
      $('status').textContent = pt('statusIdle');
    }
  }

  $('panelLang').onclick = () => {
    panelLang = panelLang === 'fa' ? 'en' : 'fa';
    localStorage.setItem('ca-panel-lang', panelLang);
    applyPanelLang();
  };

  updatePlatformUI();
  applyPanelLang();

  $('optVisual').checked = localStorage.getItem('ca-opt-visual') !== '0';
  $('optPortable').checked = localStorage.getItem('ca-opt-portable') !== '0';
  $('optAssistantOnly').checked = localStorage.getItem('ca-opt-assistant-only') === '1';
  $('optVisual').onchange = () => localStorage.setItem('ca-opt-visual', $('optVisual').checked ? '1' : '0');
  $('optPortable').onchange = () => localStorage.setItem('ca-opt-portable', $('optPortable').checked ? '1' : '0');
  $('optAssistantOnly').onchange = () => localStorage.setItem('ca-opt-assistant-only', $('optAssistantOnly').checked ? '1' : '0');

  function resolveScroller() {
    let rootEl = null;
    try { rootEl = ChatArchiveNative.scope().root; } catch { rootEl = document.body; }
    if (activeContainer && activeContainer.isConnected && ChatArchiveDOM.isScrollableEl(activeContainer)) {
      return activeContainer;
    }
    const found = ChatArchiveDOM.findScrollContainer(rootEl);
    activeContainer = found || document.scrollingElement || document.documentElement;
    return activeContainer;
  }

  function update(label) {
    const all = collector.values();
    const st = collector.stats();
    const srcText = pt('srcFmt', { api: st.bySource.api, cp: st.bySource['native-copy'], dom: st.bySource.dom });
    $('status').textContent = label + ' — ' + pt('counts', {
      p: st.prompts,
      r: st.responses,
      c: st.chars.toLocaleString(),
      src: srcText
    });
    $('first').textContent = all[0] ? (all[0].role === 'user' ? 'Prompt: ' : 'Response: ') + all[0].text.slice(0, 600) : '—';
    $('last').textContent = all.at(-1) ? (all.at(-1).role === 'user' ? 'Prompt: ' : 'Response: ') + all.at(-1).text.slice(-600) : '—';
    const dis = running || !all.length;
    $('save').disabled = dis;
    $('saveHtml').disabled = dis;
    $('printPdf').disabled = dis;
    const assetCount = all.reduce((n, m) => n + (Array.isArray(m.media) ? m.media.filter(x => x?.dataUrl).length : 0), 0);
    $('saveZip').hidden = assetCount === 0;
    $('saveZip').disabled = dis || assetCount === 0;
  }

  function stopWatch() {
    if (!watchActive) return;
    watchActive = false;
    for (const fn of watchCleanups) {
      try { fn(); } catch {}
    }
    watchCleanups = [];
    $('watch').classList.remove('active');
    $('watch').textContent = pt('watch');
    if (!running) $('stop').disabled = true;
    update(pt('watchStopped'));
  }

  const routeWatch = setInterval(() => {
    if (!host.isConnected) { clearInterval(routeWatch); return; }
    if (location.href === capturedURL) return;
    if (running) { stopped = true; return; }
    stopWatch();
    collector = new ChatArchive.Collector();
    capturedURL = location.href;
    activeContainer = null;
    $('title').value = cleanDocTitle();
    $('warning').textContent = pt('navReset');
    updatePlatformUI();
    update(pt('newConv'));
  }, 500);

  host.addEventListener('chat-archive-close', () => {
    stopped = true;
    stopWatch();
    clearInterval(routeWatch);
  });

  function check() {
    if (stopped) throw new Error('USER_STOPPED');
    if (location.href !== capturedURL) throw new Error('صفحه عوض شد؛ برای جلوگیری از ترکیب دو گفت‌وگو، دوباره شروع کن.');
  }

  async function collect(direction, { preferNative = true } = {}) {
    let rootEl = document.body;
    try { rootEl = ChatArchiveNative.scope().root; } catch {}
    const list = ChatArchiveNative.entries(rootEl);
    const batch = [];
    for (const entry of list) {
      check();
      const cached = entry.id ? collector.records.get(entry.id) : null;
      if (cached && (cached.source === 'native-copy' || cached.source === 'api') && cached.html) {
        batch.push(cached);
        continue;
      }
      if (cached && !preferNative && cached.html) {
        batch.push(cached);
        continue;
      }
      const message = (cached && (cached.source === 'native-copy' || cached.source === 'api'))
        ? { ...cached }
        : await ChatArchiveNative.captureEntry(entry, { preferNative, rootEl });
      check();
      if (message) {
        if (!message.html && entry.node && typeof ChatArchiveDOM.captureVisual === 'function') {
          try {
            const vis = await ChatArchiveDOM.captureVisual(entry.node);
            if (vis.html) message.html = vis.html;
            if (vis.media?.length) message.media = vis.media;
          } catch {}
        }
        batch.push(message);
      }
    }
    if (batch.length) collector.add(batch, direction);
  }

  async function waitForLoading(container, maxMs = 8000) {
    const startWait = Date.now();
    while (Date.now() - startWait < maxMs && ChatArchiveDOM.isPageLoading(container)) {
      check();
      await sleep(250);
    }
  }

  async function sweep(direction, limit, deadline) {
    let rootEl = document.body;
    try { rootEl = ChatArchiveNative.scope().root; } catch {}
    let candidates = ChatArchiveDOM.scrollCandidates(rootEl);
    if (!candidates.length) candidates = [document.scrollingElement || document.documentElement];
    let ci = 0;
    let container = candidates[0];
    activeContainer = container;
    let edge = 0;
    let stuck = 0;
    let switched = 0;
    let topNudgeDone = 0;

    for (let step = 0; step < limit; step++) {
      check();
      if (Date.now() > deadline) throw new Error('زمان جمع‌آوری به پایان رسید.');
      if (!container.isConnected) {
        container = resolveScroller();
      }
      await waitForLoading(container, 8000);
      await collect(direction);

      const maxTop = Math.max(0, container.scrollHeight - container.clientHeight);
      const pct = maxTop > 0 ? Math.round((container.scrollTop / maxTop) * 100) : 100;
      update((direction === 'up' ? pt('sweepUp') : pt('sweepDown')) + ' · ' + pct + '٪');

      const before = container.scrollTop;
      const height = container.scrollHeight;
      const count = collector.order.length;
      const atBoundary = direction === 'up' ? before <= 5 : before >= maxTop - 5;
      const stepSize = Math.max(200, Math.round(container.clientHeight * 0.55));
      const target = direction === 'up' ? Math.max(0, before - stepSize) : Math.min(maxTop, before + stepSize);

      if (!atBoundary) {
        container.scrollTo({ top: target, behavior: 'instant' });
        if (Math.abs(container.scrollTop - before) < 1 && target !== before) {
          container.scrollTop = target;
        }
        try { container.dispatchEvent(new Event('scroll', { bubbles: true })); } catch {}
        await sleep(350);
      } else {
        if (direction === 'up' && topNudgeDone < 2 && maxTop > 10) {
          topNudgeDone++;
          const nudgeTop = Math.min(120, maxTop);
          container.scrollTop = nudgeTop;
          try { container.dispatchEvent(new Event('scroll', { bubbles: true })); } catch {}
          await sleep(180);
          container.scrollTop = 0;
          try { container.dispatchEvent(new WheelEvent('wheel', { deltaY: -180, bubbles: true, cancelable: true })); } catch {}
          try { container.dispatchEvent(new Event('scroll', { bubbles: true })); } catch {}
        }
        await sleep(1200);
      }

      check();
      await waitForLoading(container, 8000);
      await collect(direction);

      const now = container.scrollTop;
      const nowHeight = container.scrollHeight;
      const nowCount = collector.order.length;
      const moved = Math.abs(now - before) > 2;
      const grew = Math.abs(nowHeight - height) > 4;
      const gained = nowCount > count;

      if (moved || grew || gained) {
        edge = 0;
        stuck = 0;
        if (grew || gained) topNudgeDone = 0;
        continue;
      }

      if (atBoundary) {
        if (++edge >= 4) return;
        continue;
      }

      try {
        container.dispatchEvent(new WheelEvent('wheel', {
          deltaY: direction === 'up' ? -180 : 180,
          bubbles: true,
          cancelable: true
        }));
      } catch {}

      if (++stuck >= 4) {
        stuck = 0;
        candidates = ChatArchiveDOM.scrollCandidates(rootEl);
        if (!candidates.length || candidates.length === 1) {
          throw new Error('پیمایش صفحه در میانهٔ مسیر متوقف شد.');
        }
        ci = (ci + 1) % candidates.length;
        container = candidates[ci];
        activeContainer = container;
        if (++switched > candidates.length * 2) {
          throw new Error('پیمایش صفحه پیش نرفت؛ ساختار اسکرول شناسایی نشد.');
        }
      }
    }
    throw new Error('حد پیمایش تمام شد.');
  }

  $('apiBtn').onclick = async () => {
    if (running) return;
    stopWatch();
    running = true;
    stopped = false;
    $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = true;
    $('stop').disabled = true;
    $('save').disabled = $('saveHtml').disabled = $('saveZip').disabled = $('printPdf').disabled = true;
    $('status').textContent = pt('apiFetching');
    try {
      const res = await ChatArchiveNative.fetchConversationAPI();
      const nextCollector = new ChatArchive.Collector();
      nextCollector.add(res.messages, 'down');
      collector = nextCollector;
      mode = 'ChatGPT Direct API';
      if (res.title && res.title !== 'Conversation') {
        $('title').value = res.title;
      }
      $('warning').textContent = pt('apiDone');
    } catch (error) {
      $('warning').textContent = (error?.message || String(error)) + ' — می‌توانی از اسکرول خودکار یا ضبط زنده استفاده کنی.';
    } finally {
      running = false;
      $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = false;
      update(collector.order.length ? pt('ready') : pt('empty'));
      updatePlatformUI();
    }
  };

  $('start').onclick = async () => {
    if (running) return;
    stopWatch();
    capturedURL = location.href;
    stopped = false;
    running = true;
    activeContainer = null;
    mode = 'Auto-scroll + native Copy / DOM Markdown';
    $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = true;
    $('stop').disabled = false;
    $('save').disabled = $('saveHtml').disabled = $('saveZip').disabled = $('printPdf').disabled = true;
    let outcome = '';
    try {
      if (!ChatArchiveNative.entries().length) {
        throw new Error('ساختار پیام‌های این صفحه شناسایی نشد. دکمهٔ «گزارش تشخیصی» را بزن.');
      }
      const deadline = Date.now() + 25 * 60 * 1000;
      await sweep('up', 3000, deadline);
      await sweep('down', 3000, deadline);
      outcome = pt('doneBoth');
    } catch (error) {
      if (error?.message === 'USER_STOPPED') {
        outcome = pt('stoppedKeep', { n: collector.order.length });
      } else {
        outcome = pt('errKeep', { msg: error?.message || String(error), n: collector.order.length });
      }
    } finally {
      running = false;
      $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = false;
      $('stop').disabled = true;
      if (location.href !== capturedURL) {
        collector = new ChatArchive.Collector();
        outcome = pt('navReset');
      }
      $('warning').textContent = outcome + (collector.unstable ? ' (بعضی شناسه‌ها موقت بودند؛ ترتیب را بررسی کن.)' : '');
      update(collector.order.length ? pt('ready') : pt('empty'));
      updatePlatformUI();
    }
  };

  async function runWatchUpgradeLoop() {
    if (upgrading || !watchActive) return;
    upgrading = true;
    try {
      let rootEl = document.body;
      try { rootEl = ChatArchiveNative.scope().root; } catch {}
      const list = ChatArchiveNative.entries(rootEl);
      const batch = [];
      for (const entry of list) {
        if (!watchActive) break;
        const cached = entry.id ? collector.records.get(entry.id) : null;
        if (cached && (cached.source === 'native-copy' || cached.source === 'api') && cached.html) {
          batch.push(cached);
          continue;
        }
        const msg = (cached && (cached.source === 'native-copy' || cached.source === 'api'))
          ? { ...cached }
          : await ChatArchiveNative.captureEntry(entry, { preferNative: true, rootEl });
        if (msg) {
          if (!msg.html && entry.node && typeof ChatArchiveDOM.captureVisual === 'function') {
            try {
              const vis = await ChatArchiveDOM.captureVisual(entry.node);
              if (vis.html) msg.html = vis.html;
              if (vis.media?.length) msg.media = vis.media;
            } catch {}
          }
          batch.push(msg);
        }
      }
      if (batch.length) {
        collector.add(batch, 'down');
        if (watchActive) update(pt('watching'));
      }
    } catch {}
    finally {
      upgrading = false;
    }
  }

  $('watch').onclick = async () => {
    if (running) return;
    if (watchActive) {
      stopWatch();
      return;
    }
    capturedURL = location.href;
    stopped = false;
    watchActive = true;
    mode = 'Live Manual Watch + Native Copy upgrade';
    $('watch').classList.add('active');
    $('watch').textContent = pt('watchActive');
    $('stop').disabled = false;

    let lastDomPass = 0;
    let upgradeTimer = null;
    const scroller = resolveScroller();
    let lastScrollTop = scroller ? scroller.scrollTop : 0;

    const handleActivity = () => {
      if (!watchActive || running) return;
      const now = Date.now();
      const curTop = scroller ? scroller.scrollTop : 0;
      const dir = curTop < lastScrollTop ? 'up' : 'down';
      lastScrollTop = curTop;
      if (now - lastDomPass >= 180) {
        lastDomPass = now;
        try {
          let rootEl = document.body;
          try { rootEl = ChatArchiveNative.scope().root; } catch {}
          const list = ChatArchiveNative.entries(rootEl);
          const batch = [];
          for (const entry of list) {
            const cached = entry.id ? collector.records.get(entry.id) : null;
            if (cached) {
              batch.push(cached);
              continue;
            }
            const text = ChatArchiveDOM.markdown(entry.node);
            if (text && text.trim()) {
              batch.push({
                id: entry.id,
                role: entry.role,
                text,
                stable: Boolean(entry.stable),
                turnIndex: entry.turnIndex,
                source: 'dom'
              });
            }
          }
          if (batch.length) collector.add(batch, dir);
          update(pt('watching'));
        } catch {}
      }
      clearTimeout(upgradeTimer);
      upgradeTimer = setTimeout(() => { runWatchUpgradeLoop(); }, 350);
    };

    let observeRoot = document.body;
    try { observeRoot = ChatArchiveNative.scope().root || document.body; } catch {}

    const observer = new MutationObserver(handleActivity);
    observer.observe(observeRoot, { childList: true, subtree: true });
    document.addEventListener('scroll', handleActivity, { capture: true, passive: true });

    watchCleanups.push(() => {
      clearTimeout(upgradeTimer);
      observer.disconnect();
      document.removeEventListener('scroll', handleActivity, { capture: true });
    });

    handleActivity();
    await runWatchUpgradeLoop();
  };

  $('visible').onclick = async () => {
    if (running) return;
    stopWatch();
    capturedURL = location.href;
    activeContainer = null;
    mode = 'Currently loaded messages only';
    running = true;
    stopped = false;
    $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = true;
    $('stop').disabled = false;
    try {
      await collect('down');
      $('warning').textContent = pt('visibleOnly') + pt('visibleMid');
    } catch (error) {
      $('warning').textContent = error?.message || String(error);
    } finally {
      running = false;
      $('start').disabled = $('visible').disabled = $('apiBtn').disabled = $('watch').disabled = false;
      $('stop').disabled = true;
      update(collector.order.length ? pt('ready') : pt('empty'));
      updatePlatformUI();
    }
  };

  $('stop').onclick = () => {
    stopped = true;
    if (watchActive) {
      stopWatch();
      return;
    }
    $('status').textContent = pt('stopping');
  };

  $('clear').onclick = () => {
    if (running) return;
    collector = new ChatArchive.Collector();
    activeContainer = null;
    $('warning').textContent = '';
    update(pt('cleared'));
  };

  $('close').onclick = () => {
    stopped = true;
    stopWatch();
    clearInterval(routeWatch);
    host.remove();
  };

  $('diagnostic').onclick = async () => {
    try {
      const report = ChatArchiveDOM.diagnostics();
      try {
        let rootEl = document.body;
        try { rootEl = ChatArchiveNative.scope().root; } catch {}
        const candidates = ChatArchiveDOM.scrollCandidates(rootEl);
        report.scroll = {
          candidateCount: candidates.length,
          candidates: candidates.slice(0, 8).map(el => ChatArchiveDOM.scrollInfo(el)),
          activeContainer: ChatArchiveDOM.scrollInfo(activeContainer || resolveScroller())
        };
      } catch (scrollError) {
        report.scroll = { error: String(scrollError?.message || scrollError) };
      }
      $('status').textContent = await ChatArchiveSave.saveFile(JSON.stringify(report, null, 2), 'Chat_Archive_diagnostic.json');
    } catch (error) {
      $('status').textContent = error?.name === 'AbortError' ? pt('cancel') : (pt('saveFail') + (error?.message || error));
    }
  };

  $('openOptions').onclick = async () => {
    if (typeof chrome !== 'undefined' && chrome.runtime?.sendMessage) {
      try {
        await chrome.runtime.sendMessage({ type: 'chat-archive-open-options' });
      } catch (error) {
        $('warning').textContent = error?.message || String(error);
      }
    }
  };

  function verifyBeforeSave() {
    if (location.href !== capturedURL) {
      $('warning').textContent = pt('navReset');
      return null;
    }
    const messages = collector.values();
    if (!messages.length) return null;
    if (messages.some(m => m.role === 'assistant' && /^(?:#{1,6}\s*)?(?:ChatGPT said|ChatGPT|Assistant)\s*[:：]?$/i.test(m.text.trim()))) {
      $('warning').textContent = 'متن یکی از پاسخ‌ها فقط عنوان گوینده است؛ گزارش تشخیصی را بگیر.';
      return null;
    }
    return messages;
  }

  function buildHtmlDoc({ autoPrint = false } = {}) {
    const rawMessages = verifyBeforeSave();
    if (!rawMessages) return null;
    const messages = ChatArchive.prepareMessages(rawMessages, { assistantOnly: $('optAssistantOnly').checked });
    if (!messages.length) {
      $('warning').textContent = pt('noAssistantMsgs');
      return null;
    }
    const useVisual = $('optVisual').checked && messages.some(m => m.html);
    const extraCss = useVisual && typeof ChatArchiveDOM.collectPageStyles === 'function'
      ? ChatArchiveDOM.collectPageStyles()
      : '';
    return ChatArchive.renderHTML({
      title: $('title').value,
      url: capturedURL,
      messages,
      source: mode + ' (' + (PLATFORM_NAMES[ChatArchiveDOM.detectPlatform()] || 'Web') + ')',
      warnings: collector.unstable ? ['Some message IDs were heuristic/unstable during collection.'] : [],
      preferDomHtml: useVisual,
      extraCss,
      autoPrint
    });
  }

  $('saveHtml').onclick = async () => {
    const html = buildHtmlDoc({ autoPrint: false });
    if (!html) return;
    try {
      $('status').textContent = await ChatArchiveSave.saveFile(html, ChatArchive.filename($('title').value, 'html'));
    } catch (error) {
      $('status').textContent = error?.name === 'AbortError' ? pt('cancel') : (pt('saveFail') + (error?.message || error));
    }
  };

  $('printPdf').onclick = () => {
    const html = buildHtmlDoc({ autoPrint: true });
    if (!html) return;
    const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const win = window.open(url, '_blank');
    if (win) {
      $('status').textContent = pt('pdfOpened');
      let printed = false;
      const triggerPrint = () => {
        if (printed) return;
        printed = true;
        try { win.focus(); win.print(); } catch {}
      };
      try { win.addEventListener('load', () => setTimeout(triggerPrint, 250), { once: true }); } catch {}
      setTimeout(triggerPrint, 900);
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } else {
      URL.revokeObjectURL(url);
      $('warning').textContent = pt('pdfBlocked');
    }
  };

  $('saveZip').onclick = async () => {
    const rawMessages = verifyBeforeSave();
    if (!rawMessages) return;
    const messages = ChatArchive.prepareMessages(rawMessages, { assistantOnly: $('optAssistantOnly').checked });
    if (!messages.length) {
      $('warning').textContent = pt('noAssistantMsgs');
      return;
    }
    const bundle = ChatArchive.buildMarkdownBundle({
      title: $('title').value,
      messages,
      portable: $('optPortable').checked
    });
    try {
      $('status').textContent = await ChatArchiveSave.saveBytes(bundle.bytes, ChatArchive.filename($('title').value, 'zip'), 'application/zip');
    } catch (error) {
      $('status').textContent = error?.name === 'AbortError' ? pt('cancel') : (pt('saveFail') + (error?.message || error));
    }
  };

  $('save').onclick = async () => {
    const rawMessages = verifyBeforeSave();
    if (!rawMessages) return;
    const messages = ChatArchive.prepareMessages(rawMessages, {
      assistantOnly: $('optAssistantOnly').checked,
      portable: $('optPortable').checked
    });
    if (!messages.length) {
      $('warning').textContent = pt('noAssistantMsgs');
      return;
    }
    const text = ChatArchiveNative.render(messages);
    try {
      $('status').textContent = await ChatArchiveSave.saveFile(text, ChatArchive.filename($('title').value, 'md'));
    } catch (error) {
      $('status').textContent = error?.name === 'AbortError' ? pt('cancel') : (pt('saveFail') + (error?.message || error));
    }
  };
})();
