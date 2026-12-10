'use strict';

const { resolveTopWindow } = require('./hostBridge.js');

const CHAT_TEXTAREA_SELECTORS = [
  '#send_textarea',
  'textarea#send_textarea',
  'textarea[data-testid="chat-input"]',
  'textarea[name="send_textarea"]',
  'textarea.chat-input'
];

function queryTextareaInDoc(doc) {
  if (!doc || typeof doc.querySelector !== 'function') return null;
  for (let i = 0; i < CHAT_TEXTAREA_SELECTORS.length; i++) {
    const el = doc.querySelector(CHAT_TEXTAREA_SELECTORS[i]);
    if (el && (el.tagName === 'TEXTAREA' || typeof el.value === 'string')) {
      return el;
    }
  }
  return null;
}

function findChatTextarea(fallbackWin) {
  const curWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(curWin);

  if (topWin && topWin.document) {
    const foundTop = queryTextareaInDoc(topWin.document);
    if (foundTop) return { element: foundTop, ownerWin: topWin };
  }
  if (curWin && curWin !== topWin && curWin.document) {
    const foundCur = queryTextareaInDoc(curWin.document);
    if (foundCur) return { element: foundCur, ownerWin: curWin };
  }
  return { element: null, ownerWin: topWin || curWin };
}

function inspectChatInput(fallbackWin) {
  const { element } = findChatTextarea(fallbackWin);
  if (!element) {
    return {
      found: false,
      hasExistingText: false,
      existingText: '',
      existingPreview: ''
    };
  }
  const existingText = String(element.value || '');
  const trimmed = existingText.trim();
  return {
    found: true,
    hasExistingText: trimmed.length > 0,
    existingText,
    existingPreview: trimmed.length > 60 ? trimmed.slice(0, 60) + '...' : trimmed
  };
}

function setTextareaValueWithNativeSetter(el, nextValue, ownerWin) {
  try {
    const proto = ownerWin && ownerWin.HTMLTextAreaElement
      ? ownerWin.HTMLTextAreaElement.prototype
      : (typeof HTMLTextAreaElement !== 'undefined' ? HTMLTextAreaElement.prototype : null);
    const desc = proto ? Object.getOwnPropertyDescriptor(proto, 'value') : null;
    if (desc && typeof desc.set === 'function') {
      desc.set.call(el, nextValue);
      return;
    }
  } catch (_) {
    // Fall back to direct assignment
  }
  el.value = nextValue;
}

function dispatchInputAndChange(el, ownerWin) {
  const EventCtor = (ownerWin && ownerWin.Event) || (typeof Event !== 'undefined' ? Event : null);
  if (!EventCtor || !el || typeof el.dispatchEvent !== 'function') return;
  el.dispatchEvent(new EventCtor('input', { bubbles: true }));
  el.dispatchEvent(new EventCtor('change', { bubbles: true }));
}

async function copyTextFallback(text, ownerWin) {
  try {
    const nav = (ownerWin && ownerWin.navigator) || (typeof navigator !== 'undefined' ? navigator : null);
    if (nav && nav.clipboard && typeof nav.clipboard.writeText === 'function') {
      await nav.clipboard.writeText(text);
      return true;
    }
  } catch (_) {
    // Try execCommand fallback below
  }
  try {
    const doc = ownerWin && ownerWin.document;
    if (!doc || !doc.body) return false;
    const temp = doc.createElement('textarea');
    temp.value = text;
    temp.setAttribute('readonly', 'readonly');
    temp.style.position = 'fixed';
    temp.style.left = '-9999px';
    temp.style.top = '-9999px';
    doc.body.appendChild(temp);
    temp.select();
    const ok = typeof doc.execCommand === 'function' ? doc.execCommand('copy') : false;
    doc.body.removeChild(temp);
    return Boolean(ok);
  } catch (_) {
    return false;
  }
}

async function writeTextToChatInput(text, options) {
  const opts = options || {};
  const mode = opts.mode || 'auto';
  const payload = String(text || '');
  const { element, ownerWin } = findChatTextarea(opts.win);

  if (mode === 'copy') {
    const copied = await copyTextFallback(payload, ownerWin);
    return {
      ok: copied,
      status: copied ? 'copied' : 'copy-failed',
      modeUsed: 'copy',
      finalValue: payload
    };
  }

  if (!element) {
    const copied = await copyTextFallback(payload, ownerWin);
    return {
      ok: copied,
      status: copied ? 'copied-no-textarea' : 'no-textarea',
      modeUsed: 'copy',
      finalValue: payload
    };
  }

  const currentVal = String(element.value || '');
  const hasExisting = currentVal.trim().length > 0;

  if (mode === 'auto' && hasExisting) {
    return {
      ok: false,
      status: 'needs-confirm',
      modeUsed: 'none',
      existingText: currentVal,
      existingPreview: currentVal.trim().slice(0, 64)
    };
  }

  let nextVal = payload;
  let modeUsed = 'replace';
  if (mode === 'append' && hasExisting) {
    const sep = currentVal.endsWith('\n') ? '\n' : '\n\n';
    nextVal = currentVal + sep + payload;
    modeUsed = 'append';
  } else if (!hasExisting && mode === 'auto') {
    modeUsed = 'direct';
  }

  setTextareaValueWithNativeSetter(element, nextVal, ownerWin);
  dispatchInputAndChange(element, ownerWin);

  try {
    if (typeof element.focus === 'function') {
      element.focus();
    }
    if (typeof element.setSelectionRange === 'function') {
      element.setSelectionRange(nextVal.length, nextVal.length);
    }
  } catch (_) {
    // Non-fatal in headless or blurred frames
  }

  return {
    ok: true,
    status: 'written',
    modeUsed,
    finalValue: nextVal
  };
}

module.exports = {
  CHAT_TEXTAREA_SELECTORS,
  findChatTextarea,
  inspectChatInput,
  writeTextToChatInput,
  copyTextFallback
};
