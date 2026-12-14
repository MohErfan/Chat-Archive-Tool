'use strict';
const $ = id => document.getElementById(id);
let data = [], selected = null, output = null, mdParsed = null, mdFileText = '';

const I18N = {
  fa: {
    h1: 'آرشیو گفت‌وگو به HTML، PDF و Markdown (نسخهٔ ۴.۰)',
    intro: 'برای ذخیرهٔ مستقیم از صفحهٔ بازِ <b>ChatGPT</b> (شامل حالت Work Mode و پروژه‌ها)، <b>Gemini</b>، <b>Claude</b>، <b>DeepSeek</b>، <b>Perplexity</b> و سایر چت‌بات‌ها، روی آیکون افزونه کلیک کن. این صفحه نیز به‌صورت کاملاً آفلاین فایل‌های <b dir="ltr">conversations.json</b> یا آرشیوهای قبلی <b dir="ltr">.md</b> را به فایل تعاملی <b>HTML</b> تبدیل می‌کند.',
    install: 'نصب و استفاده در Chrome یا Edge',
    step1: 'در نوار آدرس <b dir="ltr">chrome://extensions</b> یا <b dir="ltr">edge://extensions</b> را باز کن.',
    step2: '<b>Developer mode</b> را روشن کن و <b>Load unpacked</b> را بزن (یا اگر قبلاً نصب کرده‌ای، دکمهٔ <b>Reload</b> روی کارت افزونه را بزن).',
    step3: 'پوشهٔ <b dir="ltr">Chat_Archive_Tool</b> را انتخاب کن.',
    step4: 'گفت‌وگوی مورد نظر را در <b>chatgpt.com</b>، <b>gemini.google.com</b>، <b>claude.ai</b> یا هر صفحهٔ گفت‌وگوی دیگر باز کن و روی آیکون افزونه بزن.',
    step5: 'یکی از سه روش <b>دریافت کامل از API</b> (در ChatGPT)، <b>اسکرول خودکار کل مسیر</b>، یا <b>ضبط زنده (اسکرول دستی)</b> را بزن و در پایان <b>دانلود .html</b> یا <b>دانلود .md</b> را انتخاب کن.',
    privacy: 'افزونه فقط پس از کلیک تو روی تب فعلی اجرا می‌شود و هیچ داده‌ای را به هیچ سروری ارسال نمی‌کند.',
    s1h: '۱. تبدیل فایل آرشیو قبلی (.md) به صفحهٔ تمیز HTML',
    s1p: 'اگر قبلاً گفت‌وگوهایی را با نسخهٔ قبلی ابزار یا به‌صورت دستی با ساختار <code>Prompt: / Response:</code> در فایل <b dir="ltr">.md</b> ذخیره کرده‌ای، آن را انتخاب کن تا بلافاصله به یک فایل HTML کامل و تعاملی تبدیل شود:',
    mdLabel: 'فایل Markdown (.md)',
    mdIdle: 'فایل Markdown انتخاب نشده است.',
    mdBtn: 'دانلود نسخهٔ تمیز HTML (.html)',
    mdFixBtn: 'دانلود .md اصلاح‌شده برای Obsidian',
    optAssistantOnly: 'فقط پاسخ‌های مدل (حذف پرامپت‌های من)',
    s2h: '۲. تبدیل فایل خروجی کامل ChatGPT (conversations.json) به HTML یا Markdown',
    s2p: 'اگر فایل خروجی <b dir="ltr">conversations.json</b> را داری، آن را انتخاب کن تا بدون نیاز به اسکرول، هر گفت‌وگو و شاخه‌ای را با فرمت HTML یا Markdown استخراج کنی:',
    jsonLabel: 'فایل JSON',
    searchLabel: 'جست‌وجوی عنوان',
    convLabel: 'گفت‌وگو',
    branchLabel: 'شاخهٔ گفتگو',
    jsonIdle: 'فایلی انتخاب نشده است.',
    firstMsg: 'اولین پیام',
    lastMsg: 'آخرین پیام',
    htmlBtn: 'دانلود HTML تعاملی (.html)',
    mdBtn2: 'دانلود Markdown (.md)',
    footer: 'نسخهٔ 4.0.0 · پردازش ۱۰۰٪ محلی در مرورگر شما',
    ready: '{n} پیام در این شاخه آمادهٔ دانلود به صورت HTML یا Markdown است.',
    noConv: 'گفت‌وگویی انتخاب نشده است.',
    reading: 'در حال خواندن فایل محلی…',
    badJson: 'ساختار conversations.json یا mapping گفت‌وگو پیدا نشد.',
    readFail: 'خواندن فایل ممکن نشد: ',
    cancel: 'ذخیره لغو شد.',
    saveFail: 'ذخیره انجام نشد: ',
    mdRead: 'فایل خوانده شد: {n} پیام ({p} پرسش و {r} پاسخ). آمادهٔ تبدیل به HTML.',
    mdFail: 'خطا در خواندن فایل Markdown: ',
    branchPick: 'شاخه را انتخاب کن…',
    branchRecorded: 'شاخهٔ ثبت‌شده',
    branchN: 'شاخهٔ '
  },
  en: {
    h1: 'Chat Archive to HTML, PDF & Markdown (v4.0)',
    intro: 'Click the extension icon on <b>ChatGPT</b> (including Projects / Work Mode), <b>Gemini</b>, <b>Claude</b>, <b>DeepSeek</b>, <b>Perplexity</b>, or other chat pages. This page also works offline on its own to convert <b dir="ltr">conversations.json</b> or older <b dir="ltr">.md</b> archives into interactive <b>HTML</b>.',
    install: 'Install & use in Chrome or Edge',
    step1: 'Open <b dir="ltr">chrome://extensions</b> or <b dir="ltr">edge://extensions</b> in the address bar.',
    step2: 'Enable <b>Developer mode</b> and click <b>Load unpacked</b> (or <b>Reload</b> on the extension card if already installed).',
    step3: 'Select the <b dir="ltr">Chat_Archive_Tool</b> folder.',
    step4: 'Open your conversation on <b>chatgpt.com</b>, <b>gemini.google.com</b>, <b>claude.ai</b>, or another LLM site and click the extension icon.',
    step5: 'Choose <b>Fetch Full via API</b> (ChatGPT), <b>Auto-scroll whole thread</b>, or <b>Live Watch (manual scroll)</b>, then click <b>Download .html</b> or <b>Download .md</b>.',
    privacy: 'The extension runs only after you click it on the current tab and sends no data to any server.',
    s1h: '1. Convert an older archive (.md) to a clean HTML page',
    s1p: 'If you previously saved conversations with an older version or manually using the <code>Prompt: / Response:</code> structure in a <b dir="ltr">.md</b> file, select it to instantly convert it into a complete, interactive HTML file:',
    mdLabel: 'Markdown file (.md)',
    mdIdle: 'No Markdown file selected.',
    mdBtn: 'Download clean HTML (.html)',
    mdFixBtn: 'Download Obsidian-ready .md',
    optAssistantOnly: 'Model responses only (drop my prompts)',
    s2h: '2. Convert a full ChatGPT export (conversations.json) to HTML or Markdown',
    s2p: 'If you have a <b dir="ltr">conversations.json</b> export, select it to extract any conversation and branch as HTML or Markdown without scrolling:',
    jsonLabel: 'JSON file',
    searchLabel: 'Search titles',
    convLabel: 'Conversation',
    branchLabel: 'Conversation branch',
    jsonIdle: 'No file selected.',
    firstMsg: 'First message',
    lastMsg: 'Last message',
    htmlBtn: 'Download interactive HTML (.html)',
    mdBtn2: 'Download Markdown (.md)',
    footer: 'Version 4.0.0 · 100% local processing in your browser',
    ready: '{n} messages in this branch are ready to download as HTML or Markdown.',
    noConv: 'No conversation selected.',
    reading: 'Reading local file…',
    badJson: 'No conversations.json structure or conversation mapping found.',
    readFail: 'Could not read file: ',
    cancel: 'Save cancelled.',
    saveFail: 'Save failed: ',
    mdRead: 'File read: {n} messages ({p} prompts, {r} responses). Ready to convert to HTML.',
    mdFail: 'Error reading Markdown file: ',
    branchPick: 'Choose a branch…',
    branchRecorded: 'Recorded branch',
    branchN: 'Branch '
  }
};

let lang = localStorage.getItem('ca-lang') || 'fa';
function t(key, vars) {
  let s = (I18N[lang] && I18N[lang][key]) || I18N.fa[key] || key;
  if (vars) for (const k in vars) s = s.split('{' + k + '}').join(vars[k]);
  return s;
}
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'fa' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach(el => {
    if (el.id === 'mdStatus' || el.id === 'status') return;
    el.innerHTML = t(el.dataset.i18n);
  });
  const lt = $('langToggle');
  if (lt) lt.textContent = lang === 'fa' ? 'English' : 'فارسی';
}
function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  localStorage.setItem('ca-theme', theme);
}
function reset(message) {
  output = null;
  $('download').disabled = $('downloadHtml').disabled = true;
  $('first').textContent = $('last').textContent = '—';
  $('status').textContent = message;
}
function preview() {
  reset('');
  if (!selected || !$('branch').value) return;
  try {
    output = ChatArchive.fromConversation(selected, $('branch').value);
    const m = output.messages;
    $('first').textContent = m[0]?.text.slice(0, 2000) || '—';
    $('last').textContent = m.at(-1)?.text.slice(0, 2000) || '—';
    $('status').textContent = t('ready', { n: m.length });
    $('download').disabled = $('downloadHtml').disabled = !m.length;
  } catch (error) {
    reset(error.message);
  }
}
function choose() {
  selected = $('conversation').value === '' ? null : data[Number($('conversation').value)];
  $('branch').replaceChildren();
  if (!selected) { reset(t('noConv')); return; }
  const endpoints = ChatArchive.endpoints(selected);
  if (endpoints.length > 1) $('branch').add(new Option(t('branchPick'), ''));
  endpoints.forEach((id, i) => {
    const text = selected.mapping[id]?.message?.content?.parts?.filter(p => typeof p === 'string').join(' ').slice(0, 90) || id;
    $('branch').add(new Option((selected.current_node ? t('branchRecorded') : t('branchN') + (i + 1)) + ': ' + text, id));
  });
  $('branch').disabled = endpoints.length < 2;
  preview();
}
function list() {
  $('conversation').replaceChildren();
  const query = $('search').value.toLocaleLowerCase();
  data.forEach((c, i) => {
    if ((c.title || 'Conversation').toLocaleLowerCase().includes(query)) {
      $('conversation').add(new Option(c.title || 'Conversation', String(i)));
    }
  });
  $('conversation').disabled = !$('conversation').options.length;
  choose();
}

$('file').onchange = async () => {
  reset(t('reading'));
  data = [];
  selected = null;
  $('conversation').replaceChildren();
  $('branch').replaceChildren();
  $('search').disabled = $('conversation').disabled = $('branch').disabled = true;
  try {
    const file = $('file').files[0];
    if (!file) return;
    const parsed = JSON.parse((await file.text()).replace(/^\uFEFF/, ''));
    data = ChatArchive.conversations(parsed);
    if (!data.length) throw new Error(t('badJson'));
    $('search').disabled = false;
    $('search').value = '';
    list();
  } catch (error) {
    reset(t('readFail') + error.message);
  }
};
$('search').oninput = list;
$('conversation').onchange = choose;
$('branch').onchange = preview;

$('download').onclick = async () => {
  if (!output) return;
  const assistantOnly = Boolean($('optAssistantOnly')?.checked);
  const filtered = { ...output, messages: ChatArchive.prepareMessages(output.messages, { assistantOnly, portable: true }) };
  try {
    $('status').textContent = await ChatArchiveSave.saveFile(ChatArchive.render(filtered), ChatArchive.filename(output.title, 'md'));
  } catch (error) {
    $('status').textContent = error.name === 'AbortError' ? t('cancel') : (t('saveFail') + error.message);
  }
};
$('downloadHtml').onclick = async () => {
  if (!output) return;
  const assistantOnly = Boolean($('optAssistantOnly')?.checked);
  const filtered = { ...output, messages: ChatArchive.prepareMessages(output.messages, { assistantOnly }) };
  try {
    $('status').textContent = await ChatArchiveSave.saveFile(ChatArchive.renderHTML(filtered), ChatArchive.filename(output.title, 'html'));
  } catch (error) {
    $('status').textContent = error.name === 'AbortError' ? t('cancel') : (t('saveFail') + error.message);
  }
};

if ($('mdFile')) {
  $('mdFile').onchange = async () => {
    mdParsed = null;
    mdFileText = '';
    $('downloadMdToHtml').disabled = true;
    if ($('downloadMdFixed')) $('downloadMdFixed').disabled = true;
    try {
      const file = $('mdFile').files[0];
      if (!file) return;
      const baseTitle = file.name.replace(/\.md$/i, '');
      const text = (await file.text()).replace(/^\uFEFF/, '');
      mdFileText = text;
      mdParsed = ChatArchive.parseLegacyMarkdown(text, baseTitle);
      const pCount = mdParsed.messages.filter(m => m.role === 'user').length;
      const rCount = mdParsed.messages.length - pCount;
      $('mdStatus').textContent = t('mdRead', { n: mdParsed.messages.length, p: pCount, r: rCount });
      $('downloadMdToHtml').disabled = false;
      if ($('downloadMdFixed')) $('downloadMdFixed').disabled = false;
    } catch (error) {
      $('mdStatus').textContent = t('mdFail') + error.message;
    }
  };
  $('downloadMdToHtml').onclick = async () => {
    if (!mdParsed) return;
    const assistantOnly = Boolean($('optAssistantOnly')?.checked);
    const filtered = { ...mdParsed, messages: ChatArchive.prepareMessages(mdParsed.messages, { assistantOnly }) };
    try {
      const html = ChatArchive.renderHTML(filtered);
      $('mdStatus').textContent = await ChatArchiveSave.saveFile(html, ChatArchive.filename(mdParsed.title, 'html'));
    } catch (error) {
      $('mdStatus').textContent = error.name === 'AbortError' ? t('cancel') : (t('saveFail') + error.message);
    }
  };
  if ($('downloadMdFixed')) {
    $('downloadMdFixed').onclick = async () => {
      if (!mdParsed) return;
      const assistantOnly = Boolean($('optAssistantOnly')?.checked);
      const fixedText = assistantOnly
        ? ChatArchive.render({
            ...mdParsed,
            messages: ChatArchive.prepareMessages(mdParsed.messages, { assistantOnly: true, portable: true })
          })
        : ChatArchive.portableMarkdown(mdFileText);
      try {
        $('mdStatus').textContent = await ChatArchiveSave.saveFile(fixedText, ChatArchive.filename(mdParsed.title + ' (Obsidian)', 'md'));
      } catch (error) {
        $('mdStatus').textContent = error.name === 'AbortError' ? t('cancel') : (t('saveFail') + error.message);
      }
    };
  }
}

$('themeToggle').onclick = () => applyTheme(document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark');
$('langToggle').onclick = () => { lang = lang === 'fa' ? 'en' : 'fa'; localStorage.setItem('ca-lang', lang); applyLang(); };
applyTheme(localStorage.getItem('ca-theme') || (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
applyLang();
