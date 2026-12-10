'use strict';

const { aocDeepFreeze } = require('../versioning.js');
const {
  BUILTIN_OCCULT_CATALOG,
  extractStarsFromText,
  buildCatalogProfile
} = require('../core/occultLexicon.js');
const {
  buildMatcherIndex,
  matchInventoryItem
} = require('../core/itemMatcher.js');
const { resolveTopWindow } = require('./hostBridge.js');

const MANUAL_SKY_PRESETS = aocDeepFreeze({
  none: {
    id: 'none',
    label: '离线均衡（无天时修正）',
    ready: false,
    time: null,
    location: { regionName: '独立工作台', gateMode: 'sanctuary' },
    activeSkyOccult: [],
    ephemeris: null
  },
  'red-moon': {
    id: 'red-moon',
    label: '模拟：赤月盈满之夜',
    ready: true,
    time: { month: 7, day: 14, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '赤月盈满', tidalStrength: 2 },
        silverMoon: { visible: true, phaseText: '弦月', tidalStrength: 0 },
        cyanMoon: { visible: true, phaseText: '弦月', tidalStrength: 0 }
      },
      highlightedStars: [{ starName: '赤月', luminary: 'mars', tier: 'secondary' }]
    }
  },
  'silver-moon': {
    id: 'silver-moon',
    label: '模拟：银月盈满之夜',
    ready: true,
    time: { month: 11, day: 15, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '残月', tidalStrength: 0 },
        silverMoon: { visible: true, phaseText: '银月满辉', tidalStrength: 2 },
        cyanMoon: { visible: true, phaseText: '弦月', tidalStrength: 0 }
      },
      highlightedStars: [{ starName: '银月', luminary: 'saturn', tier: 'secondary' }]
    }
  },
  'cyan-moon': {
    id: 'cyan-moon',
    label: '模拟：青月魔潮满夜',
    ready: true,
    time: { month: 4, day: 15, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '弦月', tidalStrength: 0 },
        silverMoon: { visible: true, phaseText: '弦月', tidalStrength: 0 },
        cyanMoon: { visible: true, phaseText: '青月魔潮', tidalStrength: 2 }
      },
      highlightedStars: [{ starName: '青月', luminary: 'jupiter', tier: 'secondary' }]
    }
  },
  meteor: {
    id: 'meteor',
    label: '模拟：流星雨（炽炬星同源）',
    ready: true,
    time: { month: 8, day: 12, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [
      {
        source: 'phenology',
        name: '流星雨',
        essenceHead: '炽盛',
        stars: [{ starName: '炽炬星', luminary: 'mars', tier: 'primary' }],
        extremeTag: null
      }
    ],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '盈凸月', tidalStrength: 1 }
      },
      highlightedStars: [{ starName: '炽炬星', luminary: 'mars', tier: 'primary' }]
    }
  },
  blizzard: {
    id: 'blizzard',
    label: '模拟：暴风雪（露天酷寒对冲）',
    ready: true,
    time: { month: 12, day: 20, period: 'night' },
    location: { regionName: '诺斯加德荒原', gateMode: 'wild' },
    activeSkyOccult: [
      {
        source: 'weather',
        name: '暴风雪',
        essenceHead: '严寒',
        stars: [{ starName: '白极星', luminary: 'saturn', tier: 'primary' }],
        extremeTag: 'blizzard'
      }
    ],
    ephemeris: {
      active: true,
      threeMoons: {
        silverMoon: { visible: true, phaseText: '银月高悬', tidalStrength: 1 }
      },
      highlightedStars: [{ starName: '白极星', luminary: 'saturn', tier: 'primary' }]
    }
  },
  scorch: {
    id: 'scorch',
    label: '模拟：沙海融化（露天酷暑对冲）',
    ready: true,
    time: { month: 7, day: 25, period: 'noon' },
    location: { regionName: '赤砂荒漠', gateMode: 'wild' },
    activeSkyOccult: [
      {
        source: 'weather',
        name: '沙海融化',
        essenceHead: '炽烈',
        stars: [{ starName: '太阳', luminary: 'sun', tier: 'primary' }],
        extremeTag: 'scorch'
      }
    ],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '赤月白昼', tidalStrength: 1 }
      },
      highlightedStars: [{ starName: '太阳', luminary: 'sun', tier: 'primary' }]
    }
  }
});

function inferExtremeTag(name, envAxes) {
  const text = String(name || '');
  if (/暴风雪|冰风暴|极寒|寒潮|冻灾|封山|大雪/.test(text)) return 'blizzard';
  if (/沙海融化|热浪|酷暑|旱灾|烈焰|熔炎|炙烤/.test(text)) return 'scorch';
  if (/雷暴|飓风|风暴|台风|磁暴/.test(text)) return 'storm';
  if (envAxes && typeof envAxes.celsius === 'number') {
    if (envAxes.celsius <= -12) return 'blizzard';
    if (envAxes.celsius >= 40) return 'scorch';
  }
  return null;
}

function calcMoonTidalStrength(moonObj, isBlueMoon) {
  if (!moonObj || typeof moonObj !== 'object') return 0;
  if (isBlueMoon && moonObj.manaTide) return 2;
  if (isBlueMoon && moonObj.manaEbb) return -1;
  const illum = Number(moonObj.illum);
  if (Number.isFinite(illum)) {
    if (illum >= 88) return 2;
    if (illum >= 68) return 1;
    if (illum <= 12) return -1;
  }
  const label = String(moonObj.label || moonObj.phaseText || '');
  if (/满月|盈满|望月|魔潮/.test(label)) return 2;
  if (/盈凸|渐满|潮涨/.test(label)) return 1;
  if (/朔月|新月|潮落/.test(label)) return -1;
  return 0;
}

function convertLiveCatalogEntry(rawEntry) {
  if (!rawEntry || !rawEntry.name) return null;
  const occultText = rawEntry.occultProperty ||
    (rawEntry.fields && rawEntry.fields['性质与神秘学定性']) ||
    '';
  if (!occultText) return null;
  const domain = rawEntry.subkind === 'plant' || rawEntry.domain === 'plant'
    ? 'plant'
    : (rawEntry.domain === 'creature' ? 'creature_drop' : 'material');
  return buildCatalogProfile({
    domain,
    name: rawEntry.name,
    aliases: rawEntry.aliases || [],
    category: rawEntry.category || rawEntry.classification || '',
    grade: rawEntry.grade || '',
    occult: occultText
  });
}

function readLiveCatalog(astariaApi) {
  const mergedMap = new Map();
  // Seed with builtin authoritative catalog first
  for (let i = 0; i < BUILTIN_OCCULT_CATALOG.length; i++) {
    mergedMap.set(BUILTIN_OCCULT_CATALOG[i].name, BUILTIN_OCCULT_CATALOG[i]);
  }
  try {
    if (astariaApi && astariaApi.domains && typeof astariaApi.domains.getCatalog === 'function') {
      const matCat = astariaApi.domains.getCatalog('material');
      const allLive = [];
      if (matCat) {
        if (Array.isArray(matCat.all)) allLive.push(...matCat.all);
        else {
          if (Array.isArray(matCat.materials)) allLive.push(...matCat.materials);
          if (Array.isArray(matCat.plants)) allLive.push(...matCat.plants);
        }
      }
      for (let i = 0; i < allLive.length; i++) {
        const dto = convertLiveCatalogEntry(allLive[i]);
        if (dto) {
          mergedMap.set(dto.name, dto);
        }
      }
    }
  } catch (_) {
    // Keep builtin catalog intact on any live read error
  }
  return aocDeepFreeze(Array.from(mergedMap.values()));
}

function buildLiveSkyContext(astariaApi) {
  try {
    const snap = astariaApi && astariaApi.store && typeof astariaApi.store.getSnapshot === 'function'
      ? astariaApi.store.getSnapshot()
      : null;
    const env = (astariaApi && astariaApi.environment && typeof astariaApi.environment.getCurrentView === 'function'
      ? astariaApi.environment.getCurrentView()
      : null) || (snap && snap.environment) || null;
    const rawEphemeris = (astariaApi && astariaApi.environment && typeof astariaApi.environment.getCurrentEphemeris === 'function'
      ? astariaApi.environment.getCurrentEphemeris()
      : null) || (snap && snap.ephemeris) || null;

    if (!snap && !env && !rawEphemeris) {
      return null;
    }

    const timeObj = (env && env.time) || (snap && snap.time) || null;
    const locObj = (env && env.location) || (snap && snap.location) || null;
    const celestial = (env && env.celestial) || (snap && snap.celestial) || null;
    const eco = (env && env.ecology) || null;

    const activeSkyOccult = [];
    const weatherCatalog = astariaApi.domains && typeof astariaApi.domains.getCatalog === 'function'
      ? astariaApi.domains.getCatalog('weather')
      : null;
    const weatherByName = (weatherCatalog && weatherCatalog.byName) || {};

    // Current weather
    const weatherLabel = (env && env.weather && (env.weather.label || env.weather.name)) ||
      (snap && snap.currentRegion && snap.currentRegion.weatherLabel) ||
      null;
    if (weatherLabel) {
      const wEntry = weatherByName[weatherLabel] || null;
      const occultStr = (wEntry && (wEntry.occultProperty || (wEntry.fields && wEntry.fields['性质与神秘学定性']))) || '';
      let stars = extractStarsFromText(occultStr);
      const extremeTag = inferExtremeTag(weatherLabel, env && env.axes);
      if (stars.length === 0 && extremeTag === 'blizzard') {
        stars = [{ starName: '白极星', luminary: 'saturn', tier: 'primary' }];
      } else if (stars.length === 0 && extremeTag === 'scorch') {
        stars = [{ starName: '太阳', luminary: 'sun', tier: 'primary' }];
      }
      activeSkyOccult.push({
        source: 'weather',
        name: weatherLabel,
        essenceHead: extremeTag === 'blizzard' ? '严寒' : (extremeTag === 'scorch' ? '炽烈' : weatherLabel),
        stars,
        extremeTag
      });
    }

    // Active phenomena / disasters / meteor peaks
    const phenList = [];
    if (snap && Array.isArray(snap.globalPhenomena)) {
      phenList.push(...snap.globalPhenomena);
    }
    if (snap && Array.isArray(snap.disasters)) {
      phenList.push(...snap.disasters);
    }
    if (celestial && celestial.meteorPeak) {
      phenList.push({ name: '流星雨', occultProperty: '炽盛 · 流火与坠星（对应火曜·炽炬星）' });
    }
    for (let i = 0; i < phenList.length; i++) {
      const ph = phenList[i];
      if (!ph) continue;
      const pName = typeof ph === 'string' ? ph : (ph.name || ph.label || ph.title);
      if (!pName) continue;
      const pOccult = typeof ph === 'object' ? (ph.occultProperty || ph.occult || ph.detail || '') : '';
      const pStars = extractStarsFromText(pOccult + ' ' + pName);
      activeSkyOccult.push({
        source: 'phenology',
        name: pName,
        essenceHead: pName,
        stars: pStars,
        extremeTag: inferExtremeTag(pName, env && env.axes)
      });
    }

    // Three Moons & Highlighted Stars from celestial + Fiona ephemeris
    const threeMoons = {};
    const highlightedStars = [];
    const seenStars = new Set();

    const pushStar = (st) => {
      if (!st || !st.starName || seenStars.has(st.starName)) return;
      seenStars.add(st.starName);
      highlightedStars.push(st);
    };

    if (celestial) {
      if (celestial.redMoon) {
        const ts = calcMoonTidalStrength(celestial.redMoon, false);
        threeMoons.redMoon = {
          visible: Number(celestial.redMoon.illum) > 5,
          phaseText: celestial.redMoon.label || (ts >= 1 ? '赤月盈辉' : '赤月'),
          tidalStrength: ts
        };
        if (ts >= 1) pushStar({ starName: '赤月', luminary: 'mars', tier: 'secondary' });
      }
      if (celestial.silverMoon) {
        const ts = calcMoonTidalStrength(celestial.silverMoon, false);
        threeMoons.silverMoon = {
          visible: Number(celestial.silverMoon.illum) > 5,
          phaseText: celestial.silverMoon.label || (ts >= 1 ? '银月盈辉' : '银月'),
          tidalStrength: ts
        };
        if (ts >= 1) pushStar({ starName: '银月', luminary: 'saturn', tier: 'secondary' });
      }
      if (celestial.blueMoon || celestial.cyanMoon) {
        const bm = celestial.blueMoon || celestial.cyanMoon;
        const ts = calcMoonTidalStrength(bm, true);
        threeMoons.cyanMoon = {
          visible: Number(bm.illum) > 5,
          phaseText: bm.label || (ts >= 1 ? '青月魔潮' : '青月'),
          tidalStrength: ts
        };
        if (ts >= 1) pushStar({ starName: '青月', luminary: 'jupiter', tier: 'secondary' });
      }
    }

    if (rawEphemeris && rawEphemeris.active && Array.isArray(rawEphemeris.items)) {
      for (let i = 0; i < rawEphemeris.items.length; i++) {
        const item = rawEphemeris.items[i];
        const text = [item.name, item.detail, item.raw].filter(Boolean).join(' ');
        const extracted = extractStarsFromText(text);
        for (let j = 0; j < extracted.length; j++) {
          pushStar(extracted[j]);
        }
      }
    }

    return aocDeepFreeze({
      ready: true,
      source: 'astaria-live',
      time: timeObj
        ? {
            month: Number(timeObj.month) || 1,
            day: Number(timeObj.day) || 1,
            period: timeObj.periodId || timeObj.period || 'noon'
          }
        : null,
      location: locObj
        ? {
            regionName: locObj.raw || locObj.regionName || locObj.regionId || '阿斯塔利亚',
            subRegionName: locObj.subRegionId || undefined,
            gateMode: (eco && eco.gateMode) || (locObj.isOutdoor === false ? 'sanctuary' : 'wild')
          }
        : null,
      activeSkyOccult,
      ephemeris: {
        active: Boolean((rawEphemeris && rawEphemeris.active) || Object.keys(threeMoons).length > 0),
        threeMoons,
        highlightedStars
      }
    });
  } catch (_) {
    return null;
  }
}

function createOccultWorldProvider(fallbackWin, initialManualPreset) {
  const topWin = resolveTopWindow(fallbackWin);
  const listeners = new Set();
  let manualPresetId = MANUAL_SKY_PRESETS[initialManualPreset] ? initialManualPreset : 'none';
  let liveUnsub = null;
  let readyUnsub = null;
  let cachedCatalog = BUILTIN_OCCULT_CATALOG;
  let cachedIndex = buildMatcherIndex(cachedCatalog);

  function getAstariaGlobal() {
    if (!topWin) return null;
    try {
      const aw = topWin.AstariaWeather;
      if (aw && aw.api && aw.isReady !== false) {
        return aw;
      }
    } catch (_) {
      // Ignore
    }
    return null;
  }

  function refreshLiveCatalog() {
    const aw = getAstariaGlobal();
    if (aw && aw.api) {
      cachedCatalog = readLiveCatalog(aw.api);
    } else {
      cachedCatalog = BUILTIN_OCCULT_CATALOG;
    }
    cachedIndex = buildMatcherIndex(cachedCatalog);
  }

  function notifyAll() {
    refreshLiveCatalog();
    listeners.forEach((fn) => {
      try {
        fn();
      } catch (_) {
        // Isolate listener error
      }
    });
  }

  function attachToAstariaIfAvailable() {
    if (liveUnsub) return;
    const aw = getAstariaGlobal();
    if (aw && aw.api && aw.api.store && typeof aw.api.store.subscribe === 'function') {
      try {
        liveUnsub = aw.api.store.subscribe(['snapshot', 'catalog'], () => {
          notifyAll();
        });
        refreshLiveCatalog();
      } catch (_) {
        liveUnsub = null;
      }
    } else if (topWin && topWin.AstariaWeather && typeof topWin.AstariaWeather.onReady === 'function' && !readyUnsub) {
      try {
        readyUnsub = topWin.AstariaWeather.onReady(() => {
          attachToAstariaIfAvailable();
          notifyAll();
        });
      } catch (_) {
        readyUnsub = null;
      }
    }
  }

  attachToAstariaIfAvailable();

  const provider = {
    get mode() {
      return getAstariaGlobal() ? 'astaria-live' : 'standalone-fallback';
    },

    listOccultCatalog() {
      attachToAstariaIfAvailable();
      return cachedCatalog;
    },

    resolveItemOccultProfile(rawItemName, itemDescription) {
      attachToAstariaIfAvailable();
      const matched = matchInventoryItem(
        {
          rawName: rawItemName,
          description: itemDescription || ''
        },
        cachedIndex
      );
      return matched ? matched.profile : null;
    },

    getSkyContext() {
      attachToAstariaIfAvailable();
      const aw = getAstariaGlobal();
      if (aw && aw.api) {
        const liveSky = buildLiveSkyContext(aw.api);
        if (liveSky) return liveSky;
      }
      const preset = MANUAL_SKY_PRESETS[manualPresetId] || MANUAL_SKY_PRESETS.none;
      return aocDeepFreeze({
        ready: preset.ready,
        source: 'standalone-fallback',
        manualPresetId: preset.id,
        time: preset.time,
        location: preset.location,
        activeSkyOccult: preset.activeSkyOccult,
        ephemeris: preset.ephemeris
      });
    },

    getManualSkyPreset() {
      return manualPresetId;
    },

    setManualSkyPreset(presetId) {
      if (MANUAL_SKY_PRESETS[presetId]) {
        manualPresetId = presetId;
        notifyAll();
      }
    },

    listManualSkyPresets() {
      return Object.values(MANUAL_SKY_PRESETS);
    },

    subscribe(listener) {
      if (typeof listener !== 'function') return () => {};
      listeners.add(listener);
      attachToAstariaIfAvailable();
      return () => {
        listeners.delete(listener);
      };
    },

    destroy() {
      listeners.clear();
      if (typeof liveUnsub === 'function') {
        try { liveUnsub(); } catch (_) {}
        liveUnsub = null;
      }
      if (typeof readyUnsub === 'function') {
        try { readyUnsub(); } catch (_) {}
        readyUnsub = null;
      }
    }
  };

  return provider;
}

module.exports = {
  MANUAL_SKY_PRESETS,
  inferExtremeTag,
  calcMoonTidalStrength,
  readLiveCatalog,
  buildLiveSkyContext,
  createOccultWorldProvider
};
