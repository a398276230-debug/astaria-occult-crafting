'use strict';

const { AOC_STORAGE_KEY, AOC_DEFAULT_UPDATE_REPO } = require('../versioning.js');

const DEFAULT_AOC_PREFS = Object.freeze({
  revealMode: 'blackbox',
  theme: 'obsidian',
  discipline: 'alchemy',
  invScope: 'all',
  fontScale: 1,
  updateChannel: 'stable',
  updateRepo: AOC_DEFAULT_UPDATE_REPO,
  updateManifestUrl: '',
  windowRect: null,
  launcherPos: null,
  manualSkyPreset: 'none',
  alchemySolvent: 'water',
  customPromptEnabled: false,
  customPromptMode: 'replace',
  customPromptText: ''
});

function resolveTopWindow(fallbackWin) {
  const baseWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  if (!baseWin) return null;
  try {
    if (baseWin.top && baseWin.top.document) {
      return baseWin.top;
    }
  } catch (_) {
    // Cross-origin frame: safely stay on current window
  }
  return baseWin;
}

function resolveTopDocument(fallbackWin) {
  const topWin = resolveTopWindow(fallbackWin);
  return topWin && topWin.document ? topWin.document : null;
}

function safeCloneReadOnly(value, depth) {
  const maxDepth = typeof depth === 'number' ? depth : 8;
  if (value == null || typeof value !== 'object' || maxDepth <= 0) {
    return value;
  }
  if (Array.isArray(value)) {
    const out = [];
    for (let i = 0; i < value.length; i++) {
      out.push(safeCloneReadOnly(value[i], maxDepth - 1));
    }
    return out;
  }
  const out = {};
  const keys = Object.keys(value);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    try {
      out[k] = safeCloneReadOnly(value[k], maxDepth - 1);
    } catch (_) {
      // Ignore inaccessible getters on host proxies
    }
  }
  return out;
}

function readStatDataFromCandidateWindow(win) {
  if (!win) return null;

  // 1. TavernHelper read-only getVariables API (never mutates host state)
  try {
    const th = win.TavernHelper;
    if (th && typeof th.getVariables === 'function') {
      const msgVars = th.getVariables({ type: 'message', message_id: 'latest' });
      if (msgVars && typeof msgVars === 'object' && msgVars.stat_data) {
        return safeCloneReadOnly(msgVars.stat_data);
      }
      const chatVars = th.getVariables({ type: 'chat' });
      if (chatVars && typeof chatVars === 'object' && chatVars.stat_data) {
        return safeCloneReadOnly(chatVars.stat_data);
      }
      if (msgVars && typeof msgVars === 'object' && (msgVars.主角 || msgVars.背包 || msgVars.物品)) {
        return safeCloneReadOnly(msgVars);
      }
    }
  } catch (_) {
    // Continue to next read-only fallback
  }

  // 2. SillyTavern.getContext() read-only chat scan (latest floor backwards)
  try {
    const st = win.SillyTavern;
    if (st && typeof st.getContext === 'function') {
      const ctx = st.getContext();
      if (ctx && Array.isArray(ctx.chat)) {
        for (let i = ctx.chat.length - 1; i >= 0; i--) {
          const msg = ctx.chat[i];
          if (!msg || typeof msg !== 'object') continue;
          const swipeId = Number.isInteger(msg.swipe_id) ? msg.swipe_id : 0;
          if (Array.isArray(msg.variables) && msg.variables[swipeId] && msg.variables[swipeId].stat_data) {
            return safeCloneReadOnly(msg.variables[swipeId].stat_data);
          }
          if (msg.variables && !Array.isArray(msg.variables) && msg.variables.stat_data) {
            return safeCloneReadOnly(msg.variables.stat_data);
          }
          if (msg.extra && msg.extra.variables && msg.extra.variables.stat_data) {
            return safeCloneReadOnly(msg.extra.variables.stat_data);
          }
          if (msg.stat_data) {
            return safeCloneReadOnly(msg.stat_data);
          }
        }
      }
      if (ctx && ctx.chatMetadata && ctx.chatMetadata.variables && ctx.chatMetadata.variables.stat_data) {
        return safeCloneReadOnly(ctx.chatMetadata.variables.stat_data);
      }
    }
  } catch (_) {
    // Continue to fallback
  }

  // 3. Direct read-only window stat_data (some custom hosts or harness pages)
  try {
    if (win.stat_data && typeof win.stat_data === 'object') {
      return safeCloneReadOnly(win.stat_data);
    }
  } catch (_) {
    // Ignore
  }

  return null;
}

function readHostStatData(fallbackWin) {
  const curWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(curWin);

  const fromCurrent = readStatDataFromCandidateWindow(curWin);
  if (fromCurrent) return fromCurrent;

  if (topWin && topWin !== curWin) {
    const fromTop = readStatDataFromCandidateWindow(topWin);
    if (fromTop) return fromTop;
  }

  return null;
}

function loadAocPrefs(fallbackWin) {
  const topWin = resolveTopWindow(fallbackWin);
  try {
    const storage = topWin && topWin.localStorage;
    if (!storage) return { ...DEFAULT_AOC_PREFS };
    const raw = storage.getItem(AOC_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_AOC_PREFS };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_AOC_PREFS };
    return {
      ...DEFAULT_AOC_PREFS,
      revealMode: parsed.revealMode === 'open' ? 'open' : 'blackbox',
      theme: parsed.theme === 'parchment' ? 'parchment' : 'obsidian',
      discipline: ['alchemy', 'forging', 'cooking', 'tailoring'].indexOf(parsed.discipline) >= 0
        ? parsed.discipline
        : 'alchemy',
      invScope: parsed.invScope === 'occult' ? 'occult' : 'all',
      fontScale: Number.isFinite(parsed.fontScale)
        ? Math.min(1.3, Math.max(0.9, parsed.fontScale))
        : 1,
      updateChannel: ['stable', 'dev', 'custom'].includes(parsed.updateChannel) ? parsed.updateChannel : 'stable',
      updateRepo: typeof parsed.updateRepo === 'string' && parsed.updateRepo.trim()
        ? parsed.updateRepo.slice(0, 200)
        : AOC_DEFAULT_UPDATE_REPO,
      updateManifestUrl: typeof parsed.updateManifestUrl === 'string' ? parsed.updateManifestUrl.slice(0, 1000) : '',
      windowRect: parsed.windowRect &&
        Number.isFinite(parsed.windowRect.x) &&
        Number.isFinite(parsed.windowRect.y) &&
        Number.isFinite(parsed.windowRect.w) &&
        Number.isFinite(parsed.windowRect.h)
        ? {
            x: Math.round(parsed.windowRect.x),
            y: Math.round(parsed.windowRect.y),
            w: Math.round(parsed.windowRect.w),
            h: Math.round(parsed.windowRect.h)
          }
        : null,
      launcherPos: parsed.launcherPos &&
        Number.isFinite(parsed.launcherPos.x) &&
        Number.isFinite(parsed.launcherPos.y)
        ? { x: Math.round(parsed.launcherPos.x), y: Math.round(parsed.launcherPos.y) }
        : null,
      manualSkyPreset: typeof parsed.manualSkyPreset === 'string' ? parsed.manualSkyPreset : 'none',
      alchemySolvent: parsed.alchemySolvent === 'oil' ? 'oil' : 'water',
      customPromptEnabled: Boolean(parsed.customPromptEnabled),
      customPromptMode: parsed.customPromptMode === 'append' ? 'append' : 'replace',
      customPromptText: typeof parsed.customPromptText === 'string' ? parsed.customPromptText : ''
    };
  } catch (_) {
    return { ...DEFAULT_AOC_PREFS };
  }
}

function saveAocPrefs(patch, fallbackWin) {
  const current = loadAocPrefs(fallbackWin);
  const next = {
    ...current,
    ...(patch || {})
  };
  const topWin = resolveTopWindow(fallbackWin);
  try {
    const storage = topWin && topWin.localStorage;
    if (storage) {
      storage.setItem(AOC_STORAGE_KEY, JSON.stringify(next));
    }
  } catch (_) {
    // Ignore storage quota or private mode failures
  }
  return next;
}

module.exports = {
  DEFAULT_AOC_PREFS,
  resolveTopWindow,
  resolveTopDocument,
  safeCloneReadOnly,
  readHostStatData,
  loadAocPrefs,
  saveAocPrefs
};
