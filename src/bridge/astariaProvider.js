'use strict';

const { aocDeepFreeze } = require('../versioning.js');
const {
  BUILTIN_OCCULT_CATALOG,
  extractStarsFromText,
  buildCatalogProfile
} = require('../core/occultLexicon.js');
const {
  normalizeMatchKey,
  buildMatcherIndex,
  matchInventoryItem
} = require('../core/itemMatcher.js');
const { detectEphemerisEntry } = require('../core/skyEphemeris.js');
const { resolveTopWindow, readHostStatData, scanHostCelestialLorebook } = require('./hostBridge.js');

const WEEKDAY_CN_MAP = Object.freeze({
  '日': 0, '天': 0, '七': 0,
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6
});

function inferBasicWeatherType(label, envAxes) {
  const s = String(label || '');
  if (/雷|电|闪电|雷暴|惊雷|磁暴/.test(s)) return 'thunder';
  if (/雪|暴雪|冰晶|寒潮|霜帷|暴风雪|冰雹/.test(s)) return 'snow';
  if (/雾|霾|霭|迷雾|晨雾|薄雾/.test(s)) return 'fog';
  if (/雨|骤雨|细雨|暴雨|阵雨|梅雨|毛雨/.test(s)) return 'rain';
  if (envAxes && typeof envAxes.celsius === 'number' && envAxes.celsius <= -6) return 'snow';
  return 'clear';
}

function parseYearFromText(text) {
  const s = String(text || '');
  const cn = s.match(/(\d{1,4})\s*年/);
  if (cn) return parseInt(cn[1], 10);
  const iso = s.match(/(\d{3,4})[-/.]\d{1,2}[-/.]\d{1,2}/);
  if (iso) return parseInt(iso[1], 10);
  return null;
}

function parseWorldTimeSignals(statData) {
  if (!statData || typeof statData !== 'object') return null;
  const world = statData.世界 || statData.环境 || statData;
  const rawTime = world && (world.时间 || world.当前时间 || world.日期);
  const text = Array.isArray(rawTime) ? String(rawTime[0] || '') : String(rawTime || '');
  if (!text) return null;

  let month = null;
  let day = null;
  let weekday = null;
  let hour = null;
  let minute = null;
  const year = parseYearFromText(text);

  const md = text.match(/(\d{1,2})\s*月[\s\-/·.]*(\d{1,2})\s*日/);
  if (md) {
    month = parseInt(md[1], 10);
    day = parseInt(md[2], 10);
  } else {
    const iso = text.match(/\d{3,4}[-/.](\d{1,2})[-/.](\d{1,2})/);
    if (iso) {
      month = parseInt(iso[1], 10);
      day = parseInt(iso[2], 10);
    }
  }
  const wk = text.match(/(?:星期|周)([日天一二三四五六七])/);
  if (wk && WEEKDAY_CN_MAP[wk[1]] != null) {
    weekday = WEEKDAY_CN_MAP[wk[1]];
  }
  const hm = text.match(/(\d{1,2})\s*[:：]\s*(\d{2})/);
  if (hm) {
    hour = parseInt(hm[1], 10);
    minute = parseInt(hm[2], 10);
  }
  let period = null;
  if (hour != null) {
    if (hour >= 5 && hour < 10) period = 'morning';
    else if (hour >= 10 && hour < 16) period = 'noon';
    else if (hour >= 16 && hour < 20) period = 'dusk';
    else period = 'night';
  } else if (/晨|破晓|早/.test(text)) period = 'morning';
  else if (/午|正午|昼/.test(text)) period = 'noon';
  else if (/昏|傍晚|暮/.test(text)) period = 'dusk';
  else if (/夜|子夜|晚/.test(text)) period = 'night';

  if (month == null && weekday == null && hour == null && !period) return null;
  return { year, month, day, weekday, hour, minute, period };
}

const MANUAL_SKY_PRESETS = aocDeepFreeze({
  none: {
    id: 'none',
    label: '离线均衡（无天时修正）',
    ready: false,
    weatherType: 'clear',
    time: null,
    location: { regionName: '独立工作台', gateMode: 'sanctuary' },
    activeSkyOccult: [],
    ephemeris: null
  },
  'morning-rain': {
    id: 'morning-rain',
    label: '模拟：朝雨润木（晨 · 雨）',
    ready: true,
    weatherType: 'rain',
    time: { month: 4, day: 12, weekday: 2, hour: 7, minute: 30, period: 'morning' },
    location: { regionName: '草木温室', gateMode: 'wild' },
    activeSkyOccult: [{ source: 'weather', name: '朝雨润木', essenceHead: '润泽', stars: [{ starName: '破晓星', luminary: 'venus', tier: 'secondary' }], extremeTag: null }],
    ephemeris: { active: true, threeMoons: {}, highlightedStars: [{ starName: '破晓星', luminary: 'venus', tier: 'secondary' }] }
  },
  'red-moon': {
    id: 'red-moon',
    label: '模拟：赤月盈满之夜（夜 · 晴）',
    ready: true,
    weatherType: 'clear',
    time: { month: 7, day: 14, weekday: 0, hour: 22, minute: 0, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, illum: 96, phaseText: '赤月盈满', tidalStrength: 2 },
        silverMoon: { visible: true, illum: 48, phaseText: '弦月', tidalStrength: 0 },
        cyanMoon: { visible: true, illum: 50, phaseText: '弦月', tidalStrength: 0 }
      },
      highlightedStars: [{ starName: '赤月', luminary: 'mars', tier: 'secondary' }]
    }
  },
  'silver-moon': {
    id: 'silver-moon',
    label: '模拟：银月霜帷之夜（夜 · 雪）',
    ready: true,
    weatherType: 'snow',
    time: { month: 11, day: 15, weekday: 3, hour: 23, minute: 45, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, illum: 15, phaseText: '残月', tidalStrength: 0 },
        silverMoon: { visible: true, illum: 98, phaseText: '银月满辉', tidalStrength: 2 },
        cyanMoon: { visible: true, illum: 45, phaseText: '弦月', tidalStrength: 0 }
      },
      highlightedStars: [{ starName: '银月', luminary: 'saturn', tier: 'secondary' }]
    }
  },
  'silver-crescent': {
    id: 'silver-crescent',
    label: '模拟：银月「弓与翼」残月夜',
    ready: true,
    weatherType: 'clear',
    time: { month: 1, day: 26, weekday: 4, hour: 21, minute: 0, period: 'night' },
    location: { regionName: '北境观星台', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        silverMoon: { visible: true, illum: 16, phaseText: '残月·弓与翼', tidalStrength: 0 }
      },
      highlightedStars: [{ starName: '银月', luminary: 'saturn', tier: 'secondary' }]
    }
  },
  'cyan-moon': {
    id: 'cyan-moon',
    label: '模拟：青月魔潮满夜（夜 · 雾）',
    ready: true,
    weatherType: 'fog',
    time: { month: 4, day: 15, weekday: 5, hour: 22, minute: 30, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, illum: 45, phaseText: '弦月', tidalStrength: 0 },
        silverMoon: { visible: true, illum: 40, phaseText: '弦月', tidalStrength: 0 },
        cyanMoon: { visible: true, illum: 99, phaseText: '青月魔潮', tidalStrength: 2 }
      },
      highlightedStars: [{ starName: '青月', luminary: 'jupiter', tier: 'secondary' }]
    }
  },
  'thunder-night': {
    id: 'thunder-night',
    label: '模拟：紫魄惊电雷夜（夜 · 雷）',
    ready: true,
    weatherType: 'thunder',
    time: { month: 9, day: 8, weekday: 6, hour: 23, minute: 10, period: 'night' },
    location: { regionName: '磁暴高塔', gateMode: 'wild' },
    activeSkyOccult: [{ source: 'weather', name: '紫魄惊雷', essenceHead: '雷暴', stars: [{ starName: '紫魄星', luminary: 'saturn', tier: 'secondary' }], extremeTag: 'storm' }],
    ephemeris: { active: true, threeMoons: {}, highlightedStars: [{ starName: '紫魄星', luminary: 'saturn', tier: 'secondary' }] }
  },
  meteor: {
    id: 'meteor',
    label: '模拟：流星雨（炽炬/天帷同源）',
    ready: true,
    weatherType: 'clear',
    time: { month: 10, day: 12, weekday: 0, hour: 22, minute: 0, period: 'night' },
    location: { regionName: '试演天幕', gateMode: 'wild' },
    activeSkyOccult: [
      {
        source: 'phenology',
        name: '流星雨',
        essenceHead: '炽盛',
        stars: [
          { starName: '炽炬星', luminary: 'mars', tier: 'primary' },
          { starName: '天帷星', luminary: 'jupiter', tier: 'primary' }
        ],
        extremeTag: null
      }
    ],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, illum: 78, phaseText: '盈凸月', tidalStrength: 1 }
      },
      highlightedStars: [{ starName: '炽炬星', luminary: 'mars', tier: 'primary' }]
    }
  },
  blizzard: {
    id: 'blizzard',
    label: '模拟：暴风雪（露天酷寒对冲）',
    ready: true,
    weatherType: 'snow',
    time: { month: 12, day: 20, weekday: 3, hour: 21, minute: 0, period: 'night' },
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
        silverMoon: { visible: true, illum: 82, phaseText: '银月高悬', tidalStrength: 1 }
      },
      highlightedStars: [{ starName: '白极星', luminary: 'saturn', tier: 'primary' }]
    }
  },
  scorch: {
    id: 'scorch',
    label: '模拟：沙海融化（露天酷暑对冲）',
    ready: true,
    weatherType: 'clear',
    time: { month: 7, day: 25, weekday: 0, hour: 12, minute: 10, period: 'noon' },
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
        redMoon: { visible: true, illum: 75, phaseText: '赤月白昼', tidalStrength: 1 }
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

function sanitizeCatalogImageUrl(rawUrl) {
  if (typeof rawUrl !== 'string') return null;
  const cleaned = rawUrl.trim().replace(/^["'<]+|["'>]+$/g, '').trim();
  if (!cleaned) return null;
  if (!/^https?:\/\/[^\s"'<>]+$/i.test(cleaned)) return null;
  return cleaned;
}

function extractEntryImageUrl(rawEntry) {
  if (!rawEntry || typeof rawEntry !== 'object') return null;
  const direct = sanitizeCatalogImageUrl(rawEntry.imageUrl || rawEntry.img || rawEntry.avatar || '');
  if (direct) return direct;
  if (Array.isArray(rawEntry.imageUrls)) {
    for (let i = 0; i < rawEntry.imageUrls.length; i++) {
      const candidate = sanitizeCatalogImageUrl(rawEntry.imageUrls[i]);
      if (candidate) return candidate;
    }
  }
  return null;
}

function resolveCreatureDropImageUrl(profileName, aliases, sourceCreature, creatureImageMap) {
  if (!creatureImageMap || creatureImageMap.size === 0) return null;
  if (sourceCreature) {
    const key = normalizeMatchKey(sourceCreature);
    if (key && creatureImageMap.has(key)) return creatureImageMap.get(key);
  }
  const namesToTry = [profileName, ...(Array.isArray(aliases) ? aliases : [])].filter(Boolean);
  for (let i = 0; i < namesToTry.length; i++) {
    const nk = normalizeMatchKey(namesToTry[i]);
    if (!nk) continue;
    if (creatureImageMap.has(nk)) return creatureImageMap.get(nk);
    for (const [cKey, url] of creatureImageMap.entries()) {
      if (cKey.length >= 2 && (nk.startsWith(cKey) || nk.indexOf(cKey) >= 0)) {
        return url;
      }
    }
  }
  return null;
}

function isPlantCatalogEntry(rawEntry) {
  if (!rawEntry || typeof rawEntry !== 'object') return false;
  return rawEntry.subkind === 'plant' ||
    rawEntry.domain === 'plant' ||
    Boolean(rawEntry.fields && (rawEntry.fields['植物分类'] || rawEntry.fields['生长环境']));
}

function convertLiveCatalogEntry(rawEntry, creatureImageMap) {
  if (!rawEntry || !rawEntry.name) return null;
  const occultText = rawEntry.occultProperty ||
    (rawEntry.fields && rawEntry.fields['性质与神秘学定性']) ||
    '';
  if (!occultText) return null;
  const domain = isPlantCatalogEntry(rawEntry)
    ? 'plant'
    : (rawEntry.domain === 'creature' ? 'creature_drop' : 'material');
  let imageUrl = extractEntryImageUrl(rawEntry);
  if (!imageUrl && (domain === 'creature_drop' || rawEntry.sourceCreature)) {
    imageUrl = resolveCreatureDropImageUrl(rawEntry.name, rawEntry.aliases, rawEntry.sourceCreature, creatureImageMap);
  }
  return buildCatalogProfile({
    domain,
    name: rawEntry.name,
    aliases: rawEntry.aliases || [],
    category: rawEntry.category || rawEntry.classification || '',
    grade: rawEntry.grade || '',
    occult: occultText,
    imageUrl
  });
}

function collectCatalogEntries(cat) {
  if (!cat || typeof cat !== 'object') return [];
  const out = [];
  if (Array.isArray(cat.all)) out.push(...cat.all);
  else {
    if (Array.isArray(cat.materials)) out.push(...cat.materials);
    if (Array.isArray(cat.plants)) out.push(...cat.plants);
    if (Array.isArray(cat.creatures)) out.push(...cat.creatures);
    if (Array.isArray(cat.items)) out.push(...cat.items);
  }
  // Some versions expose plants separately alongside all
  if (Array.isArray(cat.plants) && Array.isArray(cat.all)) {
    out.push(...cat.plants);
  }
  return out;
}

function readLiveCatalog(astariaApi) {
  const mergedMap = new Map();
  const creatureImageMap = new Map();

  // Seed with builtin authoritative catalog first
  for (let i = 0; i < BUILTIN_OCCULT_CATALOG.length; i++) {
    mergedMap.set(BUILTIN_OCCULT_CATALOG[i].name, BUILTIN_OCCULT_CATALOG[i]);
  }
  try {
    if (astariaApi && astariaApi.domains && typeof astariaApi.domains.getCatalog === 'function') {
      const matCat = astariaApi.domains.getCatalog('material');
      const plantCat = astariaApi.domains.getCatalog('plant');
      const creatureCat = astariaApi.domains.getCatalog('creature');

      // Pass 1: Index creature artwork for creature_drop inheritance
      const creatureEntries = collectCatalogEntries(creatureCat);
      const livePlantsFromCreature = [];
      for (let i = 0; i < creatureEntries.length; i++) {
        const entry = creatureEntries[i];
        if (!entry || !entry.name) continue;
        if (isPlantCatalogEntry(entry)) {
          livePlantsFromCreature.push(entry);
          continue;
        }
        const imgUrl = extractEntryImageUrl(entry);
        if (imgUrl) {
          const k = normalizeMatchKey(entry.name);
          if (k && !creatureImageMap.has(k)) creatureImageMap.set(k, imgUrl);
          if (Array.isArray(entry.aliases)) {
            for (let j = 0; j < entry.aliases.length; j++) {
              const ak = normalizeMatchKey(entry.aliases[j]);
              if (ak && !creatureImageMap.has(ak)) creatureImageMap.set(ak, imgUrl);
            }
          }
        }
      }

      // Pass 2: Merge materials, explicit plant catalog, and creature-domain plants
      const allLive = [
        ...collectCatalogEntries(matCat),
        ...collectCatalogEntries(plantCat),
        ...livePlantsFromCreature
      ];
      for (let i = 0; i < allLive.length; i++) {
        const raw = allLive[i];
        const dto = convertLiveCatalogEntry(raw, creatureImageMap);
        if (dto) {
          const existing = mergedMap.get(dto.name);
          mergedMap.set(dto.name, {
            ...dto,
            imageUrl: dto.imageUrl || (existing && existing.imageUrl) || null
          });
        } else if (raw && raw.name && mergedMap.has(raw.name)) {
          // Even if live entry omits occult text, attach its sanitized imageUrl onto builtin profile
          const imgUrl = extractEntryImageUrl(raw);
          if (imgUrl) {
            const existing = mergedMap.get(raw.name);
            mergedMap.set(raw.name, { ...existing, imageUrl: imgUrl });
          }
        }
      }

      // Pass 3: Backfill creature_drop artwork from creatureImageMap when still null
      if (creatureImageMap.size > 0) {
        mergedMap.forEach((profile, name) => {
          if (profile.domain === 'creature_drop' && !profile.imageUrl) {
            const inherited = resolveCreatureDropImageUrl(profile.name, profile.aliases, null, creatureImageMap);
            if (inherited) {
              mergedMap.set(name, { ...profile, imageUrl: inherited });
            }
          }
        });
      }
    }
  } catch (_) {
    // Keep builtin catalog intact on any live read error
  }
  return aocDeepFreeze(Array.from(mergedMap.values()));
}

function buildLiveSkyContext(astariaApi, fallbackWin, celestialLore) {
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
          illum: Number.isFinite(Number(celestial.redMoon.illum)) ? Number(celestial.redMoon.illum) : undefined,
          phaseText: celestial.redMoon.label || (ts >= 1 ? '赤月盈辉' : '赤月'),
          tidalStrength: ts
        };
        if (ts >= 1) pushStar({ starName: '赤月', luminary: 'mars', tier: 'secondary' });
      }
      if (celestial.silverMoon) {
        const ts = calcMoonTidalStrength(celestial.silverMoon, false);
        threeMoons.silverMoon = {
          visible: Number(celestial.silverMoon.illum) > 5,
          illum: Number.isFinite(Number(celestial.silverMoon.illum)) ? Number(celestial.silverMoon.illum) : undefined,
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
          illum: Number.isFinite(Number(bm.illum)) ? Number(bm.illum) : undefined,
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

    const worldSignals = parseWorldTimeSignals(readHostStatData(fallbackWin));
    const benchmarkYear = parseYearFromText(rawEphemeris && rawEphemeris.benchmark && rawEphemeris.benchmark.timeText);
    const hasFinite = (v) => v != null && v !== '' && Number.isFinite(Number(v));
    const resolvedTime = timeObj
      ? {
          year: Number(timeObj.year) || benchmarkYear || (worldSignals && worldSignals.year) || 1,
          month: Number(timeObj.month) || (worldSignals && worldSignals.month) || 1,
          day: Number(timeObj.day) || (worldSignals && worldSignals.day) || 1,
          weekday: hasFinite(timeObj.weekday) ? Number(timeObj.weekday) : (worldSignals ? worldSignals.weekday : null),
          hour: hasFinite(timeObj.hour) ? Number(timeObj.hour) : (worldSignals ? worldSignals.hour : null),
          minute: hasFinite(timeObj.minute) ? Number(timeObj.minute) : (worldSignals && worldSignals.minute != null ? worldSignals.minute : 0),
          period: timeObj.periodId || timeObj.period || (worldSignals && worldSignals.period) || 'noon'
        }
      : worldSignals;

    const loreDetected = Boolean(celestialLore && celestialLore.detected);
    const loreName = loreDetected ? String(celestialLore.matchedBookName || '') : '';
    const loreEntries = loreDetected && Array.isArray(celestialLore.matchedEntries)
      ? celestialLore.matchedEntries.slice()
      : [];
    const ephRendered = detectEphemerisEntry(rawEphemeris);

    return aocDeepFreeze({
      ready: true,
      source: 'astaria-live',
      weatherType: inferBasicWeatherType(weatherLabel, env && env.axes),
      time: resolvedTime,
      location: locObj
        ? {
            regionName: locObj.raw || locObj.regionName || locObj.regionId || '阿斯塔利亚',
            subRegionName: locObj.subRegionId || undefined,
            gateMode: (eco && eco.gateMode) || (locObj.isOutdoor === false ? 'sanctuary' : 'wild')
          }
        : null,
      activeSkyOccult,
      ephemeris: {
        active: Boolean((rawEphemeris && rawEphemeris.active) || loreDetected || Object.keys(threeMoons).length > 0),
        // 真实星象激活门槛：宿主世界书已启用 [天穹概览]/[星体系统] 条目，或实时星历条目渲染成功
        entryDetected: loreDetected || ephRendered,
        lorebookDetected: loreDetected,
        lorebookName: loreName,
        lorebookEntries: loreEntries,
        title: String((rawEphemeris && rawEphemeris.title) || ''),
        benchmark: (rawEphemeris && rawEphemeris.benchmark) ? {
          timeText: String(rawEphemeris.benchmark.timeText || ''),
          siteText: String(rawEphemeris.benchmark.siteText || ''),
          skyText: String(rawEphemeris.benchmark.skyText || '')
        } : null,
        note: String((rawEphemeris && rawEphemeris.note) || ''),
        nightGlow: String((rawEphemeris && rawEphemeris.nightGlow) || ''),
        meteorForecast: String((rawEphemeris && rawEphemeris.meteorForecast) || ''),
        items: (rawEphemeris && Array.isArray(rawEphemeris.items))
          ? rawEphemeris.items.map((it) => ({
              name: String((it && it.name) || ''),
              color: String((it && it.color) || ''),
              detail: String((it && it.detail) || ''),
              subLines: Array.isArray(it && it.subLines) ? it.subLines.map((s) => String(s)) : []
            }))
          : [],
        threeMoons,
        highlightedStars
      }
    });
  } catch (_) {
    return null;
  }
}

function createOccultWorldProvider(fallbackWin, initialManualPreset) {
  const baseWin = fallbackWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(baseWin);
  const listeners = new Set();
  let manualPresetId = MANUAL_SKY_PRESETS[initialManualPreset] ? initialManualPreset : 'none';
  let liveUnsub = null;
  let readyUnsub = null;
  let destroyed = false;
  let cachedCatalog = BUILTIN_OCCULT_CATALOG;
  let cachedIndex = buildMatcherIndex(cachedCatalog);
  let celestialLoreState = {
    scanned: false,
    detected: false,
    matchedBookName: '',
    matchedEntries: [],
    checkedBooks: []
  };
  let loreScanInFlight = null;

  function loreSignature(state) {
    if (!state) return '';
    return [
      state.detected ? '1' : '0',
      state.matchedBookName || '',
      Array.isArray(state.matchedEntries) ? state.matchedEntries.join(',') : ''
    ].join('|');
  }

  function refreshCelestialLorebook(force) {
    if (destroyed) return Promise.resolve(celestialLoreState);
    if (loreScanInFlight && !force) return loreScanInFlight;
    const prevSig = loreSignature(celestialLoreState);
    const task = Promise.resolve()
      .then(() => scanHostCelestialLorebook(baseWin))
      .then((res) => {
        if (destroyed) return celestialLoreState;
        if (res && typeof res === 'object') {
          celestialLoreState = res;
          if (loreSignature(celestialLoreState) !== prevSig) {
            notifyAll();
          }
        }
        return celestialLoreState;
      })
      .catch(() => celestialLoreState)
      .finally(() => {
        if (loreScanInFlight === task) loreScanInFlight = null;
      });
    loreScanInFlight = task;
    return task;
  }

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
  refreshCelestialLorebook(true);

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

    refreshCelestialLorebook(force) {
      return refreshCelestialLorebook(Boolean(force));
    },

    getCelestialLorebookStatus() {
      return aocDeepFreeze({ ...celestialLoreState });
    },

    getSkyContext() {
      attachToAstariaIfAvailable();
      const aw = getAstariaGlobal();
      if (aw && aw.api) {
        const liveSky = buildLiveSkyContext(aw.api, baseWin, celestialLoreState);
        if (liveSky) return liveSky;
      }
      const preset = MANUAL_SKY_PRESETS[manualPresetId] || MANUAL_SKY_PRESETS.none;
      const worldSignals = parseWorldTimeSignals(readHostStatData(baseWin));
      const mergedTime = preset.time || worldSignals || null;
      const loreDetected = Boolean(celestialLoreState && celestialLoreState.detected);
      const baseEph = (preset.ephemeris && typeof preset.ephemeris === 'object')
        ? preset.ephemeris
        : { active: false, threeMoons: {}, highlightedStars: [] };
      const mergedEph = {
        ...baseEph,
        active: Boolean(baseEph.active || loreDetected),
        entryDetected: loreDetected,
        lorebookDetected: loreDetected,
        lorebookName: loreDetected ? String(celestialLoreState.matchedBookName || '') : '',
        lorebookEntries: loreDetected && Array.isArray(celestialLoreState.matchedEntries)
          ? celestialLoreState.matchedEntries.slice()
          : []
      };
      return aocDeepFreeze({
        ready: preset.ready || loreDetected,
        source: 'standalone-fallback',
        manualPresetId: preset.id,
        weatherType: preset.weatherType || 'clear',
        time: mergedTime,
        location: preset.location,
        activeSkyOccult: preset.activeSkyOccult,
        ephemeris: mergedEph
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
      destroyed = true;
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
  inferBasicWeatherType,
  parseWorldTimeSignals,
  inferExtremeTag,
  calcMoonTidalStrength,
  sanitizeCatalogImageUrl,
  readLiveCatalog,
  buildLiveSkyContext,
  createOccultWorldProvider
};
