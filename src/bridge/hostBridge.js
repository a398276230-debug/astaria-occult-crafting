'use strict';

const { AOC_STORAGE_KEY, AOC_GRIMOIRE_STORAGE_KEY, AOC_DEFAULT_UPDATE_REPO } = require('../versioning.js');
const { normalizeActorKey, createEmptyActorGrimoire } = require('../core/grimoireEngine.js');
const {
  CELESTIAL_LORE_BOOK_NAME_RE,
  detectCelestialLorebookEntries
} = require('../core/skyEphemeris.js');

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
  openSkyWindow: false,
  alchemySolvent: 'water',
  craftTechniques: Object.freeze({
    alchemy: 'water',
    forging: 'quench_water',
    cooking: 'simmer',
    tailoring: 'brocade'
  }),
  autoTargetName: false,
  customPromptEnabled: false,
  customPromptMode: 'replace',
  customPromptText: ''
});

function hasHostShellMarkers(doc) {
  try {
    return Boolean(doc && doc.querySelector && doc.querySelector('#chat, #send_textarea, #send_form, #extensionsMenu, #leftSendForm, #rightSendForm'));
  } catch (_) {
    return false;
  }
}

function resolveTopWindow(fallbackWin) {
  const baseWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  if (!baseWin) return null;

  const chain = [];
  let cur = baseWin;
  for (let depth = 0; depth < 12 && cur; depth++) {
    try {
      if (cur.document) {
        chain.push(cur);
      }
    } catch (_) {
      break;
    }
    let nextParent = null;
    try {
      nextParent = cur.parent;
    } catch (_) {
      nextParent = null;
    }
    if (!nextParent || nextParent === cur) break;
    cur = nextParent;
  }

  try {
    if (baseWin.top && baseWin.top.document && chain.indexOf(baseWin.top) < 0) {
      chain.push(baseWin.top);
    }
  } catch (_) {
    // Outer cross-origin wrapper frame: keep highest same-origin ancestor in chain
  }

  for (let i = chain.length - 1; i >= 0; i--) {
    if (hasHostShellMarkers(chain[i].document)) {
      return chain[i];
    }
  }
  for (let i = chain.length - 1; i >= 0; i--) {
    try {
      if (chain[i].document && chain[i].document.body) {
        return chain[i];
      }
    } catch (_) {}
  }
  return chain.length > 0 ? chain[chain.length - 1] : baseWin;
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

function resolveReadOnlyWorldbookFn(curWin, topWin, fnName) {
  const candidates = [];
  if (curWin) {
    if (curWin.TavernHelper && typeof curWin.TavernHelper[fnName] === 'function') {
      candidates.push(curWin.TavernHelper[fnName].bind(curWin.TavernHelper));
    }
    if (typeof curWin[fnName] === 'function') {
      candidates.push(curWin[fnName].bind(curWin));
    }
  }
  if (topWin && topWin !== curWin) {
    if (topWin.TavernHelper && typeof topWin.TavernHelper[fnName] === 'function') {
      candidates.push(topWin.TavernHelper[fnName].bind(topWin.TavernHelper));
    }
    if (typeof topWin[fnName] === 'function') {
      candidates.push(topWin[fnName].bind(topWin));
    }
  }
  return candidates[0] || null;
}

function collectBookNamesIntoSet(raw, targetSet) {
  if (!raw) return;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed) targetSet.add(trimmed);
    return;
  }
  if (Array.isArray(raw)) {
    for (let i = 0; i < raw.length; i++) {
      collectBookNamesIntoSet(raw[i], targetSet);
    }
    return;
  }
  if (typeof raw === 'object') {
    if (raw.primary) collectBookNamesIntoSet(raw.primary, targetSet);
    if (raw.additional) collectBookNamesIntoSet(raw.additional, targetSet);
    if (raw.books) collectBookNamesIntoSet(raw.books, targetSet);
  }
}

/**
 * 100% 只读扫描宿主当前激活的世界书（角色主/附加世界书、聊天世界书、全局世界书），
 * 检测是否启用了《阿斯塔利亚天穹概览与所在星系环境设定》中的 [天穹概览] 或 [星体系统] 条目。
 */
async function scanHostCelestialLorebook(fallbackWin) {
  const empty = {
    scanned: false,
    detected: false,
    matchedBookName: '',
    matchedEntries: [],
    checkedBooks: []
  };
  const curWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(curWin);
  const getWorldbook = resolveReadOnlyWorldbookFn(curWin, topWin, 'getWorldbook');
  const getCharWorldbookNames = resolveReadOnlyWorldbookFn(curWin, topWin, 'getCharWorldbookNames');
  const getChatWorldbookName = resolveReadOnlyWorldbookFn(curWin, topWin, 'getChatWorldbookName');
  const getGlobalWorldbookNames = resolveReadOnlyWorldbookFn(curWin, topWin, 'getGlobalWorldbookNames');

  const bookSet = new Set();
  if (getCharWorldbookNames) {
    try {
      const charBooks = await Promise.resolve(getCharWorldbookNames('current'));
      collectBookNamesIntoSet(charBooks, bookSet);
    } catch (_) {}
  }
  if (getChatWorldbookName) {
    try {
      const chatBook = await Promise.resolve(getChatWorldbookName('current'));
      collectBookNamesIntoSet(chatBook, bookSet);
    } catch (_) {}
  }
  if (getGlobalWorldbookNames) {
    try {
      const globals = await Promise.resolve(getGlobalWorldbookNames());
      collectBookNamesIntoSet(globals, bookSet);
    } catch (_) {}
  }

  // SillyTavern.getContext() read-only fallback for active character/chat worldbook names
  const ctxWins = [curWin, topWin].filter((w, idx, arr) => w && arr.indexOf(w) === idx);
  for (let i = 0; i < ctxWins.length; i++) {
    try {
      const st = ctxWins[i].SillyTavern;
      if (st && typeof st.getContext === 'function') {
        const ctx = st.getContext();
        if (ctx && ctx.chatMetadata && ctx.chatMetadata.world_info) {
          collectBookNamesIntoSet(ctx.chatMetadata.world_info, bookSet);
        }
        const activeChar = ctx && Array.isArray(ctx.characters) && ctx.characterId != null
          ? ctx.characters[ctx.characterId]
          : null;
        const charWorld = activeChar && activeChar.data && activeChar.data.extensions && activeChar.data.extensions.world;
        if (charWorld) collectBookNamesIntoSet(charWorld, bookSet);
      }
    } catch (_) {}
  }

  const allBooks = Array.from(bookSet);
  if (allBooks.length === 0) {
    return {
      ...empty,
      scanned: Boolean(getWorldbook || getCharWorldbookNames || getChatWorldbookName || getGlobalWorldbookNames)
    };
  }

  // Prioritize worldbooks whose name matches Astaria sky / celestial keywords
  const orderedBooks = allBooks.slice().sort((a, b) => {
    const am = CELESTIAL_LORE_BOOK_NAME_RE.test(a) ? 0 : 1;
    const bm = CELESTIAL_LORE_BOOK_NAME_RE.test(b) ? 0 : 1;
    return am - bm;
  });

  if (!getWorldbook) {
    // Environment exposes only book-name getters without entry reader: fallback to explicit canonical book title match
    const namedHit = orderedBooks.find((n) => /阿斯塔利亚天穹概览|所在星系环境设定/.test(n));
    return {
      scanned: true,
      detected: Boolean(namedHit),
      matchedBookName: namedHit || '',
      matchedEntries: namedHit ? ['[天穹概览]'] : [],
      checkedBooks: orderedBooks
    };
  }

  for (let i = 0; i < orderedBooks.length; i++) {
    const wbName = orderedBooks[i];
    try {
      const entries = await Promise.resolve(getWorldbook(wbName));
      const check = detectCelestialLorebookEntries(entries, wbName);
      if (check.detected) {
        return {
          scanned: true,
          detected: true,
          matchedBookName: check.matchedBookName || wbName,
          matchedEntries: check.matchedEntries,
          checkedBooks: orderedBooks
        };
      }
    } catch (_) {
      // Ignore single worldbook read failure and continue checking remaining active books
    }
  }

  return {
    scanned: true,
    detected: false,
    matchedBookName: '',
    matchedEntries: [],
    checkedBooks: orderedBooks
  };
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
      openSkyWindow: Boolean(parsed.openSkyWindow),
      alchemySolvent: (parsed.craftTechniques && parsed.craftTechniques.alchemy === 'oil') || parsed.alchemySolvent === 'oil' ? 'oil' : 'water',
      craftTechniques: {
        alchemy: (parsed.craftTechniques && parsed.craftTechniques.alchemy === 'oil') || parsed.alchemySolvent === 'oil' ? 'oil' : 'water',
        forging: parsed.craftTechniques && parsed.craftTechniques.forging === 'quench_oil' ? 'quench_oil' : 'quench_water',
        cooking: parsed.craftTechniques && parsed.craftTechniques.cooking === 'sear' ? 'sear' : 'simmer',
        tailoring: parsed.craftTechniques && parsed.craftTechniques.tailoring === 'gossamer' ? 'gossamer' : 'brocade'
      },
      autoTargetName: Boolean(parsed.autoTargetName),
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

function loadAllGrimoireBuckets(fallbackWin) {
  const topWin = resolveTopWindow(fallbackWin);
  try {
    const storage = topWin && topWin.localStorage;
    if (!storage) return { version: 1, buckets: {} };
    const raw = storage.getItem(AOC_GRIMOIRE_STORAGE_KEY);
    if (!raw) return { version: 1, buckets: {} };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || typeof parsed.buckets !== 'object') {
      return { version: 1, buckets: {} };
    }
    return { version: 1, buckets: parsed.buckets };
  } catch (_) {
    return { version: 1, buckets: {} };
  }
}

function loadActorGrimoire(actorName, fallbackWin) {
  const key = normalizeActorKey(actorName);
  const store = loadAllGrimoireBuckets(fallbackWin);
  const bucket = store.buckets && store.buckets[key];
  if (!bucket || typeof bucket !== 'object') {
    return createEmptyActorGrimoire(key);
  }
  return {
    actorKey: key,
    materialCounts: bucket.materialCounts && typeof bucket.materialCounts === 'object' ? { ...bucket.materialCounts } : {},
    recipes: Array.isArray(bucket.recipes) ? bucket.recipes.map((r) => ({ ...r })) : [],
    updatedAt: Number(bucket.updatedAt) || 0
  };
}

function saveActorGrimoire(actorName, grimoireData, fallbackWin) {
  const key = normalizeActorKey(actorName || (grimoireData && grimoireData.actorKey));
  const store = loadAllGrimoireBuckets(fallbackWin);
  const payload = {
    actorKey: key,
    materialCounts: (grimoireData && grimoireData.materialCounts && typeof grimoireData.materialCounts === 'object')
      ? { ...grimoireData.materialCounts }
      : {},
    recipes: (grimoireData && Array.isArray(grimoireData.recipes))
      ? grimoireData.recipes.slice(0, 80)
      : [],
    updatedAt: Date.now()
  };
  store.buckets[key] = payload;
  const topWin = resolveTopWindow(fallbackWin);
  try {
    const storage = topWin && topWin.localStorage;
    if (storage) {
      storage.setItem(AOC_GRIMOIRE_STORAGE_KEY, JSON.stringify(store));
    }
  } catch (_) {
    // Ignore storage quota / private mode
  }
  return payload;
}

function resetActorGrimoire(actorName, fallbackWin) {
  const key = normalizeActorKey(actorName);
  const empty = createEmptyActorGrimoire(key);
  return saveActorGrimoire(key, empty, fallbackWin);
}

module.exports = {
  DEFAULT_AOC_PREFS,
  resolveTopWindow,
  resolveTopDocument,
  safeCloneReadOnly,
  scanHostCelestialLorebook,
  readHostStatData,
  loadAocPrefs,
  saveAocPrefs,
  loadActorGrimoire,
  saveActorGrimoire,
  resetActorGrimoire
};
