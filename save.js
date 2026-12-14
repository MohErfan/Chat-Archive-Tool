(function (root) {
  'use strict';

  const MAX_EXTENSION_DATA_BYTES = 1_350_000;

  function utf8ByteLength(text) {
    if (typeof TextEncoder !== 'undefined') {
      return new TextEncoder().encode(text).length;
    }
    return String(text || '').length * 3;
  }

  function fileMeta(filename) {
    const lower = String(filename || '').toLowerCase();
    if (lower.endsWith('.zip')) {
      return { mime: 'application/zip', pickerType: { description: 'ZIP Archive', accept: { 'application/zip': ['.zip'] } } };
    }
    if (lower.endsWith('.json')) {
      return { mime: 'application/json', pickerType: { description: 'JSON', accept: { 'application/json': ['.json'] } } };
    }
    if (lower.endsWith('.html')) {
      return { mime: 'text/html', pickerType: { description: 'HTML Document', accept: { 'text/html': ['.html'] } } };
    }
    return { mime: 'text/markdown', pickerType: { description: 'Markdown', accept: { 'text/markdown': ['.md'] } } };
  }

  async function saveFile(text, filename) {
    const content = String(text ?? '');
    const bytes = utf8ByteLength(content);

    if (
      typeof chrome !== 'undefined' &&
      chrome.runtime?.id &&
      chrome.runtime?.sendMessage &&
      bytes <= MAX_EXTENSION_DATA_BYTES
    ) {
      const result = await chrome.runtime.sendMessage({ type: 'chat-archive-save', text: content, filename });
      if (!result?.ok) throw new Error(result?.error || 'ذخیره انجام نشد. افزونه را Reload کن.');
      return 'درخواست ذخیره به مرورگر ارسال شد.';
    }

    const { mime, pickerType } = fileMeta(filename);
    if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
      const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [pickerType] });
      const stream = await handle.createWritable();
      await stream.write(content);
      await stream.close();
      return 'فایل ذخیره شد.';
    }

    if (
      typeof document !== 'undefined' &&
      typeof Blob !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      const blob = new Blob([content], { type: mime + ';charset=utf-8' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return 'دانلود فایل آغاز شد.';
    }

    throw new Error('این صفحه نمی‌تواند محل ذخیره را بپرسد. آن را از Options افزونه باز کن یا Chrome/Edge را به‌روز کن.');
  }

  async function saveBytes(bytes, filename, mimeOverride) {
    const data = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
    const { mime, pickerType } = fileMeta(filename);
    const finalMime = mimeOverride || mime;

    if (typeof window !== 'undefined' && typeof window.showSaveFilePicker === 'function') {
      const handle = await window.showSaveFilePicker({ suggestedName: filename, types: [pickerType] });
      const stream = await handle.createWritable();
      await stream.write(data);
      await stream.close();
      return 'فایل ذخیره شد.';
    }

    if (
      typeof document !== 'undefined' &&
      typeof Blob !== 'undefined' &&
      typeof URL !== 'undefined' &&
      typeof URL.createObjectURL === 'function'
    ) {
      const blob = new Blob([data], { type: finalMime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
      return 'دانلود فایل آغاز شد.';
    }

    throw new Error('این صفحه نمی‌تواند فایل باینری را ذخیره کند.');
  }

  const api = {
    saveMarkdown: saveFile,
    saveFile,
    saveHTML: saveFile,
    saveBytes,
    MAX_EXTENSION_DATA_BYTES
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ChatArchiveSave = api;
})(globalThis);
