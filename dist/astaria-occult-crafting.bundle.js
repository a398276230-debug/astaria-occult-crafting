// @name 阿斯塔利亚 · 神秘学生产调剂台
// @version v0.4.9
// @description 独立跨 Mod 可插拔纯前端神秘学生产调剂台（100% 只读 stat_data，点生产直填酒馆输入框）
(() => {
  'use strict';
// ---- src/versioning.js ----
const AOC_VERSION = '0.4.9';
const AOC_MOD_ID = 'astaria-occult-crafting';
const AOC_SCRIPT_NAME = '阿斯塔利亚 · 神秘学生产调剂台';
const AOC_STORAGE_KEY = 'aoc_prefs_v1';
const AOC_GRIMOIRE_STORAGE_KEY = 'aoc_grimoire_v1';
const AOC_DEFAULT_UPDATE_REPO = 'a398276230-debug/astaria-occult-crafting';
const AOC_SCRIPT_UUID = 'c9d4e7a1-5b82-4f39-9c10-6a2b8e4d7f31';

const AOC_BUILD_META = Object.freeze({
  version: AOC_VERSION,
  modId: AOC_MOD_ID,
  scriptName: AOC_SCRIPT_NAME,
  storageKey: AOC_STORAGE_KEY,
  grimoireStorageKey: AOC_GRIMOIRE_STORAGE_KEY,
  specVersion: 'v0.4'
});

function aocClamp(value, min, max) {
  if (!Number.isFinite(value)) return min;
  if (value < min) return min;
  if (value > max) return max;
  return value;
}

function aocRound2(value) {
  if (!Number.isFinite(value)) return 0;
  return Math.round(value * 100) / 100;
}

function aocDeepFreeze(obj) {
  if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) return obj;
  Object.freeze(obj);
  const keys = Object.keys(obj);
  for (let i = 0; i < keys.length; i++) {
    aocDeepFreeze(obj[keys[i]]);
  }
  return obj;
}

function aocEscapeHtml(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// ---- src/core/versionCompare.js ----
// SemVer comparison with the project's documented local +dev convention:
// v1.2.3+dev > v1.2.3 and v1.2.3+dev < v1.2.4.
function parseAocSemVer(raw) {
  const match = String(raw || '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  const pre = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2] || 0),
    patch: Number(match[3] || 0),
    pre,
    build: match[5] || '',
    dev: (match[5] || '').split('.').includes('dev')
  };
}

function compareIdentifiers(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a === b ? 0 : (a < b ? -1 : 1);
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  const as = String(a);
  const bs = String(b);
  return as === bs ? 0 : (as < bs ? -1 : 1);
}

function compareAocSemVer(a, b) {
  const pa = parseAocSemVer(a);
  const pb = parseAocSemVer(b);
  if (!pa || !pb) return 0;
  const core = [pa.major - pb.major, pa.minor - pb.minor, pa.patch - pb.patch];
  for (let i = 0; i < core.length; i++) if (core[i] !== 0) return core[i] < 0 ? -1 : 1;

  // Local convention: a build snapshot is immediately above its bare release.
  if (pa.dev !== pb.dev) return pa.dev ? 1 : -1;
  if (!pa.dev && !pb.dev) {
    // Different build metadata does not affect precedence.
    if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  }
  if (pa.pre.length === 0 && pb.pre.length > 0) return 1;
  if (pb.pre.length === 0 && pa.pre.length > 0) return -1;
  const len = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < len; i++) {
    if (pa.pre[i] === undefined) return -1;
    if (pb.pre[i] === undefined) return 1;
    const cmp = compareIdentifiers(pa.pre[i], pb.pre[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

function normalizeAocVersionTag(raw) {
  const parsed = parseAocSemVer(raw);
  if (!parsed) return null;
  let tag = 'v' + parsed.major + '.' + parsed.minor + '.' + parsed.patch;
  if (parsed.pre.length) tag += '-' + parsed.pre.join('.');
  if (parsed.build) tag += '+' + parsed.build;
  return tag;
}

function extractAocBundleVersion(code) {
  const head = String(code || '').slice(0, 4096);
  const banner = head.match(/^[ \t]*\/\/[ \t]*@version[ \t]+(\S+)/im);
  const constant = head.match(/^[ \t]*const[ \t]+AOC_VERSION[ \t]*=[ \t]*['"]([^'"]+)['"]/im);
  return normalizeAocVersionTag(banner ? banner[1] : (constant ? constant[1] : ''));
}

// ---- src/core/occultLexicon.js ----
const LUMINARIES = aocDeepFreeze({
  sun: {
    id: 'sun',
    name: '日曜',
    title: '至纯之硫',
    triPrima: { sulfur: 1.0, mercury: 0.0, salt: 0.2 },
    field: { temp: 0.6, flux: -1.5 },
    polarity: { heat: 0.6, order: 1.5 },
    role: '提纯赋性、驱散腐毒、稳定升华'
  },
  mars: {
    id: 'mars',
    name: '火曜',
    title: '狂暴之硫',
    triPrima: { sulfur: 1.2, mercury: 0.0, salt: 0.0 },
    field: { temp: 1.8, flux: 2.8 },
    polarity: { heat: 1.8, order: -2.8 },
    role: '猛烈催化、破壁熔炼、高危放大'
  },
  venus: {
    id: 'venus',
    name: '金曜',
    title: '芬芳之硫与柔润之汞',
    triPrima: { sulfur: 0.5, mercury: 0.6, salt: 0.0 },
    field: { temp: -0.6, flux: 0.4 },
    polarity: { heat: -0.6, order: -0.4 },
    role: '芳香浸提、感官致幻、柔化暴烈'
  },
  moon: {
    id: 'moon',
    name: '月曜',
    title: '流动之汞',
    triPrima: { sulfur: 0.0, mercury: 1.1, salt: 0.0 },
    field: { temp: -1.8, flux: 2.0 },
    polarity: { heat: -1.8, order: -2.0 },
    role: '灵性溶剂、镜像双相、牵引潮汐'
  },
  mercury: {
    id: 'mercury',
    name: '水曜',
    title: '调和之汞',
    triPrima: { sulfur: 0.0, mercury: 1.0, salt: 0.2 },
    field: { temp: 0.9, flux: -2.0 },
    polarity: { heat: 0.9, order: 2.0 },
    role: '万能中和剂、降噪稳态、精准控时'
  },
  jupiter: {
    id: 'jupiter',
    name: '木曜',
    title: '生命之汞与温润之盐',
    triPrima: { sulfur: 0.1, mercury: 0.6, salt: 0.6 },
    field: { temp: 1.6, flux: 0.6 },
    polarity: { heat: 1.6, order: -0.6 },
    role: '有机生发、草木基底、缓冲毒性'
  },
  saturn: {
    id: 'saturn',
    name: '土曜',
    title: '恒定与死寂之盐',
    triPrima: { sulfur: 0.0, mercury: 0.0, salt: 1.2 },
    field: { temp: -0.4, flux: -1.8 },
    polarity: { heat: -0.4, order: 1.8 },
    role: '结晶定型、封存锁咒、极性反转'
  }
});

const LUMINARY_BY_CN = aocDeepFreeze({
  '日曜': 'sun',
  '火曜': 'mars',
  '金曜': 'venus',
  '月曜': 'moon',
  '水曜': 'mercury',
  '木曜': 'jupiter',
  '土曜': 'saturn'
});

// 26 named stars aligned with v5.280.23.3 & worldbook uid:38 — 26/26 unique fingerprints
const STAR_LEXICON = aocDeepFreeze([
  // 日曜 (2)
  {
    starName: '太阳', aliases: ['烈日'], luminary: 'sun', tier: 'primary', weight: 1.0,
    dTri: { s: 0.10, m: 0.0, l: 0.0 }, field: { temp: 1.1, flux: -1.6 },
    phaseBias: 'CONJUNCTION', starTrait: 'sun-sovereign', traitLabel: '祝圣恒光',
    daytimeVisible: true, orbitAngle: 0
  },
  {
    starName: '长明星', aliases: [], luminary: 'sun', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.05, m: 0.08, l: 0.10 }, field: { temp: -0.4, flux: -2.0 },
    phaseBias: 'COAGULATION', starTrait: 'sun-longstar-preserve', traitLabel: '余温守恒',
    lossBonus: -6, orbitAngle: 14
  },
  // 火曜 (3)
  {
    starName: '炽炬星', aliases: ['炽炬'], luminary: 'mars', tier: 'primary', weight: 1.0,
    dTri: { s: 0.15, m: 0.0, l: 0.0 }, field: { temp: 2.6, flux: 2.8 },
    phaseBias: 'CALCINATION', starTrait: 'mars-torch-furnace', traitLabel: '炽炬破壁',
    daytimeVisible: true, sundayBoost: true, orbitAngle: 92
  },
  {
    starName: '赤月', aliases: ['火月'], luminary: 'mars', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.08, m: 0.12, l: 0.0 }, field: { temp: 1.8, flux: 2.2 },
    phaseBias: 'PROJECTION', starTrait: 'mars-redmoon-surge', traitLabel: '赤潮沸血',
    tideMoon: 'redMoon', orbitAngle: 106
  },
  {
    starName: '离调星', aliases: ['离调'], luminary: 'mars', tier: 'secondary', weight: 0.7, extraSalt: 0.3,
    dTri: { s: -0.05, m: 0.0, l: 0.30 }, field: { temp: 0.8, flux: -0.4 },
    phaseBias: 'COAGULATION', starTrait: 'mars-ember-seal', traitLabel: '余烬封锚',
    emberSeal: true, lossBonus: -10, orbitAngle: 120
  },
  // 金曜 (3)
  {
    starName: '潜日星', aliases: ['潜日'], luminary: 'venus', tier: 'primary', weight: 1.0,
    dTri: { s: 0.08, m: 0.10, l: 0.0 }, field: { temp: -0.2, flux: 0.6 },
    phaseBias: 'CONJUNCTION', starTrait: 'venus-subsolar-aura', traitLabel: '金丝芳泽',
    duskClearBoost: true, orbitAngle: 245
  },
  {
    starName: '破晓星', aliases: ['晓侍星'], luminary: 'venus', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.05, m: 0.10, l: -0.05 }, field: { temp: -0.6, flux: 1.2 },
    phaseBias: 'FERMENTATION', starTrait: 'venus-dawn-dew', traitLabel: '晨露初绽',
    morningRainBoost: true, orbitAngle: 259
  },
  {
    starName: '暮光星', aliases: ['暮侍星'], luminary: 'venus', tier: 'secondary', weight: 0.7,
    dTri: { s: -0.05, m: 0.10, l: 0.05 }, field: { temp: -0.9, flux: -1.2 },
    phaseBias: 'PROJECTION', starTrait: 'venus-dusk-veil', traitLabel: '晚风安眠',
    duskFogCalm: true, orbitAngle: 273
  },
  // 月曜 (4)
  {
    starName: '三轮明月', aliases: ['三轮明月总司', '明月总司'], luminary: 'moon', tier: 'primary', weight: 1.0,
    dTri: { s: 0.0, m: 0.15, l: 0.05 }, field: { temp: -1.8, flux: 1.6 },
    phaseBias: 'DISSOLUTION', starTrait: 'moon-triad-tide', traitLabel: '三轮引潮',
    nightClearBoost: true, orbitAngle: 42
  },
  {
    starName: '双子星', aliases: ['双子'], luminary: 'moon', tier: 'primary', weight: 1.0, inversionCapable: true,
    dTri: { s: 0.05, m: 0.12, l: -0.05 }, field: { temp: -1.6, flux: 2.6 },
    phaseBias: 'PROJECTION', starTrait: 'moon-gemini-swap', traitLabel: '主客换位',
    swapABCapable: true, nightFogBoost: true, orbitAngle: 56
  },
  {
    starName: '银侍星', aliases: ['银侍'], luminary: 'moon', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.10, l: 0.0 }, field: { temp: -1.2, flux: 1.5 },
    phaseBias: 'PROJECTION', starTrait: 'moon-silver-mirror', traitLabel: '镜像折射',
    mirrorRefract: true, fogBoost: true, orbitAngle: 70
  },
  {
    starName: '月坠', aliases: [], luminary: 'moon', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.15, l: 0.05 }, field: { temp: -1.5, flux: -0.6 },
    phaseBias: 'DISSOLUTION', starTrait: 'moon-drop-dew', traitLabel: '清露涟漪',
    waterLossBonus: -10, lockEffect: true, orbitAngle: 82
  },
  // 水曜 (4)
  {
    starName: '时钟星', aliases: ['时钟'], luminary: 'mercury', tier: 'primary', weight: 1.0,
    dTri: { s: 0.0, m: 0.12, l: 0.08 }, field: { temp: 0.9, flux: -2.4 },
    phaseBias: 'DISTILLATION', starTrait: 'mercury-clock-precision', traitLabel: '精准控时',
    clockWindowHarmonize: true, orbitAngle: 142
  },
  {
    starName: '钟摆星', aliases: ['钟摆'], luminary: 'mercury', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.15, l: 0.0 }, field: { temp: 0.2, flux: -1.8 },
    phaseBias: 'DISTILLATION', starTrait: 'mercury-pendulum-bridge', traitLabel: '节律宽桥',
    bridgeToleranceBonus: 0.07, orbitAngle: 156
  },
  {
    starName: '前刻星', aliases: ['前丝星'], luminary: 'mercury', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.10, m: 0.05, l: -0.05 }, field: { temp: 1.1, flux: 1.8 },
    phaseBias: 'FERMENTATION', starTrait: 'mercury-foretick-haste', traitLabel: '先兆敏锐',
    firstStrikeFlux: true, orbitAngle: 170
  },
  {
    starName: '后刻星', aliases: ['后丝星'], luminary: 'mercury', tier: 'secondary', weight: 0.7,
    dTri: { s: -0.05, m: 0.05, l: 0.15 }, field: { temp: 0.5, flux: -1.5 },
    phaseBias: 'COAGULATION', starTrait: 'mercury-aftertick-echo', traitLabel: '回响锁效',
    emberSeal: true, lockEffect: true, lossBonus: -12, orbitAngle: 184
  },
  // 木曜 (4)
  {
    starName: '苍帝星', aliases: ['苍帝'], luminary: 'jupiter', tier: 'primary', weight: 1.0,
    dTri: { s: 0.0, m: 0.10, l: 0.15 }, field: { temp: 1.6, flux: -0.8 },
    phaseBias: 'FERMENTATION', starTrait: 'jupiter-azure-anchor', traitLabel: '皇权稳底',
    daytimeVisible: true, primaryAnchorCalm: true, orbitAngle: 198
  },
  {
    starName: '天帷星', aliases: ['天帷'], luminary: 'jupiter', tier: 'primary', weight: 1.0,
    dTri: { s: 0.20, m: 0.10, l: -0.10 }, field: { temp: 2.0, flux: 2.4 },
    phaseBias: 'CALCINATION', starTrait: 'jupiter-comet-veil', traitLabel: '彗尾流星',
    meteorShowerSeason: true, orbitAngle: 212
  },
  {
    starName: '青月', aliases: ['风月'], luminary: 'jupiter', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.15, l: 0.05 }, field: { temp: 1.4, flux: 1.0 },
    phaseBias: 'FERMENTATION', starTrait: 'jupiter-cyanmoon-flora', traitLabel: '林风草木',
    tideMoon: 'cyanMoon', plantBoost: true, orbitAngle: 224
  },
  {
    starName: '苍冕星', aliases: ['苍冕'], luminary: 'jupiter', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.05, l: 0.20 }, field: { temp: 1.3, flux: -1.4 },
    phaseBias: 'CONJUNCTION', starTrait: 'jupiter-crown-buffer', traitLabel: '醇熟庇护',
    thermalBuffer: true, lockEffect: true, orbitAngle: 235
  },
  // 土曜 (6)
  {
    starName: '守望星', aliases: ['守望'], luminary: 'saturn', tier: 'primary', weight: 1.0,
    dTri: { s: 0.0, m: 0.05, l: 0.20 }, field: { temp: -1.1, flux: -2.2 },
    phaseBias: 'COAGULATION', starTrait: 'saturn-watch-suppress', traitLabel: '界限镇火',
    wedThuBoost: true, marsSuppress: true, lockEffect: true, orbitAngle: 288
  },
  {
    starName: '白极星', aliases: ['白极'], luminary: 'saturn', tier: 'primary', weight: 1.0,
    dTri: { s: 0.05, m: -0.10, l: 0.25 }, field: { temp: -2.8, flux: -1.0 },
    phaseBias: 'SUBLIMATION', starTrait: 'saturn-whitepole-edge', traitLabel: '极寒凛杀',
    daytimeVisible: true, daytimeColdEdge: true, orbitAngle: 300
  },
  {
    starName: '渊瞳星', aliases: ['渊瞳'], luminary: 'saturn', tier: 'primary', weight: 1.0, inversionCapable: true, tabooInCooking: true,
    dTri: { s: 0.10, m: 0.0, l: 0.18 }, field: { temp: 0.8, flux: 1.6 },
    phaseBias: 'PROJECTION', starTrait: 'saturn-abyss-invert', traitLabel: '渊瞳镜翻',
    daytimeVisible: true, abyssMirror: true, orbitAngle: 312
  },
  {
    starName: '银月', aliases: ['霜月'], luminary: 'saturn', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: 0.10, l: 0.10 }, field: { temp: -2.2, flux: -0.5 },
    phaseBias: 'DISSOLUTION', starTrait: 'saturn-silvermoon-wings', traitLabel: '弓翼霜辉',
    tideMoon: 'silverMoon', bowAndWings: true, orbitAngle: 324
  },
  {
    starName: '紫魄星', aliases: ['紫魄'], luminary: 'saturn', tier: 'secondary', weight: 0.7, inversionCapable: true, tabooInCooking: true,
    dTri: { s: 0.08, m: 0.0, l: 0.12 }, field: { temp: 1.6, flux: 2.5 },
    phaseBias: 'PROJECTION', starTrait: 'saturn-violet-storm', traitLabel: '织电阻瘴',
    abyssMirror: true, thunderBoost: true, orbitAngle: 336
  },
  {
    starName: '老银色星环', aliases: ['银色星环'], luminary: 'saturn', tier: 'secondary', weight: 0.7,
    dTri: { s: 0.0, m: -0.05, l: 0.25 }, field: { temp: -0.5, flux: -2.5 },
    phaseBias: 'COAGULATION', starTrait: 'saturn-ring-anchor', traitLabel: '磁脉定锚',
    emberSeal: true, lockEffect: true, mineralForgeLock: true, lossBonus: -10, orbitAngle: 348
  }
]);

// Build alias lookup (exact star names & aliases, longest first for text scanning)
const STAR_LOOKUP_MAP = {};
const STAR_SCAN_TOKENS = [];
for (let i = 0; i < STAR_LEXICON.length; i++) {
  const s = STAR_LEXICON[i];
  STAR_LOOKUP_MAP[s.starName] = s;
  STAR_SCAN_TOKENS.push({ token: s.starName, star: s });
  for (let j = 0; j < s.aliases.length; j++) {
    STAR_LOOKUP_MAP[s.aliases[j]] = s;
    STAR_SCAN_TOKENS.push({ token: s.aliases[j], star: s });
  }
}
STAR_SCAN_TOKENS.sort((a, b) => b.token.length - a.token.length);

const QUALITY_TIERS = aocDeepFreeze([
  { id: '普通', tier: 1, baseDc: 6, controlled: false },
  { id: '优良', tier: 2, baseDc: 10, controlled: false },
  { id: '稀有', tier: 3, baseDc: 16, controlled: false },
  { id: '史诗', tier: 4, baseDc: 22, controlled: true },
  { id: '传说', tier: 5, baseDc: 30, controlled: true },
  { id: '神话', tier: 6, baseDc: 40, controlled: true }
]);

const QUALITY_TIER_MAP = aocDeepFreeze(
  QUALITY_TIERS.reduce((acc, q) => {
    acc[q.id] = q;
    return acc;
  }, {})
);

const CRAFT_DISCIPLINES = aocDeepFreeze({
  alchemy: {
    id: 'alchemy',
    name: '炼金',
    attribute: '智力',
    toolName: '炼金反应釜',
    products: '药水 / 炼金道具 / 爆炸物'
  },
  forging: {
    id: 'forging',
    name: '锻造',
    attribute: '力量',
    toolName: '熔炉与砧台',
    products: '金属武器 / 重中甲 / 工具'
  },
  cooking: {
    id: 'cooking',
    name: '烹饪',
    attribute: '精神',
    toolName: '秘香汤锅',
    products: '增益餐食 / 恢复料理'
  },
  tailoring: {
    id: 'tailoring',
    name: '裁缝',
    attribute: '敏捷',
    toolName: '附魔织梭',
    products: '布皮甲 / 时装 / 容器'
  }
});

function getStarInfo(name) {
  if (!name) return null;
  const trimmed = String(name).trim();
  return STAR_LOOKUP_MAP[trimmed] || null;
}

function getQualityInfo(qualityName) {
  if (!qualityName) return QUALITY_TIER_MAP['普通'];
  const q = String(qualityName).trim();
  return QUALITY_TIER_MAP[q] || QUALITY_TIER_MAP['普通'];
}

function parseGradeTiers(gradeText) {
  if (!gradeText) return ['普通'];
  const text = String(gradeText);
  const order = ['普通', '优良', '稀有', '史诗', '传说', '神话'];
  const rangeMatch = text.match(/(普通|优良|稀有|史诗|传说|神话)\s*(?:至|到|-|~|—)\s*(普通|优良|稀有|史诗|传说|神话)/);
  if (rangeMatch) {
    const startIdx = order.indexOf(rangeMatch[1]);
    const endIdx = order.indexOf(rangeMatch[2]);
    if (startIdx >= 0 && endIdx >= startIdx) {
      return order.slice(startIdx, endIdx + 1);
    }
  }
  const found = [];
  for (let i = 0; i < order.length; i++) {
    if (text.indexOf(order[i]) >= 0) found.push(order[i]);
  }
  return found.length > 0 ? found : ['普通'];
}

function extractStarsFromText(text) {
  if (!text) return [];
  const raw = String(text);
  const hits = [];
  const seen = new Set();

  // Prefer matching inside the parenthetical occult clause if present, then full text
  const parenMatch = raw.match(/[（(][^）)]*(?:对应|曜|星|月|太阳|星环)[^）)]*[）)]/);
  const primarySegment = parenMatch ? parenMatch[0] : raw;

  const scanSegment = (seg) => {
    const foundWithPos = [];
    for (let i = 0; i < STAR_SCAN_TOKENS.length; i++) {
      const { token, star } = STAR_SCAN_TOKENS[i];
      const idx = seg.indexOf(token);
      if (idx >= 0) {
        // Avoid matching "太阳" inside "小太阳草" or "太阳泪木" when scanning full text without parens
        if (token === '太阳' && !parenMatch) {
          const prevChar = idx > 0 ? seg[idx - 1] : '';
          const nextChar = seg[idx + token.length] || '';
          if (prevChar === '小' || nextChar === '草' || nextChar === '泪') {
            continue;
          }
        }
        if (token === '钟摆' && !parenMatch) {
          const afterPendulum = seg.slice(idx + token.length, idx + token.length + 2);
          if (afterPendulum.startsWith('草') || afterPendulum === '调和') {
            continue;
          }
        }
        if (token === '赤月' || token === '银月' || token === '青月' || token === '月坠') {
          // Exact moon/star names are unambiguous
        }
        foundWithPos.push({ idx, star });
      }
    }
    foundWithPos.sort((a, b) => a.idx - b.idx);
    for (let i = 0; i < foundWithPos.length; i++) {
      const st = foundWithPos[i].star;
      if (!seen.has(st.starName)) {
        seen.add(st.starName);
        hits.push({
          starName: st.starName,
          luminary: st.luminary,
          tier: st.tier
        });
      }
    }
  };

  scanSegment(primarySegment);
  if (hits.length === 0 && primarySegment !== raw) {
    scanSegment(raw);
  }

  // Fallback: explicit seven-luminary mention without named star (common in wild blue-lamp drops)
  if (hits.length === 0) {
    const defaultPrimaryByLuminary = {
      sun: '太阳',
      mars: '炽炬星',
      venus: '潜日星',
      moon: '三轮明月',
      mercury: '时钟星',
      jupiter: '苍帝星',
      saturn: '守望星'
    };
    const lumKeys = Object.keys(LUMINARY_BY_CN);
    for (let i = 0; i < lumKeys.length; i++) {
      const cn = lumKeys[i];
      if (raw.indexOf(cn) >= 0) {
        const lumId = LUMINARY_BY_CN[cn];
        const starInfo = getStarInfo(defaultPrimaryByLuminary[lumId]);
        if (starInfo && !seen.has(starInfo.starName)) {
          seen.add(starInfo.starName);
          hits.push({
            starName: starInfo.starName,
            luminary: starInfo.luminary,
            tier: starInfo.tier
          });
        }
      }
    }
  }

  return hits;
}

function computeTriPrimaFromStars(stars) {
  if (!Array.isArray(stars) || stars.length === 0) {
    return {
      triPrima: { sulfur: 0.3, mercury: 0.4, salt: 0.3 },
      field: { temp: 0, flux: 0 },
      polarity: { heat: 0, order: 0 }
    };
  }
  let s = 0;
  let m = 0;
  let l = 0;
  let tempSum = 0;
  let fluxSum = 0;
  let weightSum = 0;

  for (let i = 0; i < stars.length; i++) {
    const anchor = stars[i];
    const info = getStarInfo(anchor.starName);
    const lum = LUMINARIES[anchor.luminary || (info && info.luminary)];
    if (!lum) continue;
    const w = info ? info.weight : (anchor.tier === 'secondary' ? 0.7 : 1.0);
    const dTri = (info && info.dTri) || { s: 0, m: 0, l: 0 };
    s += Math.max(0, lum.triPrima.sulfur * w + dTri.s);
    m += Math.max(0, lum.triPrima.mercury * w + dTri.m);
    // extraSalt is already folded into dTri.l for 离调星; keep guard if custom star omits dTri
    const extraL = (info && info.dTri) ? dTri.l : (info && info.extraSalt ? info.extraSalt : 0);
    l += Math.max(0, lum.triPrima.salt * w + extraL);
    const starField = (info && info.field) || lum.field || { temp: 0, flux: 0 };
    tempSum += starField.temp * w;
    fluxSum += starField.flux * w;
    weightSum += w;
  }

  const normWeight = weightSum > 0 ? weightSum : 1;
  const avgTemp = aocRound2(tempSum / normWeight);
  const avgFlux = aocRound2(fluxSum / normWeight);
  return {
    triPrima: {
      sulfur: aocRound2(s),
      mercury: aocRound2(m),
      salt: aocRound2(l)
    },
    field: {
      temp: avgTemp,
      flux: avgFlux
    },
    polarity: {
      heat: avgTemp,
      order: aocRound2(-avgFlux) || 0
    }
  };
}

const COMPOUND_HE_WORD_RE = /(?:调和|温和|柔和|亲和|中和|饱和|谐和|附和|平和|融和|混和|和煦|和谐|和缓|和平|和风|和鸣)/;

function splitOccultAspectKeywords(parts) {
  const out = [];
  const rawJoined = parts.join('、');
  const commaChunks = rawJoined.split(/[、，,\/]+/);
  for (let i = 0; i < commaChunks.length; i++) {
    const chunk = commaChunks[i].trim();
    if (!chunk) continue;
    const yuParts = chunk.split(/与+/);
    for (let j = 0; j < yuParts.length; j++) {
      const piece = yuParts[j].trim();
      if (!piece) continue;
      // Split on conjunction "和" ONLY when it is not part of a compound word like "药性调和" / "温和"
      if (piece.indexOf('和') > 0 && piece.indexOf('和') < piece.length - 1 && !COMPOUND_HE_WORD_RE.test(piece)) {
        const heParts = piece.split('和').map((s) => s.trim()).filter(Boolean);
        if (heParts.length >= 2 && heParts.every((s) => s.length >= 2)) {
          for (let k = 0; k < heParts.length; k++) {
            if (heParts[k].length <= 12) out.push(heParts[k]);
          }
          continue;
        }
      }
      if (piece.length <= 12) {
        out.push(piece);
      }
    }
  }
  return out;
}

function parseOccultClause(occultRaw) {
  const text = String(occultRaw || '').trim();
  let essenceHead = '';
  let aspectKeywords = [];

  const mainClause = text.replace(/[（(][^）)]*[）)]/g, '').trim();
  const dotParts = mainClause.split(/[·・•]/).map((p) => p.trim()).filter(Boolean);
  if (dotParts.length >= 2) {
    essenceHead = dotParts[0];
    aspectKeywords = splitOccultAspectKeywords(dotParts.slice(1));
  } else if (dotParts.length === 1 && dotParts[0].length <= 12) {
    essenceHead = dotParts[0];
  }

  const stars = extractStarsFromText(text);
  const { triPrima, field, polarity } = computeTriPrimaFromStars(stars);

  return {
    occultRaw: text,
    essenceHead: essenceHead || (stars[0] ? LUMINARIES[stars[0].luminary].name : '未定'),
    aspectKeywords,
    stars,
    triPrima,
    field,
    polarity
  };
}

function inferPreprocessMeta(domain, name, category) {
  const cat = String(category || '');
  if (domain === 'plant') {
    if (cat.indexOf('花卉') >= 0 || cat.indexOf('睡莲') >= 0 || cat.indexOf('香草') >= 0) {
      return { requiresPreprocess: true, preprocessForm: name + '提露' };
    }
    if (cat.indexOf('纤维') >= 0) {
      return { requiresPreprocess: true, preprocessForm: name + '精纺线' };
    }
    if (cat.indexOf('乔木') >= 0 || cat.indexOf('坚果') >= 0) {
      return { requiresPreprocess: true, preprocessForm: name + '碎屑粉' };
    }
    return { requiresPreprocess: true, preprocessForm: name + '药粉' };
  }
  if (domain === 'material') {
    if (cat.indexOf('矿石') >= 0 || cat.indexOf('金属') >= 0 || cat.indexOf('魔晶') >= 0) {
      if (name === '水银') {
        return { requiresPreprocess: false, preprocessForm: '精馏水银' };
      }
      return { requiresPreprocess: true, preprocessForm: name + '碎砂' };
    }
    if (cat.indexOf('热砂') >= 0 || cat.indexOf('矿盐') >= 0) {
      return { requiresPreprocess: false, preprocessForm: '精研' + name };
    }
    return { requiresPreprocess: false, preprocessForm: '精制' + name };
  }
  if (domain === 'creature_drop') {
    return { requiresPreprocess: false, preprocessForm: '净制' + name };
  }
  return { requiresPreprocess: false, preprocessForm: '精制' + name };
}

function buildCatalogProfile(raw) {
  const parsed = parseOccultClause(raw.occult);
  const prep = inferPreprocessMeta(raw.domain, raw.name, raw.category);
  const aliases = Array.isArray(raw.aliases)
    ? raw.aliases.filter(Boolean)
    : String(raw.aliases || '')
        .split(/[、，,/；;]+/)
        .map((s) => s.trim())
        .filter(Boolean);

  return {
    id: raw.domain + ':' + raw.name,
    domain: raw.domain,
    name: raw.name,
    aliases,
    category: raw.category || '',
    requiresPreprocess: raw.requiresPreprocess !== undefined ? Boolean(raw.requiresPreprocess) : prep.requiresPreprocess,
    preprocessForm: raw.preprocessForm || prep.preprocessForm,
    gradeText: raw.grade || null,
    gradeTiers: parseGradeTiers(raw.grade),
    occultRaw: parsed.occultRaw,
    essenceHead: parsed.essenceHead,
    aspectKeywords: parsed.aspectKeywords,
    stars: parsed.stars,
    imageUrl: raw.imageUrl || null,
    triPrima: parsed.triPrima,
    field: parsed.field,
    polarity: parsed.polarity
  };
}

// Four-Discipline "One Engine, Four Craft Shells" authoritative presentation dictionary (v0.4)
const DISCIPLINE_WORKSHOP_SHELLS = aocDeepFreeze({
  alchemy: {
    id: 'alchemy',
    vesselStatusTitle: '釜象',
    vesselNoun: '反应釜',
    vesselPlace: '釜中',
    tensionLabel: '炉压',
    riskClauseTitle: '炉压风险契约',
    prepMicroLabel: '研',
    preprocessTitle: '黑化研炼台（基础加工）',
    grimoirePillLabel: '秘方/图纸',
    selfRecipeLabel: '自研秘方',
    blackboxWindowTitle: '炉内黑箱感官视窗',
    inspectorBlackboxTitle: '炉内感官细察（黑箱态）',
    thermoHintTitle: '釜温气机感应',
    volHintTitle: '炉压波动感官',
    goldenBandTitle: '黄金汞桥',
    triPrimaSub: { sulfur: '烈性', mercury: '灵媒', salt: '结晶' },
    techniqueSwitch: {
      inputAttr: 'alchemy-solvent',
      actionLineTitle: '炼金溶媒',
      ariaLabel: '炼金溶媒基底：水相或油相',
      left: { id: 'water', short: '水相', icon: 'solventWater', actionText: '水相（澄露 / 精馏溶媒）' },
      right: { id: 'oil', short: '油相', icon: 'solventOil', actionText: '油相（秘油 / 脂膏溶媒）' }
    },
    idleBlackbox: {
      vesselColorName: '素白静置',
      thermalState: '静冷未燃',
      volatilityLabel: '稳态明炉',
      lossSensory: '器壁洁净待料。',
      sensoryVisual: '反应釜洁净待料，尚未引燃炉火。请择取主材与副材入槽。',
      balanceHint: '釜中空明，三原素尚未入席。',
      skyWhisper: '天幕静候开炉。',
      fragments: ['待料', '静炉']
    },
    steps: [
      { index: 0, roman: 'I', label: '黑化', sub: '前道研炼', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '白化', sub: '主材基液', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '中化', sub: '辅材调和', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '黄化', sub: '引星结晶', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', orbLabel: '主材', title: '主材基液', hint: '定药体与基准品阶', required: true, actionPrefix: '主材' },
      secondary: { key: 'secondary', orbLabel: '副材', title: '辅材药魂', hint: '合炼配伍保品阶', required: true, actionPrefix: '副材' },
      medium: { key: 'medium', orbLabel: '中和媒', title: '中和灵媒', hint: '柔汞桥接化冲突', required: false, actionPrefix: '辅料中和' },
      catalyst: { key: 'catalyst', orbLabel: '引星', title: '引星药引', hint: '借星潮或镜像翻转', required: false, actionPrefix: '引星催化' }
    },
    targetPlaceholder: '例：镜霜隐息露 / 赤月爆燃瓶',
    produceLabel: '炼制成器',
    preprocessJoinText: '，再入釜配伍',
    riddleHeading: '釜中征兆与成器叙事方向'
  },
  forging: {
    id: 'forging',
    vesselStatusTitle: '砧火',
    vesselNoun: '熔炉与铁砧',
    vesselPlace: '砧火间',
    tensionLabel: '砧压',
    riskClauseTitle: '砧火风险契约',
    prepMicroLabel: '熔',
    preprocessTitle: '熔坯除杂炉（基础加工）',
    grimoirePillLabel: '锻谱/图纸',
    selfRecipeLabel: '自研锻谱',
    blackboxWindowTitle: '砧火黑箱感官视窗',
    inspectorBlackboxTitle: '砧火感官细察（黑箱态）',
    thermoHintTitle: '炉膛火色感应',
    volHintTitle: '砧火震颤感官',
    goldenBandTitle: '刚柔韧桥',
    triPrimaSub: { sulfur: '炉火', mercury: '韧脉', salt: '钢骨' },
    techniqueSwitch: {
      inputAttr: 'forging-technique',
      actionLineTitle: '锻造淬艺',
      ariaLabel: '锻造淬火介质：寒水急淬或冷油慢淬',
      left: { id: 'quench_water', short: '寒水淬', icon: 'quenchWater', actionText: '寒水急淬（清泉激冷敛锋 · 偏重刚锐刃口与穿刺破甲质感）' },
      right: { id: 'quench_oil', short: '冷油淬', icon: 'quenchOil', actionText: '冷油慢淬（矿物油浴柔韧回火 · 偏重厚重韧骨与抗震甲盾质感）' }
    },
    idleBlackbox: {
      vesselColorName: '冷铁静置',
      thermalState: '炭息待鼓',
      volatilityLabel: '沉砧稳火',
      lossSensory: '铁砧拭净待胚。',
      sensoryVisual: '铁砧冷峻净拭，风箱尚未鼓动。请择取器胚主材与骨架副材上砧。',
      balanceHint: '炉膛空寂，炉火、韧脉与钢骨尚未交击。',
      skyWhisper: '天幕静候开砧。',
      fragments: ['待胚', '冷砧']
    },
    steps: [
      { index: 0, roman: 'I', label: '熔坯', sub: '熔锭碎矿', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '锻打', sub: '定骨咬合', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '淬火', sub: '冷却敛锋', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '铭纹', sub: '嵌晶火印', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', orbLabel: '器胚', title: '器胚 / 刃身', hint: '主材定骨与品阶', required: true, actionPrefix: '器胚主材' },
      secondary: { key: 'secondary', orbLabel: '骨架', title: '护手 / 柄材骨架', hint: '辅件咬合保品阶', required: true, actionPrefix: '骨架副材' },
      medium: { key: 'medium', orbLabel: '淬火媒', title: '淬火油 / 冷却液', hint: '中和温差防脆裂', required: false, actionPrefix: '淬火中和' },
      catalyst: { key: 'catalyst', orbLabel: '铭晶', title: '铭文 / 嵌晶', hint: '引星点化赋器魂', required: false, actionPrefix: '铭文催化' }
    },
    targetPlaceholder: '例：白极寒铁短刃 / 守望重盾',
    produceLabel: '锻打造成器',
    preprocessJoinText: '，再上砧锻合',
    riddleHeading: '砧火征兆与成器叙事方向'
  },
  cooking: {
    id: 'cooking',
    vesselStatusTitle: '锅气',
    vesselNoun: '秘香灶锅',
    vesselPlace: '锅中',
    tensionLabel: '火候张力',
    riskClauseTitle: '火候风险契约',
    prepMicroLabel: '切',
    preprocessTitle: '切配腌渍案（基础加工）',
    grimoirePillLabel: '食单/图纸',
    selfRecipeLabel: '私房食单',
    blackboxWindowTitle: '锅气黑箱感官视窗',
    inspectorBlackboxTitle: '灶锅感官细察（黑箱态）',
    thermoHintTitle: '灶火温候感应',
    volHintTitle: '锅气翻涌感官',
    goldenBandTitle: '五味融汤带',
    triPrimaSub: { sulfur: '镬气', mercury: '鲜泽', salt: '醇底' },
    techniqueSwitch: {
      inputAttr: 'cooking-technique',
      actionLineTitle: '烹饪火候',
      ariaLabel: '烹饪火候技法：文火慢煨或猛火炙烤',
      left: { id: 'simmer', short: '文火煨', icon: 'cookSimmer', actionText: '文火慢煨（封盖笃煲收汤 · 偏重绵长滋养、缓释恢复与安神汤羹质感）' },
      right: { id: 'sear', short: '猛火炙', icon: 'cookSear', actionText: '猛火炙烤（烈灶急烹锁汁 · 偏重焦香脆壳、即时振奋与爆发战肴质感）' }
    },
    idleBlackbox: {
      vesselColorName: '素锅待炊',
      thermalState: '温灶未炽',
      volatilityLabel: '文火恬静',
      lossSensory: '锅底澄净待炊。',
      sensoryVisual: '铜锅擦拭锃亮，灶膛微温待燃。请择取主食材与配膳辅材下锅。',
      balanceHint: '灶案清净，辛香、鲜泽与醇底尚未落锅。',
      skyWhisper: '天幕静候开灶。',
      fragments: ['待炊', '净锅']
    },
    steps: [
      { index: 0, roman: 'I', label: '备料', sub: '切配腌渍', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '落锅', sub: '主材定味', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '融味', sub: '配膳高汤', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '收汁', sub: '秘辛点睛', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', orbLabel: '主料', title: '主食材', hint: '菜肴主体与品阶', required: true, actionPrefix: '主食材(主材)' },
      secondary: { key: 'secondary', orbLabel: '配膳', title: '配膳辅材', hint: '风味衬底保品阶', required: true, actionPrefix: '配膳副材' },
      medium: { key: 'medium', orbLabel: '高汤佐', title: '提鲜高汤 / 佐料', hint: '味觉调和融寒热', required: false, actionPrefix: '高汤调和' },
      catalyst: { key: 'catalyst', orbLabel: '秘辛', title: '星露秘辛', hint: '引星调味点睛', required: false, actionPrefix: '秘辛点睛' }
    },
    targetPlaceholder: '例：青月安神浓汤 / 祝圣金麦饼',
    produceLabel: '烹调成馔',
    preprocessJoinText: '，再入锅烹调',
    riddleHeading: '锅气征兆与成肴叙事方向'
  },
  tailoring: {
    id: 'tailoring',
    vesselStatusTitle: '梭韵',
    vesselNoun: '术式织绷',
    vesselPlace: '绷面上',
    tensionLabel: '绷线张力',
    riskClauseTitle: '绷架风险契约',
    prepMicroLabel: '纺',
    preprocessTitle: '纺线熟制架（基础加工）',
    grimoirePillLabel: '版样/图纸',
    selfRecipeLabel: '自创版样',
    blackboxWindowTitle: '梭影黑箱感官视窗',
    inspectorBlackboxTitle: '绣绷感官细察（黑箱态）',
    thermoHintTitle: '丝缕寒暖感应',
    volHintTitle: '经纬张力感官',
    goldenBandTitle: '经纬谐振带',
    triPrimaSub: { sulfur: '流光', mercury: '柔丝', salt: '骨撑' },
    techniqueSwitch: {
      inputAttr: 'tailoring-technique',
      actionLineTitle: '裁缝织法',
      ariaLabel: '裁缝术式织法：细密暗绣或疏朗轻织',
      left: { id: 'brocade', short: '细密绣', icon: 'weaveDense', actionText: '细密暗绣（双股密针藏纹 · 偏重防护皮甲、储物内衬与坚韧锁咒质感）' },
      right: { id: 'gossamer', short: '疏朗织', icon: 'weaveLight', actionText: '疏朗轻织（单丝悬梭流光 · 偏重轻盈礼服、敛息斗篷与幻彩披纱质感）' }
    },
    idleBlackbox: {
      vesselColorName: '素绷静置',
      thermalState: '丝缕平顺',
      volatilityLabel: '顺纹安梭',
      lossSensory: '绣绷平整待裁。',
      sensoryVisual: '织绷轻张如镜，银梭静卧案侧。请择取主布匹与里衬辅材上绷。',
      balanceHint: '绷面素净，流光、柔丝与骨撑尚未交织。',
      skyWhisper: '天幕静候引梭。',
      fragments: ['待裁', '静梭']
    },
    steps: [
      { index: 0, roman: 'I', label: '理线', sub: '纺线熟制', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '剪裁', sub: '衣料立型', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '缀饰', sub: '衬骨丝染', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '封边', sub: '绣饰赋纹', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', orbLabel: '主匹', title: '主布匹 / 魔皮', hint: '衣料主体与品阶', required: true, actionPrefix: '主料(主材)' },
      secondary: { key: 'secondary', orbLabel: '衬骨', title: '里衬与骨撑', hint: '辅材定型保品阶', required: true, actionPrefix: '里衬副材' },
      medium: { key: 'medium', orbLabel: '丝染媒', title: '秘法丝线 / 染剂', hint: '缝合调和顺气机', required: false, actionPrefix: '丝染调和' },
      catalyst: { key: 'catalyst', orbLabel: '绣扣', title: '星纹纽扣 / 封印绣饰', hint: '引星点缀锁灵韵', required: false, actionPrefix: '绣饰点缀' }
    },
    targetPlaceholder: '例：银月敛息斗篷 / 暮光丝绒手套',
    produceLabel: '织就成衣',
    preprocessJoinText: '，再上绷织造',
    riddleHeading: '梭影征兆与成衣叙事方向'
  }
});

function getDisciplineShell(disciplineId) {
  return DISCIPLINE_WORKSHOP_SHELLS[disciplineId] || DISCIPLINE_WORKSHOP_SHELLS.alchemy;
}

function resolveCraftTechnique(disciplineId, craftTechniqueOrMap, legacySolvent) {
  const shell = getDisciplineShell(disciplineId);
  const sw = shell.techniqueSwitch;
  let chosen = '';
  if (typeof craftTechniqueOrMap === 'string') {
    chosen = craftTechniqueOrMap;
  } else if (craftTechniqueOrMap && typeof craftTechniqueOrMap === 'object') {
    // Accepts either a resolved technique object ({ id }) or a per-discipline map ({ alchemy: 'oil', ... })
    chosen = craftTechniqueOrMap.id || craftTechniqueOrMap[shell.id] || '';
  }
  if (!chosen && shell.id === 'alchemy' && legacySolvent) {
    chosen = legacySolvent;
  }
  if (chosen === sw.right.id) {
    return { side: 'right', isRight: true, ...sw.right, switchMeta: sw };
  }
  return { side: 'left', isRight: false, ...sw.left, switchMeta: sw };
}

function resolveMaterialVisualEmblem(profile) {
  if (!profile || profile.domain === 'plain') {
    return { key: 'emblemPlain', prima: 'plain', label: '素·凡尘原料', cssVar: '--aoc-prima-p' };
  }
  const tp = profile.triPrima || { sulfur: 0, mercury: 0, salt: 0 };
  const s = Number(tp.sulfur) || 0;
  const m = Number(tp.mercury) || 0;
  const l = Number(tp.salt) || 0;
  if (s + m + l <= 0.01) {
    return { key: 'emblemPlain', prima: 'plain', label: '素·凡尘原料', cssVar: '--aoc-prima-p' };
  }
  const heat = (profile.polarity && Number(profile.polarity.heat)) || 0;
  if (s > m && s > l) {
    return { key: 'emblemSulfur', prima: 'sulfur', label: '硫·灼焰星晶', cssVar: '--aoc-prima-s' };
  }
  if (l > s && l > m) {
    return { key: 'emblemSalt', prima: 'salt', label: '盐·霜棱星砂', cssVar: '--aoc-prima-l' };
  }
  if (m > s && m > l) {
    return { key: 'emblemMercury', prima: 'mercury', label: '汞·流银液滴', cssVar: '--aoc-prima-m' };
  }
  if (s === l && s > m) {
    return heat >= 0
      ? { key: 'emblemSulfur', prima: 'sulfur', label: '硫·灼焰星晶', cssVar: '--aoc-prima-s' }
      : { key: 'emblemSalt', prima: 'salt', label: '盐·霜棱星砂', cssVar: '--aoc-prima-l' };
  }
  return { key: 'emblemMercury', prima: 'mercury', label: '汞·流银液滴', cssVar: '--aoc-prima-m' };
}

// Authoritative 38 Materials + 42 Plants from 世界书 (verbatim verified)
const RAW_BUILTIN_MATERIALS_38 = [
  { name: '熔岩火岩', aliases: '火岩', category: '矿物-炼金矿石', grade: '优良至稀有', occult: '暴烈 · 地火与熔炼（对应火曜·炽炬星与火曜次级·赤月）' },
  { name: '山泉活水', aliases: '山泉水', category: '炼金素材-水体', grade: '普通至优良', occult: '澄澈 · 甘冽与调和（对应水曜·时钟星与月曜次级·月坠）' },
  { name: '露蜜', aliases: '', category: '炼金素材-花蜜', grade: '优良至稀有', occult: '甘甜 · 晨露与馈赠（对应金曜次级·破晓星与月曜次级·月坠）' },
  { name: '花膜蜜', aliases: '', category: '炼金素材-花蜜', grade: '优良', occult: '芬芳 · 蜜膜与甘甜（对应金曜·潜日星与金曜次级·破晓星）' },
  { name: '冰元素结晶', aliases: '冰结晶、冰魔晶', category: '矿物-魔晶', grade: '普通至稀有', occult: '沉静 · 严寒与凝晶（对应土曜·白极星与土曜次级·银月）' },
  { name: '六角霜花', aliases: '霜花', category: '元素材料-凝晶', grade: '优良至稀有', occult: '凝晶 · 霜花与冬华（对应土曜次级·银月与月曜次级·月坠）' },
  { name: '日曜石', aliases: '日之石', category: '矿物-宝石', grade: '优良至稀有', occult: '炽盛 · 权威与烈日（对应日曜·太阳与火曜·炽炬星）' },
  { name: '月辉石', aliases: '月之石', category: '矿物-宝石', grade: '优良至稀有', occult: '清澈 · 夜华与潮汐（对应月曜·三轮明月与土曜次级·银月）' },
  { name: '倒转日月耀石', aliases: '倒转日月辉石', category: '矿物-宝石', grade: '稀有至史诗', occult: '反转 · 双相与颠倒（对应土曜·渊瞳星与月曜·双子星）' },
  { name: '温银天泪', aliases: '', category: '元素材料-凝露', grade: '优良至稀有', occult: '安宁 · 抚平与共情（对应月曜·三轮明月与水曜次级·钟摆星）' },
  { name: '灰蓝苦泪', aliases: '', category: '元素材料-凝露', grade: '优良至稀有', occult: '哀伤 · 追忆与迟滞（对应月曜·三轮明月与水曜次级·后刻星）' },
  { name: '实质云团', aliases: '', category: '元素材料-云汽', grade: '优良至稀有', occult: '沉降 · 凝云与轻柔（对应土曜·守望星与木曜·天帷星）' },
  { name: '祝圣金尘', aliases: '', category: '元素材料-微尘', grade: '优良至稀有', occult: '炽盛 · 祝圣与恩典（对应日曜·太阳与木曜·天帷星）' },
  { name: '滚烫流砂', aliases: '', category: '元素材料-热砂', grade: '优良至稀有', occult: '炽烈 · 熔蚀与恒热（对应日曜·太阳与火曜·炽炬星）' },
  { name: '龙血', aliases: '真龙之血、亚龙之血', category: '生物材料', grade: '稀有至传说', occult: '狂暴 · 焚魔与龙威（对应火曜·炽炬星）' },
  { name: '辰砂', aliases: '龙血辰砂', category: '矿物-炼金矿石', grade: '优良至稀有', occult: '嬗变 · 双相与绯红（对应火曜·炽炬星与水曜·时钟星）' },
  { name: '海珀', aliases: '封时树脂', category: '矿物-宝石', grade: '优良至稀有', occult: '封存 · 凝时与余温（对应日曜次级·长明星与土曜·守望星）' },
  { name: '龙涎香', aliases: '深海鲸涎、灰珀香', category: '生物材料', grade: '稀有至史诗', occult: '留驻 · 化奇与定香（对应金曜·潜日星与月曜·三轮明月）' },
  { name: '雌黄', aliases: '金箔石磺、黄金之影', category: '矿物-炼金矿石', grade: '优良', occult: '伪金 · 月影与蜕变（对应月曜次级·银侍星与火曜次级·赤月）' },
  { name: '雄黄', aliases: '赤日石磺、鸡冠石', category: '矿物-炼金矿石', grade: '优良', occult: '辟毒 · 日影与驱蛇（对应日曜·太阳与火曜次级·赤月）' },
  { name: '绿矾', aliases: '绿色雄狮、矾石', category: '矿物-炼金矿石', grade: '优良至稀有', occult: '吞噬 · 强酸与黑墨（对应火曜·炽炬星与水曜·时钟星）' },
  { name: '地霜之盐', aliases: '硝石、霜硝', category: '矿物-矿盐', grade: '普通至优良', occult: '惊爆 · 寒表与烈火（对应火曜·炽炬星与土曜次级·银月）' },
  { name: '黑铅与铅白', aliases: '黑铅、铅白', category: '矿物-金属', grade: '普通至优良', occult: '沉寂 · 隔魔与蜕白（对应土曜·守望星与土曜·渊瞳星）' },
  { name: '秘银', aliases: '银铁、月银、真银', category: '矿物-金属', grade: '史诗', occult: '澄明 · 轻盈与永耀（对应月曜·三轮明月与土曜次级·银月）' },
  { name: '处女羊皮纸', aliases: '初生羔羊皮纸、胎羊皮纸', category: '炼金素材-皮卷', grade: '优良至稀有', occult: '纯白 · 无瑕与锁咒（对应土曜次级·银月与木曜次级·苍冕星）' },
  { name: '罪人盐', aliases: '苦盐、死海苦卤', category: '矿物-矿盐', grade: '优良至稀有', occult: '死寂 · 剥离与悔恨（对应土曜·渊瞳星与土曜次级·紫魄星）' },
  { name: '沙之魔晶', aliases: '琥珀金魔晶', category: '矿物-魔晶', grade: '优良至稀有', occult: '嬗变 · 结晶与镀金（对应日曜·太阳与火曜·炽炬星）' },
  { name: '没药', aliases: '苦没药', category: '炼金素材-香脂', grade: '优良至稀有', occult: '封存 · 苦泪与不朽（对应土曜·守望星与火曜次级·离调星）' },
  { name: '乳香', aliases: '白乳香', category: '炼金素材-香脂', grade: '优良至稀有', occult: '祝圣 · 纯白与升腾（对应日曜·太阳与木曜次级·苍冕星）' },
  { name: '水银', aliases: '活水银、灵银', category: '矿物-金属', grade: '优良至稀有', occult: '流转 · 融金与调和（对应水曜·时钟星与月曜·双子星）' },
  { name: '硫磺', aliases: '火山黄晶', category: '矿物-炼金矿石', grade: '普通至优良', occult: '炽燃 · 蓝焰与挥发（对应火曜·炽炬星与日曜·太阳）' },
  { name: '飞鹰之盐', aliases: '硇砂、升华白盐', category: '矿物-矿盐', grade: '优良至稀有', occult: '升华 · 飞白与携行（对应水曜·时钟星与木曜·天帷星）' },
  { name: '铜绿', aliases: '金星之锈、翡翠铜霜', category: '矿物-炼金矿石', grade: '普通至优良', occult: '蚀美 · 翠锈与化腐（对应金曜·潜日星与水曜次级·钟摆星）' },
  { name: '磁石', aliases: '宿命引铁', category: '矿物-炼金矿石', grade: '普通至稀有', occult: '牵引 · 宿命与指北（对应土曜次级·老银色星环与土曜·守望星）' },
  { name: '白垩', aliases: '圣域画粉', category: '矿物-炼金矿石', grade: '普通至优良', occult: '界限 · 纯白与隔绝（对应土曜·守望星与土曜次级·银月）' },
  { name: '君王之泪', aliases: '鲁伯特之泪', category: '元素材料-凝晶', grade: '优良至稀有', occult: '悖论 · 至坚与瞬崩（对应火曜·炽炬星与土曜·白极星）' },
  { name: '酒石', aliases: '酒桶霜盐', category: '炼金素材-花蜜', grade: '普通至优良', occult: '醇化 · 酵晶与温盐（对应金曜·潜日星与木曜次级·苍冕星）' },
  { name: '熟白灰', aliases: '月光石灰', category: '矿物-炼金矿石', grade: '普通至优良', occult: '沸白 · 敛腐与封固（对应土曜次级·银月与火曜次级·赤月）' }
];

const RAW_BUILTIN_PLANTS_42 = [
  { name: '丰收祝圣金麦', aliases: '祝圣金麦', category: '农作物-谷物', grade: '优良', occult: '温润 · 丰饶与祝圣（对应木曜次级·苍冕星与日曜·太阳）' },
  { name: '腐败诅咒黑麦', aliases: '诅咒黑麦', category: '异变作物-谷物', grade: '优良', occult: '阴寒 · 腐败与诅咒（对应土曜次级·紫魄星与土曜·渊瞳星）' },
  { name: '为夜绽放', aliases: '夜绽魔花', category: '魔法植物-感光花卉', grade: '优良至稀有', occult: '清冽 · 夜华与共鸣（对应月曜·三轮明月与金曜次级·暮光星）' },
  { name: '亮闪闪幻菌', aliases: '', category: '魔法真菌-伞菌', grade: '优良至稀有', occult: '迷幻 · 绚烂与致幻（对应金曜·潜日星与土曜次级·紫魄星）' },
  { name: '脉光银叶树', aliases: '银叶树', category: '魔法乔木-阔叶乔木', grade: '优良', occult: '安宁 · 引路与澄明（对应月曜次级·月坠与木曜次级·青月）' },
  { name: '大蒲公英', aliases: '', category: '草本植物-菊科草本', grade: '普通至优良', occult: '轻盈 · 远行与顺风（对应木曜次级·青月与水曜次级·前刻星）' },
  { name: '翠蕾白花', aliases: '', category: '魔法植物-岩生花卉', grade: '优良至稀有', occult: '苏生 · 破障与勃发（对应木曜·苍帝星与水曜次级·前刻星）' },
  { name: '爱梅斯薰衣梦草', aliases: '薰衣梦草', category: '魔法植物-唇形香草', grade: '普通至优良', occult: '好梦 · 重逢与安眠（对应金曜次级·暮光星与月曜·三轮明月）' },
  { name: '曼德拉草', aliases: '曼德拉根', category: '魔法植物-块根植物', grade: '优良至稀有', occult: '惊啸 · 拟生与魂震（对应土曜·渊瞳星与月曜·双子星）' },
  { name: '暗影颠茄', aliases: '颠茄、睡眠与预言之果', category: '魔法植物-茄科草本', grade: '优良至稀有', occult: '幽邃 · 预言与沉眠（对应土曜·渊瞳星与月曜·三轮明月）' },
  { name: '斑点毒参', aliases: '毒参、哲人饮', category: '魔法植物-伞形草本', grade: '优良', occult: '冰寂 · 凝躯与安眠（对应土曜·白极星与土曜·守望星）' },
  { name: '狼毒乌头', aliases: '乌头、兜帽花', category: '魔法植物-毛茛科草本', grade: '优良至稀有', occult: '凛杀 · 克兽与止狂（对应土曜·白极星与火曜次级·离调星）' },
  { name: '槲寄生', aliases: '金枝', category: '魔法植物-寄生灌木', grade: '稀有', occult: '灵桥 · 凌空与调和（对应木曜·苍帝星与水曜·时钟星）' },
  { name: '龙血树', aliases: '龙血竭、血竭', category: '魔法乔木-树脂乔木', grade: '优良至稀有', occult: '炽血 · 凝脂与代血（对应火曜·炽炬星与日曜·太阳）' },
  { name: '白曼陀罗', aliases: '遗忘之花', category: '魔法植物-茄科花卉', grade: '优良', occult: '迷梦 · 遗忘与无痛（对应月曜·三轮明月与金曜次级·暮光星）' },
  { name: '黑曼陀罗', aliases: '深渊喇叭花', category: '魔法植物-茄科花卉', grade: '稀有', occult: '狂魇 · 幻视与嗜血（对应土曜·渊瞳星与火曜次级·离调星）' },
  { name: '苦艾', aliases: '绿妖精草', category: '草本植物-菊科苦草', grade: '普通至优良', occult: '清苦 · 驱邪与通灵（对应木曜次级·青月与水曜次级·后刻星）' },
  { name: '小太阳草', aliases: '贯叶金丝桃', category: '魔法植物-金丝桃草本', grade: '普通至优良', occult: '炽盛 · 驱魔与破郁（对应日曜·太阳与日曜次级·长明星）' },
  { name: '迷迭香', aliases: '海之露', category: '草本植物-常绿灌木', grade: '普通至优良', occult: '铭记 · 清醒与忠贞（对应水曜次级·后刻星与日曜次级·长明星）' },
  { name: '黑莨菪', aliases: '莨菪', category: '魔法植物-茄科毒草', grade: '优良', occult: '迷狂 · 幻飞与夜游（对应月曜·双子星与土曜次级·紫魄星）' },
  { name: '银蕨', aliases: '满月银蕨', category: '魔法植物-蕨类', grade: '优良至稀有', occult: '映月 · 指路与破隐（对应土曜次级·银月与月曜次级·银侍星）' },
  { name: '野蔷薇血果', aliases: '蔷薇血果', category: '魔法植物-蔷薇科灌木', grade: '优良', occult: '战血 · 不屈与芬芳（对应火曜·炽炬星与金曜·潜日星）' },
  { name: '曼陀罗', aliases: '曼陀罗花', category: '魔法植物-茄科花卉', grade: '优良至稀有', occult: '双相 · 致幻与随土（对应月曜·三轮明月与土曜·渊瞳星）' },
  { name: '绞架苔', aliases: '颅骨苔', category: '魔法植物-苔藓', grade: '优良至稀有', occult: '凝止 · 锁血与留魂（对应土曜·守望星与土曜·渊瞳星）' },
  { name: '忘却之果', aliases: '食莲者之果', category: '魔法植物-藤本果实', grade: '优良至稀有', occult: '沉溺 · 忘乡与甘甜（对应金曜·潜日星与月曜次级·银侍星）' },
  { name: '血根草', aliases: '泣血草', category: '魔法植物-根茎草本', grade: '普通至优良', occult: '血契 · 拟脉与寻踪（对应火曜·炽炬星与水曜次级·前刻星）' },
  { name: '灰沼亚麻', aliases: '', category: '草本植物-纤维草本', grade: '优良', occult: '隔绝 · 敛息与坚韧（对应土曜·守望星与土曜次级·银月）' },
  { name: '铁线蕨', aliases: '少女发蕨', category: '魔法植物-蕨类', grade: '普通至优良', occult: '纤尘 · 拒水与剥离（对应水曜·时钟星与土曜次级·银月）' },
  { name: '葬礼香棘', aliases: '没药棘', category: '魔法植物-刺灌木', grade: '优良至稀有', occult: '封存 · 苦泪与不朽（对应土曜·守望星与火曜次级·离调星）' },
  { name: '太阳泪木', aliases: '乳香木', category: '魔法乔木-芳香乔木', grade: '优良至稀有', occult: '祝圣 · 纯白与升腾（对应日曜·太阳与木曜次级·苍冕星）' },
  { name: '眩晕草', aliases: '醉麦', category: '异变作物-禾本杂草', grade: '普通至优良', occult: '迷乱 · 伪装与眩晕（对应月曜次级·银侍星与土曜次级·紫魄星）' },
  { name: '捕蝇魔毡', aliases: '红露毛毡苔', category: '魔法植物-食肉草本', grade: '优良', occult: '吞噬 · 甜露与合拢（对应金曜·潜日星与土曜次级·紫魄星）' },
  { name: '墓地幽兰', aliases: '鬼火兰', category: '魔法植物-兰科草本', grade: '优良至稀有', occult: '幽光 · 冷火与引魂（对应土曜·渊瞳星与月曜次级·月坠）' },
  { name: '眠蒲', aliases: '催眠香蒲', category: '魔法植物-挺水植物', grade: '普通至优良', occult: '安眠 · 飞绒与倦怠（对应金曜次级·暮光星与水曜次级·钟摆星）' },
  { name: '荆棘冠', aliases: '圣血刺藤', category: '魔法植物-木质刺藤', grade: '优良至稀有', occult: '救赎 · 饮痛与绽白（对应木曜次级·苍冕星与日曜·太阳）' },
  { name: '夜莺草', aliases: '歌喉草', category: '草本植物-禾本草', grade: '普通至优良', occult: '清越 · 润喉与共鸣（对应金曜·潜日星与水曜次级·钟摆星）' },
  { name: '灰百合', aliases: '灰烬百合', category: '魔法植物-球根花卉', grade: '稀有', occult: '复燃 · 余烬与新生（对应火曜次级·离调星与日曜·太阳）' },
  { name: '钟摆草', aliases: '滴答草', category: '魔法植物-对叶草本', grade: '优良', occult: '节律 · 恒摆与守时（对应水曜·时钟星与水曜次级·钟摆星）' },
  { name: '望他莲', aliases: '', category: '魔法植物-睡莲', grade: '优良至稀有', occult: '映心 · 倒影与思念（对应月曜次级·银侍星与金曜次级·暮光星）' },
  { name: '矮人橡果', aliases: '铁木槲果', category: '魔法乔木-坚果', grade: '普通至优良', occult: '坚毅 · 铁壳与烈酿（对应土曜·守望星与木曜次级·苍冕星）' },
  { name: '吃雾花', aliases: '雾绒花', category: '魔法植物-绒毛草本', grade: '普通至优良', occult: '汲取 · 吞雾与澄水（对应水曜次级·钟摆星与月曜次级·月坠）' },
  { name: '勿忘我', aliases: '蓝星花、鼠耳草', category: '魔法植物-紫草科草本', grade: '普通至优良', occult: '恒念 · 羁绊与铭心（对应水曜次级·后刻星与金曜次级·暮光星）' }
];

// 30 distinct monster-derived materials from the 31 creatures in 世界书
const RAW_BUILTIN_CREATURE_DROPS = [
  { name: '蛇妖深海鳞', aliases: '深海蛇妖鳞', category: '魔物衍生-鳞甲', grade: '稀有', occult: '幽渊 · 狂澜与惑心（对应月曜·三轮明月与土曜·渊瞳星）' },
  { name: '柔韧喉囊皮', aliases: '大嘴水鸟喉囊皮', category: '魔物衍生-皮革', grade: '普通至优良', occult: '顺遂 · 潮信与亲和（对应水曜次级·钟摆星）' },
  { name: '河鳄厚皮', aliases: '深水河鳄皮', category: '魔物衍生-皮革', grade: '优良', occult: '潜伏 · 凶戾与撕咬（对应火曜·炽炬星与土曜次级·紫魄星）' },
  { name: '暖棕鹿皮', aliases: '林鹿皮', category: '魔物衍生-皮革', grade: '普通至优良', occult: '敏锐 · 风息与温顺（对应木曜次级·青月与水曜次级·前刻星）' },
  { name: '月华落角', aliases: '月之麋鹿落角', category: '魔物衍生-角骨', grade: '稀有', occult: '清澈 · 庇护与指引（对应月曜·三轮明月与土曜次级·银月）' },
  { name: '花膜蜂蜡', aliases: '黄蜂蜡', category: '魔物衍生-蜡脂', grade: '优良', occult: '芬芳 · 采撷与甘甜（对应金曜·潜日星与金曜次级·破晓星）' },
  { name: '海兔软绒蜕膜', aliases: '彩绒海兔蜕膜', category: '魔物衍生-皮膜', grade: '优良', occult: '柔润 · 安逸与温潮（对应月曜次级·银侍星与金曜次级·暮光星）' },
  { name: '大雪熊冬绒', aliases: '雪熊冬绒', category: '魔物衍生-毛绒', grade: '优良', occult: '厚重 · 耐寒与守望（对应土曜·守望星与木曜次级·苍冕星）' },
  { name: '苍白剑齿', aliases: '寻狩虎剑齿', category: '魔物衍生-骨牙', grade: '稀有', occult: '凛冽 · 霜猎与杀伐（对应土曜·白极星与火曜次级·离调星）' },
  { name: '盐晶贝壳', aliases: '盐贼贝壳', category: '魔物衍生-壳材', grade: '普通至优良', occult: '凝结 · 识盐与纯白（对应土曜·守望星与水曜次级·钟摆星）' },
  { name: '罐底凝露', aliases: '罐装小球凝露', category: '魔物衍生-凝霜', grade: '优良', occult: '调和 · 冷萃与伴生（对应水曜·时钟星与水曜次级·钟摆星）' },
  { name: '隐沙甲片', aliases: '馋甲兽甲片', category: '魔物衍生-甲片', grade: '优良', occult: '狡黠 · 隐沙与贪食（对应火曜次级·赤月与金曜·潜日星）' },
  { name: '岩彩石羽', aliases: '石羽鸟石羽', category: '魔物衍生-石羽', grade: '稀有', occult: '守望 · 岩彩与恋巢（对应土曜·守望星与土曜次级·老银色星环）' },
  { name: '瘴兽润皮', aliases: '瘴兽皮', category: '魔物衍生-皮革', grade: '优良至稀有', occult: '幽毒 · 辟瘴与潜袭（对应土曜次级·紫魄星）' },
  { name: '雨狩水核', aliases: '游荡雨狩水核', category: '魔物衍生-魔核', grade: '优良至稀有', occult: '共鸣 · 雨雾与心绪（对应月曜·三轮明月与水曜次级·后刻星）' },
  { name: '沙豚气囊皮', aliases: '浮球沙豚气囊皮', category: '魔物衍生-皮革', grade: '普通至优良', occult: '机敏 · 鼓气与轻浮（对应火曜次级·赤月与水曜次级·前刻星）' },
  { name: '哭泣柳树脂', aliases: '悲歌琥珀', category: '魔物衍生-树脂', grade: '稀有', occult: '悲泣 · 拟音与缠缚（对应水曜次级·后刻星与土曜次级·紫魄星）' },
  { name: '渡鸦亮扣', aliases: '寻宝渡鸦亮扣', category: '魔物衍生-杂珍', grade: '普通至优良', occult: '敏锐 · 寻珍与学舌（对应水曜次级·前刻星与土曜次级·老银色星环）' },
  { name: '甜香南瓜肉', aliases: '南瓜妖瓜肉', category: '魔物衍生-食材', grade: '普通至优良', occult: '顽皮 · 灯火与秋实（对应火曜次级·赤月与金曜次级·暮光星）' },
  { name: '南瓜王铁壳', aliases: '大南瓜妖铁壳', category: '魔物衍生-壳材', grade: '优良至稀有', occult: '狂暴 · 巨藤与烈火（对应火曜·炽炬星与土曜次级·紫魄星）' },
  { name: '镜蝶彩鳞粉', aliases: '镜蝶鳞粉', category: '魔物衍生-鳞粉', grade: '优良至稀有', occult: '折光 · 镜翼与虹尘（对应金曜·潜日星与月曜次级·银侍星）' },
  { name: '星杖猫落须', aliases: '魔女黑猫落须', category: '魔物衍生-毛须', grade: '优良', occult: '灵巧 · 夜聚与星火（对应月曜次级·银侍星与金曜次级·暮光星）' },
  { name: '使魔鼠遗果', aliases: '仙子小鼠遗果', category: '魔物衍生-果籽', grade: '普通至优良', occult: '机敏 · 传书与识香（对应水曜次级·前刻星与金曜次级·破晓星）' },
  { name: '石化鸡蛇灰', aliases: '魔眼灰烬', category: '魔物衍生-魔灰', grade: '稀有', occult: '凝死 · 石化与剧毒（对应土曜·白极星与土曜·渊瞳星）' },
  { name: '雪鸮消音羽', aliases: '冰原雪鸮飞羽', category: '魔物衍生-羽毛', grade: '优良至稀有', occult: '静谧 · 雪航与守信（对应土曜次级·银月与日曜次级·长明星）' },
  { name: '梦貘香绒', aliases: '食梦貘香绒', category: '魔物衍生-毛绒', grade: '优良至稀有', occult: '好梦 · 吞魇与安眠（对应金曜次级·暮光星与月曜·三轮明月）' },
  { name: '净墨银纸屑', aliases: '吃字鱼纸屑', category: '魔物衍生-纸屑', grade: '普通至优良', occult: '澄澈 · 游卷与净墨（对应水曜·时钟星与水曜次级·后刻星）' },
  { name: '微醺暖绒', aliases: '酒桶绒绒暖绒', category: '魔物衍生-毛绒', grade: '普通至优良', occult: '醇香 · 微醺与守窖（对应金曜·潜日星与木曜次级·苍冕星）' },
  { name: '草蟹坚螯', aliases: '风滚草蟹螯', category: '魔物衍生-壳材', grade: '普通至优良', occult: '顺风 · 拟草与滚行（对应木曜次级·青月与火曜次级·赤月）' },
  { name: '活化石像碎块', aliases: '钟楼石像鬼碎块', category: '魔物衍生-石材', grade: '优良至稀有', occult: '守望 · 凝石与夜巡（对应土曜·守望星与水曜·时钟星）' }
];

const BUILTIN_OCCULT_CATALOG = aocDeepFreeze([
  ...RAW_BUILTIN_MATERIALS_38.map((r) => buildCatalogProfile({ ...r, domain: 'material' })),
  ...RAW_BUILTIN_PLANTS_42.map((r) => buildCatalogProfile({ ...r, domain: 'plant' })),
  ...RAW_BUILTIN_CREATURE_DROPS.map((r) => buildCatalogProfile({ ...r, domain: 'creature_drop' }))
]);

// ---- src/core/itemMatcher.js ----
const QUALITY_NAMES_LIST = ['神话', '传说', '史诗', '稀有', '优良', '普通'];

const DISQUALIFIED_TYPE_KEYWORDS = [
  '武器', '兵器', '长剑', '短剑', '法杖', '弓箭', '防具', '护甲', '头盔', '靴子', '盾牌',
  '装备', '饰品', '戒指', '项链', '货币', '金币', '银币', '铜币', '钱币', '金钱',
  '钥匙', '信物', '任务物品', '任务道具', '证件', '许可', '图纸', '配方', '配方书', '图谱', '设计图', '卷轴成品',
  '药水', '药剂成品', '料理成品', '餐食成品', '时装', '消耗品成品', '消耗品',
  '地图', '书信', '信件', '日记', '笔记', '书籍', '古籍', '杂物', '垃圾', '损坏', '腐烂', '发霉'
];

const DISQUALIFIED_NAME_SUFFIXES = [
  '铁剑', '长剑', '短剑', '长弓', '战斧', '匕首', '法杖', '盾牌', '胸甲', '头盔', '战靴',
  '金币', '银币', '铜币', '通行证', '许可证', '介绍信', '门钥匙', '密室钥匙', '药水', '汤药',
  '图纸', '配方', '配方书', '设计图', '图谱', '卷轴',
  '地图', '海图', '信件', '手札', '日记', '账本', '徽章', '勋章', '戒指', '项链', '耳环', '手镯',
  '法袍', '长袍', '斗篷', '披风', '皮靴', '布鞋', '护手', '面包'
];

const BLUEPRINT_TAG_RE = /图纸|配方|图谱|设计图|制法|仪轨卷/;
const BLUEPRINT_NAME_SUFFIX_RE = /(?:图纸|配方书|配方|设计图|图谱|秘方卷轴)$/;
const DISQUALIFIED_TAG_RE = /^(?:武器|兵器|防具|护甲|装备|成品装备|饰品|货币|任务道具|钥匙|杂物)$/;

const DISQUALIFIED_NAME_PREFIXES_RE = /^(?:发霉的?|腐烂的?|破损的?|废弃的?|残破的?)/;

const PLAIN_TYPE_POSITIVE_RE = /材料|素材|原料|原材|半成品|矿|金属|锭|石|晶|木|草|花|植|药|食|食材|肉|鱼|蔬|果|谷|麦|米|调料|香料|皮|革|毛|绒|羽|布|丝|线|纤维|骨|角|鳞|壳|液|水|油|粉|灰/;

const PLAIN_NAME_POSITIVE_RE = /(?:矿|矿石|铁|铜|锡|铅|银|金|钢|炭|煤|粗锭|锭|木|木材|原木|木板|树枝|藤|竹|草|叶|花|根|果|籽|菇|菌|麦|米|面粉|豆|肉|鱼|虾|蟹|蛋|奶|油|盐|糖|蜜|香料|胡椒|薄荷|水|泉|露|冰|皮|毛皮|兽皮|皮革|毛|绒|羽|丝|线|麻|棉|布|绸|缎|骨|牙|角|鳞|壳|爪|筋|血|脂|蜡|粉|砂|灰|泥|黏土)$/;

const PREPROCESS_SUFFIXES = [
  '精纺线', '碎屑粉', '提纯粉', '研磨粉', '提取露', '精馏液',
  '药粉', '提露', '纯露', '碎砂', '粗锭', '矿砂', '高汤', '汁液', '熟皮', '纺线', '灰烬', '干粉', '粉末', '粉'
];

function normalizeMatchKey(str) {
  return String(str || '')
    .replace(/[\s\u3000·・•\-_'"“”‘’]/g, '')
    .toLowerCase();
}

function cleanItemName(rawName) {
  const original = String(rawName || '').trim();
  let working = original;
  let detectedQuality = null;
  let detectedQty = null;

  // 1. Strip trailing quantity markers like x3, ×2, *4, (x3), 3份
  const qtyTail = working.match(/\s*(?:[（(\[【]?\s*[xX×*]\s*(\d+)\s*[）)\]】]?|(\d+)\s*[份个株颗瓶块枚朵片支])$/);
  if (qtyTail) {
    const num = parseInt(qtyTail[1] || qtyTail[2], 10);
    if (Number.isFinite(num) && num > 0) {
      detectedQty = num;
      working = working.slice(0, qtyTail.index).trim();
    }
  }

  // 2. Extract and strip bracketed annotations: （稀有）, [优良], 【已前道】
  const bracketPattern = /[（(\[【]([^）)\]】]+)[）)\]】]/g;
  working = working.replace(bracketPattern, (full, inner) => {
    const trimmedInner = String(inner || '').trim();
    for (let i = 0; i < QUALITY_NAMES_LIST.length; i++) {
      if (trimmedInner.indexOf(QUALITY_NAMES_LIST[i]) >= 0 && !detectedQuality) {
        detectedQuality = QUALITY_NAMES_LIST[i];
      }
    }
    const innerQty = trimmedInner.match(/^[xX×*]?\s*(\d+)\s*份?$/);
    if (innerQty && !detectedQty) {
      detectedQty = parseInt(innerQty[1], 10);
    }
    return '';
  }).trim();

  // 3. Leading quality prefix: "稀有·熔岩火岩" or "优良 迷迭香" or "史诗秘银"
  for (let i = 0; i < QUALITY_NAMES_LIST.length; i++) {
    const q = QUALITY_NAMES_LIST[i];
    if (working.startsWith(q) && working.length > q.length + 1) {
      const rest = working.slice(q.length).replace(/^[\s·・•:\-—_的]+/, '');
      if (rest.length >= 2) {
        if (!detectedQuality) detectedQuality = q;
        working = rest;
        break;
      }
    }
  }

  return {
    rawName: original,
    baseName: working.trim(),
    detectedQuality,
    detectedQty
  };
}

function isDisqualifiedByType(typeText) {
  if (!typeText) return false;
  const text = String(typeText);
  // Explicit material/plant/alchemy tags override generic disqualifiers
  if (/材料|素材|植物|草药|矿石|矿物|魔晶|原材|半成品|药材|食材|皮革|毛绒|纤维|香脂|矿盐|元素/.test(text)) {
    return false;
  }
  for (let i = 0; i < DISQUALIFIED_TYPE_KEYWORDS.length; i++) {
    if (text.indexOf(DISQUALIFIED_TYPE_KEYWORDS[i]) >= 0) {
      return true;
    }
  }
  return false;
}

function isBlueprintRawItem(rawItem, cleanedBaseName) {
  if (!rawItem) return false;
  const tags = Array.isArray(rawItem.tags) ? rawItem.tags : [];
  for (let i = 0; i < tags.length; i++) {
    if (BLUEPRINT_TAG_RE.test(String(tags[i] || ''))) {
      return true;
    }
  }
  const typeText = String(rawItem.type || rawItem.category || '').trim();
  if (typeText && BLUEPRINT_TAG_RE.test(typeText)) {
    return true;
  }
  const base = cleanedBaseName != null ? String(cleanedBaseName).trim() : cleanItemName(rawItem.rawName || '').baseName;
  if (base && BLUEPRINT_NAME_SUFFIX_RE.test(base)) {
    return true;
  }
  return false;
}

function isDisqualifiedByTags(tags) {
  if (!Array.isArray(tags) || tags.length === 0) return false;
  for (let i = 0; i < tags.length; i++) {
    const t = String(tags[i] || '').trim();
    if (!t) continue;
    if (BLUEPRINT_TAG_RE.test(t) || DISQUALIFIED_TAG_RE.test(t)) {
      return true;
    }
  }
  return false;
}

function isDisqualifiedByName(baseName) {
  if (!baseName) return true;
  if (DISQUALIFIED_NAME_PREFIXES_RE.test(baseName)) return true;
  for (let i = 0; i < DISQUALIFIED_NAME_SUFFIXES.length; i++) {
    if (baseName.endsWith(DISQUALIFIED_NAME_SUFFIXES[i])) {
      return true;
    }
  }
  return false;
}

function isPlainCraftableMaterial(baseName, rawItem) {
  if (!baseName) return false;
  const typeText = String((rawItem && (rawItem.type || rawItem.category)) || '').trim();
  if (typeText) {
    if (isDisqualifiedByType(typeText)) return false;
    return PLAIN_TYPE_POSITIVE_RE.test(typeText);
  }
  if (isDisqualifiedByName(baseName)) return false;
  return PLAIN_NAME_POSITIVE_RE.test(baseName);
}

function buildPlainMaterialProfile(baseName, rawItem, qualityText) {
  const quality = qualityText || '普通';
  const cat = String((rawItem && (rawItem.category || rawItem.type)) || '常规制作原料').trim();
  return {
    id: 'plain:' + baseName,
    domain: 'plain',
    name: baseName,
    aliases: [],
    category: cat,
    requiresPreprocess: /原矿|矿石|原木|生皮|兽皮|草|花|麦|谷/.test(baseName + cat),
    preprocessForm: '精制' + baseName,
    gradeText: quality,
    gradeTiers: [quality],
    occultRaw: '素朴 · 凡尘常规胚料（未具星曜定性，供基础加工与常规配伍）',
    essenceHead: '凡尘',
    aspectKeywords: ['素朴成器'],
    stars: [],
    imageUrl: null,
    // Mathematical guardrail: strictly zero TriPrima so pure plain crafting never fakes occult harmony
    triPrima: { sulfur: 0, mercury: 0, salt: 0 },
    field: { temp: 0, flux: 0 },
    polarity: { heat: 0, order: 0 }
  };
}

function buildMatcherIndex(catalog) {
  const list = Array.isArray(catalog) && catalog.length > 0 ? catalog : BUILTIN_OCCULT_CATALOG;
  const exactMap = new Map();
  for (let i = 0; i < list.length; i++) {
    const profile = list[i];
    if (!profile || !profile.name) continue;
    const key = normalizeMatchKey(profile.name);
    if (key && !exactMap.has(key)) {
      exactMap.set(key, { profile, matchKind: 'exact' });
    }
    const aliases = Array.isArray(profile.aliases) ? profile.aliases : [];
    for (let j = 0; j < aliases.length; j++) {
      const aKey = normalizeMatchKey(aliases[j]);
      if (aKey && !exactMap.has(aKey)) {
        exactMap.set(aKey, { profile, matchKind: 'alias' });
      }
    }
  }
  return {
    catalog: list,
    exactMap
  };
}

function lookupCatalogByName(baseName, index) {
  if (!baseName || !index || !index.exactMap) return null;
  const key = normalizeMatchKey(baseName);
  if (index.exactMap.has(key)) {
    return index.exactMap.get(key);
  }

  // Try stripping preprocess suffixes (e.g. "迷迭香药粉" -> "迷迭香")
  for (let i = 0; i < PREPROCESS_SUFFIXES.length; i++) {
    const suf = PREPROCESS_SUFFIXES[i];
    if (baseName.endsWith(suf) && baseName.length > suf.length + 1) {
      const stem = baseName.slice(0, baseName.length - suf.length);
      const stemKey = normalizeMatchKey(stem);
      if (index.exactMap.has(stemKey)) {
        const hit = index.exactMap.get(stemKey);
        return {
          profile: hit.profile,
          matchKind: 'derived-form',
          derivedSuffix: suf
        };
      }
    }
  }

  // Try stripping common leading modifiers like "新鲜的" / "干燥" / "研碎的" / "精制"
  const strippedPrefix = baseName.replace(/^(?:新鲜的?|干燥的?|研碎的?|精制的?|净制的?|粗制的?|浓缩的?|纯净的?|半成品)/, '');
  if (strippedPrefix && strippedPrefix !== baseName) {
    const pKey = normalizeMatchKey(strippedPrefix);
    if (index.exactMap.has(pKey)) {
      const hit = index.exactMap.get(pKey);
      return { profile: hit.profile, matchKind: 'derived-form' };
    }
  }

  return null;
}

const OCCULT_LABEL_RE = /(?:性质与神秘学定性|神秘学定性|定性)[：:]\s*([^\r\n]+)/;
const BLUE_LAMP_DOT_PAREN_RE = /([\u4e00-\u9fa5]{1,8}\s*[·・•]\s*[^\r\n。；;]*[（(][^）)]*(?:对应|曜|星|月|太阳|星环)[^）)]*[）)])/;
const BLUE_LAMP_DOT_LINE_RE = /([\u4e00-\u9fa5]{1,8}\s*[·・•]\s*[^\r\n。；;]+)/;
const GENERAL_RULE_PREFIX_RE = /^(?:总则|规则|注意|提示|说明|注)[：:]/;

function splitCandidateLines(text) {
  return String(text || '')
    .split(/\r?\n+/)
    .map((line) => line.trim())
    .filter((line) => {
      if (!line) return false;
      if (GENERAL_RULE_PREFIX_RE.test(line) && !OCCULT_LABEL_RE.test(line)) {
        return false;
      }
      return true;
    });
}

function extractPreferredOccultClause(text, options) {
  const lines = splitCandidateLines(text);
  if (lines.length === 0) return null;
  const requireExplicitClause = Boolean(options && options.requireExplicitClause);

  // Priority 1: Explicit labeled occult clause on a single line (cut at semicolon to avoid trailing narrative effects)
  for (let i = 0; i < lines.length; i++) {
    const labeled = lines[i].match(OCCULT_LABEL_RE);
    if (labeled) {
      const candidate = labeled[1].split(/[；;]/)[0].trim();
      if (candidate && extractStarsFromText(candidate).length > 0) {
        return candidate;
      }
    }
  }

  // Priority 2: Standard blue-lamp "主词 · 权能（对应...）" clause on a single line
  for (let i = 0; i < lines.length; i++) {
    const dotParen = lines[i].match(BLUE_LAMP_DOT_PAREN_RE);
    if (dotParen) {
      const candidate = dotParen[1].trim();
      if (extractStarsFromText(candidate).length > 0) {
        return candidate;
      }
    }
  }

  // Priority 3: Standard blue-lamp "主词 · ..." clause containing stars
  for (let i = 0; i < lines.length; i++) {
    const dotLine = lines[i].match(BLUE_LAMP_DOT_LINE_RE);
    if (dotLine) {
      const candidate = dotLine[1].trim();
      if (extractStarsFromText(candidate).length > 0) {
        return candidate;
      }
    }
  }

  if (requireExplicitClause) {
    return null;
  }

  // Priority 4: Per-line / per-clause isolated star scan (never concatenates multiple lines or semicolon clauses)
  for (let i = 0; i < lines.length; i++) {
    const clauses = lines[i].split(/[；;]+/).map((s) => s.trim()).filter(Boolean);
    for (let j = 0; j < clauses.length; j++) {
      if (extractStarsFromText(clauses[j]).length > 0) {
        return clauses[j];
      }
    }
  }

  return null;
}

function parseWildBlueLampProfile(baseName, descriptionText, categoryText, qualityText, options) {
  const desc = String(descriptionText || '').trim();
  if (!desc) return null;

  const clauseText = extractPreferredOccultClause(desc, options);
  if (!clauseText) {
    return null;
  }

  const parsed = parseOccultClause(clauseText);
  const finalStars = parsed.stars;
  if (!finalStars || finalStars.length === 0) {
    return null;
  }

  const cat = String(categoryText || '野生神秘学素材').trim();
  const prep = inferPreprocessMeta('wild', baseName, cat);

  return {
    id: 'wild:' + baseName,
    domain: 'wild',
    name: baseName,
    aliases: [],
    category: cat,
    requiresPreprocess: /植物|草|花|根|叶|原矿|矿石/.test(cat + baseName),
    preprocessForm: prep.preprocessForm,
    gradeText: qualityText || null,
    gradeTiers: qualityText ? [qualityText] : ['优良'],
    occultRaw: clauseText,
    essenceHead: parsed.essenceHead || (finalStars[0] ? LUMINARIES[finalStars[0].luminary].name : '秘性'),
    aspectKeywords: parsed.aspectKeywords.length > 0
      ? parsed.aspectKeywords
      : [LUMINARIES[finalStars[0].luminary].name + '之气'],
    stars: finalStars,
    imageUrl: null,
    triPrima: parsed.triPrima,
    field: parsed.field,
    polarity: parsed.polarity
  };
}

function applyExplicitOccultOverride(catalogProfile, explicitOccultText) {
  const rawText = String(explicitOccultText || '').trim();
  if (!rawText) return { profile: catalogProfile, overridden: false };

  const clauseText = extractPreferredOccultClause(rawText, { requireExplicitClause: false });
  if (!clauseText) return { profile: catalogProfile, overridden: false };

  const parsed = parseOccultClause(clauseText);
  if (!parsed.stars || parsed.stars.length === 0) {
    return { profile: catalogProfile, overridden: false };
  }

  const sameClause = normalizeMatchKey(clauseText) === normalizeMatchKey(catalogProfile.occultRaw || '');
  if (sameClause) {
    return { profile: catalogProfile, overridden: false };
  }

  return {
    profile: {
      ...catalogProfile,
      occultRaw: clauseText,
      essenceHead: parsed.essenceHead || catalogProfile.essenceHead,
      aspectKeywords: parsed.aspectKeywords.length > 0 ? parsed.aspectKeywords : catalogProfile.aspectKeywords,
      stars: parsed.stars,
      triPrima: parsed.triPrima,
      field: parsed.field,
      polarity: parsed.polarity
    },
    overridden: true
  };
}

function matchInventoryItem(rawItem, matcherIndex, options) {
  if (!rawItem || !rawItem.rawName) return null;
  const cleaned = cleanItemName(rawItem.rawName);
  if (!cleaned.baseName) return null;

  // Hard filter blueprints & explicitly disqualified tags/types before any catalog/wild parsing
  if (isBlueprintRawItem(rawItem, cleaned.baseName) || isDisqualifiedByTags(rawItem.tags)) {
    return null;
  }
  if (isDisqualifiedByType(rawItem.type || rawItem.category)) {
    return null;
  }

  const index = matcherIndex || buildMatcherIndex(BUILTIN_OCCULT_CATALOG);
  const catalogHit = lookupCatalogByName(cleaned.baseName, index);

  if (catalogHit) {
    const { profile, overridden } = applyExplicitOccultOverride(catalogHit.profile, rawItem.occult);
    const quality = rawItem.quality || cleaned.detectedQuality || (profile.gradeTiers && profile.gradeTiers[0]) || '普通';
    return {
      profile,
      matchSource: 'catalog',
      matchKind: catalogHit.matchKind,
      occultOverridden: overridden,
      baseName: cleaned.baseName,
      quality,
      alreadyPreprocessed: catalogHit.matchKind === 'derived-form'
    };
  }

  // Filter non-material gear/currency/rotten names before wild or plain parsing
  const explicitMaterialType = /材料|素材|原料|原材|半成品|植物|草药|矿石|矿物|魔晶|食材/.test(String(rawItem.type || rawItem.category || ''));
  if (!explicitMaterialType && isDisqualifiedByName(cleaned.baseName)) {
    return null;
  }

  const categoryText = rawItem.category || rawItem.type;
  const qualityText = rawItem.quality || cleaned.detectedQuality;

  // Track 2a (Highest Priority): Parse explicit rawItem.occult strictly in isolation
  // so rhetorical words ("太阳", "月光", etc.) inside description/other effect keys can NEVER pollute stars
  let wildProfile = null;
  if (rawItem.occult) {
    wildProfile = parseWildBlueLampProfile(
      cleaned.baseName,
      rawItem.occult,
      categoryText,
      qualityText,
      { requireExplicitClause: false }
    );
  }

  // Track 2b: Scan narrative fields one by one (explicit occult clauses first, then isolated single-line fallback)
  if (!wildProfile) {
    const secondaryFields = [rawItem.effect, rawItem.description, rawItem.note].filter(Boolean);
    for (let i = 0; i < secondaryFields.length && !wildProfile; i++) {
      wildProfile = parseWildBlueLampProfile(
        cleaned.baseName,
        secondaryFields[i],
        categoryText,
        qualityText,
        { requireExplicitClause: true }
      );
    }
    for (let i = 0; i < secondaryFields.length && !wildProfile; i++) {
      wildProfile = parseWildBlueLampProfile(
        cleaned.baseName,
        secondaryFields[i],
        categoryText,
        qualityText,
        { requireExplicitClause: false }
      );
    }
  }

  if (wildProfile) {
    const quality = qualityText || '优良';
    return {
      profile: wildProfile,
      matchSource: 'blue-lamp',
      matchKind: 'description-parsed',
      baseName: cleaned.baseName,
      quality,
      alreadyPreprocessed: false
    };
  }

  // Track 3: Plain craftable materials (opt-in via options.includePlainMaterials === true)
  if (options && options.includePlainMaterials === true && isPlainCraftableMaterial(cleaned.baseName, rawItem)) {
    const quality = qualityText || '普通';
    return {
      profile: buildPlainMaterialProfile(cleaned.baseName, rawItem, quality),
      matchSource: 'plain-material',
      matchKind: 'plain-craftable',
      baseName: cleaned.baseName,
      quality,
      alreadyPreprocessed: false
    };
  }

  return null;
}

// ---- src/core/preprocessEngine.js ----
const PREPROCESS_METHODS = aocDeepFreeze({
  alchemy: [
    {
      id: 'grind',
      label: '研磨成粉',
      verb: '研磨提纯为药粉',
      suffix: '药粉',
      triDelta: { sulfur: 0.0, mercury: 0.15, salt: 0.05 },
      heatSoften: 0.25,
      orderDelta: 0.2,
      dryReduction: 0.15
    },
    {
      id: 'distill',
      label: '冷浸提露',
      verb: '冷浸提露萃取',
      suffix: '提露',
      triDelta: { sulfur: -0.05, mercury: 0.25, salt: 0.0 },
      heatSoften: 0.35,
      orderDelta: 0.25,
      dryReduction: 0.2
    },
    {
      id: 'calcine',
      label: '煅烧取灰',
      verb: '文火煅烧取灰',
      suffix: '精灰',
      triDelta: { sulfur: 0.12, mercury: 0.0, salt: 0.18 },
      heatSoften: 0.1,
      orderDelta: 0.35,
      dryReduction: 0.05
    }
  ],
  forging: [
    {
      id: 'smelt',
      label: '熔炼粗锭',
      verb: '熔炼除杂为粗锭',
      suffix: '粗锭',
      triDelta: { sulfur: 0.12, mercury: 0.08, salt: 0.12 },
      heatSoften: 0.2,
      orderDelta: 0.3,
      dryReduction: 0.12
    },
    {
      id: 'crush',
      label: '粉碎矿砂',
      verb: '锤击粉碎为矿砂',
      suffix: '碎砂',
      triDelta: { sulfur: 0.05, mercury: 0.15, salt: 0.08 },
      heatSoften: 0.25,
      orderDelta: 0.2,
      dryReduction: 0.15
    }
  ],
  cooking: [
    {
      id: 'extract',
      label: '切配出汁',
      verb: '精细切配出汁',
      suffix: '鲜汁',
      triDelta: { sulfur: 0.0, mercury: 0.2, salt: 0.05 },
      heatSoften: 0.3,
      orderDelta: 0.2,
      dryReduction: 0.18
    },
    {
      id: 'simmer',
      label: '慢熬高汤',
      verb: '文火慢熬成底汤',
      suffix: '底汤',
      triDelta: { sulfur: 0.05, mercury: 0.22, salt: 0.1 },
      heatSoften: 0.35,
      orderDelta: 0.3,
      dryReduction: 0.2
    }
  ],
  tailoring: [
    {
      id: 'tan',
      label: '刮皮熟制',
      verb: '刮脂鞣制为熟料',
      suffix: '熟料',
      triDelta: { sulfur: 0.0, mercury: 0.12, salt: 0.15 },
      heatSoften: 0.25,
      orderDelta: 0.3,
      dryReduction: 0.12
    },
    {
      id: 'spin',
      label: '纺线抽丝',
      verb: '梳洗纺线抽丝',
      suffix: '精纺线',
      triDelta: { sulfur: 0.0, mercury: 0.2, salt: 0.08 },
      heatSoften: 0.3,
      orderDelta: 0.25,
      dryReduction: 0.18
    }
  ]
});

function listPreprocessMethods(disciplineId) {
  return PREPROCESS_METHODS[disciplineId] || PREPROCESS_METHODS.alchemy;
}

function getPreprocessMethod(disciplineId, methodId) {
  const list = listPreprocessMethods(disciplineId);
  if (methodId) {
    const found = list.find((m) => m.id === methodId);
    if (found) return found;
  }
  return list[0];
}

function buildPreprocessedOutputName(baseName, method) {
  const cleanBase = String(baseName || '').trim();
  if (!cleanBase) return '基础加工材料';
  if (cleanBase.endsWith(method.suffix)) return cleanBase;
  return cleanBase + method.suffix;
}

function applyPreprocessTransform(itemEntry, methodId, disciplineId, quantity) {
  if (!itemEntry || !itemEntry.profile) {
    return null;
  }
  const method = getPreprocessMethod(disciplineId || 'alchemy', methodId);
  const qty = Math.max(1, parseInt(quantity || itemEntry.useQty || 1, 10) || 1);
  const origProfile = itemEntry.profile;
  const origName = itemEntry.displayName || origProfile.name;
  const outputName = buildPreprocessedOutputName(origProfile.name, method);

  const isPlain = origProfile.domain === 'plain';
  const origS = origProfile.triPrima ? origProfile.triPrima.sulfur : 0;
  const origM = origProfile.triPrima ? origProfile.triPrima.mercury : 0;
  const origL = origProfile.triPrima ? origProfile.triPrima.salt : 0;

  // Mathematical guardrail: plain craftable materials never acquire occult TriPrima via preprocessing
  const nextS = isPlain ? 0 : aocRound2(Math.max(0, origS + method.triDelta.sulfur));
  const nextM = isPlain ? 0 : aocRound2(Math.max(0, origM + method.triDelta.mercury));
  const nextL = isPlain ? 0 : aocRound2(Math.max(0, origL + method.triDelta.salt));

  // Soften extreme temp & flux toward calmer state
  const origField = origProfile.field || {
    temp: origProfile.polarity ? origProfile.polarity.heat : 0,
    flux: origProfile.polarity ? -origProfile.polarity.order : 0
  };
  let nextTemp = isPlain ? 0 : origField.temp;
  if (!isPlain && Math.abs(origField.temp) > 0.2) {
    const sign = origField.temp > 0 ? 1 : -1;
    nextTemp = sign * Math.max(0, Math.abs(origField.temp) - method.heatSoften);
  }
  const nextFlux = isPlain ? 0 : aocRound2(origField.flux - method.orderDelta);
  const roundedTemp = aocRound2(nextTemp);

  const transformedProfile = {
    ...origProfile,
    triPrima: {
      sulfur: nextS,
      mercury: nextM,
      salt: nextL
    },
    field: {
      temp: roundedTemp || 0,
      flux: nextFlux || 0
    },
    polarity: {
      heat: roundedTemp || 0,
      order: aocRound2(-nextFlux) || 0
    }
  };

  return {
    ...itemEntry,
    displayName: outputName,
    sourceRawName: origName,
    useQty: qty,
    profile: transformedProfile,
    preprocessMeta: {
      applied: true,
      disciplineId: disciplineId || 'alchemy',
      methodId: method.id,
      methodLabel: method.label,
      methodVerb: method.verb,
      originalName: origName,
      outputName,
      quality: itemEntry.quality || '普通',
      quantity: qty,
      dryPenaltyReduction: method.dryReduction,
      summaryText: '先将[' + origName + '×' + qty + ']置于前道位执行基础加工（' + method.label + '，化为' + outputName + '）'
    }
  };
}

// ---- src/core/slotAllocation.js ----
const ALLOCATION_SLOT_KEYS = Object.freeze(['primary', 'secondary', 'medium', 'catalyst']);

const SLOT_KIND_LIMITS = Object.freeze({
  primary: 2,
  secondary: 3,
  medium: 2,
  catalyst: 2
});

const MAX_TOTAL_SLOT_KINDS = 8;

function normalizeSlotItems(rawSlot) {
  if (!rawSlot) return [];
  if (Array.isArray(rawSlot)) {
    return rawSlot.filter((item) => Boolean(item && typeof item === 'object'));
  }
  if (typeof rawSlot === 'object') {
    return [rawSlot];
  }
  return [];
}

function resolveEffectiveBatchQty(state) {
  const craftTier = (state && state.craftTier) || 'final';
  const rawQty = Math.max(1, parseInt((state && state.quantity) || 1, 10) || 1);
  const hasBlueprint = Boolean(state && (state.hasBlueprint || state.hasVerifiedSelfRecipe));
  if (craftTier === 'final' && !hasBlueprint) {
    return 1;
  }
  return rawQty;
}

function resolveItemAllocationKey(item) {
  if (!item) return null;
  if (item.stackId) return String(item.stackId);
  if (item.profile && item.profile.id) {
    return String(item.profile.id) + '::' + String(item.quality || '普通');
  }
  return item.displayName ? String(item.displayName) : null;
}

function resolveItemMergeKey(item) {
  if (!item) return null;
  const allocKey = resolveItemAllocationKey(item);
  const prepId = item.preprocessMeta && item.preprocessMeta.applied
    ? ('::prep:' + String(item.preprocessMeta.methodId || 'yes'))
    : '';
  return allocKey ? (allocKey + prepId) : null;
}

function countTotalSlotKinds(slots) {
  const s = slots || {};
  let total = 0;
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    total += normalizeSlotItems(s[ALLOCATION_SLOT_KEYS[i]]).length;
  }
  return total;
}

function computeSlotAllocations(inventory, workbenchState) {
  const list = Array.isArray(inventory) ? inventory : [];
  const state = workbenchState || {};
  const slots = state.slots || {};
  const batchQty = resolveEffectiveBatchQty(state);

  const byStackId = {};
  for (let i = 0; i < list.length; i++) {
    const it = list[i];
    const key = resolveItemAllocationKey(it);
    if (!key) continue;
    const totalCount = Math.max(0, parseInt(it.quantity, 10) || 0);
    byStackId[key] = {
      stackId: key,
      displayName: it.displayName || (it.profile && it.profile.name) || key,
      totalCount,
      allocatedCount: 0,
      slotAllocatedCount: 0,
      preprocessAllocatedCount: 0,
      remainingCount: totalCount,
      isExhausted: totalCount <= 0,
      isOverAllocated: false,
      shortage: 0,
      occupiedBy: []
    };
  }

  function ensureEntry(key, fallbackItem) {
    if (!byStackId[key]) {
      const totalCount = Math.max(0, parseInt(fallbackItem && fallbackItem.quantity, 10) || 0);
      byStackId[key] = {
        stackId: key,
        displayName: (fallbackItem && (fallbackItem.sourceRawName || fallbackItem.displayName || (fallbackItem.profile && fallbackItem.profile.name))) || key,
        totalCount,
        allocatedCount: 0,
        slotAllocatedCount: 0,
        preprocessAllocatedCount: 0,
        remainingCount: totalCount,
        isExhausted: totalCount <= 0,
        isOverAllocated: false,
        shortage: 0,
        occupiedBy: []
      };
    }
    return byStackId[key];
  }

  // 1. Sum allocations across all items in all 4 reaction slots (supports both legacy single-item and v0.4 arrays)
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    const slotKey = ALLOCATION_SLOT_KEYS[i];
    const items = normalizeSlotItems(slots[slotKey]);
    for (let j = 0; j < items.length; j++) {
      const slotItem = items[j];
      const key = resolveItemAllocationKey(slotItem);
      if (!key) continue;
      const entry = ensureEntry(key, slotItem);
      const perUnit = Math.max(1, parseInt(slotItem.useQty || 1, 10) || 1);
      const used = perUnit * batchQty;
      entry.slotAllocatedCount += used;
      entry.allocatedCount += used;
      if (entry.occupiedBy.indexOf(slotKey) < 0) {
        entry.occupiedBy.push(slotKey);
      }
    }
  }

  // 2. Count active preprocess staging allocation
  if (state.preprocessItem) {
    const prepItem = state.preprocessItem;
    const key = resolveItemAllocationKey(prepItem);
    if (key) {
      const entry = ensureEntry(key, prepItem);
      const prepQty = Math.max(1, parseInt(state.preprocessQty || prepItem.useQty || 1, 10) || 1);
      entry.preprocessAllocatedCount += prepQty;
      entry.allocatedCount += prepQty;
      if (entry.occupiedBy.indexOf('preprocess') < 0) {
        entry.occupiedBy.push('preprocess');
      }
    }
  }

  // 3. Finalize remaining & over-allocation status
  const overAllocatedItems = [];
  const keys = Object.keys(byStackId);
  for (let i = 0; i < keys.length; i++) {
    const entry = byStackId[keys[i]];
    entry.remainingCount = Math.max(0, entry.totalCount - entry.allocatedCount);
    entry.isExhausted = entry.remainingCount <= 0;
    entry.isOverAllocated = entry.allocatedCount > entry.totalCount;
    entry.shortage = entry.isOverAllocated ? entry.allocatedCount - entry.totalCount : 0;
    if (entry.isOverAllocated) {
      overAllocatedItems.push(entry);
    }
  }

  return {
    byStackId,
    overAllocatedItems,
    hasShortage: overAllocatedItems.length > 0,
    effectiveBatchQty: batchQty,
    totalSlotKinds: countTotalSlotKinds(slots)
  };
}

function canAllocateToSlot(inventory, workbenchState, targetSlotKey, candidateItem, options) {
  if (!candidateItem || ALLOCATION_SLOT_KEYS.indexOf(targetSlotKey) < 0) {
    return { ok: false, needed: 0, available: 0, totalCount: 0, reason: '无效槽位或材料。' };
  }
  const key = resolveItemAllocationKey(candidateItem);
  if (!key) {
    return { ok: false, needed: 0, available: 0, totalCount: 0, reason: '无法识别该材料库存标识。' };
  }

  const state = workbenchState || {};
  const opts = options || {};
  const rawSlots = state.slots || {};
  const existingTargetSlot = rawSlots[targetSlotKey];
  const isLegacySingleSlot = Boolean(existingTargetSlot && !Array.isArray(existingTargetSlot));
  const mode = opts.mode || (isLegacySingleSlot ? 'replace' : 'add');

  const currentItems = normalizeSlotItems(existingTargetSlot);
  const candidateMergeKey = resolveItemMergeKey(candidateItem);
  const existingMergeIdx = currentItems.findIndex((it) => resolveItemMergeKey(it) === candidateMergeKey);

  // Enforce per-slot & global kind limits when adding a brand new entry in array mode
  if (mode === 'add' && existingMergeIdx < 0) {
    const slotLimit = SLOT_KIND_LIMITS[targetSlotKey] || 2;
    if (currentItems.length >= slotLimit) {
      return {
        ok: false,
        needed: 0,
        available: 0,
        totalCount: 0,
        reason: '本槽位已达最大种类上限（' + slotLimit + ' 种），请先移出或调减现有条目。'
      };
    }
    const totalKinds = countTotalSlotKinds(rawSlots);
    if (totalKinds >= MAX_TOTAL_SLOT_KINDS) {
      return {
        ok: false,
        needed: 0,
        available: 0,
        totalCount: 0,
        reason: '当前配方投入物已达最大种类上限（' + MAX_TOTAL_SLOT_KINDS + ' 种），避免气机驳杂相冲。'
      };
    }
  }

  const batchQty = resolveEffectiveBatchQty(state);
  const perUnit = Math.max(1, parseInt(opts.neededPerUnit || candidateItem.useQty || 1, 10) || 1);
  const needed = opts.neededQty != null ? Math.max(1, parseInt(opts.neededQty, 10) || 1) : perUnit * batchQty;

  const simulatedSlots = { ...rawSlots };
  if (mode === 'replace') {
    simulatedSlots[targetSlotKey] = [];
  }
  const simulatedState = {
    ...state,
    slots: simulatedSlots,
    preprocessItem: opts.releasePreprocess ? null : state.preprocessItem
  };

  const alloc = computeSlotAllocations(inventory, simulatedState);
  const entry = alloc.byStackId[key];
  const totalCount = entry ? entry.totalCount : Math.max(0, parseInt(candidateItem.quantity, 10) || 0);
  const available = entry ? entry.remainingCount : totalCount;

  if (available < needed) {
    const label = candidateItem.sourceRawName || candidateItem.displayName || (candidateItem.profile && candidateItem.profile.name) || '该材料';
    return {
      ok: false,
      needed,
      available,
      totalCount,
      reason: '「' + label + '」可用余量不足（剩余 ' + available + '/' + totalCount + '，本次需 ' + needed + ' 份），已被其他槽位占用。'
    };
  }

  return {
    ok: true,
    needed,
    available,
    totalCount,
    willMerge: mode === 'add' && existingMergeIdx >= 0,
    mergeIndex: existingMergeIdx,
    reason: null
  };
}

function canAllocateToPreprocess(inventory, workbenchState, candidateItem, neededQty) {
  if (!candidateItem) {
    return { ok: false, needed: 0, available: 0, totalCount: 0, reason: '无效材料。' };
  }
  const key = resolveItemAllocationKey(candidateItem);
  if (!key) {
    return { ok: false, needed: 0, available: 0, totalCount: 0, reason: '无法识别该材料库存标识。' };
  }
  const state = workbenchState || {};
  const needed = Math.max(1, parseInt(neededQty || 1, 10) || 1);

  const simulatedState = {
    ...state,
    preprocessItem: null
  };
  const alloc = computeSlotAllocations(inventory, simulatedState);
  const entry = alloc.byStackId[key];
  const totalCount = entry ? entry.totalCount : Math.max(0, parseInt(candidateItem.quantity, 10) || 0);
  const available = entry ? entry.remainingCount : totalCount;

  if (available < needed) {
    const label = candidateItem.displayName || (candidateItem.profile && candidateItem.profile.name) || '该材料';
    return {
      ok: false,
      needed,
      available,
      totalCount,
      reason: '「' + label + '」可用余量不足（剩余 ' + available + '/' + totalCount + '），已被反应槽占用，无法重复送入前道加工。'
    };
  }
  return {
    ok: true,
    needed,
    available,
    totalCount,
    reason: null
  };
}

const MAX_ITEMS_PER_SLOT = 3;

// ---- src/core/grimoireEngine.js ----
const ACTIVE_RECIPE_SLOTS_BY_TIER = aocDeepFreeze({
  0: 0,
  1: 1,
  2: 2,
  3: 4,
  4: 6,
  5: 9,
  6: 12
});

const PROFICIENCY_LEVELS = aocDeepFreeze([
  { level: 0, id: 'novice', label: '生疏', lossReduction: 0, minCount: 0 },
  { level: 1, id: 'familiar', label: '熟稔', lossReduction: 12, minCount: 3 },
  { level: 2, id: 'mastered', label: '通晓', lossReduction: 22, minCount: 8 }
]);

function normalizeActorKey(actorName) {
  const cleaned = String(actorName || '').trim().toLowerCase().replace(/\s+/g, '');
  return cleaned || 'anon';
}

function createEmptyActorGrimoire(actorKey) {
  return {
    actorKey: normalizeActorKey(actorKey),
    materialCounts: {},
    recipes: [],
    updatedAt: 0
  };
}

function getMaxActiveRecipesForTier(craftTier) {
  const t = Math.max(0, Math.min(6, Math.floor(Number(craftTier) || 0)));
  return ACTIVE_RECIPE_SLOTS_BY_TIER[t] || 0;
}

function resolveBaseProfileId(item) {
  if (!item) return '';
  if (item.baseProfileId) return String(item.baseProfileId);
  if (item.profile && item.profile.id) return String(item.profile.id);
  if (item.profile && item.profile.name) return String(item.profile.domain || 'material') + ':' + String(item.profile.name);
  return String(item.displayName || '');
}

function computeMaterialProficiency(itemOrBaseId, qualityName, actorGrimoire, effectiveCraftTier) {
  const baseId = typeof itemOrBaseId === 'string' ? itemOrBaseId : resolveBaseProfileId(itemOrBaseId);
  const qName = qualityName || (itemOrBaseId && itemOrBaseId.quality) || '普通';
  const matTier = getQualityInfo(qName).tier;
  const craftTier = Math.max(0, Math.min(6, Math.floor(Number(effectiveCraftTier) || 0)));
  const counts = (actorGrimoire && actorGrimoire.materialCounts) || {};
  const count = Math.max(0, parseInt(counts[baseId], 10) || 0);

  let level = 0;
  if (count >= 8) level = 2;
  else if (count >= 3) level = 1;

  // Innate artisan baseline: when artisan tier exceeds material tier by >= 2, start at Lv.1 (熟稔)
  const innateApplied = craftTier - matTier >= 2 && level < 1;
  if (innateApplied) level = 1;

  const meta = PROFICIENCY_LEVELS[level] || PROFICIENCY_LEVELS[0];
  return {
    baseId,
    count,
    level: meta.level,
    id: meta.id,
    label: meta.label,
    lossReduction: meta.lossReduction,
    innateApplied
  };
}

function buildCraftSignature(disciplineId, slots) {
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  const segs = [];
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots && slots[keys[i]]);
    if (items.length === 0) continue;
    const ids = items.map((it) => resolveBaseProfileId(it) + '@' + (it.quality || '普通')).sort();
    segs.push(keys[i] + ':' + ids.join(','));
  }
  return String(disciplineId || 'alchemy') + '|' + segs.join('|');
}

function resolveSelfRecipeMaxQuality(slots, requestedQuality) {
  const primaryItems = normalizeSlotItems(slots && slots.primary);
  const secondaryItems = normalizeSlotItems(slots && slots.secondary);
  const mediumItems = normalizeSlotItems(slots && slots.medium);
  if (primaryItems.length === 0) return '普通';

  const corePrimaryQuality = primaryItems[0].quality || '普通';
  const corePrimaryTier = getQualityInfo(corePrimaryQuality).tier;

  // Determine highest quality tier satisfied by at least 2 distinct materials across A/B/C
  const pool = [...primaryItems, ...secondaryItems, ...mediumItems];
  const order = ['普通', '优良', '稀有', '史诗', '传说', '神话'];
  let bestDualTier = 1;
  for (let t = corePrimaryTier; t >= 1; t--) {
    const distinctIds = new Set();
    for (let i = 0; i < pool.length; i++) {
      if (getQualityInfo(pool[i].quality || '普通').tier >= t) {
        distinctIds.add(resolveBaseProfileId(pool[i]));
      }
    }
    if (distinctIds.size >= 2) {
      bestDualTier = t;
      break;
    }
  }

  const reqTier = getQualityInfo(requestedQuality || corePrimaryQuality).tier;
  const finalTier = Math.max(1, Math.min(corePrimaryTier, bestDualTier, reqTier));
  return order[finalTier - 1] || '普通';
}

function serializeSlotSnapshot(slots) {
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots && slots[keys[i]]);
    out[keys[i]] = items.map((it) => ({
      baseProfileId: resolveBaseProfileId(it),
      name: (it.profile && it.profile.name) || it.displayName || '',
      displayName: it.displayName || (it.profile && it.profile.name) || '',
      quality: it.quality || '普通',
      useQty: Math.max(1, parseInt(it.useQty || 1, 10) || 1)
    }));
  }
  return out;
}

function countActiveRecipes(actorGrimoire, disciplineId) {
  const list = (actorGrimoire && Array.isArray(actorGrimoire.recipes)) ? actorGrimoire.recipes : [];
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.discipline === disciplineId && !r.archived && r.status === 'verified') {
      n++;
    }
  }
  return n;
}

function recordCraftAttempt(actorGrimoire, payload) {
  const base = actorGrimoire && typeof actorGrimoire === 'object'
    ? {
        actorKey: normalizeActorKey(actorGrimoire.actorKey),
        materialCounts: { ...(actorGrimoire.materialCounts || {}) },
        recipes: Array.isArray(actorGrimoire.recipes) ? actorGrimoire.recipes.map((r) => ({ ...r })) : [],
        updatedAt: Date.now()
      }
    : createEmptyActorGrimoire(payload && payload.actorKey);

  const disciplineId = (payload && payload.discipline) || 'alchemy';
  const slots = (payload && payload.slots) || {};
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];

  // 1. Increment material proficiency count once per distinct baseProfileId used in this production
  const touchedIds = new Set();
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots[keys[i]]);
    for (let j = 0; j < items.length; j++) {
      const id = resolveBaseProfileId(items[j]);
      if (id && !touchedIds.has(id)) {
        touchedIds.add(id);
        base.materialCounts[id] = (parseInt(base.materialCounts[id], 10) || 0) + 1;
      }
    }
  }

  // 2. Archive/update self-researched recipe when user did not rely on a purchased blueprint and gave an explicit name
  const autoTargetName = Boolean(payload && payload.autoTargetName);
  const targetName = String((payload && payload.targetName) || '').trim();
  const isAutoNameToken = autoTargetName || targetName === '{请按照所投材料自拟名字}';
  const usedPurchasedBlueprint = Boolean(payload && payload.usedPurchasedBlueprint);
  const craftTier = (payload && payload.craftTier) || 'final';
  const artisanTier = Math.max(0, Math.min(6, Math.floor(Number(payload && payload.artisanTier) || 0)));

  if (!usedPurchasedBlueprint && !isAutoNameToken && craftTier === 'final' && targetName && normalizeSlotItems(slots.primary).length > 0) {
    const lockedQuality = resolveSelfRecipeMaxQuality(slots, payload && payload.targetQuality);
    const sig = buildCraftSignature(disciplineId, slots);
    const existingIdx = base.recipes.findIndex((r) =>
      r.discipline === disciplineId && (r.targetName === targetName || r.signature === sig)
    );
    const maxSlots = getMaxActiveRecipesForTier(artisanTier);

    if (existingIdx >= 0) {
      const rec = { ...base.recipes[existingIdx] };
      rec.attempts = (parseInt(rec.attempts, 10) || 0) + 1;
      rec.targetName = targetName;
      rec.quality = lockedQuality;
      rec.slotsSnapshot = serializeSlotSnapshot(slots);
      rec.signature = sig;
      rec.craftTechnique = (payload && payload.craftTechnique) || (disciplineId === 'alchemy' ? (payload.alchemySolvent || 'water') : null);
      rec.alchemySolvent = disciplineId === 'alchemy' ? (rec.craftTechnique || payload.alchemySolvent || 'water') : null;
      rec.updatedAt = Date.now();
      // Promote to verified after 2 successful/repeated attempts if artisan tier has active slot headroom
      if (rec.status !== 'verified' && rec.attempts >= 2) {
        rec.status = 'verified';
        rec.verifiedBy = rec.verifiedBy || 'repeat-trial';
        if (maxSlots <= 0 || countActiveRecipes(base, disciplineId) >= maxSlots) {
          rec.archived = true;
        }
      }
      base.recipes[existingIdx] = rec;
    } else {
      base.recipes.push({
        id: 'self:' + disciplineId + ':' + Date.now() + ':' + base.recipes.length,
        source: 'self',
        discipline: disciplineId,
        targetName,
        quality: lockedQuality,
        status: 'draft',
        archived: false,
        attempts: 1,
        verifiedBy: null,
        signature: sig,
        craftTechnique: (payload && payload.craftTechnique) || (disciplineId === 'alchemy' ? (payload.alchemySolvent || 'water') : null),
        alchemySolvent: disciplineId === 'alchemy' ? ((payload && payload.craftTechnique) || payload.alchemySolvent || 'water') : null,
        slotsSnapshot: serializeSlotSnapshot(slots),
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    }
  }

  return base;
}

function reconcileVerifiedRecipes(actorGrimoire, rawInventoryItems, artisanTierByDiscipline) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes) || actorGrimoire.recipes.length === 0) {
    return { grimoire: actorGrimoire, newlyVerified: [] };
  }
  const rawNames = new Set();
  if (Array.isArray(rawInventoryItems)) {
    for (let i = 0; i < rawInventoryItems.length; i++) {
      const r = rawInventoryItems[i];
      const n = String((r && (r.rawName || r.name || r.displayName)) || '').trim();
      if (n) {
        rawNames.add(n);
        // Also strip leading quality prefix like "【凝萃·】" or "凝萃·"
        const stripped = n
          .replace(/^【[^】]+】/, '')
          .replace(/^(?:凝萃|澄净|粗砺|残响|满刃|精锻|涩锋|裂纹|绝味|醇厚|焦边|走味|无瑕|密实|毛边|绽线)[·・]/, '')
          .trim();
        if (stripped) rawNames.add(stripped);
      }
    }
  }

  const next = {
    ...actorGrimoire,
    materialCounts: { ...(actorGrimoire.materialCounts || {}) },
    recipes: actorGrimoire.recipes.map((r) => ({ ...r }))
  };
  const newlyVerified = [];

  for (let i = 0; i < next.recipes.length; i++) {
    const rec = next.recipes[i];
    if (rec.status === 'verified') continue;
    const matched = rawNames.has(rec.targetName) || Array.from(rawNames).some((n) => n.indexOf(rec.targetName) >= 0);
    if (matched) {
      const tierMap = artisanTierByDiscipline || {};
      const artisanTier = tierMap[rec.discipline] != null ? tierMap[rec.discipline] : 1;
      const maxSlots = getMaxActiveRecipesForTier(artisanTier);
      const activeCount = countActiveRecipes(next, rec.discipline);
      rec.status = 'verified';
      rec.verifiedBy = 'inventory-scan';
      rec.archived = maxSlots <= 0 || activeCount >= maxSlots;
      rec.updatedAt = Date.now();
      newlyVerified.push(rec.targetName);
    }
  }

  return { grimoire: next, newlyVerified };
}

function toggleRecipeArchive(actorGrimoire, recipeId, artisanTier) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) {
    return { ok: false, grimoire: actorGrimoire, reason: '手札为空。' };
  }
  const next = {
    ...actorGrimoire,
    materialCounts: { ...(actorGrimoire.materialCounts || {}) },
    recipes: actorGrimoire.recipes.map((r) => ({ ...r }))
  };
  const target = next.recipes.find((r) => r.id === recipeId);
  if (!target) {
    return { ok: false, grimoire: actorGrimoire, reason: '未找到指定秘方。' };
  }
  if (!target.archived) {
    target.archived = true;
    return { ok: true, grimoire: next, reason: null };
  }
  const maxSlots = getMaxActiveRecipesForTier(artisanTier);
  const activeCount = countActiveRecipes(next, target.discipline);
  if (target.status === 'verified' && activeCount >= maxSlots) {
    return {
      ok: false,
      grimoire: actorGrimoire,
      reason: '当前生产阶位活跃自研名额已满（' + activeCount + '/' + maxSlots + ' 席），请先封存一条旧方。'
    };
  }
  target.archived = false;
  return { ok: true, grimoire: next, reason: null };
}

function computeRecipeSortKey(entry, context) {
  const ctx = context || {};
  const isSelfVerified = entry.source === 'self' && entry.status === 'verified' && !entry.archived;
  const isSelfDraft = entry.source === 'self' && (entry.status !== 'verified' || entry.archived);

  // Average slot proficiency (0..2)
  let avgProf = 0;
  const matIds = Array.isArray(entry.materialBaseIds) ? entry.materialBaseIds : [];
  if (matIds.length > 0 && ctx.actorGrimoire) {
    let sum = 0;
    for (let i = 0; i < matIds.length; i++) {
      sum += computeMaterialProficiency(matIds[i], entry.quality, ctx.actorGrimoire, ctx.artisanTier).level;
    }
    avgProf = sum / matIds.length;
  }

  // Stock availability check
  let stockReady = false;
  const availNames = ctx.availableMaterialNames || new Set();
  const availBaseIds = ctx.availableBaseIds || new Set();
  if (matIds.length > 0) {
    stockReady = matIds.every((id) => availBaseIds.has(id));
  } else if (Array.isArray(entry.mentionedMaterials) && entry.mentionedMaterials.length > 0) {
    stockReady = entry.mentionedMaterials.every((name) => availNames.has(name));
  }

  const qTier = getQualityInfo(entry.quality || '普通').tier;
  const score =
    (isSelfVerified ? 10000 : 0) +
    (isSelfDraft ? 5000 : 0) +
    Math.round(500 * avgProf) +
    (stockReady ? 50 : 0) +
    qTier;

  return {
    score,
    stockReady,
    avgProf
  };
}

function buildUnifiedGrimoireList(params) {
  const disciplineId = (params && params.discipline) || 'alchemy';
  const actorGrimoire = (params && params.actorGrimoire) || null;
  const blueprints = Array.isArray(params && params.blueprints) ? params.blueprints : [];
  const inventory = Array.isArray(params && params.inventory) ? params.inventory : [];
  const artisanTier = Number(params && params.artisanTier) || 0;

  const availableMaterialNames = new Set();
  const availableBaseIds = new Set();
  for (let i = 0; i < inventory.length; i++) {
    const it = inventory[i];
    if (!it || (parseInt(it.quantity, 10) || 0) <= 0) continue;
    if (it.profile && it.profile.name) availableMaterialNames.add(it.profile.name);
    if (it.displayName) availableMaterialNames.add(it.displayName);
    const bid = resolveBaseProfileId(it);
    if (bid) availableBaseIds.add(bid);
  }

  const unified = [];
  const selfRecipes = (actorGrimoire && Array.isArray(actorGrimoire.recipes)) ? actorGrimoire.recipes : [];
  for (let i = 0; i < selfRecipes.length; i++) {
    const r = selfRecipes[i];
    if (r.discipline && r.discipline !== disciplineId) continue;
    const matIds = [];
    const matNames = [];
    const snap = r.slotsSnapshot || {};
    const keys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let k = 0; k < keys.length; k++) {
      const arr = Array.isArray(snap[keys[k]]) ? snap[keys[k]] : [];
      for (let j = 0; j < arr.length; j++) {
        if (arr[j].baseProfileId) matIds.push(arr[j].baseProfileId);
        if (arr[j].name) matNames.push(arr[j].name);
      }
    }
    const item = {
      id: r.id,
      source: 'self',
      status: r.status || 'draft',
      archived: Boolean(r.archived),
      targetProductName: r.targetName,
      name: r.targetName,
      quality: r.quality || '普通',
      disciplineHint: r.discipline,
      attempts: r.attempts || 1,
      verifiedBy: r.verifiedBy || null,
      materialBaseIds: matIds,
      mentionedMaterials: matNames,
      slotsSnapshot: snap,
      craftTechnique: r.craftTechnique || r.alchemySolvent || null,
      alchemySolvent: r.alchemySolvent || (r.discipline === 'alchemy' ? (r.craftTechnique || null) : null),
      summary: r.status === 'verified'
        ? (r.archived ? '封存自研旧稿' : '已认证自研秘方（视同持图批量）')
        : '自研试炼草稿（入包同名成品或再试 1 次转正）'
    };
    const sortMeta = computeRecipeSortKey(item, {
      actorGrimoire,
      artisanTier,
      availableMaterialNames,
      availableBaseIds
    });
    unified.push({ ...item, ...sortMeta });
  }

  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    if (bp.disciplineHint && bp.disciplineHint !== disciplineId) continue;
    const item = {
      ...bp,
      source: 'blueprint',
      status: 'purchased',
      archived: false,
      materialBaseIds: []
    };
    const sortMeta = computeRecipeSortKey(item, {
      actorGrimoire,
      artisanTier,
      availableMaterialNames,
      availableBaseIds
    });
    unified.push({ ...item, ...sortMeta });
  }

  unified.sort((a, b) => b.score - a.score || String(a.targetProductName).localeCompare(String(b.targetProductName)));
  return unified;
}

function buildProficiencyNarrative(slotEntries, actorGrimoire, effectiveCraftTier, disciplineId) {
  if (!Array.isArray(slotEntries) || slotEntries.length === 0) return '';
  const disc = disciplineId || 'alchemy';
  const masteredNames = [];
  const familiarNames = [];
  const noviceNames = [];
  const seen = new Set();

  for (let i = 0; i < slotEntries.length; i++) {
    const item = slotEntries[i].item;
    if (!item || !item.profile) continue;
    const baseId = resolveBaseProfileId(item);
    if (seen.has(baseId)) continue;
    seen.add(baseId);
    const prof = computeMaterialProficiency(item, item.quality, actorGrimoire, effectiveCraftTier);
    const label = item.profile.name || item.displayName || '素材';
    if (prof.level >= 2) masteredNames.push(label);
    else if (prof.level === 1) familiarNames.push(label);
    else noviceNames.push(label);
  }

  const knownCount = masteredNames.length + familiarNames.length;
  const anchorName = masteredNames[0] || familiarNames[0] || '';
  const wildName = noviceNames[0] || '';

  if (disc === 'forging') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频察看炭色，仅凭砧面回音与铁胚微颤便在毫厘间落锤定骨。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭多年抡锤的肌肉记忆先以烂熟于胸的「' + anchorName + '」稳住胚骨，腾出全副气力驯服「' + wildName + '」的陌生矿性。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '铁钳微紧地反复翻检受热火色，小心试探着陌生胚料的延展与脆裂节点。';
    }
    return '抡锤起落沉稳利落，按部就班地将诸般熟料依次锻合咬紧。';
  }

  if (disc === 'cooking') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频掀盖试味，仅凭锅气翻涌与鼻端香韵转折便在毫厘间收汁起锅。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭掌勺老手的肌肉记忆先下早已熟稔的「' + anchorName + '」托住底味，腾出全副心神细腻提点「' + wildName + '」的陌生生鲜。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '勺柄微紧地频频抿汤辨香，谨慎拿捏着陌生食材的熟度与味觉转折。';
    }
    return '颠勺走火沉稳利落，按部就班地将诸味熟材依次落锅融鲜。';
  }

  if (disc === 'tailoring') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频比量尺规，仅凭指腹张力与银梭微振便在毫厘间顺纹走针。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭长年拈针的肌肉记忆先以熟稔的「' + anchorName + '」立住衣骨绷力，腾出全部心神轻柔驯顺「' + wildName + '」的陌生丝性。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '指尖略紧地反复轻捻布边与丝缕，谨慎试探着陌生面料的垂坠与受针节点。';
    }
    return '引线飞梭沉稳利落，按部就班地将诸色熟料依次合缝锁边。';
  }

  if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
    return '甚至无需频频窥视刻度，仅凭耳畔沸声与鼻端药气转折便在毫厘间掐准火候。';
  }
  if (knownCount > 0 && noviceNames.length > 0) {
    return '凭肌肉记忆利落投下早已烂熟于胸的「' + anchorName + '」稳住炉底气机，腾出全部心神细腻包裹并驯服「' + wildName + '」的陌生躁性。';
  }
  if (noviceNames.length > 0 && knownCount === 0) {
    return '指尖略显紧绷地以量匙反复核对投料分寸，谨慎试探着陌生素材的变色节点。';
  }
  return '手势沉稳利落，按部就班地将诸味熟料依次引导入阵。';
}

function getMaterialProficiency(actorGrimoire, itemOrName, effectiveCraftTier) {
  if (!actorGrimoire || !itemOrName) return { tier: 0, level: 0, label: '初识', count: 0 };
  if (typeof itemOrName === 'object') {
    const res = computeMaterialProficiency(itemOrName, itemOrName.quality, actorGrimoire, effectiveCraftTier);
    return { ...res, tier: res.level };
  }
  const counts = actorGrimoire.materialCounts || {};
  const nameKey = String(itemOrName).trim();
  let count = 0;
  const keys = Object.keys(counts);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === nameKey || k.endsWith(':' + nameKey)) {
      count = Math.max(count, parseInt(counts[k], 10) || 0);
    }
  }
  const level = count >= 5 ? 2 : (count >= 2 ? 1 : 0);
  return {
    tier: level,
    level,
    label: (PROFICIENCY_LEVELS[level] && PROFICIENCY_LEVELS[level].label) || '初识',
    count
  };
}

function syncGrimoireWithBackpack(actorGrimoire, rawInventoryItems, artisanTierByDiscipline) {
  const res = reconcileVerifiedRecipes(actorGrimoire, rawInventoryItems, artisanTierByDiscipline);
  const promoted = (res.newlyVerified || []).map((name) => ({ targetName: name }));
  return {
    grimoire: res.grimoire,
    newlyVerified: res.newlyVerified || [],
    promotedRecipes: promoted
  };
}

function findVerifiedSelfRecipe(actorGrimoire, query) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) return null;
  if (query && query.autoTargetName) return null;
  const disc = (query && query.discipline) || 'alchemy';
  const targetName = String((query && query.targetName) || '').trim();
  if (targetName === '{请按照所投材料自拟名字}') return null;
  const sig = query && query.slots ? buildCraftSignature(disc, query.slots) : '';
  return actorGrimoire.recipes.find((r) =>
    r.status === 'verified' && !r.archived && r.discipline === disc &&
    ((targetName && r.targetName === targetName) || (sig && r.signature === sig))
  ) || null;
}

function deleteSelfRecipe(actorGrimoire, recipeId) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) return actorGrimoire;
  return {
    ...actorGrimoire,
    recipes: actorGrimoire.recipes.filter((r) => r.id !== recipeId),
    updatedAt: Date.now()
  };
}

// ---- src/core/reactionOperators.js ----
const INVERSION_KEYWORD_RE = /反转|悖论|双相|剥离|颠倒|死寂|镜影|逆转/;
const SLOT_WEIGHTS = aocDeepFreeze({
  primary: 1.25,
  secondary: 0.95,
  medium: 0.75,
  catalyst: 0.65
});
const IN_SLOT_GAMMA = aocDeepFreeze([1.0, 0.55, 0.30]);

const TIER_SCALING_TABLE = aocDeepFreeze([
  { ritualCap: -2, backlashCap: 3, finalDcFloor: 4, tameABMax: 0, anchor: 0, minimumResistance: 0, masteryShift: -1 },
  { ritualCap: -3, backlashCap: 5, finalDcFloor: 7, tameABMax: 0.25, anchor: 1, minimumResistance: 1, masteryShift: -1 },
  { ritualCap: -5, backlashCap: 7, finalDcFloor: 12, tameABMax: 0.25, anchor: 3.5, minimumResistance: 3, masteryShift: -2 },
  { ritualCap: -7, backlashCap: 10, finalDcFloor: 19, tameABMax: 0.28, anchor: 7, minimumResistance: 6, masteryShift: -3 },
  { ritualCap: -10, backlashCap: 13, finalDcFloor: 32, tameABMax: 0.32, anchor: 12, minimumResistance: 10, masteryShift: -5 },
  { ritualCap: -13, backlashCap: 16, finalDcFloor: 50, tameABMax: 0.35, anchor: 18, minimumResistance: 16, masteryShift: -6 }
]);
const AUX_EXEMPT_RATE = 0.9;
const FULL_HARMONY_SCORE = 6;
const POLAR_HARMONY_SCORE = 2.4;
const CONSERVATION_STARS = new Set(['守望星', '老银色星环', '苍冕星', '后刻星', '长明星', '离调星']);

function isAuxiliarySlot(slotKey) {
  return slotKey === 'medium' || slotKey === 'catalyst';
}

function auxiliaryOutputFactor(targetTier, itemTier) {
  const gap = targetTier - itemTier;
  return gap <= 0 ? 1 : gap === 1 ? 0.85 : gap === 2 ? 0.55 : 0.25;
}

const PHASE_MUTATION_META = aocDeepFreeze({
  CONJUNCTION: {
    id: 'CONJUNCTION',
    name: '圣婚合璧',
    nameByDiscipline: { alchemy: '圣婚合璧', forging: '刚柔咬合', cooking: '五味和融', tailoring: '经纬相契' },
    baseDc: -1,
    baseVol: 0,
    motif: '阴阳交契、光暗与芳泽无缝圆融',
    motifByDiscipline: {
      alchemy: '阴阳交契、光暗与芳泽无缝圆融',
      forging: '铁骨与柔韧完美咬合、器型厚实圆融',
      cooking: '酸甜鲜辛层层相和、滋味饱满圆融',
      tailoring: '经纬交织浑然一体、流光与垂坠相契'
    }
  },
  SUBLIMATION: {
    id: 'SUBLIMATION',
    name: '冰火升华',
    nameByDiscipline: { alchemy: '冰火升华', forging: '激淬叠纹', cooking: '冰火鲜激', tailoring: '寒炽交绣' },
    baseDc: 3,
    bridgedDc: -2,
    baseVol: 3,
    bridgedVol: 1,
    motif: '极寒极热对撞化克为生，双色光环静极生威',
    motifByDiscipline: {
      alchemy: '极寒极热对撞化克为生，双色光环静极生威',
      forging: '赤铁寒淬化克为生，叠锻纹路刚柔并济',
      cooking: '冰鲜烈火相激出奇香，冷暖交融回味惊艳',
      tailoring: '霜丝灼缕互锁成双色暗纹，轻盈却藏锋芒'
    }
  },
  CALCINATION: {
    id: 'CALCINATION',
    name: '煅烧破壁',
    nameByDiscipline: { alchemy: '煅烧破壁', forging: '烈焰重锻', cooking: '猛火炙香', tailoring: '灼丝炼纹' },
    baseDc: 1,
    baseVol: 2,
    motif: '猛火焚杂留纯、破甲焚魔、灰烬复燃',
    motifByDiscipline: {
      alchemy: '猛火焚杂留纯、破甲焚魔、灰烬复燃',
      forging: '烈焰焚尽矿渣、重锤开锋、破甲撼盾',
      cooking: '烈火快炙锁汁、焦香四溢、提振战意',
      tailoring: '炽辉烙入线脚、锋纹暗藏、辟寒拒邪'
    }
  },
  DISSOLUTION: {
    id: 'DISSOLUTION',
    name: '潮汐解离',
    nameByDiscipline: { alchemy: '潮汐解离', forging: '柔水退火', cooking: '鲜汤化韵', tailoring: '流丝浸染' },
    baseDc: -1,
    baseVol: 1,
    motif: '化坚为柔、渗透灵脉、洗刷滞涩',
    motifByDiscipline: {
      alchemy: '化坚为柔、渗透灵脉、洗刷滞涩',
      forging: '退火消除内应力、金属流纹柔顺致密',
      cooking: '清汤浸透肌理、去腥解腻、鲜味悠长',
      tailoring: '秘染顺滑浸润纤维、触感如水垂坠无声'
    }
  },
  FERMENTATION: {
    id: 'FERMENTATION',
    name: '酵化生发',
    nameByDiscipline: { alchemy: '酵化生发', forging: '活脉回春', cooking: '醇酿生鲜', tailoring: '灵藤滋织' },
    baseDc: -1,
    baseVol: 0,
    motif: '草木苏生、生机绵延、醇化回甘',
    motifByDiscipline: {
      alchemy: '草木苏生、生机绵延、醇化回甘',
      forging: '灵木与生机矿韵渗入器骨、温养耐久',
      cooking: '醇酿发鲜、草木甘香绵延、温胃固本',
      tailoring: '草木灵丝生机流转、透气柔韧、着身回气'
    }
  },
  DISTILLATION: {
    id: 'DISTILLATION',
    name: '澄澈精馏',
    nameByDiscipline: { alchemy: '澄澈精馏', forging: '精钢去浊', cooking: '吊清提鲜', tailoring: '素缕澄织' },
    baseDc: -2,
    baseVol: 0,
    motif: '降噪提纯、精准控时、澄明守神',
    motifByDiscipline: {
      alchemy: '降噪提纯、精准控时、澄明守神',
      forging: '千锤去浊、重心精准、灵力传导无阻',
      cooking: '文火吊清汤底、杂质尽除、入口清神醒脑',
      tailoring: '细针去糙、丝理澄明、术式导流精准无滞'
    }
  },
  COAGULATION: {
    id: 'COAGULATION',
    name: '凝晶封缄',
    nameByDiscipline: { alchemy: '凝晶封缄', forging: '寒钢铸壁', cooking: '凝冻封鲜', tailoring: '密针锁咒' },
    baseDc: 1,
    baseVol: 1,
    motif: '结晶锁咒、重甲壁垒、界限隔绝',
    motifByDiscipline: {
      alchemy: '结晶锁咒、重甲壁垒、界限隔绝',
      forging: '致密硬钢稳固如壁、极耐重击与魔压',
      cooking: '厚醇凝汁封锁灵味、持久饱腹守元',
      tailoring: '双股密针锁死术式、防割隔魔稳若软甲'
    }
  },
  PROJECTION: {
    id: 'PROJECTION',
    name: '幻变折射',
    nameByDiscipline: { alchemy: '幻变折射', forging: '诡锋折影', cooking: '迷梦奇味', tailoring: '幻彩折光' },
    baseDc: 2,
    baseVol: 2,
    motif: '迷狂致幻、暗面折射、悖论奇物',
    motifByDiscipline: {
      alchemy: '迷狂致幻、暗面折射、悖论奇物',
      forging: '刃光诡谲折射、出招难测、暗藏悖论奇效',
      cooking: '味觉层次如梦似幻、入口颠覆感官',
      tailoring: '布面随光影折转幻彩、极利敛息匿踪'
    }
  },
  PLAIN: {
    id: 'PLAIN',
    name: '素朴匠艺',
    nameByDiscipline: { alchemy: '素朴匠艺', forging: '本功锻艺', cooking: '本味厨艺', tailoring: '本工针艺' },
    baseDc: 0,
    baseVol: 0,
    motif: '无星曜偏性干涉，全凭本功器艺成型',
    motifByDiscipline: {
      alchemy: '无星曜偏性干涉，全凭调剂本功成器',
      forging: '无星曜偏性干涉，全凭抡锤锻打本功成器',
      cooking: '无星曜偏性干涉，全凭灶火调味本功成肴',
      tailoring: '无星曜偏性干涉，全凭剪裁针脚本功成衣'
    }
  }
});

function resolvePhaseMetaForDiscipline(mutationKind, disciplineId) {
  const base = PHASE_MUTATION_META[mutationKind] || PHASE_MUTATION_META.CONJUNCTION;
  const disc = disciplineId || 'alchemy';
  return {
    ...base,
    name: (base.nameByDiscipline && base.nameByDiscipline[disc]) || base.name,
    motif: (base.motifByDiscipline && base.motifByDiscipline[disc]) || base.motif
  };
}

// Complete 28 unordered luminary pairs -> 8 orthogonal mutation kinds
const LUMINARY_PAIR_PHASE_MAP = aocDeepFreeze({
  'moon+sun': 'CONJUNCTION',
  'moon+venus': 'CONJUNCTION',
  'jupiter+venus': 'CONJUNCTION',
  'sun+venus': 'CONJUNCTION',
  'venus+venus': 'CONJUNCTION',
  'mars+saturn': 'SUBLIMATION',
  'saturn+sun': 'SUBLIMATION',
  'mars+mercury': 'SUBLIMATION',
  'mars+mars': 'CALCINATION',
  'mars+sun': 'CALCINATION',
  'jupiter+mars': 'CALCINATION',
  'sun+sun': 'CALCINATION',
  'mercury+moon': 'DISSOLUTION',
  'moon+moon': 'DISSOLUTION',
  'mercury+saturn': 'DISSOLUTION',
  'jupiter+mercury': 'FERMENTATION',
  'jupiter+jupiter': 'FERMENTATION',
  'jupiter+sun': 'FERMENTATION',
  'jupiter+moon': 'FERMENTATION',
  'mercury+mercury': 'DISTILLATION',
  'mercury+sun': 'DISTILLATION',
  'mercury+venus': 'DISTILLATION',
  'saturn+saturn': 'COAGULATION',
  'jupiter+saturn': 'COAGULATION',
  'saturn+venus': 'COAGULATION',
  'moon+saturn': 'PROJECTION',
  'mars+venus': 'PROJECTION',
  'mars+moon': 'PROJECTION'
});

const POLARIZATION_ROUTES = aocDeepFreeze({
  pure_saint_sulfur: {
    id: 'pure_saint_sulfur',
    prima: 'sulfur',
    name: '至纯圣硫',
    dcDelta: 2,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质效果上沿倾向',
    flavor: '祝圣净火、破邪真实、不熄恒温',
    flavorByDiscipline: {
      alchemy: '祝圣净火、破邪灵药、不熄恒温',
      forging: '圣耀烙刃、破邪锋芒、龙语火印',
      cooking: '祝圣金宴、涤秽暖胃、恒温战粮',
      tailoring: '辉煌圣纹、破暗流光、御寒礼服'
    }
  },
  raging_cataclysm_sulfur: {
    id: 'raging_cataclysm_sulfur',
    prima: 'sulfur',
    name: '狂暴劫硫',
    dcDelta: 3,
    volDelta: 3,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质极性顶段倾向',
    flavor: '爆裂破甲、焚脉亢奋、高危高伤',
    flavorByDiscipline: {
      alchemy: '爆裂魔药、焚脉亢奋、烈性爆弹',
      forging: '狂战重刃、碎甲冲击、炽热崩斩',
      cooking: '烈辣狂肴、燃血亢奋、透支爆发',
      tailoring: '灼焰战袍、荆棘反刺、狂袭披风'
    }
  },
  flux_phantom_mercury: {
    id: 'flux_phantom_mercury',
    prima: 'mercury',
    name: '无定流汞',
    dcDelta: 2,
    volDelta: 2,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质灵动上沿倾向',
    flavor: '双相幻影、瞬发无痕、精神共鸣与迷梦',
    flavorByDiscipline: {
      alchemy: '双相幻药、瞬发迷雾、精神致幻',
      forging: '活银软剑、诡道轻刃、灵动偏折',
      cooking: '迷梦琼浆、通灵幻菌、感官共鸣',
      tailoring: '幻彩流纱、匿踪斗篷、无声步履'
    }
  },
  law_equilibrium_mercury: {
    id: 'law_equilibrium_mercury',
    prima: 'mercury',
    name: '等价律汞',
    dcDelta: 1,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质精密上沿倾向',
    flavor: '精准控时、冷却缩减、魔力回流与绝对调和',
    flavorByDiscipline: {
      alchemy: '精准控时、魔力回流、绝对中和',
      forging: '精密机括、同调法杖、导魔回路',
      cooking: '清心茗膳、平复魔力、节律回气',
      tailoring: '恒温自洁、空间折叠、术式导流'
    }
  },
  abyssal_dead_salt: {
    id: 'abyssal_dead_salt',
    prima: 'salt',
    name: '恒定死盐',
    dcDelta: 3,
    volDelta: 3,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质极性顶段倾向',
    flavor: '极寒封冻、剧毒沉淀、概念锁死与界限隔绝',
    flavorByDiscipline: {
      alchemy: '极寒封冻、剧毒沉淀、概念锁死',
      forging: '白极寒铁、重盾壁垒、断魔重甲',
      cooking: '寒髓冷脍、止痛凝躯（慎防禁忌）',
      tailoring: '隔魔铅衬、敛息重氅、绝对封缄'
    }
  },
  vital_living_salt: {
    id: 'vital_living_salt',
    prima: 'salt',
    name: '温润生盐',
    dcDelta: 1,
    volDelta: 1,
    masteryShift: TIER_SCALING_TABLE[0].masteryShift,
    rangeAdvice: '同品质稳固上沿倾向',
    flavor: '厚重护盾、长效固本、生机结晶与坚韧耐久',
    flavorByDiscipline: {
      alchemy: '长效固本、生机结晶、缓冲护盾',
      forging: '矮人厚甲、坚韧耐久、守望重盾',
      cooking: '醇厚浓汤、固本培元、长效饱腹',
      tailoring: '魔皮软甲、韧丝护衬、安眠绒袍'
    }
  }
});

const SILENT_LOSS_TIERS = aocDeepFreeze([
  {
    tier: 'S',
    maxScore: 14,
    prefixes: { alchemy: '凝萃·', forging: '满刃·', cooking: '绝味·', tailoring: '无瑕·' },
    bonusGuidance: '冠此前缀者，当为同品质之至善：形制完满无瑕、效用发挥至该品质上限且更稳、几无附带瑕疵。',
    sensory: '器壁澄明不挂一丝残渣，散逸的微光悉数倒卷敛入器心。',
    sensoryByDiscipline: {
      alchemy: '器壁澄明不挂一丝残渣，散逸的微光悉数倒卷敛入器心。',
      forging: '锤印浑然一体不见半分夹渣，星辉顺着血槽悉数敛入钢芯。',
      cooking: '汤色清亮见底不留半点浮沫，散逸的奇香尽数锁入食材肌理。',
      tailoring: '针脚细密无痕不露一丝线头，流转的星芒悉数织入经纬暗纹。'
    },
    rangeHint: '55%–60% 饱满上沿',
    actionNote: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，外观剔透完满',
    actionNoteByDiscipline: {
      alchemy: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，药液剔透完满',
      forging: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，器身寒光内敛浑然天成',
      cooking: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，色香俱绝入口余韵悠长',
      tailoring: '零损完满品相：建议在<品质效果限定规则>成功区间取 55%–60% 饱满上沿，剪裁无瑕流光服帖'
    }
  },
  {
    tier: 'A',
    maxScore: 32,
    prefixes: { alchemy: '澄净·', forging: '精锻·', cooking: '醇厚·', tailoring: '密实·' },
    bonusGuidance: '冠此前缀者，当为同品质之上乘：形制整洁、效用较同品质常规更稳、附带瑕疵明显更少。',
    sensory: '火候收束利落，仅器沿浮起一圈极薄的白汽清沫。',
    sensoryByDiscipline: {
      alchemy: '火候收束利落，仅器沿浮起一圈极薄的白汽清沫。',
      forging: '回火收锤利落，仅刃脊掠过一缕极淡的青白氧化火云。',
      cooking: '收汁起锅利落，仅锅沿挂着一圈晶莹的琥珀油花。',
      tailoring: '收针封边利落，仅衬里边缘留有一缕极轻的浮绒微光。'
    },
    rangeHint: '50%–55% 中上段',
    actionNote: '低损上品相：建议在<品质效果限定规则>成功区间取 50%–55% 中上段'
  },
  {
    tier: 'B',
    maxScore: 54,
    prefixes: { alchemy: '', forging: '', cooking: '', tailoring: '' },
    bonusGuidance: '',
    sensory: '沸声与火色循规蹈矩，成色平正稳妥。',
    sensoryByDiscipline: {
      alchemy: '沸声与火色循规蹈矩，成色平正稳妥。',
      forging: '锤音与火色中规中矩，器型平正扎实。',
      cooking: '火候与咸淡中规中矩，色香平正稳妥。',
      tailoring: '走梭与绷力中规中矩，剪裁平正服帖。'
    },
    rangeHint: '45%–50% 标准中段',
    actionNote: '常态标准品相：按原版取 45%–50% 中段'
  },
  {
    tier: 'C',
    maxScore: 74,
    prefixes: { alchemy: '粗砺·', forging: '涩锋·', cooking: '焦边·', tailoring: '毛边·' },
    bonusGuidance: '冠此前缀者，核心效用不减而形制留瑕：外观可见粗糙痕迹、效用发挥略显不稳，或带轻微负面余韵。',
    sensory: '釜底结出一层暗褐焦垢，颇多灵韵随杂烟逸散。',
    sensoryByDiscipline: {
      alchemy: '釜底结出一层暗褐焦垢，颇多灵韵随杂烟逸散。',
      forging: '砧面溅落不少暗黑氧化铁皮，些许星髓在急锻中散逸。',
      cooking: '锅底粘着一层微苦焦巴，几分鲜灵之气随油烟散失。',
      tailoring: '布缘起了些许毛糙浮线，部分灵韵在紧绷抽丝间泄溢。'
    },
    rangeHint: '40%–45% 下沿',
    actionNote: '高损粗犷品相：建议取 40%–45% 下沿，保留核心效果但外观略带瑕疵',
    actionNoteByDiscipline: {
      alchemy: '高损粗犷品相：建议取 40%–45% 下沿，保留核心药效但略带浊气或苦涩尾韵',
      forging: '高损粗犷品相：建议取 40%–45% 下沿，保留核心威能但器身略带粗锤痕或烟熏氧化斑',
      cooking: '高损粗犷品相：建议取 40%–45% 下沿，保留核心滋养但边缘微焦略带苦香',
      tailoring: '高损粗犷品相：建议取 40%–45% 下沿，保留核心护效但针脚略显粗放带少许毛边'
    }
  },
  {
    tier: 'D',
    maxScore: 100,
    prefixes: { alchemy: '残响·', forging: '裂纹·', cooking: '走味·', tailoring: '绽线·' },
    bonusGuidance: '冠此前缀者，仅余险峻残效：效用明显折损、外观带明显缺陷，附带负面余韵的风险更高。',
    sensory: '器皿嘶鸣震颤，精华十去其六，唯余一缕险峻残响勉力凝形。',
    sensoryByDiscipline: {
      alchemy: '器皿嘶鸣震颤，精华十去其六，唯余一缕险峻残响勉力凝形。',
      forging: '铁砧悲鸣震颤，胚体暗藏细微惊裂，唯余一缕凶险锋气勉力维持。',
      cooking: '汤锅嘶响干涸，本味折损大半，唯余一抹险峻奇味勉强成菜。',
      tailoring: '绣绷铮鸣欲断，经纬暗留绽线瑕疵，唯余一缕孤险灵纹勉力锁合。'
    },
    rangeHint: '40% 保底线',
    actionNote: '极限越阶瑕疵品相：取 40% 保底线，并附带一件有故事感的瑕疵外观细节',
    actionNoteByDiscipline: {
      alchemy: '极限越阶残响品相：取 40% 保底线，冠以「残响·」前缀并附带细微沉淀或裂纹瓶壁等故事感瑕疵',
      forging: '极限越阶惊裂品相：取 40% 保底线，冠以「裂纹·」前缀并附带细微锻裂火痕等故事感瑕疵',
      cooking: '极限越阶走味品相：取 40% 保底线，冠以「走味·」前缀并附带奇特焦辛偏味等故事感瑕疵',
      tailoring: '极限越阶绽线品相：取 40% 保底线，冠以「绽线·」前缀并附带急针补缀或暗裂线脚等故事感瑕疵'
    }
  }
]);

function lookupLuminaryPairPhase(lumA, lumB) {
  if (!lumA && !lumB) return 'PLAIN';
  const a = lumA || lumB;
  const b = lumB || lumA;
  const key = a <= b ? (a + '+' + b) : (b + '+' + a);
  return LUMINARY_PAIR_PHASE_MAP[key] || 'CONJUNCTION';
}

function collectSlotEntries(slots, disciplineId) {
  const ordered = [];
  const shell = getDisciplineShell(disciplineId || 'alchemy');
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const arr = normalizeSlotItems(slots && slots[key]);
    for (let idx = 0; idx < arr.length; idx++) {
      const item = arr[idx];
      if (item && item.profile) {
        ordered.push({
          slotKey: key,
          slotIndex: idx,
          slotCount: arr.length,
          slotLabel: shell.slots[key].actionPrefix,
          item
        });
      }
    }
  }
  return ordered;
}

function downgradeQualityByOne(qualityId) {
  const idx = QUALITY_TIERS.findIndex((q) => q.id === qualityId);
  if (idx <= 0) return '普通';
  return QUALITY_TIERS[idx - 1].id;
}

function getLowerQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier <= infoB.tier ? infoA.id : infoB.id;
}

function getProfileField(profile) {
  if (!profile || profile.domain === 'plain') {
    return { temp: 0, flux: 0 };
  }
  if (profile.field && Number.isFinite(profile.field.temp) && Number.isFinite(profile.field.flux)) {
    return { temp: profile.field.temp, flux: profile.field.flux };
  }
  const pol = profile.polarity || { heat: 0, order: 0 };
  return {
    temp: Number.isFinite(pol.heat) ? pol.heat : 0,
    flux: Number.isFinite(pol.order) ? -pol.order : 0
  };
}

function computeDicePoolAdvice(actorStats, qualityTier) {
  if (!actorStats || !Number.isFinite(actorStats.lifeTier)) {
    return null;
  }
  const lifeTier = actorStats.lifeTier;
  if (lifeTier > qualityTier) {
    return {
      mode: 'advantage',
      label: '优势（2d20 取高）',
      autoSuccessHint: lifeTier - qualityTier > 2 ? '层级压制 >2，按原版协议可视为稳成' : null
    };
  }
  if (lifeTier < qualityTier) {
    return {
      mode: 'disadvantage',
      label: '劣势（2d20 取低）',
      autoSuccessHint: null
    };
  }
  return {
    mode: 'normal',
    label: '平级（1d20）',
    autoSuccessHint: null
  };
}

const VOLATILITY_PROFILES_BY_DISCIPLINE = aocDeepFreeze({
  alchemy: {
    steady: '稳态明炉',
    rippling: '活水微澜',
    tense: {
      label: '紧绷险炉',
      clause: '紧绷炉压条款：若检定失败且原始 d20 <= 2，本次失败升级为【炸炉反噬】（按大失败 100% 损毁投入物，并描写浓烟呛人或反应釜炸裂）'
    },
    critical: {
      label: '狂躁险炉',
      clause: '极危炸炉赌约：成器则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【炸炉重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 精力/法力并描写气浪掀翻炼金台面的戏剧场面）'
    }
  },
  forging: {
    steady: '沉砧稳火',
    rippling: '炽炭微鸣',
    tense: {
      label: '紧绷惊砧',
      clause: '紧绷砧裂条款：若检定失败且原始 d20 <= 2，本次失败升级为【崩刃惊裂】（按大失败 100% 损毁投入胚料，并描写火星迸溅、胚体脆断或震麻虎口）'
    },
    critical: {
      label: '狂躁劫炉',
      clause: '极危锻裂赌约：成器则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【熔芯炸砧重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 体力/法力并描写赤铁迸裂掀翻铁砧的戏剧场面）'
    }
  },
  cooking: {
    steady: '文火恬静',
    rippling: '清沸微澜',
    tense: {
      label: '急火抢锅',
      clause: '急火焦锅条款：若检定失败且原始 d20 <= 2，本次失败升级为【焦糊毁锅】（按大失败 100% 损毁投入食材，并描写黑烟窜灶、汤汁苦焦碳化）'
    },
    critical: {
      label: '狂沸溢锅',
      clause: '极危猛灶赌约：成肴则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【爆锅窜焰重度反噬】（投入物 100% 销毁 + 资源消耗额外多扣 20% 精力/法力并描写滚油烈焰掀翻灶案的戏剧场面）'
    }
  },
  tailoring: {
    steady: '顺纹安梭',
    rippling: '轻弦微颤',
    tense: {
      label: '紧绷乱梭',
      clause: '紧绷乱线条款：若检定失败且原始 d20 <= 2，本次失败升级为【崩线裂帛】（按大失败 100% 损毁投入面料，并描写附魔丝线铮然崩断、锦帛撕裂）'
    },
    critical: {
      label: '狂乱惊梭',
      clause: '极危逆纹赌约：成衣则词条偏向鲜明极性；一旦检定失败且原始 d20 <= 4，直接触发【术式反噬焚帛】（投入物 100% 销毁 + 资源消耗额外多扣 20% 体力/法力并描写失控魔纹撕碎绣绷的戏剧场面）'
    }
  }
});

function resolveVolatilityProfile(volatility, disciplineId) {
  const v = aocClamp(Math.round(volatility || 0), 0, 6);
  const dict = VOLATILITY_PROFILES_BY_DISCIPLINE[disciplineId] || VOLATILITY_PROFILES_BY_DISCIPLINE.alchemy;
  if (v >= 4) {
    return {
      level: v,
      grade: 'critical',
      label: dict.critical.label,
      mishapD20Max: 4,
      clause: dict.critical.clause
    };
  }
  if (v >= 2) {
    return {
      level: v,
      grade: 'tense',
      label: dict.tense.label,
      mishapD20Max: 2,
      clause: dict.tense.clause
    };
  }
  if (v === 1) {
    return {
      level: v,
      grade: 'rippling',
      label: dict.rippling,
      mishapD20Max: 1,
      clause: null
    };
  }
  return {
    level: v,
    grade: 'calm',
    label: dict.steady,
    mishapD20Max: 1,
    clause: null
  };
}

function computeSilentLossProfile(params) {
  const disciplineId = (params && params.disciplineId) || 'alchemy';
  const targetQualityTier = Math.max(1, Math.min(6, Number(params && params.targetQualityTier) || 1));
  const actorTier = Number.isFinite(params && params.effectiveActorTier)
    ? Math.max(0, Math.min(7, params.effectiveActorTier))
    : targetQualityTier;
  const entries = Array.isArray(params && params.entries) ? params.entries : [];
  const actorGrimoire = (params && params.actorGrimoire) || null;
  const skyLossDelta = Number(params && params.skyLossDelta) || 0;
  const craftLossDelta = Number(params && params.craftLossDelta) || 0;

  // 1. Tier pressure delta
  let deltaTier = 8;
  if (targetQualityTier > actorTier) {
    deltaTier = (targetQualityTier - actorTier) * 24;
  } else if (targetQualityTier < actorTier) {
    deltaTier = Math.max(-24, (targetQualityTier - actorTier) * 12);
  }

  // 2. Weighted proficiency reduction (Slot A 0.45, B 0.30, C+D 0.25)
  const slotWeightMap = { primary: 0.45, secondary: 0.30, medium: 0.125, catalyst: 0.125 };
  let profSum = 0;
  let profWeightSum = 0;
  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const baseW = (slotWeightMap[e.slotKey] || 0.125) / Math.max(1, e.slotCount || 1);
    const prof = computeMaterialProficiency(e.item, e.item.quality, actorGrimoire, actorTier);
    profSum += prof.lossReduction * baseW;
    profWeightSum += baseW;
  }
  const deltaProf = profWeightSum > 0 ? Math.round(profSum / profWeightSum) : 0;

  const score = aocClamp(Math.round(32 + deltaTier - deltaProf + skyLossDelta + craftLossDelta), 0, 100);
  const tierSpec = SILENT_LOSS_TIERS.find((t) => score <= t.maxScore) || SILENT_LOSS_TIERS[SILENT_LOSS_TIERS.length - 1];
  const prefix = (tierSpec.prefixes && tierSpec.prefixes[disciplineId]) || '';
  const sensory = (tierSpec.sensoryByDiscipline && tierSpec.sensoryByDiscipline[disciplineId]) || tierSpec.sensory;
  const actionNote = (tierSpec.actionNoteByDiscipline && tierSpec.actionNoteByDiscipline[disciplineId]) || tierSpec.actionNote;
  const bonusGuidance = tierSpec.bonusGuidance || '';

  return {
    lossScore: score,
    tier: tierSpec.tier,
    prefix,
    sensory,
    rangeHint: tierSpec.rangeHint,
    actionNote,
    bonusGuidance,
    breakdown: {
      base: 32,
      deltaTier,
      deltaProf: -deltaProf,
      deltaSky: skyLossDelta,
      deltaCraft: craftLossDelta
    }
  };
}

function evaluateSkyMatrix(params) {
  const {
    skyContext,
    openSkyWindow,
    luminarySet,
    starNameSet,
    primarySecondaryStars,
    catalystStars,
    entries,
    disciplineId,
    avgTemp,
    alchemySolvent
  } = params;

  const mods = [];
  let skyVolDelta = 0;
  let skyLossDelta = 0;
  let clockHarmonize = false;

  if (!skyContext) {
    return { mods, skyVolDelta, skyLossDelta, clockHarmonize, matrixLabel: null };
  }

  const gateMode = (skyContext.location && skyContext.location.gateMode) || 'sanctuary';
  const isSanctuary = gateMode === 'sanctuary';
  const windowOpen = Boolean(openSkyWindow);
  const sheltered = isSanctuary && !windowOpen;

  // 1) 7-day Pendulum Weekday Law (works even in standalone mode if stat_data.世界.时间 carries 星期X)
  const weekday = skyContext.time && Number.isFinite(skyContext.time.weekday) ? skyContext.time.weekday : null;
  if (weekday === 0 && luminarySet.has('mars')) {
    mods.push({
      id: 'sky-pendulum-sunday',
      name: '周摆·星期日（炽炬掩守望）',
      delta: -1,
      category: 'sky',
      detail: '星期日炽炬星当权，火曜熔炼与破壁顺风'
    });
  } else if ((weekday === 3 || weekday === 4) && (luminarySet.has('saturn') || luminarySet.has('mars'))) {
    if (luminarySet.has('saturn')) {
      mods.push({
        id: 'sky-pendulum-wedthu',
        name: '周摆·守望当权',
        delta: -1,
        category: 'sky',
        detail: '周三/周四守望星掩炽炬，土曜定型与封存顺风'
      });
    }
    if (luminarySet.has('mars')) {
      skyVolDelta -= 1;
    }
  }

  const discShell = getDisciplineShell(disciplineId || 'alchemy');
  const openVerb = disciplineId === 'forging' ? '开砧' : (disciplineId === 'cooking' ? '开灶' : (disciplineId === 'tailoring' ? '引梭' : '开炉'));
  const vesselShort = disciplineId === 'forging' ? '砧' : (disciplineId === 'cooking' ? '锅' : (disciplineId === 'tailoring' ? '绷' : '炉'));
  const tensionWord = discShell.tensionLabel || '炉压';

  // 2) Clock Star Noon / Midnight Blink Window (11:30-12:30 or 23:30-00:30)
  const hour = skyContext.time && Number.isFinite(skyContext.time.hour) ? skyContext.time.hour : null;
  const minute = skyContext.time && Number.isFinite(skyContext.time.minute) ? skyContext.time.minute : 0;
  if (hour != null) {
    const mins = hour * 60 + minute;
    const inNoonWindow = mins >= 11 * 60 + 30 && mins <= 12 * 60 + 30;
    const inMidnightWindow = mins >= 23 * 60 + 30 || mins <= 30;
    if ((inNoonWindow || inMidnightWindow) && luminarySet.has('mercury')) {
      clockHarmonize = true;
      mods.push({
        id: 'sky-clock-window',
        name: '时钟星眨眼窗',
        delta: -1,
        category: 'sky',
        detail: '正午/零点时钟星摆动窗' + openVerb + '，水曜等价调和额外消解温差冲突'
      });
    }
  }

  if (!skyContext.ready) {
    return { mods, skyVolDelta, skyLossDelta, clockHarmonize, matrixLabel: null };
  }

  // 3) 4-Period x 5-Basic-Weather Matrix (active outdoors or when workshop sky window is open)
  const period = (skyContext.time && skyContext.time.period) || 'night';
  const weather = (skyContext.weatherType) || 'clear';
  const hasPlant = entries.some((e) => e.item.profile.domain === 'plant');
  let matrixLabel = null;
  const matrixStartIdx = mods.length;

  if (weather === 'clear') {
    if (period === 'morning') {
      matrixLabel = '破晓初晴';
      if (starNameSet.has('破晓星') || luminarySet.has('jupiter')) {
        mods.push({ id: 'sky-matrix-morning-clear', name: '破晓初晴顺风', delta: -1, category: 'sky', detail: '晨光澄明助益破晓星与草木凝萃' });
        skyLossDelta -= 10;
      }
    } else if (period === 'noon') {
      matrixLabel = '烈阳当空';
      const hasDayVisible = starNameSet.has('白极星') || starNameSet.has('渊瞳星') || starNameSet.has('炽炬星') || starNameSet.has('苍帝星');
      if (luminarySet.has('sun') || luminarySet.has('mars') || hasDayVisible) {
        mods.push({ id: 'sky-matrix-noon-clear', name: '烈阳直投共鸣', delta: -1, category: 'sky', detail: '白昼烈阳与昼显四极星同源顺风' });
      } else if (luminarySet.has('moon') && !luminarySet.has('sun') && !luminarySet.has('mars')) {
        mods.push({ id: 'sky-matrix-noon-moon', name: '昼光抑月', delta: 1, category: 'sky', detail: '烈阳当空压制纯月曜幻梦调剂' });
      }
    } else if (period === 'dusk') {
      matrixLabel = '金丝余晖';
      if (starNameSet.has('潜日星') || starNameSet.has('暮光星') || luminarySet.has('venus')) {
        mods.push({ id: 'sky-matrix-dusk-clear', name: '潜日金丝共鸣', delta: -1, category: 'sky', detail: '黄昏潜日气尾助益金曜与双相转化' });
      }
    } else {
      matrixLabel = '星河倒影';
      if (luminarySet.has('moon') || starNameSet.has('老银色星环')) {
        mods.push({ id: 'sky-matrix-night-clear', name: '星河倒影映' + vesselShort, delta: -1, category: 'sky', detail: '澄明夜空放大月曜与星环灵性共鸣' });
      }
    }
  } else if (weather === 'rain') {
    if (period === 'morning') {
      matrixLabel = '朝雨润木';
      if (hasPlant || luminarySet.has('jupiter') || luminarySet.has('mercury') || alchemySolvent === 'water') {
        mods.push({ id: 'sky-matrix-morning-rain', name: '朝雨润木顺风', delta: -1, category: 'sky', detail: '晨雨涤燥滋润草木与水相提露' });
        skyLossDelta -= 10;
      }
    } else if (period === 'noon') {
      matrixLabel = '白昼骤雨';
      if (luminarySet.has('mars')) {
        skyVolDelta -= 1;
        if (!sheltered) {
          mods.push({ id: 'sky-matrix-noon-rain-fire', name: '骤雨压焰', delta: 1, category: 'sky', detail: '露天骤雨压制猛火煅烧' });
          skyLossDelta += 16;
        }
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雨潇潇';
      if (starNameSet.has('后刻星') || luminarySet.has('moon') || disciplineId === 'cooking') {
        mods.push({ id: 'sky-matrix-dusk-rain', name: '暮雨收汁顺风', delta: -1, category: 'sky', detail: '暮雨沉静助益后刻锁效与慢熬' });
        skyLossDelta -= 10;
      }
    } else {
      matrixLabel = '夜雨涨潮';
      if (luminarySet.has('mercury') || luminarySet.has('moon')) {
        mods.push({ id: 'sky-matrix-night-rain', name: '夜雨潮汐解离', delta: -1, category: 'sky', detail: '夜雨引动水月潮汐' });
        skyLossDelta -= 10;
      } else if (luminarySet.has('mars') && disciplineId === 'forging' && !sheltered) {
        mods.push({ id: 'sky-matrix-night-rain-forge', name: '夜雨熄锻', delta: 2, category: 'sky', detail: '露天夜雨重压火锻炉温' });
        skyLossDelta += 16;
      }
    }
  } else if (weather === 'fog') {
    if (period === 'morning') {
      matrixLabel = '晨雾吃露';
      if (starNameSet.has('月坠') || luminarySet.has('moon') || luminarySet.has('mercury')) {
        skyLossDelta -= 12;
      }
    } else if (period === 'noon') {
      matrixLabel = '白雾迷阳';
      if (luminarySet.has('sun') && luminarySet.size === 1) {
        mods.push({ id: 'sky-matrix-noon-fog', name: '白雾遮阳', delta: 1, category: 'sky', detail: '白雾柔化并阻滞纯日曜直射' });
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮霭沉沉';
      if (starNameSet.has('暮光星') || disciplineId === 'tailoring') {
        mods.push({ id: 'sky-matrix-dusk-fog', name: '暮霭敛息顺风', delta: -1, category: 'sky', detail: '暮雾助益暮光星与裁缝敛息织魔' });
        skyVolDelta -= 1;
      }
    } else {
      matrixLabel = '双子迷津';
      if (starNameSet.has('双子星') || starNameSet.has('银侍星') || starNameSet.has('渊瞳星')) {
        mods.push({ id: 'sky-matrix-night-fog', name: '双子迷津暗射', delta: -1, category: 'sky', detail: '夜雾共鸣双子、银侍与渊瞳折射' });
      }
    }
  } else if (weather === 'snow') {
    if (period === 'morning') {
      matrixLabel = '晓雪初凝';
      if (luminarySet.has('saturn')) skyLossDelta -= 8;
      if (luminarySet.has('mars') && !sheltered) {
        mods.push({ id: 'sky-matrix-morning-snow', name: '晓雪寒压', delta: 1, category: 'sky', detail: '露天晨雪压制火系温升' });
        skyLossDelta += 16;
      }
    } else if (period === 'noon') {
      matrixLabel = '白昼冰晶';
      if (starNameSet.has('白极星') || (disciplineId === 'forging' && luminarySet.has('saturn'))) {
        mods.push({ id: 'sky-matrix-noon-snow', name: '白极昼寒共鸣', delta: -1, category: 'sky', detail: '白极星昼间极亮助益冰淬锻造' });
        skyLossDelta -= 10;
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雪封' + vesselShort;
      if (starNameSet.has('守望星')) {
        mods.push({ id: 'sky-matrix-dusk-snow', name: '暮雪守望封存', delta: -1, category: 'sky', detail: '暮雪助益守望星封存定型' });
      }
    } else {
      matrixLabel = '银月霜帷';
      if (starNameSet.has('银月') || luminarySet.has('saturn')) {
        mods.push({ id: 'sky-matrix-night-snow', name: '银月霜帷凝晶', delta: -2, category: 'sky', detail: '雪夜银月极盛助益土曜凝晶' });
        skyLossDelta -= 10;
      } else if (luminarySet.has('mars') && !sheltered) {
        mods.push({ id: 'sky-matrix-night-snow-fire', name: '霜夜逆火', delta: 2, category: 'sky', detail: '露天雪夜强炼纯火逆天对冲' });
        skyLossDelta += 16;
      }
    }
  } else if (weather === 'thunder') {
    if (period === 'morning') {
      matrixLabel = '惊蛰破障';
      if (starNameSet.has('苍帝星') || starNameSet.has('前刻星')) {
        mods.push({ id: 'sky-matrix-morning-thunder', name: '惊蛰破障苏生', delta: -1, category: 'sky', detail: '晨雷激活苍帝与前刻破障生发' });
        skyVolDelta += 1;
      }
    } else if (period === 'noon') {
      matrixLabel = '旱天惊雷';
      if (starNameSet.has('炽炬星') || luminarySet.has('mars')) {
        mods.push({ id: 'sky-matrix-noon-thunder', name: '旱雷助炽', delta: -1, category: 'sky', detail: '旱天惊雷激发炽炬辉芒但' + tensionWord + '激增' });
        skyVolDelta += 2;
      }
    } else if (period === 'dusk') {
      matrixLabel = '暮雷裂云';
      skyVolDelta += 1;
    } else {
      matrixLabel = '紫魄惊电';
      if (starNameSet.has('紫魄星') || starNameSet.has('离调星')) {
        mods.push({ id: 'sky-matrix-night-thunder', name: '紫魄织电催化', delta: -1, category: 'sky', detail: '雷夜激发紫魄磁暴催化，' + tensionWord + '飙升' });
        skyVolDelta += 2;
      }
    }
  }

  if (sheltered) {
    mods.length = matrixStartIdx;
    skyVolDelta = 0;
    skyLossDelta = 0;
  }

  // 4) Highlighted Celestial Homology + Slot D [引星入器]
  const skyStars = [];
  if (Array.isArray(skyContext.activeSkyOccult)) {
    for (let i = 0; i < skyContext.activeSkyOccult.length; i++) {
      const act = skyContext.activeSkyOccult[i];
      if (act && Array.isArray(act.stars)) {
        for (let j = 0; j < act.stars.length; j++) {
          skyStars.push({ star: act.stars[j], sourceName: act.name });
        }
      }
    }
  }
  if (skyContext.ephemeris && Array.isArray(skyContext.ephemeris.highlightedStars)) {
    for (let i = 0; i < skyContext.ephemeris.highlightedStars.length; i++) {
      skyStars.push({ star: skyContext.ephemeris.highlightedStars[i], sourceName: '实时星历' });
    }
  }

  let bestHomology = null;
  let catalystSkyHook = null;
  for (let i = 0; i < skyStars.length; i++) {
    const candidate = skyStars[i];
    if (!candidate.star) continue;
    if (primarySecondaryStars.has(candidate.star.starName)) {
      const delta = candidate.star.tier === 'primary' ? -2 : -1;
      if (!bestHomology || delta < bestHomology.delta) {
        bestHomology = {
          starName: candidate.star.starName,
          tier: candidate.star.tier,
          sourceName: candidate.sourceName,
          delta
        };
      }
    } else if (catalystStars.has(candidate.star.starName) && !catalystSkyHook) {
      catalystSkyHook = {
        starName: candidate.star.starName,
        sourceName: candidate.sourceName
      };
    }
  }
  if (bestHomology) {
    mods.push({
      id: 'sky-homology',
      name: bestHomology.tier === 'primary' ? '天时主星同源' : '天时次星同源',
      delta: bestHomology.delta,
      category: 'sky',
      detail: bestHomology.sourceName + '与主副材共享【' + bestHomology.starName + '】星位共鸣'
    });
  } else if (catalystSkyHook) {
    mods.push({
      id: 'catalyst-sky-draw',
      name: '引星入器',
      delta: -1,
      category: 'sky',
      detail: '槽位 D ' + discShell.slots.catalyst.title + '强行牵引【' + catalystSkyHook.starName + '】当夜星辉入' + vesselShort
    });
  }

  // 5) Three Moons Tide & Silver Moon "Bow and Wings" Crescent Wonder
  const threeMoons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
  if (threeMoons) {
    if (threeMoons.redMoon && threeMoons.redMoon.tidalStrength >= 1) {
      if (luminarySet.has('mars') || (luminarySet.has('sun') && avgTemp >= 0.8)) {
        mods.push({
          id: 'tide-red-moon-boost',
          name: '赤月潮汐增幅',
          delta: -1,
          category: 'tide',
          detail: '赤月盈满（' + (threeMoons.redMoon.phaseText || '潮涨') + '）助燃火系熔炼与烈性调剂'
        });
      } else if (!luminarySet.has('mars') && !luminarySet.has('sun') && avgTemp <= -1.2) {
        mods.push({
          id: 'tide-red-moon-counter',
          name: '赤月逆潮',
          delta: 1,
          category: 'tide',
          detail: '赤月盈满热潮牵制纯寒霜凝晶'
        });
      }
    }
    if (threeMoons.silverMoon) {
      const sIllum = Number(threeMoons.silverMoon.illum);
      const isBowAndWings = Number.isFinite(sIllum) && sIllum >= 5 && sIllum <= 25;
      if (threeMoons.silverMoon.tidalStrength >= 1 && (luminarySet.has('saturn') || avgTemp <= -1)) {
        mods.push({
          id: 'tide-silver-moon-boost',
          name: '银月潮汐同源',
          delta: -1,
          category: 'tide',
          detail: '银月盈满（' + (threeMoons.silverMoon.phaseText || '潮涨') + '）助益凝晶与冷淬'
        });
      } else if (isBowAndWings && (starNameSet.has('银月') || disciplineId === 'tailoring' || disciplineId === 'forging')) {
        mods.push({
          id: 'sky-silver-bow-wings',
          name: '银月奇观·弓与翼',
          delta: -1,
          category: 'tide',
          detail: '残月南北冰蓝羽翼辉光助益冷淬与轻盈织魔'
        });
      }
    }
    if (threeMoons.cyanMoon && threeMoons.cyanMoon.tidalStrength >= 1) {
      if (luminarySet.has('jupiter') || hasPlant || disciplineId === 'cooking' || disciplineId === 'tailoring') {
        mods.push({
          id: 'tide-cyan-moon-boost',
          name: '青月潮汐滋养',
          delta: -1,
          category: 'tide',
          detail: '青月盈满（' + (threeMoons.cyanMoon.phaseText || '潮涨') + '）滋养草木灵韵与生机'
        });
      }
    }
  }

  // 6) Sky-season special: 天帷星 meteor shower in April/October
  const month = skyContext.time && Number.isFinite(skyContext.time.month) ? skyContext.time.month : null;
  if ((month === 4 || month === 10) && starNameSet.has('天帷星')) {
    mods.push({
      id: 'sky-comet-meteor-season',
      name: '天帷双流星雨季',
      delta: -2,
      category: 'sky',
      detail: '4月/10月天帷彗尾流星雨季爆发强共鸣'
    });
    skyVolDelta += 1;
  }

  // 7) Extreme Weather Counter-Hedge (only when outside sanctuary or window open)
  if (!sheltered && Array.isArray(skyContext.activeSkyOccult)) {
    const hasBlizzard = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'blizzard');
    const hasScorch = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'scorch');
    if (hasBlizzard && avgTemp >= 1.4 && !luminarySet.has('saturn')) {
      mods.push({
        id: 'sky-counter-blizzard',
        name: '逆天象对冲（严寒压火）',
        delta: 2,
        category: 'sky',
        detail: '露天酷寒天象下强造纯火/日曜造物，' + discShell.vesselStatusTitle + '受压'
      });
      skyLossDelta += 16;
    } else if (hasScorch && avgTemp <= -1.2 && !luminarySet.has('mars') && !luminarySet.has('sun')) {
      mods.push({
        id: 'sky-counter-scorch',
        name: '逆天象对冲（酷暑融霜）',
        delta: 2,
        category: 'sky',
        detail: '露天酷暑炙烤天象下强凝寒霜造物，霜晶易散'
      });
      skyLossDelta += 16;
    }
  }

  // Apply sanctuary shelter policy: shield adverse weather (+dc) and soften favorable sky to mild -1 max
  const finalMods = [];
  let runningSkyDc = 0;
  for (let i = 0; i < mods.length; i++) {
    const m = { ...mods[i] };
    if (sheltered) {
      if (m.delta > 0) {
        // Sanctuary blocks adverse weather DC penalty (minor loss +4 only)
        if (skyLossDelta > 4) skyLossDelta = 4;
        continue;
      }
      if (m.delta < -1) m.delta = -1;
    }
    // Enforce global sky DC cap [-2, +2] (or [-1, 0] under sanctuary)
    const minCap = sheltered ? -1 : -2;
    const maxCap = sheltered ? 0 : 2;
    const clampedNext = aocClamp(runningSkyDc + m.delta, minCap, maxCap);
    const applied = clampedNext - runningSkyDc;
    if (applied !== 0) {
      m.delta = applied;
      runningSkyDc = clampedNext;
      finalMods.push(m);
    }
  }

  return {
    mods: finalMods,
    skyVolDelta,
    skyLossDelta,
    clockHarmonize,
    matrixLabel,
    sheltered
  };
}

// Compare the same operator with A/B alone and with each auxiliary slot separately.
// Only newly enabled favorable work is attenuated; an unrelated auxiliary cannot tax A/B.
function weightAuxiliaryOperators(modifiers, auxiliaries, rescore) {
  const c = auxiliaries.medium;
  const d = auxiliaries.catalyst;
  if ((!c.length || c.every((part) => part.eta === 1)) && (!d.length || d.every((part) => part.eta === 1))) {
    return modifiers;
  }
  const toMap = (list) => new Map(list.map((op) => [op.id, op.delta]));
  const coreModifiers = rescore([], []);
  const core = toMap(coreModifiers);
  const withC = c.length && d.length ? toMap(rescore(c, [])) : null;
  const withD = c.length && d.length ? toMap(rescore([], d)) : null;
  const eta = (parts) => parts.length ? Math.min(...parts.map((part) => part.eta)) : 1;
  const etaC = eta(c);
  const etaD = eta(d);
  const weightCredit = (id, full, score) => {
    const cOnly = withC ? aocClamp(score(withC.get(id) || 0), 0, full) : (c.length ? full : 0);
    const dOnly = withD ? aocClamp(score(withD.get(id) || 0), 0, full) : (d.length ? full : 0);
    // Average the two insertion orders. Jointly enabled credit uses the weaker link,
    // so a high-tier partner cannot launder a low-tier slot's contribution.
    const shared = Math.max(0, full - Math.max(cOnly, dOnly));
    const cCredit = (full + cOnly - dOnly - shared) / 2;
    const dCredit = full - cCredit - shared;
    return cCredit * etaC + dCredit * etaD + shared * Math.min(etaC, etaD);
  };
  const weighted = modifiers.map((op) => {
    if (op.delta >= 0) return op;
    const ab = Math.min(-op.delta, Math.max(0, -(core.get(op.id) || 0)));
    const delta = -aocRound2(ab + weightCredit(op.id, -op.delta - ab, (value) => -value - ab));
    return delta === op.delta ? op : { ...op, delta, unscaledDelta: op.delta };
  });
  const fullScores = toMap(modifiers);
  for (const op of coreModifiers) {
    // An under-tier bridge cannot erase an A/B conflict at full strength either.
    // Sky caps are a separate policy; do not recreate discarded weather penalties.
    if (op.delta <= 0 || op.category === 'sky' || op.category === 'tide') continue;
    const removed = op.delta - Math.max(0, fullScores.get(op.id) || 0);
    if (removed <= 0) continue;
    const delta = aocRound2(removed - weightCredit(op.id, removed, (value) => op.delta - Math.max(0, value)));
    if (delta > 0) weighted.push({
      ...op, id: op.id + '-residual', delta, name: op.name + '·余阻', detail: '跨阶辅媒未能完全化解原有主副冲突'
    });
  }
  return weighted;
}

function settleMaterialResistance(params) {
  const { entries, quality, hasOccultInput, hasBothCoreSlots, rawScore, rawOperatorScore, severe, volatility, polarization } = params;
  const scaling = TIER_SCALING_TABLE[quality.tier - 1];
  const canTune = hasOccultInput && hasBothCoreSlots;
  const nonPolarScore = aocRound2(rawScore - (polarization ? polarization.dcDelta : 0));
  const aligned = canTune && !severe && nonPolarScore <= 0;
  const harmonySpan = polarization ? POLAR_HARMONY_SCORE : FULL_HARMONY_SCORE;
  const harmony = aligned ? aocClamp(-nonPolarScore / harmonySpan, 0, 1) : 0;
  const tameABRate = scaling.tameABMax * harmony * (polarization || volatility >= 4 ? 0.5 : 1);
  const auxExemptRate = aligned ? AUX_EXEMPT_RATE : (canTune && !severe && nonPolarScore > 0 ? 0.5 : 0);
  const materials = entries.map(({ slotKey, slotIndex, item }) => {
    const itemTier = getQualityInfo(item.quality).tier;
    const tier = TIER_SCALING_TABLE[itemTier - 1];
    const parsedMaterialDc = Number.isSafeInteger(item.parsedMaterialDc) ? item.parsedMaterialDc : null;
    const isAuxiliary = isAuxiliarySlot(slotKey);
    const eta = isAuxiliary ? auxiliaryOutputFactor(quality.tier, itemTier) : 1;
    const resistance = parsedMaterialDc == null ? tier.anchor : Math.max(0, parsedMaterialDc);
    return {
      slotKey,
      slotIndex,
      itemTier,
      parsedMaterialDc,
      source: parsedMaterialDc != null ? 'explicit' : (isAuxiliary ? 'uncalibrated' : 'anchor'),
      eta,
      resistance: isAuxiliary && parsedMaterialDc == null ? null : resistance,
      // Anchors estimate taming but only the protocol minimum can fund the floor.
      minimumResistance: parsedMaterialDc != null
        ? Math.max(0, parsedMaterialDc)
        : (isAuxiliary ? 0 : tier.minimumResistance),
      estimatedAdjustment: isAuxiliary
        ? (parsedMaterialDc == null ? 0 : Math.min(resistance, Math.round(resistance * auxExemptRate * eta)))
        : resistance * tameABRate
    };
  });
  const ab = materials.filter((m) => !isAuxiliarySlot(m.slotKey));
  const aux = materials.filter((m) => isAuxiliarySlot(m.slotKey));
  const sum = (items, key) => items.reduce((total, item) => total + item[key], 0);
  // Widen high-tier favorable operator output across reachable harmony span (polarized routes
  // structurally forfeit Golden Bridge and Sublimation/Distillation, leaving POLAR_HARMONY_SCORE).
  const ritualStrength = Math.max(1, -scaling.ritualCap / harmonySpan);
  const backlashRatio = severe || nonPolarScore > 0
    ? aocClamp(nonPolarScore / 4, severe ? 0.5 : 0, 1)
    : 0;
  const backlashDc = canTune && backlashRatio > 0
    ? Math.round(materials.reduce((total, m) => total + (m.itemTier >= 4 ?
      (m.resistance ?? TIER_SCALING_TABLE[m.itemTier - 1].anchor) * (m.itemTier + 2) / 32 : 0), 0) * backlashRatio)
    : 0;
  const ritualRaw = (nonPolarScore < 0
    ? -Math.round(-nonPolarScore * ritualStrength)
    : Math.round(nonPolarScore)) + (polarization ? polarization.dcDelta : 0) + backlashDc;
  const abTame = Math.round(sum(ab, 'estimatedAdjustment'));
  const auxExempt = sum(aux, 'estimatedAdjustment');
  const ritualDcMod = aocClamp(ritualRaw, scaling.ritualCap, scaling.backlashCap);
  const coreDcBefore = quality.baseDc + sum(ab, 'minimumResistance');
  const materialDcBefore = coreDcBefore + sum(aux, 'minimumResistance');
  const coreBudget = Math.max(0, coreDcBefore - scaling.finalDcFloor);
  const preFloorMod = ritualDcMod - abTame - auxExempt;
  // C/D resistance pays only for its own exemption, never for extra core reductions.
  const minDcMod = Math.max(-Math.min(coreBudget, -scaling.ritualCap + abTame) - auxExempt,
    Math.min(0, scaling.finalDcFloor - materialDcBefore));
  // If the unmodified DC itself falls short (e.g. a blueprint with off-tier inputs),
  // apply the hard floor at settlement, not as an occult backlash on a neutral recipe.
  const dcMod = Math.max(preFloorMod, minDcMod) || 0;
  const rawDcMod = ritualRaw - abTame - auxExempt;
  const estimatedFinalDc = quality.baseDc + materials.reduce((total, m) =>
    total + (m.resistance ?? 0), 0) + dcMod;
  return {
    dcMod,
    rawDcMod,
    minDcMod,
    maxDcMod: scaling.backlashCap,
    dcFloor: scaling.finalDcFloor,
    finalDcFloor: scaling.finalDcFloor,
    wasClamped: ritualRaw !== ritualDcMod || dcMod !== preFloorMod,
    clampNote: dcMod !== preFloorMod ? quality.id + '保底护栏：本盘最多降至 DC ' + dcMod
      : ritualRaw < scaling.ritualCap ? quality.id + '仪式护栏：最多降至 DC ' + scaling.ritualCap
        : ritualRaw > scaling.backlashCap ? quality.id + '反噬护栏：封顶 DC +' + scaling.backlashCap : null,
    dcBreakdown: {
      rawOperatorScore,
      rawScore,
      nonPolarScore,
      backlashRatio,
      ritualDcMod,
      backlashDc,
      harmony,
      tameABRate,
      abTameDc: abTame,
      auxCalibratedExemptDc: auxExempt,
      auxExemptRate,
      auxUncalibratedSlots: auxExemptRate > 0 ? aux.filter((m) => m.parsedMaterialDc == null)
        .filter((m) => m.itemTier > 1)
        .map(({ slotKey, slotIndex, eta }) => {
          const exemptRate = aocRound2(auxExemptRate * eta);
          const exemptPercent = Math.round(exemptRate * 100);
          return { slotKey, slotIndex, eta, exemptPercent, exemptRate };
        })
        .filter((m) => m.exemptPercent > 0) : [],
      floorAdjustmentDc: dcMod - preFloorMod,
      estimatedFinalDc: Math.max(scaling.finalDcFloor, estimatedFinalDc),
      conservativeFinalDc: Math.max(scaling.finalDcFloor, materialDcBefore + dcMod),
      materials
    }
  };
}

function evaluateCraftingReaction(input) {
  return evaluateReactionPass(input, false);
}

function evaluateReactionPass(input, modifiersOnly) {
  const disciplineId = (input && input.discipline && CRAFT_DISCIPLINES[input.discipline])
    ? input.discipline
    : 'alchemy';
  const discipline = CRAFT_DISCIPLINES[disciplineId];
  const craftTier = input && input.craftTier === 'semi' ? 'semi' : 'final';
  const slots = (input && input.slots) || {};
  const skyContext = (input && input.skyContext) || null;
  const openSkyWindow = Boolean(input && input.openSkyWindow);
  const quantity = Math.max(1, parseInt(input && input.quantity, 10) || 1);
  const hasBlueprint = Boolean(input && input.hasBlueprint);
  const hasVerifiedSelfRecipe = Boolean(input && input.hasVerifiedSelfRecipe);
  const actorStats = (input && input.actorStats) || null;
  const craftCredentials = (input && input.craftCredentials) || null;
  const actorGrimoire = (input && input.actorGrimoire) || null;
  const alchemySolvent = input && input.alchemySolvent === 'oil' ? 'oil' : 'water';

  const entries = collectSlotEntries(slots, disciplineId);
  const primaryList = normalizeSlotItems(slots.primary).filter((it) => it && it.profile);
  const secondaryList = normalizeSlotItems(slots.secondary).filter((it) => it && it.profile);
  const mediumList = normalizeSlotItems(slots.medium).filter((it) => it && it.profile);
  const catalystList = normalizeSlotItems(slots.catalyst).filter((it) => it && it.profile);

  const primary = primaryList[0] || null;
  const secondary = secondaryList[0] || null;
  const medium = mediumList[0] || null;
  const catalyst = catalystList[0] || null;

  // Determine requested target quality & multi-item same-quality dual-material iron law (Rule D)
  const primaryQ = primary ? (primary.quality || '普通') : '普通';
  const secondaryQ = secondary ? (secondary.quality || primaryQ) : null;
  const requestedQuality = (input && input.targetQuality) || primaryQ;
  const requestedTier = getQualityInfo(requestedQuality).tier;
  const primaryTier = getQualityInfo(primaryQ).tier;

  const abcPool = [...primaryList, ...secondaryList, ...mediumList];
  const qualifiedDistinctBaseIds = new Set();
  for (let i = 0; i < abcPool.length; i++) {
    const it = abcPool[i];
    if (getQualityInfo(it.quality || '普通').tier >= requestedTier) {
      qualifiedDistinctBaseIds.add(resolveBaseProfileId(it));
    }
  }
  const hasBothCoreSlots = Boolean(primary && secondary);
  const sameQualityMet = (hasBlueprint || hasVerifiedSelfRecipe)
    ? true
    : (hasBothCoreSlots && primaryTier >= requestedTier && qualifiedDistinctBaseIds.size >= 2);

  let effectiveQuality = requestedQuality;
  let downgradeWarning = null;
  if (!hasBothCoreSlots) {
    downgradeWarning = '半成品/成品需至少投入主材与副材各 1 份，否则无法完整触发配伍。';
  } else if (!sameQualityMet) {
    const lowerQ = getLowerQuality(primaryQ, secondaryQ);
    effectiveQuality = lowerQ !== requestedQuality ? lowerQ : downgradeQualityByOne(requestedQuality);
    downgradeWarning = '同品质投入物不足 2 种不同基底材料（主材[' + primaryQ + '] / 副材[' + secondaryQ + ']）：按原版协议产出品质将自动降级为[' + effectiveQuality + ']';
  }

  const effectiveQualityInfo = getQualityInfo(effectiveQuality);

  // Check [史诗]+ controlled material license requirement
  const controlledItems = entries
    .filter((e) => getQualityInfo(e.item.quality || '普通').controlled)
    .map((e) => (e.item.displayName || e.item.profile.name) + '(' + (e.item.quality || '史诗') + ')');
  const controlledLicenseWarning = (effectiveQualityInfo.controlled || controlledItems.length > 0)
    ? '涉及[史诗]+ 管制材料或目标品质（' + (controlledItems.join('、') || effectiveQuality) + '），按原版协议需确认协会/公会管制许可与徽记前置。'
    : null;

  // Check blueprint / verified self-recipe batch restriction
  const effectiveQuantity = (craftTier === 'final' && !hasBlueprint && !hasVerifiedSelfRecipe) ? 1 : quantity;
  const blueprintWarning = (craftTier === 'final' && quantity > 1 && !hasBlueprint && !hasVerifiedSelfRecipe)
    ? '无对应图纸或已认证自研秘方时，成品强制单件制作（已按 1 件计算）。'
    : null;

  // Aggregate TriPrima & Field with multi-item decay & cross-slot dedup (Section 6.3 Rules A/B/C)
  let sumS = 0;
  let sumM = 0;
  let sumL = 0;
  let tempWeightedSum = 0;
  let fluxWeightedSum = 0;
  let totalFieldWeight = 0;
  let dryPenaltyReduction = 0;
  let hasPreprocessed = false;

  const seenBaseProfileIds = new Map(); // baseProfileId -> first slotKey
  const starBaseIdMap = new Map(); // starName -> Set(baseProfileId)
  const starInfoSet = new Map(); // starName -> StarLexiconEntry
  const luminarySet = new Set();
  const primarySecondaryStars = new Set();
  const catalystStars = new Set();
  const distinctOccultBaseIds = new Set();
  const slotAgg = {
    primary: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    secondary: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    medium: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] },
    catalyst: { s: 0, m: 0, l: 0, temp: 0, flux: 0, w: 0, leadLum: null, leadStar: null, stars: [] }
  };

  let craftLossDelta = 0;
  let starTraitsTriggered = [];

  for (let i = 0; i < entries.length; i++) {
    const e = entries[i];
    const { slotKey, slotIndex, slotCount, item } = e;
    const p = item.profile;
    const isPlain = p.domain === 'plain';
    const baseId = resolveBaseProfileId(item);

    const firstSlot = seenBaseProfileIds.get(baseId);
    const isCrossSlotDuplicate = Boolean(firstSlot && firstSlot !== slotKey);
    if (!firstSlot) seenBaseProfileIds.set(baseId, slotKey);

    const slotBaseW = SLOT_WEIGHTS[slotKey] || 0.75;
    const gamma = IN_SLOT_GAMMA[Math.min(slotIndex, IN_SLOT_GAMMA.length - 1)] || 0.30;
    const denom = 1 + 0.35 * Math.max(0, slotCount - 1);
    const useQty = Math.max(1, parseInt(item.useQty || 1, 10) || 1);
    const doseFactor = 1 + 0.10 * Math.min(2, Math.log2(useQty));
    const dupAttenuation = isCrossSlotDuplicate ? 0.20 : 1.0;

    let plantFactor = 1.0;
    const stars = isPlain ? [] : (Array.isArray(p.stars) ? p.stars : []);
    if (!isPlain && p.domain === 'plant' && stars.some((st) => st.starName === '青月')) {
      plantFactor = 1.15;
    }

    const effW = (slotBaseW * gamma / denom) * doseFactor * dupAttenuation * plantFactor;

    const tp = isPlain ? { sulfur: 0, mercury: 0, salt: 0 } : (p.triPrima || { sulfur: 0, mercury: 0, salt: 0 });
    const fld = getProfileField(p);

    const addS = tp.sulfur * effW;
    const addM = tp.mercury * effW;
    const addL = tp.salt * effW;

    sumS += addS;
    sumM += addM;
    sumL += addL;

    if (!isPlain) {
      distinctOccultBaseIds.add(baseId);
      tempWeightedSum += fld.temp * effW;
      fluxWeightedSum += fld.flux * effW;
      totalFieldWeight += effW;

      const agg = slotAgg[slotKey];
      agg.s += addS;
      agg.m += addM;
      agg.l += addL;
      agg.temp += fld.temp * effW;
      agg.flux += fld.flux * effW;
      agg.w += effW;
      if (!agg.leadStar && stars[0]) {
        agg.leadStar = stars[0].starName;
        agg.leadLum = stars[0].luminary;
      }
      for (let j = 0; j < stars.length; j++) {
        agg.stars.push(stars[j]);
      }
    }

    if (item.preprocessMeta && item.preprocessMeta.applied) {
      hasPreprocessed = true;
      dryPenaltyReduction = Math.max(dryPenaltyReduction, item.preprocessMeta.dryPenaltyReduction || 0.15);
    }

    for (let j = 0; j < stars.length; j++) {
      const st = stars[j];
      const info = getStarInfo(st.starName);
      luminarySet.add(st.luminary);
      if (info) starInfoSet.set(st.starName, info);
      // Cross-slot duplicate same baseProfileId MUST NOT count toward star resonance
      if (!isCrossSlotDuplicate) {
        if (!starBaseIdMap.has(st.starName)) {
          starBaseIdMap.set(st.starName, new Set());
        }
        starBaseIdMap.get(st.starName).add(baseId);
      }
      if (slotKey === 'primary' || slotKey === 'secondary') {
        primarySecondaryStars.add(st.starName);
      }
      if (slotKey === 'catalyst') {
        catalystStars.add(st.starName);
      }
    }
  }

  // Finalize per-slot weighted temp/flux
  const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < slotKeys.length; i++) {
    const a = slotAgg[slotKeys[i]];
    if (a.w > 0) {
      a.temp = aocRound2(a.temp / a.w);
      a.flux = aocRound2(a.flux / a.w);
    }
  }

  const count = entries.length;
  const occultEntryCount = entries.filter((e) => e.item.profile.domain !== 'plain').length;
  const hasOccultInput = occultEntryCount > 0;
  const totalTri = aocRound2(sumS + sumM + sumL);
  const sulfurRatio = totalTri > 0 ? aocRound2(sumS / totalTri) : 0;
  const mercuryRatio = totalTri > 0 ? aocRound2(sumM / totalTri) : 0;
  const saltRatio = totalTri > 0 ? aocRound2(sumL / totalTri) : 0;
  const avgTemp = totalFieldWeight > 0 ? aocRound2(tempWeightedSum / totalFieldWeight) : 0;
  const avgFlux = totalFieldWeight > 0 ? aocRound2(fluxWeightedSum / totalFieldWeight) : 0;

  const operators = [];
  let volatility = 0;
  let isInverted = false;
  let isSwappedAB = false;
  let isDryStagnant = false;
  let isThermalClash = false;
  let isThermalSublimated = false;
  let isCookingTaboo = false;
  let hasOverload = false;
  let hasGoldenBridge = false;
  let polarization = null;
  let mutationKind = hasOccultInput ? 'CONJUNCTION' : 'PLAIN';
  let directedSubstate = null;

  // Compute A -> B directed gradients
  const hasA = slotAgg.primary.w > 0;
  const hasB = slotAgg.secondary.w > 0;
  let deltaTemp = (hasA && hasB) ? aocRound2(slotAgg.secondary.temp - slotAgg.primary.temp) : 0;
  let deltaFlux = (hasA && hasB) ? aocRound2(slotAgg.secondary.flux - slotAgg.primary.flux) : 0;
  const spanT = (hasA && hasB) ? aocRound2(Math.abs(deltaTemp)) : 0;
  const spanF = (hasA && hasB) ? aocRound2(Math.abs(deltaFlux)) : 0;

  // Evaluate Sky & v5.280 Ephemeris Matrix early (provides clockHarmonize and sky modifiers)
  const starNameSet = new Set(starInfoSet.keys());
  const skyEval = hasOccultInput
    ? evaluateSkyMatrix({
        skyContext,
        openSkyWindow,
        luminarySet,
        starNameSet,
        primarySecondaryStars,
        catalystStars,
        entries,
        disciplineId,
        avgTemp,
        alchemySolvent
      })
    : { mods: [], skyVolDelta: 0, skyLossDelta: 0, clockHarmonize: false, matrixLabel: null, sheltered: true };

  const skyModifiers = skyEval.mods;
  volatility += skyEval.skyVolDelta;

  if (count > 0 && hasOccultInput) {
    // 1) Determine 7x7 Phase Mutation from Slot A (Matrix) & Slot B (Intruder)
    const lumA = slotAgg.primary.leadLum;
    const lumB = slotAgg.secondary.leadLum;
    const starAInfo = getStarInfo(slotAgg.primary.leadStar);
    const starBInfo = getStarInfo(slotAgg.secondary.leadStar);

    mutationKind = lookupLuminaryPairPhase(lumA, lumB);
    const shell = getDisciplineShell(disciplineId);
    const tensionWord = shell.tensionLabel || '炉压';
    const phaseMeta = resolvePhaseMetaForDiscipline(mutationKind, disciplineId);

    // D Slot [主客换位] via 双子星 flips (deltaTemp, deltaFlux) before directed evaluation
    const hasGeminiInD = slotAgg.catalyst.stars.some((st) => {
      const info = getStarInfo(st.starName);
      return Boolean(info && info.swapABCapable);
    });
    if (hasGeminiInD && hasA && hasB) {
      isSwappedAB = true;
      deltaTemp = aocRound2(-deltaTemp);
      deltaFlux = aocRound2(-deltaFlux);
      operators.push({
        id: 'gemini-swap-ab',
        name: '双子主客换位',
        delta: 0,
        category: 'operator',
        detail: '槽位 D 双子星倒转主副张量梯度，令客相反客为主'
      });
      starTraitsTriggered.push('主客换位');
    }

    // 2) C Slot Differential Bridge vs Over-Dilution
    const hasC = slotAgg.medium.w > 0;
    const abMinT = Math.min(slotAgg.primary.temp, slotAgg.secondary.temp);
    const abMaxT = Math.max(slotAgg.primary.temp, slotAgg.secondary.temp);
    const cInBetweenTemp = hasC && slotAgg.medium.temp >= (abMinT - 0.5) && slotAgg.medium.temp <= (abMaxT + 0.5);
    const abTotal = slotAgg.primary.s + slotAgg.primary.m + slotAgg.primary.l +
      slotAgg.secondary.s + slotAgg.secondary.m + slotAgg.secondary.l;
    const abS = slotAgg.primary.s + slotAgg.secondary.s;
    const abM = slotAgg.primary.m + slotAgg.secondary.m;
    const abL = slotAgg.primary.l + slotAgg.secondary.l;
    const abMRatio = abTotal > 0 ? abM / abTotal : 0;
    const minPrimaVal = Math.min(abS, abM, abL);
    const cFillsWeakest = hasC && (
      (minPrimaVal === abS && slotAgg.medium.s >= 0.45) ||
      (minPrimaVal === abM && slotAgg.medium.m >= 0.45) ||
      (minPrimaVal === abL && slotAgg.medium.l >= 0.45)
    );
    const cHasBridgeLum = slotAgg.medium.stars.some(
      (st) => st.luminary === 'mercury' || st.luminary === 'jupiter' || st.luminary === 'venus'
    );

    const thermalBufferReduction = (starInfoSet.has('苍冕星') ? 1 : 0) + (skyEval.clockHarmonize ? 1 : 0);
    const effectiveSpanT = Math.max(0, aocRound2(spanT - thermalBufferReduction * 0.8));
    const isHighTension = mutationKind === 'SUBLIMATION' || effectiveSpanT >= 3.5 || spanF >= 3.5;

    if (isHighTension) {
      if (hasC && (cInBetweenTemp || cFillsWeakest || cHasBridgeLum)) {
        isThermalSublimated = true;
        mutationKind = 'SUBLIMATION';
        const subMeta = resolvePhaseMetaForDiscipline('SUBLIMATION', disciplineId);
        operators.push({
          id: 'phase-sublimation-bridge',
          name: '相变·' + subMeta.name,
          delta: -2,
          category: 'phase',
          detail: '槽位 C ' + shell.slots.medium.title + '化解张力（温差 ' + spanT + ' / 熵差 ' + spanF + '），化克为生'
        });
        volatility += 1;
      } else {
        isThermalClash = true;
        operators.push({
          id: 'phase-thermal-clash',
          name: '寒热熵流激突',
          delta: 3,
          category: 'phase',
          detail: '主副张力过大（温差 ' + spanT + ' / 熵差 ' + spanF + '）且缺 C 槽中和桥接，' + tensionWord + '陡升'
        });
        volatility += 3;
      }
    } else if (hasA && hasB) {
      operators.push({
        id: 'phase-' + mutationKind.toLowerCase(),
        name: '相变·' + phaseMeta.name,
        delta: phaseMeta.baseDc,
        category: 'phase',
        detail: (LUMINARIES[lumA] ? LUMINARIES[lumA].name : '') + '基底 -> ' +
          (LUMINARIES[lumB] ? LUMINARIES[lumB].name : '') + '客相：' + phaseMeta.motif
      });
      volatility += phaseMeta.baseVol;

      // Over-dilution penalty when adding pure mercury/water C to already smooth high-mercury A+B
      if (hasC && spanT <= 1.5 && abMRatio >= 0.45 && slotAgg.medium.m >= 0.5 && slotAgg.medium.s < 0.2 && slotAgg.medium.l < 0.2) {
        const diluteName = disciplineId === 'forging'
          ? '过淬软刃'
          : (disciplineId === 'cooking' ? '汤宽味寡' : (disciplineId === 'tailoring' ? '浸染过滑' : '过稀冲淡'));
        const diluteDetail = disciplineId === 'forging'
          ? '胚骨本已柔韧低张力，过量淬冷媒反致刃口偏软'
          : (disciplineId === 'cooking'
            ? '食材底味本已清润柔和，再添纯清汤反致鲜味寡淡'
            : (disciplineId === 'tailoring'
              ? '布面丝性本已柔顺低张力，过量浸染反致锁边发滑'
              : '主副配伍本已柔润低张力，再灌纯灵媒反致药性冲淡'));
        operators.push({
          id: 'medium-over-dilution',
          name: diluteName,
          delta: 1,
          category: 'operator',
          detail: diluteDetail
        });
      }
    }

    // 3) Directed A -> B Substate (breaks A/B symmetry!)
    if (hasA && hasB) {
      const matrixTag = (starAInfo ? starAInfo.starName : (lumA || '主')) + '->' + (starBInfo ? starBInfo.starName : (lumB || '副'));
      if (deltaTemp >= 2.2) {
        directedSubstate = {
          id: 'cold-core-fire',
          label: '寒髓蓄焰',
          vector: matrixTag,
          note: '寒底锁住烈火客相，内敛蓄爆、触之惊雷'
        };
        volatility += 1;
        operators.push({
          id: 'directed-cold-core-fire',
          name: '有向·寒髓蓄焰',
          delta: 0,
          category: 'directed',
          detail: 'A 槽寒底包裹 B 槽烈焰（ΔTemp=' + deltaTemp + '），内蓄高爆张力'
        });
      } else if (deltaTemp <= -2.2) {
        directedSubstate = {
          id: 'quench-shatter',
          label: '骤冷惊裂',
          vector: matrixTag,
          note: '烈火底座骤浇极寒，锋锐易碎、寒芒刺骨'
        };
        volatility += 2;
        operators.push({
          id: 'directed-quench-shatter',
          name: '有向·骤冷惊裂',
          delta: 1,
          category: 'directed',
          detail: 'A 槽炽底骤遇 B 槽极寒（ΔTemp=' + deltaTemp + '），急冷脆裂增难'
        });
      } else if (deltaFlux >= 2.0) {
        directedSubstate = {
          id: 'calm-stirred',
          label: '静水惊澜',
          vector: matrixTag,
          note: '稳态母相被高熵客相惊醒，灵韵涌动外发'
        };
        volatility += 1;
      } else if (deltaFlux <= -2.0) {
        const tameVerb = disciplineId === 'forging'
          ? '锤息归稳'
          : (disciplineId === 'cooking' ? '火候归稳' : (disciplineId === 'tailoring' ? '走梭归稳' : '控火转稳'));
        directedSubstate = {
          id: 'chaos-tamed',
          label: '驭狂归律',
          vector: matrixTag,
          note: '躁动母相被精密客相驯服收束，' + tameVerb
        };
        operators.push({
          id: 'directed-chaos-tamed',
          name: '有向·驭狂归律',
          delta: -1,
          category: 'directed',
          detail: 'B 槽精密低熵驯服 A 槽躁动母相（ΔFlux=' + deltaFlux + '），' + tameVerb
        });
      } else {
        directedSubstate = {
          id: 'matrix-' + (starAInfo ? starAInfo.starTrait : 'steady'),
          label: (starAInfo ? starAInfo.traitLabel : '母相定型') + '承底',
          vector: matrixTag,
          note: '以' + (starAInfo ? starAInfo.starName : '主材') + '为母相骨架牵引客相入器'
        };
      }
    }

    // 4) Narrowed TriPrima Golden Bridge (-2) vs Dry Stagnation (+2)
    const bridgeBonus = starInfoSet.has('钟摆星') ? 0.07 : 0;
    const inGoldenBand =
      sumS >= 0.6 && sumM >= 0.6 && sumL >= 0.6 &&
      sulfurRatio >= (0.26 - bridgeBonus * 0.5) && sulfurRatio <= (0.44 + bridgeBonus * 0.5) &&
      mercuryRatio >= (0.26 - bridgeBonus) && mercuryRatio <= (0.44 + bridgeBonus) &&
      saltRatio >= (0.22 - bridgeBonus * 0.5) && saltRatio <= (0.42 + bridgeBonus * 0.5);

    if (inGoldenBand) {
      hasGoldenBridge = true;
      operators.push({
        id: 'triprima-harmony',
        name: '三原素圆融',
        delta: -2,
        category: 'operator',
        detail: '硫(' + Math.round(sulfurRatio * 100) + '%)·汞(' + Math.round(mercuryRatio * 100) + '%)·盐(' + Math.round(saltRatio * 100) + '%)落入' + shell.goldenBandTitle + '均衡区间'
      });
    } else if (sumS >= 0.8 && sumL >= 0.8 && sumM < Math.max(0.05, 0.25 - dryPenaltyReduction * 0.2)) {
      isDryStagnant = true;
      volatility += 1;
      const dryName = disciplineId === 'forging'
        ? '脆硬拒锻'
        : (disciplineId === 'cooking' ? '干柴涩口' : (disciplineId === 'tailoring' ? '僵涩起毛' : '干涸滞涩'));
      const dryDetail = disciplineId === 'forging'
        ? '烈火与硬矿缺乏韧脉牵引，铁胚脆硬难延'
        : (disciplineId === 'cooking'
          ? '烈味与重底缺乏鲜汤润泽，锅底干柴涩口'
          : (disciplineId === 'tailoring'
            ? '灼丝与硬衬缺乏柔丝牵引，布面僵涩滞针'
            : '烈硫与死盐缺乏灵汞牵引，炉底干涩难融'));
      operators.push({
        id: 'dry-stagnant',
        name: dryName,
        delta: 2,
        category: 'operator',
        detail: dryDetail
      });
    }

    // 5) 6 Extreme Single-Slot Polarization Routes (Section 3.2: ratio >= 62% & totalTri >= 1.8)
    if (totalTri >= 1.8) {
      let rawPolar = null;
      if (sulfurRatio >= 0.62) {
        rawPolar = avgFlux <= 0.5
          ? POLARIZATION_ROUTES.pure_saint_sulfur
          : POLARIZATION_ROUTES.raging_cataclysm_sulfur;
      } else if (mercuryRatio >= 0.62) {
        rawPolar = avgFlux > 0
          ? POLARIZATION_ROUTES.flux_phantom_mercury
          : POLARIZATION_ROUTES.law_equilibrium_mercury;
      } else if (saltRatio >= 0.62) {
        rawPolar = avgTemp <= -1.0
          ? POLARIZATION_ROUTES.abyssal_dead_salt
          : POLARIZATION_ROUTES.vital_living_salt;
      }
      if (rawPolar) {
        const discFlavor = (rawPolar.flavorByDiscipline && rawPolar.flavorByDiscipline[disciplineId]) || rawPolar.flavor;
        polarization = { ...rawPolar, flavor: discFlavor, masteryShift: TIER_SCALING_TABLE[effectiveQualityInfo.tier - 1].masteryShift };
        operators.push({
          id: 'polar-' + polarization.id,
          name: '偏科·' + polarization.name,
          delta: polarization.dcDelta,
          category: 'polarization',
          detail: '单原素极化突破 62% 警戒线：' + polarization.flavor + '（' + tensionWord + ' +' + polarization.volDelta + '）'
        });
        volatility += polarization.volDelta;
      }
    }

    // 6) Star Resonance (strictly requires >= 2 DISTINCT baseProfileIds!) vs Overload vs Clutter
    const sharedDistinctStars = [];
    starBaseIdMap.forEach((baseSet, starName) => {
      if (baseSet.size >= 2) {
        sharedDistinctStars.push(starName);
      }
    });

    const allMarsOnly = distinctOccultBaseIds.size >= 3 && luminarySet.size === 1 && luminarySet.has('mars');
    const allSaturnOnly = distinctOccultBaseIds.size >= 3 && luminarySet.size === 1 && luminarySet.has('saturn');
    if (allMarsOnly || allSaturnOnly) {
      hasOverload = true;
      volatility += 2;
      operators.push({
        id: 'luminary-overload',
        name: '偏亢过载',
        delta: 3,
        category: 'operator',
        detail: distinctOccultBaseIds.size + ' 种投入物全堆' + (allMarsOnly ? '火曜' : '土曜') + '且无异曜牵制，' + tensionWord + '骤升'
      });
    } else if (sharedDistinctStars.length > 0) {
      operators.push({
        id: 'star-resonance',
        name: '同星叠奏',
        delta: -1,
        category: 'operator',
        detail: '不同基底投入物共享【' + sharedDistinctStars[0] + '】星位，权能纯度凝聚'
      });
    }

    // Anti-kitchen-sink clutter penalty (Section 6.3 Rule C)
    const cHasMercuryPrimary = slotAgg.medium.stars.some((st) => st.luminary === 'mercury');
    if (distinctOccultBaseIds.size >= 5 && luminarySet.size >= 5 && !cHasMercuryPrimary) {
      const clutterName = disciplineId === 'forging'
        ? '矿性驳杂'
        : (disciplineId === 'cooking' ? '串味驳杂' : (disciplineId === 'tailoring' ? '纹路芜杂' : '药性芜杂'));
      operators.push({
        id: 'occult-clutter',
        name: clutterName,
        delta: 2,
        category: 'operator',
        detail: '投入 5 种以上横跨 5 曜的杂糅原料且 C 槽无水曜统合，气机驳杂'
      });
      volatility += 1;
      craftLossDelta += 15;
    }

    // 7) Slot D Catalyst Operators (渊瞳/紫魄 Mirror Inversion & 余烬封锚)
    if (catalystList.length > 0) {
      const catHasAbyssMirror = slotAgg.catalyst.stars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.abyssMirror);
      });
      const catText = catalystList.map((c) =>
        (c.profile.essenceHead || '') + ' ' + (c.profile.aspectKeywords || []).join(' ') + ' ' + (c.profile.occultRaw || '')
      ).join(' ');
      const catHasInvertWord = INVERSION_KEYWORD_RE.test(catText);

      if (catHasAbyssMirror || (catHasInvertWord && !isSwappedAB)) {
        isInverted = true;
        volatility += 1;
        operators.push({
          id: 'mirror-inversion',
          name: '渊瞳镜翻',
          delta: 2,
          category: 'operator',
          detail: '引星催化引发极性暗面镜像翻转，权能向逆向词库折射'
        });
      }

      const catHasEmberSeal = slotAgg.catalyst.stars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.emberSeal);
      });
      if (catHasEmberSeal) {
        operators.push({
          id: 'catalyst-ember-seal',
          name: '余烬封锚',
          delta: 1,
          category: 'operator',
          detail: '槽位 D 锁死挥发损耗（后台品相损耗大幅降低）'
        });
        craftLossDelta -= 15;
        starTraitsTriggered.push('余烬封锚');
      }
    }

    // 8) 26-Star Individual Passive Traits (distinct star fingerprints in action)
    if (starAInfo && starAInfo.primaryAnchorCalm) {
      volatility = Math.max(0, volatility - 1);
      starTraitsTriggered.push('苍帝稳底');
    }
    if (starInfoSet.has('守望星') && luminarySet.has('mars')) {
      volatility = Math.max(0, volatility - 1);
      starTraitsTriggered.push('守望镇火');
    }
    if (starInfoSet.has('前刻星')) {
      volatility += 1;
      starTraitsTriggered.push('前刻先兆');
    }
    if (starInfoSet.has('银侍星') && (slotAgg.medium.stars.some((s) => s.starName === '银侍星') || slotAgg.catalyst.stars.some((s) => s.starName === '银侍星'))) {
      starTraitsTriggered.push('银侍折射');
    }
    if (starInfoSet.has('月坠') && disciplineId === 'alchemy' && alchemySolvent === 'water') {
      craftLossDelta -= 10;
      starTraitsTriggered.push('月坠清露');
    }
    if (starInfoSet.has('老银色星环') && disciplineId === 'forging') {
      craftLossDelta -= 10;
      starTraitsTriggered.push('星环定脉');
    }
    if (starInfoSet.has('后刻星')) {
      craftLossDelta -= 12;
      starTraitsTriggered.push('后刻锁效');
    }
    if (starInfoSet.has('长明星')) {
      craftLossDelta -= 6;
      starTraitsTriggered.push('长明余温');
    }

    // 9) Discipline Law (Section 3.1: NO free +1 handouts; enforce violations only!)
    if (disciplineId === 'cooking') {
      const hasTabooStar = entries.some((e) =>
        (e.item.profile.stars || []).some((st) => {
          const info = getStarInfo(st.starName);
          return Boolean(info && info.tabooInCooking);
        })
      );
      if (hasTabooStar) {
        isCookingTaboo = true;
        volatility += 2;
        operators.push({
          id: 'discipline-cooking-taboo',
          name: '禁忌入膳',
          delta: 4,
          category: 'discipline',
          detail: '误投渊瞳星/紫魄星腐毒死寂之材入菜，锅气剧烈反噬'
        });
      } else if ((luminarySet.has('venus') || luminarySet.has('jupiter')) && Math.abs(avgTemp) <= 1.6) {
        operators.push({
          id: 'discipline-cooking',
          name: '烹饪膳食契合',
          delta: -1,
          category: 'discipline',
          detail: '丰饶金木与温润火候相合，汤气醇厚入味'
        });
      }
    } else if (disciplineId === 'forging') {
      if (sumS < 0.2 && sumL < 0.2 && sumM >= 0.8) {
        operators.push({
          id: 'discipline-forging-no-body',
          name: '锻炉无骨',
          delta: 2,
          category: 'discipline',
          detail: '锻造全为流汞之水而缺硫火与盐骨，难以锤炼成形'
        });
      } else if ((luminarySet.has('mars') || luminarySet.has('sun')) && luminarySet.has('saturn')) {
        operators.push({
          id: 'discipline-forging',
          name: '锻造刚火淬骨',
          delta: -1,
          category: 'discipline',
          detail: '烈火锻胚配以寒盐淬骨，契合锻造铁砧之道'
        });
      }
    } else if (disciplineId === 'alchemy') {
      if (sumM < 0.15 && totalTri >= 1.5 && !isDryStagnant) {
        operators.push({
          id: 'discipline-alchemy-dry',
          name: '缺媒难溶',
          delta: 1,
          category: 'discipline',
          detail: '炼金全炉几无灵汞媒介，药液难以融合'
        });
      } else if (mercuryRatio >= 0.25 && mercuryRatio <= 0.45 && !isThermalClash) {
        operators.push({
          id: 'discipline-alchemy',
          name: '炼金汞媒契合',
          delta: -1,
          category: 'discipline',
          detail: '黄金灵汞充盈稳定，最宜坩埚精馏与溶剂萃取'
        });
      }
    } else if (disciplineId === 'tailoring') {
      if (avgTemp >= 2.2 && !luminarySet.has('saturn') && !luminarySet.has('mercury')) {
        operators.push({
          id: 'discipline-tailoring-scorch',
          name: '炽焰焦线',
          delta: 2,
          category: 'discipline',
          detail: '织造炉温过烈且无冷盐/水媒护丝，极易焦断经纬'
        });
        volatility += 1;
      } else if (luminarySet.has('moon') || luminarySet.has('venus') || luminarySet.has('jupiter')) {
        operators.push({
          id: 'discipline-tailoring',
          name: '裁缝经纬契合',
          delta: -1,
          category: 'discipline',
          detail: '月华柔丝与草木韧缕交织，契合织机纺线之道'
        });
      }
    }

    // 10) Mastered Primary Material Craftsmanship (-1 DC when primary reaches Lv.2 通晓)
    if (primary && actorGrimoire) {
      const effectiveArtisanTier = (craftCredentials && craftCredentials.byDiscipline && craftCredentials.byDiscipline[disciplineId])
        ? craftCredentials.byDiscipline[disciplineId].tier
        : (actorStats && Number.isFinite(actorStats.lifeTier) ? actorStats.lifeTier : 1);
      const primProf = computeMaterialProficiency(primary, primary.quality, actorGrimoire, effectiveArtisanTier);
      if (primProf.level >= 2) {
        const masteredName = disciplineId === 'forging'
          ? '熟砧知铁'
          : (disciplineId === 'cooking' ? '熟灶知味' : (disciplineId === 'tailoring' ? '熟手顺针' : '熟手控火'));
        const masteredAction = disciplineId === 'forging'
          ? '落锤淬火拿捏自如'
          : (disciplineId === 'cooking' ? '火候调味拿捏自如' : (disciplineId === 'tailoring' ? '走针绷力拿捏自如' : '火候拿捏自如'));
        operators.push({
          id: 'proficiency-mastered-primary',
          name: masteredName,
          delta: -1,
          category: 'proficiency',
          detail: '主材「' + (primary.profile.name || primary.displayName) + '」已达通晓（Lv.2），' + masteredAction
        });
      }
    }
  }

  // Preprocess & high-pressure loss factors
  if (hasPreprocessed) craftLossDelta -= 8;
  const hasLockStar = Array.from(starInfoSet.values()).some((st) => st && st.lockEffect);
  if (hasLockStar) craftLossDelta -= 8;

  // Clamp volatility to [0, 6]
  volatility = hasOccultInput ? aocClamp(Math.round(volatility), 0, 6) : 0;
  if (isDryStagnant || volatility >= 4) craftLossDelta += 14;
  const volatilityProfile = resolveVolatilityProfile(volatility, disciplineId);

  if (modifiersOnly) return [...operators, ...skyModifiers];

  const baseDc = effectiveQualityInfo.baseDc;
  const targetTier = effectiveQualityInfo.tier;
  const rawModifiers = [...operators, ...skyModifiers];
  const auxiliaries = { medium: [], catalyst: [] };
  for (const { slotKey, item } of entries) {
    if (isAuxiliarySlot(slotKey) && item.profile.domain !== 'plain') {
      auxiliaries[slotKey].push({ item, eta: auxiliaryOutputFactor(targetTier, getQualityInfo(item.quality).tier) });
    }
  }
  const allModifiers = weightAuxiliaryOperators(rawModifiers, auxiliaries, (c, d) => evaluateReactionPass({
    ...input,
    slots: { ...slots, medium: c.map((part) => part.item), catalyst: d.map((part) => part.item) }
  }, true));
  const scoreModifiers = (list) => aocRound2(list.reduce((acc, op) => acc + op.delta, 0));
  const rawScore = scoreModifiers(allModifiers);
  const severe = isDryStagnant || isCookingTaboo || hasOverload || isThermalClash;
  const dcLedger = settleMaterialResistance({
    entries, quality: effectiveQualityInfo, hasOccultInput, hasBothCoreSlots, rawScore,
    rawOperatorScore: scoreModifiers(rawModifiers), severe, volatility, polarization
  });
  const { dcMod, rawDcMod, minDcMod } = dcLedger;

  const highTier = targetTier >= 4 && hasBothCoreSlots;
  const coreLead = (slotAgg.primary.stars || []).find((star) => star.tier === 'primary') || slotAgg.primary.stars[0];
  const leadStar = coreLead && coreLead.tier === 'primary' ? getStarInfo(coreLead.starName) : null;
  const refinementTier = craftTier === 'semi' && hasBothCoreSlots ? entries.reduce((tier, { slotKey, item }) => {
    if (slotKey !== 'primary' && slotKey !== 'secondary') return tier;
    const itemTier = getQualityInfo(item.quality).tier;
    return item.profile.domain !== 'plain' && (item.profile.stars || []).some((star) => star.tier === 'primary')
      ? Math.max(tier, Math.min(targetTier, itemTier)) : tier;
  }, 0) : 0;
  const masteryShifts = {
    polarization: polarization ? polarization.masteryShift : 0,
    refinement: refinementTier >= 4 ? -(refinementTier - 2) : 0,
    critical: !polarization && volatility >= 4 ? -2 : 0
  };
  const conservationStars = Array.from(starInfoSet.values())
    .filter((star) => star.lockEffect || star.emberSeal || CONSERVATION_STARS.has(star.starName))
    .map((star) => star.starName);
  const protection = highTier && volatility === 0 && !severe && conservationStars.length > 0 ? {
    stars: conservationStars,
    normalFailureLossRate: 0.25,
    naturalOne: craftTier === 'final' && targetTier >= 5 && hasGoldenBridge && rawScore <= 0 &&
      ['medium', 'catalyst'].every((slot) => auxiliaries[slot].length > 0 &&
        auxiliaries[slot].every(({ eta }) => eta === 1)) ? { rerolls: 1, trigger: 1 } : null
  } : null;
  let inscriptionAnchor = null;
  const isSkyModifier = (op) => op.category === 'sky' || op.category === 'tide';
  const appliedSkyModifiers = allModifiers.filter(isSkyModifier);
  const anchorEligible = highTier && !severe && dcLedger.dcBreakdown.nonPolarScore <= 0 &&
    leadStar && scoreModifiers(appliedSkyModifiers) < 0;
  if (anchorEligible) {
    // Re-evaluate the lead in isolation so a blessing earned solely by an unrelated C/D star
    // cannot mint a law for A. Compare against the same non-stellar weather conditions.
    const skyForLead = (includeLead) => evaluateSkyMatrix({
      skyContext, openSkyWindow, entries: entries.filter((e) => e.slotKey === 'primary'), disciplineId,
      alchemySolvent, avgTemp: getProfileField(primary.profile).temp,
      luminarySet: new Set(includeLead ? [leadStar.luminary] : []),
      starNameSet: new Set(includeLead ? [leadStar.starName] : []),
      primarySecondaryStars: new Set(includeLead ? [leadStar.starName] : []), catalystStars: new Set()
    });
    const ownSky = skyForLead(true);
    const genericSky = skyForLead(false);
    const actualSkyIds = new Set(appliedSkyModifiers.filter((op) => op.delta < 0).map((op) => op.id));
    const genericIds = new Set(genericSky.mods.map((op) => op.id));
    const matchingSky = ownSky.mods.find((op) => op.delta < 0 && actualSkyIds.has(op.id) && !genericIds.has(op.id));
    if (matchingSky) {
      inscriptionAnchor = { starName: leadStar.starName, theme: leadStar.traitLabel, skyLabel: matchingSky.name };
    }
  }

  // Silent Loss Profile (zero DC contamination!)
  const discCredentialTier = (craftCredentials && craftCredentials.byDiscipline && craftCredentials.byDiscipline[disciplineId])
    ? craftCredentials.byDiscipline[disciplineId].tier
    : null;
  const effectiveActorTier = discCredentialTier != null && discCredentialTier > 0
    ? discCredentialTier
    : (actorStats && Number.isFinite(actorStats.lifeTier) ? actorStats.lifeTier : effectiveQualityInfo.tier);

  const silentLoss = computeSilentLossProfile({
    disciplineId,
    targetQualityTier: effectiveQualityInfo.tier,
    effectiveActorTier,
    entries,
    actorGrimoire,
    skyLossDelta: skyEval.skyLossDelta,
    craftLossDelta
  });

  const proficiencyNarrative = entries.length > 0
    ? buildProficiencyNarrative(entries, actorGrimoire, effectiveActorTier, disciplineId)
    : '';

  // Dominant luminaries sorted by weighted appearance
  const lumCounts = {};
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item.profile.stars || [];
    const slotW = SLOT_WEIGHTS[entries[i].slotKey] || 0.75;
    for (let j = 0; j < stars.length; j++) {
      const lid = stars[j].luminary;
      lumCounts[lid] = (lumCounts[lid] || 0) + (stars[j].tier === 'primary' ? 1.0 : 0.7) * slotW;
    }
  }
  const dominantLuminaries = Object.keys(lumCounts)
    .sort((a, b) => lumCounts[b] - lumCounts[a])
    .map((id) => ({ id, name: LUMINARIES[id] ? LUMINARIES[id].name : id, weight: aocRound2(lumCounts[id]) }));

  const activeStarNames = Array.from(starInfoSet.keys());

  return {
    ready: count > 0,
    canProduce: hasBothCoreSlots,
    discipline,
    craftTier,
    quantity: effectiveQuantity,
    requestedQuantity: quantity,
    hasBlueprint,
    hasVerifiedSelfRecipe,
    entries,
    requestedQuality,
    effectiveQuality,
    baseDc,
    ...dcLedger,
    // Read-only transitional compatibility aliases (opposite sign: + = easier)
    legacyCheckBonus: -dcMod || 0,
    checkBonus: dcMod === 0 ? 0 : -dcMod,
    rawCheckBonus: rawDcMod === 0 ? 0 : -rawDcMod,
    maxPositiveBonus: Math.max(0, -minDcMod),
    sameQualityMet,
    downgradeWarning,
    controlledLicenseWarning,
    blueprintWarning,
    hasPreprocessed,
    hasOccultInput,
    mutationKind,
    mutationMeta: resolvePhaseMetaForDiscipline(mutationKind, disciplineId),
    directedSubstate,
    gradients: {
      deltaTemp,
      deltaFlux,
      spanT,
      spanF
    },
    volatility,
    volatilityProfile,
    polarization,
    masteryShifts,
    protection,
    inscriptionAnchor,
    silentLoss,
    proficiencyNarrative,
    starTraitsTriggered,
    activeStarNames,
    skyMatrixLabel: skyEval.matrixLabel,
    skySheltered: Boolean(skyEval.sheltered),
    triPrima: {
      sulfur: aocRound2(sumS),
      mercury: aocRound2(sumM),
      salt: aocRound2(sumL),
      total: totalTri,
      ratios: {
        sulfur: sulfurRatio,
        mercury: mercuryRatio,
        salt: saltRatio
      },
      inGoldenMercuryBand: Boolean(sumS > 0 && sumL > 0 && mercuryRatio >= 0.25 && mercuryRatio <= 0.45)
    },
    field: {
      avgTemp,
      avgFlux,
      tempSpan: spanT,
      fluxSpan: spanF
    },
    polarity: {
      avgHeat: avgTemp,
      avgOrder: aocRound2(-avgFlux),
      heatSpan: spanT
    },
    dominantLuminaries,
    operators: allModifiers.filter((op) => !isSkyModifier(op)),
    skyModifiers: appliedSkyModifiers,
    allModifiers,
    flags: {
      isInverted,
      isSwappedAB,
      isDryStagnant,
      isThermalClash,
      isThermalSublimated,
      isCookingTaboo,
      hasOverload,
      hasPolarization: Boolean(polarization)
    },
    diceAdvice: computeDicePoolAdvice(actorStats, effectiveQualityInfo.tier)
  };
}

// ---- src/core/skyEphemeris.js ----
/**
 * 真实星象图内核（Real Sky Ephemeris）
 *
 * 权威设定（只读引用）：
 *   F:/hermescache/hermes-workspace/roming/combat/debug/阿斯塔利亚天穹概览与所在星系环境设定v5.280.23.3.json
 *   - [天穹概览] 观测叙事（颜色 / 亮度 / 奇观 / 周期）
 *   - [星体系统] 物理参数（质量 / 轨道半径 / 轨道周期 / 温度）
 *
 * 激活门槛（满足其一即激活，均 100% 只读）：
 *   1. 宿主激活世界书（角色主/附加世界书、聊天世界书、全局世界书）中存在已启用的
 *      [天穹概览] 或 [星体系统] 条目（对应《阿斯塔利亚天穹概览与所在星系环境设定》世界书）；
 *   2. 兼容：宿主实时星历条目渲染成功（active === true && items.length >= 2）。
 * 未命中时 computeRealSky() 返回 null，调用方 100% 回退既有装饰布局。
 *
 * 本模块为纯函数、零 DOM、确定性：同一世界时间输入必得同一输出。
 */


// ---------------------------------------------------------------------------
// 历法常量
// ---------------------------------------------------------------------------

/** 阿斯塔公转一周 = 360 天（[星体系统] Ae orbit 360d）。 */
const YEAR_DAYS = 360;
/** 12 月 × 30 天。 */
const MONTH_DAYS = 30;
/** 春分日（3 月 1 日）距年首的日序 —— 本模块约定，设定未给具体日期。 */
const VERNAL_EQUINOX_DAY_OF_YEAR = 60;

// ---------------------------------------------------------------------------
// 天体参数表（逐条取自 [星体系统] / [天穹概览]）
// ---------------------------------------------------------------------------

/**
 * kind:
 *   'sun'     观测者所绕恒星
 *   'fixed'   设定写明「几乎不动」的远距天体
 *   'planet'  绕太阳公转的行星（按朔望周期推冲日 / 合日相位）
 *   'trojan'  与母体共轨的特洛伊天体（母体黄经 ± 60°）
 *   'moon'    绕阿斯塔的卫星
 *   'sat'     绕某行星 / 卫星运转的附属天体（受限摆动）
 *   'binary'  互绕双星（周摆）
 *   'comet'   彗星
 *   'ring'    星环（非点状）
 *   'aggregate' 词典聚合体（三轮明月）
 */
const SKY_BODY_TABLE = Object.freeze([
  { name: '太阳', kind: 'sun', magnitudeRank: 0, color: '暖白' },
  { name: '渊瞳星', kind: 'fixed', fixedLonDeg: 200, magnitudeRank: 2, color: '苍白', note: '几乎完全静止' },
  { name: '长明星', kind: 'fixed', fixedLonDeg: 320, magnitudeRank: 8, color: '橙红', note: '几乎不动，十万年绕渊瞳星一圈' },
  { name: '离调星', kind: 'fixed', fixedLonDeg: 210, magnitudeRank: 12, color: '暗血红', note: '几乎不动，紧挨渊瞳星' },
  { name: '潜日星', kind: 'sunCompanion', orbitHours: 25, magnitudeRank: 3, color: '与太阳同色', note: '非日食不可见' },
  { name: '双子星', kind: 'planet', orbitDays: 264, synodicDays: 990, conjunction: true, magnitudeRank: 5, color: '白金', note: '每 33 个月合日' },
  { name: '银侍星', kind: 'sat', parent: '双子星', orbitDays: 8, ampDeg: 2, magnitudeRank: 9, color: '银白' },
  { name: '破晓星', kind: 'trojan', parent: '太阳', leadDeg: 60, magnitudeRank: 6, color: '青蓝', note: '日出前 4 小时可见' },
  { name: '暮光星', kind: 'trojan', parent: '太阳', leadDeg: -60, magnitudeRank: 6, color: '青蓝', note: '日落后 4 小时可见' },
  { name: '赤月', kind: 'moon', orbitDays: 1.16, baseLonDeg: 0, magnitudeRank: 1, color: '琥珀', note: '月相周期 7/6 天' },
  { name: '银月', kind: 'moon', orbitDays: 2.33, baseLonDeg: 120, magnitudeRank: 1, color: '雪白', note: '月相周期 7/3 天' },
  { name: '青月', kind: 'moon', orbitDays: 27.7, baseLonDeg: 240, magnitudeRank: 1, color: '青绿', note: '月相周期 30 天' },
  { name: '月坠', kind: 'sat', parent: '青月', orbitDays: 1.12, ampDeg: 2, magnitudeRank: 13, color: '银白' },
  { name: '三轮明月', kind: 'aggregate', members: ['赤月', '银月', '青月'], magnitudeRank: 1, color: '三月光混合' },
  { name: '天帷星', kind: 'comet', orbitDays: 411.4, baseLonDeg: 45, inclinationDeg: 28, magnitudeRank: 13, color: '白金彗发 / 金橙彗尾', note: '每 8 年回归' },
  { name: '时钟星', kind: 'planet', orbitDays: 510, synodicDays: 1224, magnitudeRank: 13, color: '蓝白', note: '每 40 个月零 24 天冲日' },
  { name: '钟摆星', kind: 'sat', parent: '时钟星', orbitDays: 30, ampDeg: 4, monthlyEastWest: true, magnitudeRank: 13, color: '青白', note: '月初月末在东，月中在西' },
  { name: '前刻星', kind: 'trojan', parent: '时钟星', leadDeg: 60, magnitudeRank: 13, color: '蓝白', note: '始终在时钟星前方' },
  { name: '后刻星', kind: 'trojan', parent: '时钟星', leadDeg: -60, magnitudeRank: 13, color: '蓝白', note: '始终在时钟星后方' },
  { name: '苍帝星', kind: 'planet', orbitDays: 1800, synodicDays: 450, magnitudeRank: 4, color: '青蓝', note: '每 15 个月冲日' },
  { name: '苍冕星', kind: 'sat', parent: '苍帝星', orbitDays: 90, ampDeg: 3, magnitudeRank: 10, color: '蓝白' },
  { name: '炽炬星', kind: 'binary', orbitDays: 4680, synodicDays: 390, partner: '守望星', magnitudeRank: 3, color: '橙红', note: '每 13 个月冲日' },
  { name: '守望星', kind: 'binary', orbitDays: 4680, synodicDays: 390, partner: '炽炬星', magnitudeRank: 7, color: '深蓝', note: '每 13 个月冲日' },
  { name: '紫魄星', kind: 'planet', orbitDays: 10800, baseLonDeg: 150, slowHelio: true, magnitudeRank: 8, color: '深紫褐', note: '30 年绕天穹一圈' },
  { name: '白极星', kind: 'planet', orbitDays: 36000, baseLonDeg: 20, slowHelio: true, magnitudeRank: 1, color: '黄白', note: '100 年绕天穹一圈' },
  { name: '老银色星环', kind: 'ring', fixedLonDeg: 0, magnitudeRank: 13, color: '老银' }
]);

/** 词典缺失、但设定明确存在的 4 颗卫星：仅计算与附属点渲染，不并入 STAR_LEXICON。 */
const EXTRA_SATELLITES = Object.freeze([
  { name: '晓侍星', parent: '破晓星', orbitDays: 15, ampDeg: 1.5, color: '银白' },
  { name: '暮侍星', parent: '暮光星', orbitDays: 15, ampDeg: 1.5, color: '银白' },
  { name: '前丝星', parent: '前刻星', orbitDays: 10, ampDeg: 1.5, color: '银白' },
  { name: '后丝星', parent: '后刻星', orbitDays: 10, ampDeg: 1.5, color: '银白' }
]);

/** 炽炬星 / 守望星 7 天「周摆」：0 = 周日。偏移为相对守望星的黄经差（正 = 东）。 */
const BINARY_WEEK_SWING = Object.freeze([
  { offsetDeg: 0, mask: '炽炬遮掩守望星' },
  { offsetDeg: 2.0, mask: null },
  { offsetDeg: 2.6, mask: null },
  { offsetDeg: 0, mask: '守望星遮盖炽炬星' },
  { offsetDeg: 0, mask: '守望星遮盖炽炬星' },
  { offsetDeg: -2.0, mask: null },
  { offsetDeg: -2.6, mask: null }
]);

const BODY_BY_NAME = (function () {
  const map = {};
  for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
    map[SKY_BODY_TABLE[i].name] = SKY_BODY_TABLE[i];
  }
  return Object.freeze(map);
})();

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function normalizeDeg(deg) {
  const v = Number(deg);
  if (!Number.isFinite(v)) return 0;
  return ((v % 360) + 360) % 360;
}

function shortestDeltaDeg(a, b) {
  // a - b 归一到 (-180, 180]
  let d = normalizeDeg(a) - normalizeDeg(b);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function angularDistanceDeg(a, b) {
  return Math.abs(shortestDeltaDeg(a, b));
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function clampYear(raw) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(9999, n);
}

function clampInt(raw, min, max, fallback) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function resolvePeriod(input) {
  const p = String((input && input.period) || '').trim();
  if (p === 'morning' || p === 'noon' || p === 'dusk' || p === 'night') return p;
  const hour = Number(input && input.hour);
  if (Number.isFinite(hour)) {
    if (hour >= 5 && hour < 10) return 'morning';
    if (hour >= 10 && hour < 16) return 'noon';
    if (hour >= 16 && hour < 20) return 'dusk';
    return 'night';
  }
  return 'noon';
}

function isNight(period) {
  return period === 'night';
}

function isDaylight(period) {
  return period === 'noon' || period === 'morning';
}

// ---------------------------------------------------------------------------
// 条目与世界书检测（激活门槛）
// ---------------------------------------------------------------------------

const CELESTIAL_LORE_TITLE_RE = /^\[(?:天穹概览|星体系统)\]$/;
const CELESTIAL_LORE_BOOK_NAME_RE = /阿斯塔利亚天穹概览|所在星系环境设定|天穹概览|星体系统|星象|星历/;

function isWorldbookEntryEnabled(entry) {
  if (!entry || typeof entry !== 'object') return false;
  if (entry.disable === true || entry.disabled === true || entry.enabled === false) return false;
  return true;
}

/**
 * 纯函数：从一组世界书条目中检测是否已启用《阿斯塔利亚天穹概览与所在星系环境设定》的天穹/星体条目。
 * 兼容 TavernHelper getWorldbook() 数组与原生酒馆 JSON entries 对象字典。
 */
function detectCelestialLorebookEntries(entries, bookName) {
  const list = Array.isArray(entries)
    ? entries
    : (entries && typeof entries === 'object' ? Object.values(entries) : []);
  const matchedEntries = [];
  const seen = new Set();

  for (let i = 0; i < list.length; i++) {
    const item = list[i];
    if (!isWorldbookEntryEnabled(item)) continue;
    const title = String(item.comment || item.name || '').trim();
    const content = String(item.content || '');
    let matchedLabel = '';

    if (CELESTIAL_LORE_TITLE_RE.test(title)) {
      matchedLabel = title;
    } else if (content.indexOf('<天穹概览>') >= 0) {
      matchedLabel = title || '[天穹概览]';
    } else if (
      content.indexOf('<星体系统>') >= 0 ||
      (content.indexOf('BH-ASTER') >= 0 && content.indexOf('渊瞳星') >= 0)
    ) {
      matchedLabel = title || '[星体系统]';
    }

    if (matchedLabel && !seen.has(matchedLabel)) {
      seen.add(matchedLabel);
      matchedEntries.push(matchedLabel);
    }
  }

  return {
    detected: matchedEntries.length > 0,
    matchedBookName: matchedEntries.length > 0 ? String(bookName || '') : '',
    matchedEntries
  };
}

/**
 * 判定宿主是否存在并成功渲染「阿斯塔利亚实时星历」条目（兼容路径）。
 */
function detectEphemerisEntry(ephemeris) {
  if (!ephemeris || typeof ephemeris !== 'object') return false;
  if (ephemeris.active !== true) return false;
  if (!Array.isArray(ephemeris.items)) return false;
  return ephemeris.items.length >= 2;
}

/**
 * 统一激活门槛：命中《阿斯塔利亚天穹概览与所在星系环境设定》世界书条目 OR 实时星历渲染条目。
 */
function resolveRealSkyActivation(ephemeris) {
  if (!ephemeris || typeof ephemeris !== 'object') {
    return { active: false, source: null, matchedBookName: '', matchedEntries: [] };
  }
  if (ephemeris.lorebookDetected === true) {
    return {
      active: true,
      source: 'celestial-lorebook',
      matchedBookName: String(ephemeris.lorebookName || ''),
      matchedEntries: Array.isArray(ephemeris.lorebookEntries) ? ephemeris.lorebookEntries.slice() : []
    };
  }
  if (detectEphemerisEntry(ephemeris)) {
    return {
      active: true,
      source: 'ephemeris-entry',
      matchedBookName: String(ephemeris.title || ''),
      matchedEntries: []
    };
  }
  return { active: false, source: null, matchedBookName: '', matchedEntries: [] };
}

// ---------------------------------------------------------------------------
// 方位解算
// ---------------------------------------------------------------------------

const PERIOD_DEFAULT_HOUR = Object.freeze({ morning: 7, noon: 12, dusk: 18, night: 23 });

function resolveDayIndex(input) {
  const year = clampYear(input && input.year);
  const month = clampInt(input && input.month, 1, 12, 1);
  const day = clampInt(input && input.day, 1, MONTH_DAYS, 1);
  const rawHour = input ? input.hour : undefined;
  const rawMinute = input ? input.minute : undefined;
  // 缺小时时按时段取代表时刻（晨 7 / 午 12 / 暮 18 / 夜 23），避免 Number(null) === 0 的隐式午夜
  const period = resolvePeriod(input);
  const hour = (rawHour != null && Number.isFinite(Number(rawHour)))
    ? Number(rawHour)
    : (PERIOD_DEFAULT_HOUR[period] != null ? PERIOD_DEFAULT_HOUR[period] : 12);
  const minute = (rawMinute != null && Number.isFinite(Number(rawMinute))) ? Number(rawMinute) : 0;
  const frac = Math.max(0, Math.min(1, (hour + minute / 60) / 24));
  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfYear: (month - 1) * MONTH_DAYS + (day - 1),
    dayIndex: (year - 1) * YEAR_DAYS + (month - 1) * MONTH_DAYS + (day - 1) + frac
  };
}

function resolveSunLonDeg(dayIndex) {
  // 春分日 = 0°，每天 +1°（一年 360 天）
  return normalizeDeg(dayIndex - VERNAL_EQUINOX_DAY_OF_YEAR);
}

function resolveWeekday(input, dayIndex) {
  const w = Number(input && input.weekday);
  if (Number.isFinite(w) && w >= 0 && w <= 6) return Math.floor(w);
  return ((Math.floor(dayIndex) % 7) + 7) % 7;
}

function resolveSynodicFraction(dayIndex, synodicDays) {
  const f = (dayIndex / synodicDays) % 1;
  return f < 0 ? f + 1 : f;
}

function resolveBodyLonDeg(body, ctx) {
  const dayIndex = ctx.dayIndex;
  switch (body.kind) {
    case 'sun':
      return ctx.sunLonDeg;
    case 'fixed':
      return normalizeDeg(body.fixedLonDeg);
    case 'sunCompanion':
      // 极近轨道（0.0199 AU / 25h），仅在太阳附近做微小摆动
      return normalizeDeg(ctx.sunLonDeg + 1.6 * Math.sin((2 * Math.PI * dayIndex * 24) / body.orbitHours));
    case 'planet': {
      if (body.slowHelio) {
        return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
      }
      const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
      // 合日型（内行星）：相位 0 时与太阳同向；冲日型（外行星）：相位 0 时与太阳相冲
      return normalizeDeg(ctx.sunLonDeg + (body.conjunction ? 0 : 180) + 360 * frac);
    }
    case 'binary': {
      const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
      const bary = normalizeDeg(ctx.sunLonDeg + 180 + 360 * frac);
      if (body.name === '炽炬星') {
        return normalizeDeg(bary + BINARY_WEEK_SWING[ctx.weekday].offsetDeg);
      }
      return bary;
    }
    case 'trojan': {
      const parentLon = ctx.lonByName[body.parent];
      if (!Number.isFinite(parentLon)) return normalizeDeg(ctx.sunLonDeg + body.leadDeg);
      return normalizeDeg(parentLon + body.leadDeg);
    }
    case 'moon':
      return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
    case 'sat': {
      const parentLon = ctx.lonByName[body.parent];
      const base = Number.isFinite(parentLon) ? parentLon : ctx.sunLonDeg;
      if (body.monthlyEastWest) {
        // 月初月末在东（+），月中在西（−）
        const dayOfMonth = ctx.dayOfMonth;
        return normalizeDeg(base + body.ampDeg * Math.cos((2 * Math.PI * dayOfMonth) / MONTH_DAYS));
      }
      return normalizeDeg(base + body.ampDeg * Math.sin((2 * Math.PI * dayIndex) / body.orbitDays));
    }
    case 'comet':
      return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
    case 'ring':
      return normalizeDeg(body.fixedLonDeg);
    case 'aggregate': {
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let i = 0; i < body.members.length; i++) {
        const lon = ctx.lonByName[body.members[i]];
        if (!Number.isFinite(lon)) continue;
        sx += Math.cos((lon * Math.PI) / 180);
        sy += Math.sin((lon * Math.PI) / 180);
        n++;
      }
      if (n === 0) return 0;
      return normalizeDeg((Math.atan2(sy / n, sx / n) * 180) / Math.PI);
    }
    default:
      return 0;
  }
}

function resolveVisibility(body, ctx) {
  const elongation = angularDistanceDeg(ctx.lonByName[body.name], ctx.sunLonDeg);
  const period = ctx.period;

  if (body.kind === 'sun') {
    return { visible: !isNight(period), note: isNight(period) ? '地平线下' : '白昼当空' };
  }
  if (body.kind === 'ring') {
    return { visible: true, note: '环带' };
  }
  if (body.name === '潜日星') {
    return {
      visible: Boolean(ctx.eclipse),
      note: ctx.eclipse ? '日食中显露' : '非日食不可见'
    };
  }
  if (body.name === '双子星') {
    if (elongation < 12) return { visible: false, note: '合日，不可见' };
    return { visible: true, note: '夜空中可见' };
  }
  if (body.name === '破晓星') {
    return { visible: period === 'morning', note: period === 'morning' ? '日出前 4 小时可见' : '仅黎明可见' };
  }
  if (body.name === '暮光星') {
    return { visible: period === 'dusk', note: period === 'dusk' ? '日落后 4 小时可见' : '仅黄昏可见' };
  }
  if (body.name === '白极星' || body.name === '渊瞳星' || body.name === '炽炬星' || body.name === '苍帝星') {
    return { visible: true, note: '白昼亦可见' };
  }
  if (body.name === '时钟星') {
    const dayVisible = elongation >= 90;
    return { visible: true, note: dayVisible ? '方照至冲日，白昼可见' : '仅夜间可见' };
  }
  if (body.name === '前刻星' || body.name === '后刻星') {
    const dayVisible = elongation >= 150;
    return { visible: true, note: dayVisible ? '冲日前后，白昼可见' : '仅夜间可见' };
  }
  if (body.kind === 'moon' || body.kind === 'aggregate') {
    return { visible: true, note: '月亮' };
  }
  if (body.kind === 'comet') {
    return { visible: true, note: ctx.cometNote || '彗星' };
  }
  return { visible: isNight(period) || period === 'dusk' || period === 'morning', note: isNight(period) ? '夜空中可见' : '昼间隐没' };
}

function resolveMoonPhase(name, lonDeg, ctx) {
  const delta = shortestDeltaDeg(lonDeg, ctx.sunLonDeg);
  const illum = (1 - Math.cos((delta * Math.PI) / 180)) / 2;
  const waxing = delta >= 0;
  let phaseText;
  if (illum < 0.08) phaseText = '新月';
  else if (illum < 0.42) phaseText = waxing ? '蛾眉月' : '残月';
  else if (illum <= 0.58) phaseText = waxing ? '上弦月' : '下弦月';
  else if (illum < 0.92) phaseText = waxing ? '盈凸月' : '亏凸月';
  else phaseText = '满月';

  let tidalStrength = 0;
  if (illum >= 0.88) tidalStrength = 2;
  else if (illum >= 0.68) tidalStrength = 1;
  else if (illum <= 0.12) tidalStrength = -1;

  return {
    lonDeg: round2(lonDeg),
    illum: round2(illum * 100),
    phaseText,
    tidalStrength,
    visible: true
  };
}

function resolveRingBrightness(dayOfYear) {
  const vernal = VERNAL_EQUINOX_DAY_OF_YEAR; // 60
  const autumnal = vernal + 180; // 240
  const dV = Math.min(Math.abs(dayOfYear - vernal), 360 - Math.abs(dayOfYear - vernal));
  const dA = Math.min(Math.abs(dayOfYear - autumnal), 360 - Math.abs(dayOfYear - autumnal));
  if (dV <= 1 || dA <= 1) {
    return { brightness: 'vanish', note: '太阳光自环侧掠射，星环完全「消失」' };
  }
  if (dayOfYear > vernal && dayOfYear < autumnal) {
    return { brightness: 'bright', note: '环反射太阳光，星环较亮' };
  }
  return { brightness: 'dim', note: '环透过太阳光，星环较暗' };
}

function resolveMeteorShower(month, day) {
  if (month === 4 && day >= 1 && day <= 10) {
    const peak = (day >= 2 && day <= 4) || (day >= 8 && day <= 9);
    return {
      active: true,
      season: 'main',
      note: peak ? '天帷星流星雨主季主峰' : '天帷星流星雨主季'
    };
  }
  if ((month === 9 && day >= 15) || (month === 10 && day <= 15)) {
    const peak = (month === 9 && day >= 28) || (month === 10 && day <= 7);
    return {
      active: true,
      season: 'sub',
      note: peak ? '天帷星流星雨副季峰期' : '天帷星流星雨副季'
    };
  }
  return { active: false, season: null, note: '' };
}

function resolveCometState(dayIndex) {
  const cycle = 8 * YEAR_DAYS; // 2880 天
  const yearInCycle = Math.floor((((dayIndex % cycle) + cycle) % cycle) / YEAR_DAYS);
  const returning = yearInCycle === 0 || yearInCycle === 1;
  return {
    returning,
    note: returning ? '天帷星回归期' : '天帷星远日段'
  };
}

function resolveTwinSwap(dayIndex) {
  const swapCycle = 113 * YEAR_DAYS + MONTH_DAYS; // 113 年零 1 月
  const pos = (((dayIndex % swapCycle) + swapCycle) % swapCycle);
  const near = pos <= MONTH_DAYS || pos >= swapCycle - MONTH_DAYS;
  return {
    near,
    note: near ? '双子星「换位」临近：追者变为被追者' : ''
  };
}

function resolveClockPhenomenon(dayIndex, ctx) {
  const body = BODY_BY_NAME['时钟星'];
  const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
  // 相位 0 = 冲日，0.25 / 0.75 = 方照，0.5 = 合日
  const distTo = (target) => Math.min(Math.abs(frac - target), 1 - Math.abs(frac - target));
  const dOpp = distTo(0);
  const dQuad = Math.min(distTo(0.25), distTo(0.75));
  const dConj = distTo(0.5);
  if (dOpp <= 0.06) return { id: 'clock-tell', name: '时钟星「时钟」', detail: '两颗时钟星以扁椭圆轨迹运转，连线方向可指示时间' };
  if (dQuad <= 0.06) return { id: 'clock-pendulum', name: '时钟星「摆钟」', detail: '两颗时钟星沿直线离合，正午与子夜合而为一' };
  if (dConj <= 0.06) return { id: 'clock-blink', name: '时钟星「眨眼」', detail: '合日附近，正午与子夜亮度减半' };
  return null;
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------

/**
 * @param {object} input
 *   - ephemeris: 兄弟仓 getCurrentEphemeris() 的 DTO（激活门槛）
 *   - time: { year?, month, day, hour?, minute?, weekday?, period? }
 *   - eclipse?: boolean（日食中）
 * @returns {object|null} 真实星象模型；未检测到条目时返回 null
 */
function computeRealSky(input) {
  const src = input && typeof input === 'object' ? input : {};
  const activation = resolveRealSkyActivation(src.ephemeris);
  if (!activation.active) return null;

  const timeSrc = src.time && typeof src.time === 'object' ? src.time : {};
  const cal = resolveDayIndex(timeSrc);
  const ctx = {
    dayIndex: cal.dayIndex,
    dayOfYear: cal.dayOfYear,
    dayOfMonth: cal.day - 1,
    epochDayIndex: 0,
    weekday: resolveWeekday(timeSrc, cal.dayIndex),
    period: resolvePeriod(timeSrc),
    eclipse: Boolean(src.eclipse),
    sunLonDeg: 0,
    lonByName: {}
  };
  ctx.sunLonDeg = resolveSunLonDeg(cal.dayIndex);

  const comet = resolveCometState(cal.dayIndex);
  ctx.cometNote = comet.note;

  // 两轮解算：先算母体，再算卫星 / 特洛伊 / 聚合体
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
      const body = SKY_BODY_TABLE[i];
      ctx.lonByName[body.name] = resolveBodyLonDeg(body, ctx);
    }
  }

  const lexiconByName = {};
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    lexiconByName[STAR_LEXICON[i].starName] = STAR_LEXICON[i];
  }

  const bodies = [];
  for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
    const body = SKY_BODY_TABLE[i];
    const lex = lexiconByName[body.name] || null;
    const lonDeg = ctx.lonByName[body.name];
    const vis = resolveVisibility(body, ctx);
    bodies.push({
      starName: body.name,
      luminary: lex ? lex.luminary : null,
      tier: lex ? lex.tier : null,
      inLexicon: Boolean(lex),
      kind: body.kind,
      parentName: body.parent || null,
      lonDeg: round2(lonDeg),
      dialAzimuthDeg: round2(lonDeg),
      elongationDeg: round2(angularDistanceDeg(lonDeg, ctx.sunLonDeg)),
      magnitudeRank: body.magnitudeRank,
      color: body.color || '',
      visible: vis.visible,
      visibilityNote: vis.note,
      note: body.note || ''
    });
  }

  const extraBodies = [];
  for (let i = 0; i < EXTRA_SATELLITES.length; i++) {
    const sat = EXTRA_SATELLITES[i];
    const parentLon = ctx.lonByName[sat.parent];
    const base = Number.isFinite(parentLon) ? parentLon : ctx.sunLonDeg;
    const lonDeg = normalizeDeg(base + sat.ampDeg * Math.sin((2 * Math.PI * cal.dayIndex) / sat.orbitDays));
    extraBodies.push({
      name: sat.name,
      parentName: sat.parent,
      lonDeg: round2(lonDeg),
      dialAzimuthDeg: round2(lonDeg),
      color: sat.color,
      visible: true
    });
  }

  const moons = {
    redMoon: resolveMoonPhase('赤月', ctx.lonByName['赤月'], ctx),
    silverMoon: resolveMoonPhase('银月', ctx.lonByName['银月'], ctx),
    cyanMoon: resolveMoonPhase('青月', ctx.lonByName['青月'], ctx)
  };
  // 银月「弓与翼」：新月 / 蛾眉 / 残月时南北两端绽放蓝白扇形辉光
  moons.silverMoon.bowAndWings = moons.silverMoon.illum < 25;

  const ring = resolveRingBrightness(cal.dayOfYear);
  const meteorShower = resolveMeteorShower(cal.month, cal.day);

  const phenomena = [];
  const swing = BINARY_WEEK_SWING[ctx.weekday];
  if (swing.mask) {
    phenomena.push({ id: 'binary-mask', name: swing.mask, detail: '炽炬星与守望星 7 天周摆' });
  } else if (ctx.weekday === 1 || ctx.weekday === 2) {
    phenomena.push({ id: 'binary-east', name: '炽炬星在守望星东方', detail: '7 天周摆' });
  } else if (ctx.weekday === 5 || ctx.weekday === 6) {
    phenomena.push({ id: 'binary-west', name: '炽炬星在守望星西方', detail: '7 天周摆' });
  }

  const clockPhen = resolveClockPhenomenon(cal.dayIndex, ctx);
  if (clockPhen) phenomena.push(clockPhen);

  const swap = resolveTwinSwap(cal.dayIndex);
  if (swap.near) phenomena.push({ id: 'twin-swap', name: '双子星换位', detail: swap.note });

  if (comet.returning) {
    phenomena.push({ id: 'comet-return', name: '天帷星回归', detail: '8 年回归周期，彗尾横贯天穹' });
  }
  if (meteorShower.active) {
    phenomena.push({ id: 'meteor-shower', name: '天帷星流星雨', detail: meteorShower.note });
  }
  if (moons.silverMoon.bowAndWings) {
    phenomena.push({ id: 'bow-and-wings', name: '银月「弓与翼」', detail: '银月大半为黑时，南北两端绽放蓝白扇形辉光' });
  }
  if (ring.brightness === 'vanish') {
    phenomena.push({ id: 'ring-vanish', name: '星环隐没', detail: ring.note });
  }

  return {
    ready: true,
    mode: 'real',
    entryDetected: true,
    activationSource: activation.source,
    matchedBookName: activation.matchedBookName,
    matchedEntries: activation.matchedEntries,
    year: cal.year,
    month: cal.month,
    day: cal.day,
    hour: round2(cal.hour + cal.minute / 60),
    hourInt: Math.max(0, Math.min(23, Math.floor(cal.hour))),
    minuteInt: Math.max(0, Math.min(59, Math.floor(cal.minute))),
    weekday: ctx.weekday,
    period: ctx.period,
    dayOfYear: cal.dayOfYear,
    dayIndex: round2(cal.dayIndex),
    sun: {
      lonDeg: round2(ctx.sunLonDeg),
      dialAzimuthDeg: round2(ctx.sunLonDeg)
    },
    bodies,
    extraBodies,
    moons,
    ring,
    meteorShower,
    comet,
    phenomena
  };
}

/** 便捷：按星名取真实方位（无模型时返回 null）。 */
function findRealSkyBody(skyModel, starName) {
  if (!skyModel || !Array.isArray(skyModel.bodies)) return null;
  for (let i = 0; i < skyModel.bodies.length; i++) {
    if (skyModel.bodies[i].starName === starName) return skyModel.bodies[i];
  }
  return null;
}

// ---- src/core/riddleComposer.js ----
const INVERSION_PHRASE_MAP = {
  '丰饶': '虚妄饱腹',
  '祝圣': '褪去赐福',
  '恩典': '逆转祝祷',
  '清醒': '微醺失神',
  '铭记': '擦拭近时杂念',
  '恒念': '淡化执念',
  '忠贞': '游移离心',
  '安宁': '隐秘躁动',
  '安眠': '无梦长醒',
  '好梦': '失眠醒觉',
  '重逢': '擦肩错身',
  '地火': '冷烬蛰伏',
  '熔炼': '寒凝返铸',
  '严寒': '干烈霜灼',
  '凝晶': '松解溃散',
  '封存': '解封泄溢',
  '指路': '迷障错途',
  '破隐': '隐匿身形',
  '驱魔': '招引微影',
  '辟毒': '以毒攻晦',
  '苏生': '暂滞生机',
  '庇护': '暴露破绽',
  '顺风': '逆流滞空',
  '甘甜': '清苦回甘',
  '芬芳': '淡褪余香',
  '守时': '缓滞时感',
  '倒影': '匿迹藏影',
  '思念': '隔绝窥探'
};

const LUMINARY_COLOR_PALETTE = {
  sun: { name: '炽金明辉', hex: '#d49a3a' },
  mars: { name: '绯红赤焰', hex: '#c84b31' },
  venus: { name: '琥珀暮霞', hex: '#b97a63' },
  moon: { name: '皎银霜辉', hex: '#9fb4c7' },
  mercury: { name: '澄青汞光', hex: '#5f9ea0' },
  jupiter: { name: '苍翠生辉', hex: '#5e9668' },
  saturn: { name: '寒铅幽紫', hex: '#7a6c8e' }
};

const THERMAL_STATE_BY_DISCIPLINE = {
  alchemy: {
    plain: '常火平缓',
    calm: '温润可控',
    critical: '狂躁欲裂',
    tense: '紧绷躁动',
    hot: '炽盛奔涌',
    warm: '温煦升腾',
    cold: '寒冽凝霜',
    cool: '清冷沉静'
  },
  forging: {
    plain: '平炭稳锻',
    calm: '锻温沉稳',
    critical: '烈焰惊裂',
    tense: '红热紧绷',
    hot: '白炽奔火',
    warm: '赤红渐旺',
    cold: '寒铁凝霜',
    cool: '冷钢内敛'
  },
  cooking: {
    plain: '文火平炊',
    calm: '火候匀称',
    critical: '猛沸欲焦',
    tense: '急火逼锅',
    hot: '旺火浓香',
    warm: '微沸生温',
    cold: '清寒凝露',
    cool: '沁凉澄澈'
  },
  tailoring: {
    plain: '平梭顺纹',
    calm: '经纬温顺',
    critical: '绷线欲断',
    tense: '张力紧绷',
    hot: '流火灼丝',
    warm: '暖辉润缕',
    cold: '寒霜凝丝',
    cool: '素银垂静'
  }
};

function sanitizeNoStatNumbers(text) {
  return String(text || '')
    .replace(/[+-]?\s*\d+\s*[%％]/g, '些许')
    .replace(/[+-]\s*\d+\s*(?:点|级|层|秒|回合|HP|MP|SP|DC)/gi, '若干')
    .replace(/\b\d*d\d+\b/gi, '机缘')
    .replace(/(?:攻击力|防御力|护甲|生命|魔力|精力|伤害|暴击)\s*[+-]\s*\d+/g, '气机微变');
}

function invertKeyword(word) {
  const w = String(word || '').trim();
  if (!w) return '暗面回响';
  if (INVERSION_PHRASE_MAP[w]) return INVERSION_PHRASE_MAP[w];
  return '逆转「' + w + '」之影';
}

function collectAspectThemes(reaction) {
  const rawWords = [];
  const entries = reaction.entries || [];
  for (let i = 0; i < entries.length; i++) {
    const p = entries[i].item.profile;
    if (!p) continue;
    if (Array.isArray(p.aspectKeywords)) {
      for (let j = 0; j < p.aspectKeywords.length; j++) {
        if (p.aspectKeywords[j] && rawWords.indexOf(p.aspectKeywords[j]) < 0) {
          rawWords.push(p.aspectKeywords[j]);
        }
      }
    }
    if (p.essenceHead && rawWords.indexOf(p.essenceHead) < 0) {
      rawWords.push(p.essenceHead);
    }
  }

  if (rawWords.length === 0) {
    return ['秘性沉凝', '器韵初成'];
  }

  if (reaction.flags && reaction.flags.isInverted) {
    return rawWords.slice(0, 4).map(invertKeyword);
  }
  return rawWords.slice(0, 4);
}

function describeVesselVisual(reaction, options) {
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const flags = reaction.flags || {};
  const temp = reaction.field ? reaction.field.avgTemp : (reaction.polarity ? reaction.polarity.avgHeat : 0);
  const tech = resolveCraftTechnique(
    discId,
    options && (options.craftTechnique || options.craftTechniques),
    options && options.alchemySolvent
  );

  if (flags.isCookingTaboo) {
    return '锅中汤汁泛起诡异的墨紫冷泡，蒸气带着刺鼻苦涩与寒意，宛如禁忌阴影在汤面翻卷';
  }

  // Discipline-specific special states (alchemy keeps legacy strings verbatim for unit test anchors)
  if (discId === 'forging') {
    if (flags.isThermalClash) {
      return '砧火间赤焰与寒铁剧烈相激，火星四溅并传出尖锐金属脆响，胚骨躁烈难驯';
    }
    if (flags.isThermalSublimated) {
      return '淬火介质顺着铁纹托住冰火两极，砧面上浮起半青半赤的双色叠锻流纹，刚柔并济';
    }
    if (reaction.polarization) {
      return '砧火间单极矿韵炽盛欲裂，' + reaction.polarization.name + '的锐烈锋痕几乎压过其余铁色，砧身嗡鸣紧绷';
    }
    if (flags.hasOverload) {
      return '过载的同源星力在胚骨深处呼啸堆积，铁砧发颤低鸣，赤芒刺目欲迸';
    }
    if (flags.isInverted) {
      return '胚体表面覆上一层暗银蚀膜，原本外放的火色悄然倒卷沉入刃芯，映出与常理相反的冷冽锋影';
    }
    if (flags.isDryStagnant) {
      return '铁胚表面干裂起皮，烈火与死矿彼此排斥拒锻，似缺一缕韧脉牵引成纹';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '冷硬钢壳稳稳锁住胚芯奔涌的赤芒，寒刃之下隐闻蓄势待发的闷雷回响';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '赤红铁胚骤遇寒髓激冷，白汽轰然腾起，刃面凝出锋锐而危险的冰裂细纹';
    }
    if (tech.id === 'quench_oil') {
      if (temp >= 1.4) return '油浴回火腾起厚重金赤烟弧，刃身泛起柔韧绵密的云纹，敲击间回声沉实雄厚';
      if (temp <= -1.0) return '冷油慢淬将寒意稳稳压入钢骨，暗光内敛如墨玉，厚重而不失弹性';
      return '冷油慢淬令铁髓与星辉在锤息间柔韧咬合，器骨渐渐显出厚实绵密的锻纹';
    }
    if (temp >= 1.4) return '炉火吐出致密的金赤长舌，清泉急淬间金属胚体泛起匀称刃纹，敲击回声清越刚锐';
    if (temp <= -1.0) return '寒水急淬在胚体表面凝出细密霜纹，冷光内敛，刃脊似有月色流走';
    return '砧台火色温润沉稳，清泉急淬令铁髓与星辉在锤息间利落咬合，现出冷峻凝练的锋纹';
  }

  if (discId === 'cooking') {
    if (flags.isThermalClash) {
      return '锅中滚油与寒汁剧烈翻涌相撞，锅盖轻跳作响，辛烈热气与冷香彼此冲撞难驯';
    }
    if (flags.isThermalSublimated) {
      return '高汤鲜韵化作桥梁托住冰火两味，锅中荡起清澈而滚烫的双重奇香，鲜冽交融而生威';
    }
    if (reaction.polarization) {
      return '锅中单极味韵浓郁欲溢，' + reaction.polarization.name + '的霸道香气几乎吞没其余配味，锅气紧绷逼人';
    }
    if (flags.hasOverload) {
      return '过载的同源星味在锅底猛烈翻腾堆积，滚泡四溅、异香冲顶欲溢';
    }
    if (flags.isInverted) {
      return '汤面浮起一层暗银微油，原本张扬的香气悄然向内倒收，透出与常理相反的幽微回味';
    }
    if (flags.isDryStagnant) {
      return '锅底干涩发紧，辛烈与咸重彼此僵持不融，似缺一勺鲜汤润泽化味';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '清冷外汤稳稳裹住内里炙热的食材芯韵，入口之前已觉冷热蓄势暗藏';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '炙烫食材骤遇寒露冰激，白气轰然蒸腾，表层凝出脆薄而险峻的冰霜脆壳';
    }
    if (tech.id === 'sear') {
      if (temp >= 1.2) return '烈灶猛火逼出脆亮焦香，金赤油星伴随草木辛韵腾空而起，锅气炽烈诱人';
      if (temp <= -0.8) return '猛火快炙锁住冰鲜本味，外焦微暖而内里清凉剔透，令周遭空气清爽一振';
      return '猛火急烹瞬间锁住丰沛汁水，焦香与鲜灵余韵交织回环，锅气饱满振奋';
    }
    if (temp >= 1.2) return '汤锅笃煲起细密金泡，暖香与草木辛韵随热气扶摇直上，令周遭空气微醺暖融';
    if (temp <= -0.8) return '文火慢煨出薄如晨露的冷香清汤，色泽澄明剔透，令人心神一静';
    return '文火慢煨间沸泡匀称柔和，草木与鲜醇余香徐徐融为一汤，化作温润不散的氤氲锅气';
  }

  if (discId === 'tailoring') {
    if (flags.isThermalClash) {
      return '绷面上灼丝与寒缕剧烈排斥绷紧，线脚传出细密铮响与星芒火星，经纬躁烈难驯';
    }
    if (flags.isThermalSublimated) {
      return '柔润秘丝化作桥梁顺合冰火两极，绷面浮起半霜半炽的双色流光暗纹，静谧而生威';
    }
    if (reaction.polarization) {
      return '绷面上单极星纹炽盛欲裂，' + reaction.polarization.name + '的锐烈光痕几乎吞没其余底色，绣架微颤紧绷';
    }
    if (flags.hasOverload) {
      return '过载的同源星芒沿着经纬线呼啸堆叠，绣绷铮鸣发紧，术式微光刺目欲溢';
    }
    if (flags.isInverted) {
      return '布面浮起一层暗银织光，原本外显的华彩悄然向里衬倒卷，映出与常理相反的匿影暗纹';
    }
    if (flags.isDryStagnant) {
      return '面料僵硬起毛，灼线与硬衬彼此排斥滞针，似缺一股滑顺秘丝居中牵引';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
      return '冰霜外料稳稳锁住内衬潜藏的炽热星纹，静谧衣褶之下隐有奔涌暗流';
    }
    if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
      return '炙纹主匹骤遇寒丝锁边，冷雾轻散间布面凝出锋锐而易裂的霜晶折痕';
    }
    if (tech.id === 'gossamer') {
      if (temp >= 1.2) return '单丝悬梭间轻纱泛起流火微晕，纹路疏朗通透却暗藏暖芒，随风轻扬如霞';
      if (temp <= -0.8) return '疏朗轻织让寒丝呈现出银霜般空灵垂坠的质感，经纬微隙仿佛吸尽周遭杂音';
      return '疏朗轻织令经纬线在梭影中轻盈浮贴，料面流转着空灵微光，轻若无物';
    }
    if (temp >= 1.2) return '双股密针穿梭间丝缕泛起微暖辉泽，暗绣紧实而藏锋，布面似有流火轻拂';
    if (temp <= -0.8) return '细密暗绣在冷光下显出银霜般绵密柔滑的垂坠感，经纬交错处几乎吸尽周遭杂音';
    return '双股暗绣在梭影中细密贴合，料面流转着内敛而匀称的锁咒微光，触感坚韧服帖';
  }

  // Alchemy (100% preserves existing test anchors)
  if (flags.isThermalClash) {
    return '釜中冷焰与霜雾剧烈冲撞，壁面发出细密的脆响与爆裂火星，气机躁烈难驯';
  }
  if (flags.isThermalSublimated) {
    return '柔润灵媒化作桥梁托住冰火两极，釜中浮起半澄半炽的双色光环，静极而生威';
  }
  if (reaction.polarization) {
    return '釜中单极星韵炽盛欲溢，' + reaction.polarization.name + '的锐烈光痕几乎吞没其余杂色，器壁嗡鸣紧绷';
  }
  if (flags.hasOverload) {
    return '过载的同源星力在器皿深处呼啸堆叠，炉壁嗡鸣震颤，光晕刺目欲溢';
  }
  if (flags.isInverted) {
    return '釜中浮起一层暗银镜膜，原本升腾的光色悄然倒卷沉入器底，映出与常理相反的幽微倒影';
  }
  if (flags.isDryStagnant) {
    return '器底干涩焦鸣，结晶与灰屑彼此排斥凝滞，似缺一缕灵液牵引成流';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'cold-core-fire') {
    return '釜中外层冷髓稳稳锁住内里奔涌的炽芒，寒壳之下隐闻闷雷蓄势';
  }
  if (reaction.directedSubstate && reaction.directedSubstate.id === 'quench-shatter') {
    return '釜中炽红底材骤遇极寒侵袭，白雾轰然蒸腾，器表凝出锋锐而危险的冰裂细纹';
  }

  if (tech.id === 'oil') {
    if (temp >= 1.4) return '釜中秘油泛起浓稠琥珀热纹，赤金油晕沿玻壁缓慢攀升，散出温厚而隐锐的脂香';
    if (temp <= -1.0) return '釜中冷油凝出绸缎般的银霜油膜，寒意沉于脂底，微光蛰伏无声';
    return '釜内油相溶媒缓慢旋流，琥珀脂光将诸材秘性温润裹挟，气机绵密顺服';
  }
  if (temp >= 1.4) return '釜中溶液翻涌着细密炽泡，金红微芒沿着玻壁螺旋攀升，散出干烈而锐利的气息';
  if (temp <= -1.0) return '釜中清液凝出薄如蝉翼的镜面霜纹，寒雾贴着釜沿缓缓垂落，静谧无声';
  return '釜内液面旋涡匀称，澄澈流光在硫汞盐的交汇处缓缓舒展，气机浑圆顺服';
}

function describeMetaphorTail(reaction, themes) {
  const flags = reaction.flags || {};
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const mainTheme = themes[0] || '星辉余韵';
  const secondTheme = themes[1] || '微妙气机';

  if (flags.isCookingTaboo) {
    return '尝之者恐觉唇齿发寒、神思恍惚，仿佛在误触禁忌边缘时被某种不可言说的阴影短暂注视。';
  }
  if (flags.isInverted) {
    return '携于身侧或启封之际，原本张扬的征兆悉数向内敛去，仿佛连周遭投落的光影与气息都会在「' + mainTheme + '」中慢上半拍。';
  }
  if (reaction.polarization) {
    return '此物舍弃圆融中庸而直趋「' + reaction.polarization.name + '」一极，触动「' + mainTheme + '」时锋芒毕露却也伴随凛然躁意。';
  }
  if (flags.isThermalSublimated) {
    return '成品仿佛同时封入了极炽与极寒的呼吸，在触动「' + mainTheme + '」的刹那，能于静默与爆发之间自如折转。';
  }
  if (flags.isThermalClash) {
    return '器物内里暗藏一触即发的刚烈张力，若能驯服这股躁气，或许会在紧要关头绽出出人意料的烈性余波。';
  }

  if (discId === 'forging') {
    return '挥持或披挂之时，器身似与「' + mainTheme + '」暗暗呼应，在锋芒与厚重之间透出难以言喻的器魂韵味。';
  }
  if (discId === 'cooking') {
    return '入口之后余韵悠长，暖意或清凉沿着肺腑缓缓散开，隐约令人想起「' + mainTheme + '」与「' + secondTheme + '」交织的片刻安宁。';
  }
  if (discId === 'tailoring') {
    return '着身或佩带之间几乎忘却重量，衣袂与纹路仿佛替人承接了「' + mainTheme + '」的庇护与微光。';
  }
  return '饮下、涂抹或启封于身侧之人，似乎能在呼吸之间隐约触及「' + mainTheme + '」与「' + secondTheme + '」交汇的余韵。';
}

function buildBalanceHint(discId, reaction, allPlain) {
  if (allPlain) {
    if (discId === 'forging') return '凡尘矿铁质朴沉实，无星曜偏性干涉，全凭抡锤锻艺本功成器。';
    if (discId === 'cooking') return '凡尘食材本味朴实，无星曜偏性干涉，全凭灶火厨艺本功成肴。';
    if (discId === 'tailoring') return '凡尘布丝质朴服帖，无星曜偏性干涉，全凭剪裁针艺本功成衣。';
    return '凡尘胚料质朴稳重，无星曜偏性干涉，全凭匠艺本功成器。';
  }
  const flags = reaction.flags || {};
  if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
    if (discId === 'forging') return '铁纹与韧脉匀称咬合，炉火、韧脉与钢骨浑圆顺服，毫无脆滞之感。';
    if (discId === 'cooking') return '五味在鲜汤中圆融化开，镬气、鲜泽与醇底浑圆顺服，毫无杂涩之感。';
    if (discId === 'tailoring') return '经纬张力匀称舒展，流光、柔丝与骨撑浑圆顺服，毫无滞针之感。';
    return '液面旋涡匀称，硫汞盐气机浑圆顺服，毫无滞涩之感。';
  }
  if (reaction.polarization) {
    const pName = reaction.polarization.name;
    if (discId === 'forging') return '单极矿韵越线高悬，铁胚深处涌动着危险而纯粹的「' + pName + '」锋性。';
    if (discId === 'cooking') return '单极味韵越线高悬，锅中翻涌着危险而纯粹的「' + pName + '」奇味。';
    if (discId === 'tailoring') return '单极星纹越线高悬，织面绷紧着危险而纯粹的「' + pName + '」灵势。';
    return '单极原素越线高悬，器内涌动着危险而纯粹的「' + pName + '」极性。';
  }
  if (flags.isDryStagnant) {
    if (discId === 'forging') return '胚体干脆发硬，烈火与硬矿相抗，似缺淬火韧脉居中牵引。';
    if (discId === 'cooking') return '锅底干柴发涩，烈味与重底相抗，似缺鲜润高汤居中润合。';
    if (discId === 'tailoring') return '面料僵涩起毛，灼丝与硬衬相抗，似缺滑顺秘丝居中牵引。';
    return '器底干涩焦鸣，烈性与凝滞相抗，似缺灵液牵引。';
  }
  if (flags.isThermalClash) {
    if (discId === 'forging') return '寒铁与赤焰在砧间剧烈冲撞，亟需淬火媒居中调停。';
    if (discId === 'cooking') return '寒鲜与烈火在锅中剧烈冲撞，亟需温润高汤居中调停。';
    if (discId === 'tailoring') return '霜丝与灼缕在绷面剧烈排斥，亟需秘法柔丝居中调停。';
    return '两股寒热烈性在暗中剧烈冲撞，亟需温和灵媒居中调停。';
  }
  if (flags.isThermalSublimated) {
    if (discId === 'forging') return '原本相克的冰火矿性经淬火媒牵引化克为生，器骨隐隐升华。';
    if (discId === 'cooking') return '原本相冲的寒热食材经高汤牵引奇妙相融，鲜韵隐隐拔升。';
    if (discId === 'tailoring') return '原本排斥的寒暖丝缕经秘丝牵引浑然交织，纹光隐隐拔升。';
    return '原本相克的极性在灵媒牵引下意外相容，气机隐隐拔升。';
  }
  if (flags.hasOverload) {
    if (discId === 'forging') return '同源星力堆叠过盛，铁砧微微发颤，已有崩裂反噬之兆。';
    if (discId === 'cooking') return '同源星味堆叠过盛，锅身微微发颤，已有溢锅焦糊之兆。';
    if (discId === 'tailoring') return '同源星纹堆叠过盛，绣绷微微发颤，已有崩线裂帛之兆。';
    return '同源星力堆叠过盛，器壁微微发颤，已有溢满反噬之兆。';
  }
  if (flags.isInverted) {
    if (discId === 'forging') return '嵌晶激起幽微镜影，铁胚原本的器性正悄悄向暗面折返。';
    if (discId === 'cooking') return '秘辛激起幽微镜影，锅中原本的风味正悄悄向暗面折返。';
    if (discId === 'tailoring') return '封印绣饰激起幽微镜影，织面原本的灵纹正悄悄向暗面折返。';
    return '催化剂激起幽微镜影，釜中原本的性味正悄悄向暗面折返。';
  }
  if (discId === 'forging') return '砧间火色平稳流转，静待合锻定骨。';
  if (discId === 'cooking') return '锅中香气平稳流转，静待收汁成肴。';
  if (discId === 'tailoring') return '绷面经纬平稳贴合，静待封边成衣。';
  return '器中气机平稳流转，静待合炼定型。';
}

function buildSkyWhisper(discId, skyMods) {
  if (!Array.isArray(skyMods) || skyMods.length === 0) {
    if (discId === 'forging') return '铁坊炭火安宁，星潮未见明显起伏。';
    if (discId === 'cooking') return '灶房灯火安宁，星潮未见明显起伏。';
    if (discId === 'tailoring') return '绣坊灯火安宁，星潮未见明显起伏。';
    return '室内灯火安宁，星潮未见明显起伏。';
  }
  const netSky = skyMods.reduce((acc, m) => acc + (Number(m.delta) || 0), 0);
  if (netSky < 0) {
    if (discId === 'forging') return '窗外天时星辉垂落砧面，锤下铁髓颇为顺服。';
    if (discId === 'cooking') return '窗外天时星辉映入锅气，汤味流转颇为顺服。';
    if (discId === 'tailoring') return '窗外天时星辉拂过绣绷，梭下丝缕颇为顺服。';
    return '窗外天时星辉隐隐垂照釜面，炉中气机颇为顺服。';
  }
  if (netSky > 0) {
    if (discId === 'forging') return '外界天象气脉与炉膛相拗，落锤控温需格外留神。';
    if (discId === 'cooking') return '外界天象气脉与灶火相拗，收汁掌勺需格外留神。';
    if (discId === 'tailoring') return '外界天象气脉与经纬相拗，走针引线需格外留神。';
    return '外界天象气脉与炉火隐隐相拗，控火需格外留神。';
  }
  return '室内灯火安宁，星潮未见明显起伏。';
}

function composeBlackboxAndRiddle(reaction, options) {
  const discId = (reaction && reaction.discipline && reaction.discipline.id) || 'alchemy';
  const shell = getDisciplineShell(discId);
  const allPlain = reaction && Array.isArray(reaction.entries) && reaction.entries.length > 0 &&
    reaction.entries.every((e) => e.item.profile.domain === 'plain');

  if (!reaction || !reaction.ready) {
    const idle = shell.idleBlackbox || {};
    return {
      blackbox: {
        vesselStatusTitle: shell.vesselStatusTitle,
        vesselColorName: idle.vesselColorName || '素白静置',
        vesselHex: '#8d867a',
        thermalState: idle.thermalState || '静冷未燃',
        thermalLevel: 15,
        volatilityLabel: idle.volatilityLabel || '稳态明炉',
        lossSensory: idle.lossSensory || '器壁洁净待料。',
        sensoryVisual: idle.sensoryVisual || '器皿洁净待料，请择取主材与副材入槽。',
        balanceHint: idle.balanceHint || '工位空明，三原素尚未入席。',
        skyWhisper: idle.skyWhisper || '天幕静候开工。',
        fragments: Array.isArray(idle.fragments) ? idle.fragments.slice() : ['待料', '静候']
      },
      riddle: {
        phase1Visual: '',
        phase2Vector: '',
        phase3Metaphor: '',
        fullText: ''
      }
    };
  }

  const domLum = (reaction.dominantLuminaries && reaction.dominantLuminaries[0])
    ? reaction.dominantLuminaries[0].id
    : 'mercury';
  const palette = LUMINARY_COLOR_PALETTE[domLum] || LUMINARY_COLOR_PALETTE.mercury;

  const avgTemp = reaction.field ? reaction.field.avgTemp : (reaction.polarity ? reaction.polarity.avgHeat : 0);
  const flags = reaction.flags || {};
  const vol = Number(reaction.volatility) || 0;
  const thermalDict = THERMAL_STATE_BY_DISCIPLINE[discId] || THERMAL_STATE_BY_DISCIPLINE.alchemy;

  const thermalLevel = Math.round(aocClamp(50 + avgTemp * 13 + vol * 6 + (flags.isThermalClash ? 12 : 0), 8, 96));
  let thermalState = thermalDict.calm;
  if (vol >= 4 || flags.isThermalClash || flags.hasOverload || flags.isCookingTaboo) {
    thermalState = thermalDict.critical;
  } else if (vol >= 2) {
    thermalState = thermalDict.tense;
  } else if (avgTemp >= 1.5) {
    thermalState = thermalDict.hot;
  } else if (avgTemp >= 0.5) {
    thermalState = thermalDict.warm;
  } else if (avgTemp <= -1.5) {
    thermalState = thermalDict.cold;
  } else if (avgTemp <= -0.5) {
    thermalState = thermalDict.cool;
  }

  const balanceHint = buildBalanceHint(discId, reaction, allPlain);
  const skyWhisper = buildSkyWhisper(discId, reaction.skyModifiers || []);

  const fallbackLossSensory = discId === 'forging'
    ? '锤音与火色中规中矩，器型平正扎实。'
    : (discId === 'cooking'
      ? '火候与咸淡中规中矩，色香平正稳妥。'
      : (discId === 'tailoring'
        ? '走梭与绷力中规中矩，剪裁平正服帖。'
        : '沸声与火色循规蹈矩，成色平正稳妥。'));
  const lossSensory = reaction.silentLoss && reaction.silentLoss.sensory
    ? sanitizeNoStatNumbers(reaction.silentLoss.sensory)
    : fallbackLossSensory;

  const themes = collectAspectThemes(reaction);
  const fragments = themes.slice(0, 3);
  if (reaction.mutationMeta && reaction.mutationMeta.name && !allPlain) {
    fragments[0] = reaction.mutationMeta.name;
  }
  if (fragments.length < 2) {
    fragments.push(flags.isInverted ? '倒影' : '凝韵');
  }

  const phase1Visual = sanitizeNoStatNumbers(describeVesselVisual(reaction, options));
  const vectorCore = themes.slice(0, 3).join('、');
  const phase2Raw = discId === 'forging'
    ? '器脉向【' + vectorCore + '】铮然咬合'
    : (discId === 'cooking'
      ? '味韵向【' + vectorCore + '】醇厚收汁'
      : (discId === 'tailoring'
        ? '织纹向【' + vectorCore + '】细密敛合'
        : '气机向【' + vectorCore + '】缓缓收束'));
  const phase2Vector = sanitizeNoStatNumbers(phase2Raw);
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes));

  const fullText = sanitizeNoStatNumbers(
    '「' + phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor + '」'
  );

  return {
    blackbox: {
      vesselStatusTitle: shell.vesselStatusTitle,
      vesselColorName: allPlain ? '素朴原色' : palette.name,
      vesselHex: allPlain ? '#8e887f' : palette.hex,
      thermalState: allPlain ? thermalDict.plain : thermalState,
      thermalLevel: allPlain ? 42 : thermalLevel,
      volatilityLabel: reaction.volatilityProfile ? reaction.volatilityProfile.label : (shell.idleBlackbox ? shell.idleBlackbox.volatilityLabel : '稳态明炉'),
      lossSensory,
      sensoryVisual: phase1Visual + '。',
      balanceHint: sanitizeNoStatNumbers(balanceHint),
      skyWhisper: sanitizeNoStatNumbers(skyWhisper),
      fragments
    },
    riddle: {
      phase1Visual,
      phase2Vector,
      phase3Metaphor,
      fullText
    }
  };
}

// ---- src/core/actionTextBuilder.js ----
const AUTO_TARGET_NAME_TOKEN = '{请按照所投材料自拟名字}';

const DEFAULT_CUSTOM_PROMPT_TEMPLATE =
  '{{征兆}}\n（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）';

function formatDcMod(dcMod) {
  const n = Number(dcMod) || 0;
  if (n < 0) return 'DC ' + n;
  if (n > 0) return 'DC +' + n;
  return 'DC ±0';
}

function formatDcModLabel(dcMod) {
  return formatDcMod(dcMod);
}

// Transitional aliases preserved for callers still referencing checkBonus wording
function formatCheckBonus(bonus) {
  const n = Number(bonus) || 0;
  if (n > 0) return '+' + n;
  if (n < 0) return String(n);
  return '±0';
}

function formatCheckBonusLabel(bonus) {
  const n = Number(bonus) || 0;
  if (n > 0) return '检定 +' + n;
  if (n < 0) return '检定 ' + n;
  return '检定 ±0';
}

function buildSkyAndOperatorSummary(reaction, skyContext) {
  const parts = [];
  if (reaction.skyMatrixLabel) {
    parts.push(reaction.skyMatrixLabel);
  } else if (skyContext && skyContext.ready && skyContext.source === 'astaria-live') {
    const periodMap = { morning: '晨间', noon: '正午', dusk: '黄昏', night: '夜晚' };
    const pText = skyContext.time && periodMap[skyContext.time.period] ? periodMap[skyContext.time.period] : '';
    if (pText) parts.push(pText + '常规天时');
  }

  const skyNames = (reaction.skyModifiers || []).map((m) => m.name);
  if (skyNames.length > 0) {
    parts.push(skyNames.join('、'));
  }

  const opNames = (reaction.operators || []).map((op) => op.name);
  if (opNames.length > 0) {
    parts.push(opNames.join(' · '));
  }

  return parts.length > 0 ? parts.join(' · ') : '常规平衡配伍';
}

function formatSlotMaterialItem(entry) {
  const item = entry.item;
  const name = item.displayName || item.profile.name;
  const quality = item.quality || '普通';
  const qty = Math.max(1, parseInt(item.useQty || 1, 10) || 1);
  return entry.slotLabel + '[' + name + '(' + quality + ')]×' + qty;
}

function interpolateCustomPrompt(template, ctx) {
  const raw = String(template || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\{\{\s*行业\s*\}\}/g, ctx.disciplineName || '')
    .replace(/\{\{\s*目标\s*\}\}/g, ctx.targetName || '')
    .replace(/\{\{\s*品质\s*\}\}/g, ctx.quality || '')
    .replace(/\{\{\s*征兆\s*\}\}/g, ctx.riddleText || '')
    .replace(/\{\{\s*(?:DC修正|加值)\s*\}\}/g, ctx.dcModText || '');
}

function buildReactionActionText(params) {
  const reaction = params && params.reaction;
  const composed = params && params.composed;
  const skyContext = params && params.skyContext;
  const autoTargetName = Boolean(params && params.autoTargetName);
  const rawTargetName = String((params && params.targetName) || '').trim();
  const targetName = autoTargetName
    ? AUTO_TARGET_NAME_TOKEN
    : (rawTargetName || (reaction && reaction.discipline ? '未命名' + reaction.discipline.name + '造物' : '未命名造物'));

  if (!reaction || !reaction.ready) {
    return '';
  }

  const disc = reaction.discipline || CRAFT_DISCIPLINES.alchemy;
  const shell = getDisciplineShell(disc.id);
  const tierLabel = reaction.craftTier === 'semi' ? '半成品' : '成品';
  const qtyText = '×' + reaction.quantity;
  const verifiedRecipeTitle = String((params && params.verifiedRecipeName) || '').trim();
  let blueprintNote = '';
  if (reaction.craftTier === 'final') {
    if (reaction.hasVerifiedSelfRecipe && !autoTargetName && targetName !== AUTO_TARGET_NAME_TOKEN) {
      blueprintNote = '｜依本人已验证' + (shell.selfRecipeLabel || '自研秘方') + '《' + (verifiedRecipeTitle || targetName) + '》批量投产';
    } else if (reaction.hasBlueprint) {
      blueprintNote = '｜持图纸';
    } else {
      blueprintNote = '｜无图纸单件';
    }
  }

  const lines = [];
  lines.push('【发起生产制作】');
  lines.push(
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · ' + tierLabel +
    '（目标：' + targetName + ' ' + qtyText + '｜目标品质：' + reaction.effectiveQuality + blueprintNote + '）'
  );

  // Preprocess declarations
  const preprocessSteps = [];
  for (let i = 0; i < reaction.entries.length; i++) {
    const meta = reaction.entries[i].item.preprocessMeta;
    if (meta && meta.applied) {
      preprocessSteps.push(meta.summaryText);
    }
  }
  if (preprocessSteps.length > 0) {
    lines.push('- 前道处理：' + preprocessSteps.join('；') + shell.preprocessJoinText);
  }

  const slotMaterialList = reaction.entries.map(formatSlotMaterialItem).join(' + ');
  lines.push('- 投入材料：' + slotMaterialList);

  const hasExplicitTechnique = Boolean(
    params && (
      params.craftTechnique ||
      (params.craftTechniques && params.craftTechniques[disc.id]) ||
      (disc.id === 'alchemy' && (params.alchemySolvent === 'water' || params.alchemySolvent === 'oil'))
    )
  );
  if (hasExplicitTechnique) {
    const tech = resolveCraftTechnique(disc.id, params.craftTechnique || params.craftTechniques, params.alchemySolvent);
    lines.push('- ' + tech.switchMeta.actionLineTitle + '：' + tech.actionText);
  }

  const summary = buildSkyAndOperatorSummary(reaction, skyContext);
  lines.push('- 天时与配伍：' + summary);

  // Immutable baseDC anchor + unambiguous -DC / +DC contract (Section 1.2)
  const dcFloor = reaction.finalDcFloor || reaction.dcFloor || 4;
  lines.push(
    '- 原版品质基准DC：' + reaction.effectiveQuality + '品质基准值 ' + reaction.baseDc +
    '（保持原值，材料固有DC+X与角色技能/设施DC-X按原版协议照常计入）'
  );

  const dcMod = Number(reaction.dcMod) || 0;
  const breakdown = reaction.dcBreakdown;
  const details = [];
  if (breakdown) {
    details.push('星轨配伍 ' + formatCheckBonus(breakdown.ritualDcMod) + (breakdown.backlashDc ? '（含灵性反噬，已套阶位护栏）' : ''));
    details.push('主副材固有阻力驯化 ' + formatCheckBonus(-breakdown.abTameDc) +
      (breakdown.abTameDc && breakdown.materials.some((m) => m.source === 'anchor' && m.estimatedAdjustment > 0) ? '（含品质锚点估算）' : ''));
    if (breakdown.auxCalibratedExemptDc) details.push('已标定辅媒自身免阻 ' + formatCheckBonus(-breakdown.auxCalibratedExemptDc));
    if (breakdown.floorAdjustmentDc) details.push('保底回补 ' + formatCheckBonus(breakdown.floorAdjustmentDc));
  }
  lines.push('- 神秘学配伍DC修正：' + formatDcMod(dcMod) +
    '（{制作检定}「基础DC」行照常全额计入材料原有 DC+X（仅下列未标定辅媒例外），再一次性' +
    (dcMod < 0 ? '减去 ' + Math.abs(dcMod) : dcMod > 0 ? '加上 ' + dcMod : '计入零修正') +
    '，记作 [神秘学驯材与配伍]DC[' + formatCheckBonus(dcMod) + ']；' +
    (details.length ? details.join('、') + '，明细仅供核账、不得重复加减；' : '') +
    '所有材料、技能、设施与免阻结算完毕后，最终DC保底不低于 ' + dcFloor + '；不足则按该保底结算）');

  if (breakdown && breakdown.auxUncalibratedSlots.length) {
    const auxNotes = breakdown.auxUncalibratedSlots.map(({ slotKey, slotIndex, exemptPercent }) => {
      const entry = (reaction.entries || []).find((candidate) => candidate.slotKey === slotKey && candidate.slotIndex === slotIndex);
      const item = entry && entry.item;
      const label = entry ? entry.slotLabel + '[' + (item.displayName || item.profile.name) + '(' +
        (item.quality || '普通') + ')]' : (slotKey === 'medium' ? '中和辅媒' : '引星辅媒') + '[未命名材料]';
      return label + '免计 ' + exemptPercent + '% 自身材料DC修正（仅将余下 ' + (100 - exemptPercent) +
        '% 计入基础DC该材料项，未并入上方合并账单，仍须遵守最终DC保底）';
    });
    lines.push('- 辅媒顺应免阻：' + auxNotes.join('；') + '。');
  }

  // Extreme Polarization Route (Section 3.2)
  if (reaction.polarization) {
    const pol = reaction.polarization;
    lines.push('- 极端偏科路线：【' + pol.name + '】（词条倾向：' + pol.flavor + '；成器后按检定等级与品质规则裁定）');
  }

  const shifts = reaction.masteryShifts;
  if (shifts) {
    const mastery = [['极端偏科', shifts.polarization], ['半成品提纯', shifts.refinement], ['极危工况', shifts.critical]]
      .filter(([, shift]) => shift < 0);
    if (mastery.length) {
      lines.push('- 精益求精阈值修正：阈值额外降低 ' + -mastery.reduce((total, [, shift]) => total + shift, 0) +
        '（' + mastery.map(([label, shift]) => label + ' ' + shift).join('、') + '；合计只计一次，不改成功DC）。');
    }
  }

  if (reaction.protection) {
    const { stars, normalFailureLossRate, naturalOne } = reaction.protection;
    lines.push('- 稳态护炉契约：' + stars.join('、') + '守恒；常规失败投入物损耗降至 ' + normalFailureLossRate * 100 + '%。' +
      (naturalOne ? '成品判定骰值为 ' + naturalOne.trigger + ' 时允许 ' + naturalOne.rerolls +
        ' 次星轨重骰，沿用原骰池规则、以重骰结果为准；不得与同类重骰叠加。' : ''));
  }
  if (reaction.inscriptionAnchor) {
    const anchor = reaction.inscriptionAnchor;
    lines.push('- 微弱法则/铭文锚定（仅成器时作叙事方向）：' +
      sanitizeNoStatNumbers(anchor.starName + ' · ' + anchor.theme + '（' + anchor.skyLabel + '）') + '；不预设具体属性或数值。');
  }

  // Volatility / Discipline-specific Risk Clause (Section 3.3)
  if (reaction.volatilityProfile && reaction.volatilityProfile.clause) {
    lines.push('- ' + (shell.riskClauseTitle || '炉压风险契约') + '：' + reaction.volatilityProfile.clause);
  }

  // Silent Loss -> Quality Prefix Anchor (Section 4.2, zero lossScore exposure)
  if (reaction.silentLoss && reaction.silentLoss.actionNote) {
    const prefixLabel = reaction.silentLoss.prefix ? ('冠名前缀建议「' + reaction.silentLoss.prefix + '」｜') : '标准正名｜';
    lines.push('- 成器品相锚定（仅检定成功时生效）：' + prefixLabel + reaction.silentLoss.actionNote);
    if (reaction.silentLoss.bonusGuidance) {
      lines.push('- 冠名前缀加成指导（空泛倾向，不写具体数值，适配任何成品类型）：' + reaction.silentLoss.bonusGuidance);
    }
  }

  // Proficiency narrative flavor (Section 5.1)
  if (reaction.proficiencyNarrative) {
    lines.push('- 手艺临场状态：' + reaction.proficiencyNarrative);
  }

  if (reaction.downgradeWarning) {
    lines.push('- 品质校验提示：' + reaction.downgradeWarning);
  }
  if (reaction.controlledLicenseWarning) {
    lines.push('- 管制许可提示：' + reaction.controlledLicenseWarning);
  }

  const riddleText = composed && composed.riddle && composed.riddle.fullText
    ? sanitizeNoStatNumbers(composed.riddle.fullText)
    : '「器中气机平稳流转，成器之韵静待揭晓。」';

  const customEnabled = Boolean(params && params.customPromptEnabled);
  const customMode = params && params.customPromptMode === 'replace' ? 'replace' : 'append';
  const customInterpolated = customEnabled
    ? interpolateCustomPrompt(params && params.customPromptText, {
        disciplineName: disc.name,
        targetName,
        quality: reaction.effectiveQuality,
        riddleText,
        dcModText: formatDcMod(dcMod)
      })
    : '';

  if (customEnabled && customInterpolated && customMode === 'replace') {
    lines.push('- ' + shell.riddleHeading + '：');
    const customLines = customInterpolated.split(/\r?\n/);
    for (let i = 0; i < customLines.length; i++) {
      lines.push('  ' + customLines[i]);
    }
  } else {
    lines.push(
      '- ' + shell.riddleHeading + '（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）：'
    );
    lines.push('  ' + riddleText);
    if (customEnabled && customInterpolated) {
      lines.push('- 自定义叙事提示：' + customInterpolated);
    }
  }

  return lines.join('\n');
}

function buildPreprocessActionText(params) {
  const disciplineId = (params && params.discipline) || 'alchemy';
  const disc = CRAFT_DISCIPLINES[disciplineId] || CRAFT_DISCIPLINES.alchemy;
  const preprocessed = params && params.preprocessedItem;
  if (!preprocessed || !preprocessed.preprocessMeta) {
    return '';
  }
  const meta = preprocessed.preprocessMeta;
  const lines = [
    '【发起生产制作】',
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · 基础加工（无需图纸与检定）',
    '- 加工内容：将背包中的原材料[' + meta.originalName + '(' + meta.quality + ')]×' + meta.quantity +
      ' 执行「' + meta.methodLabel + '」（' + meta.methodVerb + '），转化为基础' + disc.name + '材料[' + meta.outputName + ']',
    '- 说明：请按<生产制作协议>基础加工规则执行形态转换与{生产结算}。'
  ];
  return lines.join('\n');
}

// ---- src/bridge/hostBridge.js ----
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

// ---- src/bridge/updateService.js ----
const AOC_UPDATE_BUNDLE_PATH = 'dist/astaria-occult-crafting.bundle.js';
const AOC_UPDATE_CACHE_KEY = 'aoc_update_cache_v1';
const AOC_UPDATE_COOLDOWN_MS = 5 * 60 * 1000;
const AOC_UPDATE_FAILURE_COOLDOWN_MS = 15 * 1000;

function normalizeAocRepo(raw) {
  const value = String(raw || '').trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');
  const match = value.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  return match ? match[1] + '/' + match[2] : '';
}

function normalizeAocManifestUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.href;
  } catch (_) {
    return '';
  }
}

function buildAocBundleUrl(repo, ref, node) {
  const hosts = node === 'gcore'
    ? ['gcore.jsdelivr.net']
    : (node === 'testingcf' ? ['testingcf.jsdelivr.net'] : (node === 'cdn' ? ['cdn.jsdelivr.net'] : ['fastly.jsdelivr.net', 'cdn.jsdelivr.net', 'testingcf.jsdelivr.net']));
  return hosts.map((host) => 'https://' + host + '/gh/' + repo + '@' + ref + '/' + AOC_UPDATE_BUNDLE_PATH);
}

async function fetchAocText(url, options) {
  const opts = options || {};
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) throw new Error('fetch_unavailable');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs || 2500) : null;
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!response || response.ok === false) {
      const error = new Error('http_' + (response && response.status));
      error.status = response && response.status;
      error.retryAfter = response && response.headers && response.headers.get ? response.headers.get('retry-after') : null;
      throw error;
    }
    return await response.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseAocTagsPayload(text) {
  let data;
  try { data = JSON.parse(text); } catch (_) { return []; }
  if (!Array.isArray(data)) return [];
  return data.map((entry) => normalizeAocVersionTag(entry && (entry.name || entry.version || entry.tag_name))).filter(Boolean);
}

function parseAocJsdelivrVersions(text) {
  let data;
  try { data = JSON.parse(text); } catch (_) { return []; }
  if (!data || !Array.isArray(data.versions)) return [];
  return data.versions.map((entry) => normalizeAocVersionTag(entry && entry.version)).filter(Boolean);
}

function selectAocRemoteVersion(tags, currentVersion, channel) {
  const candidates = tags.filter((tag) => {
    const parsed = parseAocSemVerForUpdate(tag);
    if (!parsed) return false;
    if (channel === 'dev') return true;
    return parsed.pre.length === 0 && !parsed.dev;
  });
  candidates.sort((a, b) => compareAocSemVer(b, a));
  return candidates[0] || null;
}

function parseAocSemVerForUpdate(raw) {
  // Kept local to avoid exporting a second parser through the flattened bundle namespace.
  const match = String(raw || '').match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  return { pre: match[4] ? match[4].split('.') : [], dev: (match[5] || '').split('.').includes('dev') };
}

function readAocUpdateCache(storage) {
  try {
    const raw = storage && storage.getItem(AOC_UPDATE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

function writeAocUpdateCache(storage, value) {
  try {
    if (storage) storage.setItem(AOC_UPDATE_CACHE_KEY, JSON.stringify(value));
  } catch (_) { /* Storage is optional in sandboxed/Tauri contexts. */ }
}

async function checkAocUpdates(options) {
  const opts = options || {};
  const channel = ['stable', 'dev', 'custom'].includes(opts.channel) ? opts.channel : 'stable';
  const repo = normalizeAocRepo(opts.repo);
  const manifestUrl = normalizeAocManifestUrl(opts.manifestUrl);
  const currentVersion = normalizeAocVersionTag(opts.currentVersion) || 'v0.0.0';
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const storage = opts.storage;
  const cached = readAocUpdateCache(storage);
  const cacheKey = channel + '|' + (channel === 'custom' ? manifestUrl : repo);
  if (!opts.force && cached && cached.key === cacheKey && cached.ok && now - cached.at < AOC_UPDATE_COOLDOWN_MS) {
    return { ...cached.result, cached: true, checkedAt: cached.at };
  }
  if (!opts.force && cached && cached.key === cacheKey && !cached.ok && now - cached.at < AOC_UPDATE_FAILURE_COOLDOWN_MS) {
    return { ok: false, reason: cached.result.reason || 'check_failed', coolingDown: true, cached: true };
  }

  let result;
  if (channel === 'custom') {
    if (!manifestUrl) {
      result = { ok: false, reason: 'manifest_missing', message: '请先填写自定义更新清单地址。' };
    } else {
      try {
        const text = await fetchAocText(manifestUrl, opts);
        if (/^\s*</.test(text)) throw new Error('invalid_manifest');
        const manifest = JSON.parse(text);
        const version = normalizeAocVersionTag(manifest.version);
        const url = normalizeAocManifestUrl(manifest.url);
        if (!version || !url) throw new Error('invalid_manifest');
        result = {
          ok: true,
          channel,
          currentVersion,
          remoteVersion: version,
          hasUpdate: compareAocSemVer(version, currentVersion) > 0,
          sameLineSafe: compareMajorMinor(version, currentVersion) === 0,
          url,
          notes: typeof manifest.notes === 'string' ? manifest.notes.slice(0, 500) : '',
          source: manifestUrl
        };
      } catch (error) {
        result = { ok: false, reason: 'manifest_failed', message: '更新清单读取失败：' + (error.message || '网络错误') };
      }
    }
  } else {
    if (!repo) {
      result = { ok: false, reason: 'repo_missing', message: '尚未配置发布仓库，请填写 GitHub owner/repo。' };
    } else if (channel === 'dev') {
      result = await checkAocDevChannel(repo, currentVersion, opts);
    } else {
      result = await checkAocStableChannel(repo, currentVersion, opts);
    }
  }

  const wrapped = { key: cacheKey, ok: result.ok, at: now, result };
  writeAocUpdateCache(storage, wrapped);
  return { ...result, cached: false, checkedAt: now };
}

function compareMajorMinor(a, b) {
  const pa = parseAocSemVerForUpdate(a);
  const pb = parseAocSemVerForUpdate(b);
  if (!pa || !pb) return 1;
  const na = String(a).match(/^v?(\d+)\.(\d+)/);
  const nb = String(b).match(/^v?(\d+)\.(\d+)/);
  return na && nb && na[1] === nb[1] && na[2] === nb[2] ? 0 : 1;
}

async function checkAocStableChannel(repo, currentVersion, opts) {
  const tagsApi = 'https://api.github.com/repos/' + repo + '/tags?per_page=100';
  const versionsApi = 'https://data.jsdelivr.com/v1/packages/gh/' + repo;
  let tags = [];
  let source = tagsApi;
  try {
    tags = parseAocTagsPayload(await fetchAocText(tagsApi, opts));
    if (!tags.length) throw new Error('empty_tags');
  } catch (_) {
    source = versionsApi;
    try {
      tags = parseAocJsdelivrVersions(await fetchAocText(versionsApi, opts));
    } catch (error) {
      return { ok: false, reason: 'remote_failed', message: '正式渠道暂时不可达：' + (error.message || '网络错误') };
    }
  }
  const remoteVersion = selectAocRemoteVersion(tags, currentVersion, 'stable');
  if (!remoteVersion) return { ok: false, reason: 'no_stable_version', message: '发布仓库中未找到正式版本。' };
  return {
    ok: true,
    channel: 'stable',
    currentVersion,
    remoteVersion,
    hasUpdate: compareAocSemVer(remoteVersion, currentVersion) > 0,
    sameLineSafe: compareMajorMinor(remoteVersion, currentVersion) === 0,
    url: buildAocBundleUrl(repo, remoteVersion, 'cdn')[0],
    notes: '',
    source
  };
}

async function checkAocDevChannel(repo, currentVersion, opts) {
  const urls = buildAocBundleUrl(repo, 'main', 'fastly');
  for (let i = 0; i < urls.length; i++) {
    try {
      const code = await fetchAocText(urls[i], { ...opts, timeoutMs: opts.timeoutMs || 2500 });
      const validation = validateAocBundle(code);
      if (!validation.ok) continue;
      return {
        ok: true,
        channel: 'dev',
        currentVersion,
        remoteVersion: validation.version,
        hasUpdate: compareAocSemVer(validation.version, currentVersion) > 0,
        sameLineSafe: compareMajorMinor(validation.version, currentVersion) === 0,
        url: urls[i],
        notes: '',
        source: urls[i]
      };
    } catch (_) { /* try next non-gcore node */ }
  }
  return { ok: false, reason: 'remote_failed', message: '开发渠道节点均不可达。' };
}

function validateAocBundle(code, expectedVersion) {
  const text = String(code || '');
  if (/^\s*</.test(text) || /text\/html/i.test(text.slice(0, 200))) return { ok: false, reason: 'html_response' };
  if (!text || text.length < 1000) return { ok: false, reason: 'empty_bundle' };
  const version = extractAocBundleVersion(text);
  if (!version) return { ok: false, reason: 'version_missing' };
  if (expectedVersion && version !== normalizeAocVersionTag(expectedVersion)) {
    return { ok: false, reason: 'version_mismatch', expectedVersion, actualVersion: version };
  }
  if (!/__AOC_API__/.test(text.slice(0, 4096)) && !/bootstrapAstariaOccultCrafting/.test(text)) {
    return { ok: false, reason: 'entry_missing' };
  }
  return { ok: true, version, bytes: text.length };
}

async function downloadAocUpdate(result, options) {
  const opts = options || {};
  if (!result || !result.url) return { ok: false, reason: 'update_missing' };
  try {
    const code = await fetchAocText(result.url, { ...opts, timeoutMs: opts.timeoutMs || 6000 });
    const validation = validateAocBundle(code, result.remoteVersion);
    if (!validation.ok) return validation;
    return { ok: true, code, version: validation.version, url: result.url };
  } catch (error) {
    return { ok: false, reason: 'download_failed', message: '新版下载失败：' + (error.message || '网络错误') };
  }
}

function getAocScriptId(host) {
  let id = '';
  try { id = typeof host.getScriptId === 'function' ? String(host.getScriptId() || '') : ''; } catch (_) {}
  if (!id) {
    try { id = String(host.getIframeName && host.getIframeName() || '').match(/TH-script--[^-]+--(.+)$/)?.[1] || ''; } catch (_) {}
  }
  return id;
}

function walkAocScriptNodes(node, visit, seen) {
  if (!node || typeof node !== 'object') return;
  if (seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) walkAocScriptNodes(node[i], visit, seen);
    return;
  }
  visit(node);
  if (Array.isArray(node.scripts)) walkAocScriptNodes(node.scripts, visit, seen);
  if (Array.isArray(node.folders)) walkAocScriptNodes(node.folders, visit, seen);
}

function scanAocHostScript(host) {
  const scriptId = getAocScriptId(host);
  if (!scriptId) return { scriptId: '', scope: null, node: null, trees: null };
  for (const scope of ['global', 'character', 'preset']) {
    try {
      const trees = host.getScriptTrees({ type: scope });
      let found = null;
      walkAocScriptNodes(trees, (node) => {
        if (found) return;
        if (String(node.id ?? node.scriptId ?? '') === scriptId) found = node;
      }, new Set());
      if (found) return { scriptId, scope, node: found, trees };
    } catch (_) { /* unopened character scope etc. */ }
  }
  return { scriptId, scope: null, node: null, trees: null };
}

function getAocScriptBody(node) {
  const field = ['content', 'script', 'code'].find((key) => typeof node[key] === 'string');
  return { field: field || 'content', body: field ? node[field] : '' };
}

async function persistAocUpdate(options) {
  const opts = options || {};
  const host = opts.host;
  if (!host || typeof host.updateScriptTreesWith !== 'function') return { ok: false, reason: 'update_api_missing' };
  const scan = scanAocHostScript(host);
  if (!scan.node) return { ok: false, reason: 'script_not_found' };
  const current = getAocScriptBody(scan.node);
  const importMatch = current.body.match(/import\s*\(\s*['"](https?:\/\/[^'"]*\/dist\/astaria-occult-crafting\.bundle\.js(?:\?[^'"]*)?)['"]\s*\)/i)
    || current.body.match(/import\s+[^;\n]*?\s+from\s+['"](https?:\/\/[^'"]*\/dist\/astaria-occult-crafting\.bundle\.js(?:\?[^'"]*)?)['"]/i);
  if (!importMatch) return { ok: false, reason: 'offline_package', message: '当前是离线内嵌包，不能安全改写正文；请下载新版 JSON 重新导入。' };
  if (!opts.url || !/^https?:\/\//.test(opts.url) || /raw\.githubusercontent\.com/i.test(opts.url)) {
    return { ok: false, reason: 'invalid_persist_url' };
  }
  const cleanUrl = String(opts.url).replace(/[?#].*$/, '');
  let replaced = false;
  const replace = (node) => {
    if (Array.isArray(node)) return node.map(replace);
    if (!node || typeof node !== 'object') return node;
    if (String(node.id ?? node.scriptId ?? '') === scan.scriptId) {
      replaced = true;
      return { ...node, [current.field]: current.body.replace(importMatch[1], cleanUrl), url: cleanUrl };
    }
    return {
      ...node,
      ...(Array.isArray(node.scripts) ? { scripts: node.scripts.map(replace) } : {}),
      ...(Array.isArray(node.folders) ? { folders: node.folders.map(replace) } : {})
    };
  };
  let timer;
  try {
    await Promise.race([
      Promise.resolve(host.updateScriptTreesWith(replace, { type: scan.scope })),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3500); })
    ]);
    if (!replaced) return { ok: false, reason: 'script_not_found' };
    return { ok: true, scope: scan.scope, url: cleanUrl };
  } catch (error) {
    return { ok: false, reason: error && error.message === 'timeout' ? 'timeout' : 'update_failed', message: error.message || '写库失败' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function hotUpdateAocInSession(options) {
  const opts = options || {};
  const host = opts.host;
  const topWin = opts.topWin;
  if (!host || !topWin || typeof opts.evalCode !== 'function') return { ok: false, reason: 'hot_update_unavailable' };
  const scan = scanAocHostScript(host);
  if (!scan.node) return { ok: false, reason: 'rollback_unavailable', message: '无法读取当前脚本正文，拒绝执行不可回滚的热更新。' };
  const previous = getAocScriptBody(scan.node).body;
  if (!previous || extractAocBundleVersion(previous) == null) return { ok: false, reason: 'rollback_unavailable' };
  if (opts.isDestroyed && opts.isDestroyed()) return { ok: false, reason: 'destroyed' };
  if (typeof opts.closePanel === 'function') opts.closePanel();
  const oldInstance = topWin.__AOC_INSTANCE__;
  if (oldInstance && typeof oldInstance.destroy === 'function') oldInstance.destroy();
  try {
    opts.evalCode(opts.code);
    const nextInstance = topWin.__AOC_INSTANCE__;
    const expectedVersion = extractAocBundleVersion(opts.code);
    if (!nextInstance || nextInstance === oldInstance || normalizeAocVersionTag(nextInstance.version) !== expectedVersion) {
      throw new Error('new_instance_missing:' + (nextInstance ? String(nextInstance.version) : 'none') + ':' + expectedVersion);
    }
    return { ok: true, version: expectedVersion, persisted: false };
  } catch (error) {
    try { opts.evalCode(previous); } catch (_) { /* preserve original error */ }
    return { ok: false, reason: 'execution_failed', message: error.message || '新版执行失败，已尝试恢复旧版。' };
  }
}

// ---- src/bridge/inventoryScanner.js ----
const CHINESE_TIER_MAP = {
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7
};

function parsePositiveInt(val, fallback) {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return val > 0 ? Math.floor(val) : 0;
  }
  if (typeof val === 'string') {
    const m = val.match(/\d+/);
    if (m) {
      const parsed = parseInt(m[0], 10);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
  }
  return fallback;
}

const EFFECT_OCCULT_KEYS = Object.freeze([
  '性质与神秘学定性',
  '神秘学定性',
  '定性',
  'occult'
]);

function isHiddenControlKey(key) {
  if (!key) return true;
  const k = String(key);
  return k.startsWith('_') || k.startsWith('$') || k === 'hidden' || k === '__hidden';
}

function unwrapMvuLeaf(node) {
  if (Array.isArray(node) && node.length >= 1 && typeof node[0] !== 'object') {
    return node[0];
  }
  return node;
}

function unwrapMvuObjectOrLeaf(node) {
  if (Array.isArray(node)) {
    if (node.length === 2 && typeof node[1] === 'string' && node[0] !== undefined) {
      if (node[0] && typeof node[0] === 'object' && !Array.isArray(node[0])) {
        return node[0];
      }
      if (typeof node[0] !== 'object') {
        return node[0];
      }
    }
    if (node.length >= 1 && typeof node[0] !== 'object') {
      return node[0];
    }
  }
  return node;
}

function stringifyReadableValue(val, depth) {
  if (val == null || typeof val === 'boolean') return '';
  const level = depth || 0;
  if (typeof val === 'string') return val.trim();
  if (typeof val === 'number') return Number.isFinite(val) ? String(val) : '';

  if (Array.isArray(val)) {
    // MVU tuple [scalar/object, description]
    if (val.length === 2 && typeof val[1] === 'string' && val[0] !== undefined) {
      if (typeof val[0] !== 'object' || (val[0] && !Array.isArray(val[0]))) {
        return stringifyReadableValue(val[0], level);
      }
    }
    if (level >= 2) return '';
    const parts = [];
    for (let i = 0; i < val.length; i++) {
      const piece = stringifyReadableValue(val[i], level + 1);
      if (piece) parts.push(piece);
    }
    return parts.join('、');
  }

  if (typeof val === 'object') {
    if (level >= 2) return '';
    const keys = Object.keys(val);
    const pairs = [];
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (isHiddenControlKey(k)) continue;
      const piece = stringifyReadableValue(val[k], level + 1);
      if (piece) pairs.push(k + '：' + piece);
    }
    return pairs.join('；');
  }

  return '';
}

function extractMaterialDcTag(text) {
  if (!text) return null;
  const s = String(text).normalize('NFKC');
  const m = s.match(/(?:材料\s*DC(?:\s*修正)?|\bDC\s*修正)\s*:?\s*([+-]\s*\d+)(?![\d.]|\s*(?:[%~～—–]|-\s*\d|至\s*\d|到\s*\d))/i) ||
    s.match(/[([【](?:普通|优良|稀有|史诗|传说|神话)\s*[,、]\s*DC\s*([+-]\s*\d+)\s*[)\]】]/i) ||
    s.match(/^\s*DC\s*([+-]\s*\d+)\s*$/i);
  const normalized = m && m[1].replace(/\s+/g, '');
  return normalized && Number.isSafeInteger(Number(normalized)) ? 'DC' + normalized : null;
}

function extractMvuTags(rawTags) {
  if (rawTags == null || typeof rawTags === 'boolean') return [];
  let node = rawTags;
  if (Array.isArray(node) && node.length === 2 && typeof node[1] === 'string' && Array.isArray(node[0])) {
    node = node[0];
  } else if (Array.isArray(node) && node.length === 2 && typeof node[1] === 'string' && typeof node[0] === 'string' && /[、，,;；/|]/.test(node[0])) {
    node = node[0];
  }

  const out = [];
  const seen = new Set();
  const pushTag = (val) => {
    const s = String(val || '').trim();
    if (!s || s.length > 24 || isHiddenControlKey(s)) return;
    if (!seen.has(s) && out.length < 8) {
      seen.add(s);
      out.push(s);
    }
  };

  if (typeof node === 'string') {
    const parts = node.split(/[、，,;；/|]+/);
    for (let i = 0; i < parts.length; i++) {
      pushTag(parts[i]);
    }
    return out;
  }

  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) {
      const leaf = unwrapMvuLeaf(node[i]);
      if (typeof leaf === 'string' || typeof leaf === 'number') {
        pushTag(leaf);
      }
    }
  }

  return out;
}

function flattenEffectField(rawEffect) {
  if (rawEffect == null || typeof rawEffect === 'boolean') {
    return { occult: '', text: '', entries: [], materialDcNote: null };
  }

  // Unwrap top-level MVU tuple [objectValue, fieldDescription]
  let node = rawEffect;
  if (Array.isArray(node) && node.length === 2 && typeof node[1] === 'string') {
    if (node[0] && typeof node[0] === 'object' && !Array.isArray(node[0])) {
      node = node[0];
    } else if (typeof node[0] === 'string' || typeof node[0] === 'number') {
      const valText = String(node[0]).trim();
      const dcTag = extractMaterialDcTag(valText);
      return {
        occult: '',
        text: valText,
        entries: valText ? [{ key: '效果', value: valText, dcModTag: dcTag }] : [],
        materialDcNote: dcTag
      };
    }
  }

  if (typeof node === 'string' || typeof node === 'number') {
    const valText = String(node).trim();
    const dcTag = extractMaterialDcTag(valText);
    return {
      occult: '',
      text: valText,
      entries: valText ? [{ key: '效果', value: valText, dcModTag: dcTag }] : [],
      materialDcNote: dcTag
    };
  }

  if (Array.isArray(node)) {
    let occult = '';
    const textParts = [];
    const entries = [];
    let materialDcNote = null;
    for (let i = 0; i < node.length; i++) {
      const el = node[i];
      if (el == null || typeof el === 'boolean') continue;
      if (typeof el === 'object') {
        const sub = flattenEffectField(el);
        if (!occult && sub.occult) occult = sub.occult;
        if (sub.text) textParts.push(sub.text);
        if (sub.entries && sub.entries.length > 0) {
          for (let j = 0; j < sub.entries.length; j++) entries.push(sub.entries[j]);
        }
        if (!materialDcNote && sub.materialDcNote) materialDcNote = sub.materialDcNote;
      } else {
        const s = String(el).trim();
        if (s) {
          const dcTag = extractMaterialDcTag(s);
          textParts.push(s);
          entries.push({ key: '效果', value: s, dcModTag: dcTag });
          if (!materialDcNote && dcTag) materialDcNote = dcTag;
        }
      }
    }
    return { occult, text: textParts.join('；'), entries, materialDcNote };
  }

  if (typeof node === 'object') {
    let occult = '';
    const consumedOccultKeys = new Set();
    for (let i = 0; i < EFFECT_OCCULT_KEYS.length; i++) {
      const okKey = EFFECT_OCCULT_KEYS[i];
      if (Object.prototype.hasOwnProperty.call(node, okKey)) {
        consumedOccultKeys.add(okKey);
        if (!occult) {
          const extracted = stringifyReadableValue(node[okKey], 0);
          if (extracted) occult = extracted;
        }
      }
    }

    const keys = Object.keys(node);
    const textParts = [];
    const entries = [];
    let materialDcNote = null;
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (isHiddenControlKey(k) || consumedOccultKeys.has(k)) continue;
      const readable = stringifyReadableValue(node[k], 0);
      if (readable) {
        const dcTag = extractMaterialDcTag(readable) || extractMaterialDcTag(k + '：' + readable);
        textParts.push(k + '：' + readable);
        entries.push({ key: k, value: readable, dcModTag: dcTag });
        if (!materialDcNote && dcTag) {
          materialDcNote = dcTag;
        }
      }
    }

    return {
      occult,
      text: textParts.join('；'),
      entries,
      materialDcNote
    };
  }

  return { occult: '', text: '', entries: [], materialDcNote: null };
}

function normalizeObjectInventoryEntry(entry, fallbackName) {
  const qtyRaw = unwrapMvuLeaf(entry.数量 != null ? entry.数量 : (entry.count != null ? entry.count : entry.qty));
  const qty = parsePositiveInt(qtyRaw, 1);
  if (qty <= 0) return null;

  const explicitName = unwrapMvuLeaf(entry.名称 || entry.物品名 || entry.名字 || entry.name || entry.title);
  const rawName = explicitName ? String(explicitName) : fallbackName;
  if (!rawName) return null;

  const rawEffect = entry.效果 != null
    ? entry.效果
    : (entry.特性 != null ? entry.特性 : (entry.用途 != null ? entry.用途 : entry.effect));
  const effectParsed = flattenEffectField(rawEffect);

  const rawTopOccult = entry.性质与神秘学定性 != null
    ? entry.性质与神秘学定性
    : (entry.神秘学定性 != null
      ? entry.神秘学定性
      : (entry.定性 != null ? entry.定性 : entry.occult));
  const topOccult = stringifyReadableValue(rawTopOccult, 0);

  const rawDesc = entry.描述 != null
    ? entry.描述
    : (entry.简介 != null ? entry.简介 : (entry.说明 != null ? entry.说明 : entry.description));
  const rawNote = entry.备注 != null ? entry.备注 : entry.note;
  const rawTags = entry.标签 != null ? entry.标签 : (entry.tags != null ? entry.tags : entry.tag);

  return {
    rawName: String(rawName),
    quantity: qty,
    quality: unwrapMvuLeaf(entry.品质 || entry.品阶 || entry.quality || entry.grade) || null,
    type: unwrapMvuLeaf(entry.类型 || entry.type) || null,
    category: unwrapMvuLeaf(entry.分类 || entry.category) || null,
    tags: extractMvuTags(rawTags),
    description: stringifyReadableValue(rawDesc, 0),
    effect: effectParsed.text,
    effectEntries: effectParsed.entries,
    materialDcNote: effectParsed.materialDcNote,
    occult: topOccult || effectParsed.occult,
    note: stringifyReadableValue(rawNote, 0)
  };
}

function locateInventorySource(statData) {
  if (!statData || typeof statData !== 'object') return null;
  const hero = statData.主角 || statData.角色 || statData.玩家 || null;
  const candidates = [
    hero && hero.背包,
    hero && hero.物品,
    hero && hero.行囊,
    statData.背包,
    statData.物品,
    statData.行囊
  ];

  for (let i = 0; i < candidates.length; i++) {
    let candidate = candidates[i];
    if (candidate == null) continue;
    // Handle MVU tuple wrapper [value, description]
    if (Array.isArray(candidate) && candidate.length === 2 && typeof candidate[1] === 'string' && typeof candidate[0] === 'object') {
      candidate = candidate[0];
    }
    if (candidate && typeof candidate === 'object' && !Array.isArray(candidate)) {
      if (candidate.物品 && (typeof candidate.物品 === 'object' || typeof candidate.物品 === 'string')) {
        return candidate.物品;
      }
      if (candidate.列表 && (typeof candidate.列表 === 'object' || typeof candidate.列表 === 'string')) {
        return candidate.列表;
      }
    }
    return candidate;
  }
  return null;
}

function extractRawInventoryItems(rawInventory) {
  if (rawInventory == null) {
    return { items: [], sourceShape: 'empty' };
  }

  // Shape 3: Text list ("熔岩火岩x3、山泉活水×2、丰收祝圣金麦（优良）x4")
  if (typeof rawInventory === 'string') {
    // Keep commas inside quality/DC annotations attached to the stack name.
    const tokens = (rawInventory.match(/(?:\([^()\r\n]*\)|（[^（）\r\n]*）|\[[^\[\]\r\n]*\]|【[^【】\r\n]*】|[^、，,;；\r\n(（\[【]|[(（\[【])+/g) || [])
      .map((s) => s.trim())
      .filter(Boolean);
    const items = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      const cleaned = cleanItemName(token);
      if (!cleaned.baseName) continue;
      items.push({
        rawName: token,
        quantity: cleaned.detectedQty || 1,
        quality: cleaned.detectedQuality || null,
        type: null,
        category: null,
        description: '',
        effect: '',
        occult: '',
        note: ''
      });
    }
    return { items, sourceShape: 'string' };
  }

  // Shape 2: Object array ([ { 名称, 数量, 品质, 分类, 效果, ... } ])
  if (Array.isArray(rawInventory)) {
    const items = [];
    for (let i = 0; i < rawInventory.length; i++) {
      const entry = rawInventory[i];
      if (!entry) continue;
      if (typeof entry === 'string') {
        const cleaned = cleanItemName(entry);
        if (!cleaned.baseName) continue;
        items.push({
          rawName: entry,
          quantity: cleaned.detectedQty || 1,
          quality: cleaned.detectedQuality || null,
          type: null,
          category: null,
          description: '',
          effect: '',
          occult: '',
          note: ''
        });
        continue;
      }
      if (typeof entry !== 'object') continue;
      const unwrappedEntry = unwrapMvuObjectOrLeaf(entry);
      if (!unwrappedEntry || typeof unwrappedEntry !== 'object' || Array.isArray(unwrappedEntry)) continue;
      const normalized = normalizeObjectInventoryEntry(unwrappedEntry, null);
      if (normalized) {
        items.push(normalized);
      }
    }
    return { items, sourceShape: 'array' };
  }

  // Shape 1: Object dictionary ({ "熔岩火岩": 3, "霜语兽骨": { 数量: 2, ... } })
  if (typeof rawInventory === 'object') {
    const items = [];
    const keys = Object.keys(rawInventory);
    for (let i = 0; i < keys.length; i++) {
      const key = keys[i];
      if (!key || key.startsWith('$') || key.startsWith('_')) continue;
      const rawVal = rawInventory[key];
      if (rawVal == null || rawVal === false) continue;

      if (typeof rawVal === 'number' || typeof rawVal === 'string') {
        const qty = parsePositiveInt(rawVal, 1);
        if (qty <= 0) continue;
        const cleaned = cleanItemName(key);
        items.push({
          rawName: key,
          quantity: qty,
          quality: cleaned.detectedQuality || null,
          type: null,
          category: null,
          description: typeof rawVal === 'string' && !/^\d+$/.test(rawVal.trim()) ? rawVal : '',
          effect: '',
          occult: '',
          note: ''
        });
        continue;
      }

      if (Array.isArray(rawVal) && rawVal.length >= 1 && (typeof rawVal[0] === 'number' || typeof rawVal[0] === 'string')) {
        const qty = parsePositiveInt(rawVal[0], 1);
        if (qty <= 0) continue;
        items.push({
          rawName: key,
          quantity: qty,
          quality: null,
          type: null,
          category: null,
          description: typeof rawVal[1] === 'string' ? rawVal[1] : '',
          effect: '',
          occult: '',
          note: ''
        });
        continue;
      }

      const val = unwrapMvuObjectOrLeaf(rawVal);
      if (val && typeof val === 'object' && !Array.isArray(val)) {
        const normalized = normalizeObjectInventoryEntry(val, key);
        if (normalized) {
          items.push(normalized);
        }
      }
    }
    return { items, sourceShape: 'dict' };
  }

  return { items: [], sourceShape: 'unknown' };
}

function extractActorStats(statData) {
  if (!statData || typeof statData !== 'object') return null;
  const hero = statData.主角 || statData.角色 || statData;
  if (!hero || typeof hero !== 'object') return null;

  const attrsObj = hero.属性 || hero.四维 || hero.基础属性 || hero;
  const readNum = (obj, keys) => {
    if (!obj || typeof obj !== 'object') return null;
    for (let i = 0; i < keys.length; i++) {
      if (obj[keys[i]] != null) {
        const leaf = unwrapMvuLeaf(obj[keys[i]]);
        const n = Number(leaf);
        if (Number.isFinite(n)) return n;
      }
    }
    return null;
  };

  const attributes = {
    力量: readNum(attrsObj, ['力量', 'STR', 'str']),
    智力: readNum(attrsObj, ['智力', 'INT', 'int']),
    精神: readNum(attrsObj, ['精神', 'SPI', 'WIS', 'spi']),
    敏捷: readNum(attrsObj, ['敏捷', 'AGI', 'DEX', 'agi'])
  };

  let lifeTier = null;
  const tierRaw = unwrapMvuLeaf(hero.生命层级 ?? hero.层级 ?? hero.阶位 ?? statData.生命层级);
  if (typeof tierRaw === 'number' && Number.isFinite(tierRaw)) {
    lifeTier = Math.max(1, Math.min(7, Math.floor(tierRaw)));
  } else if (typeof tierRaw === 'string') {
    const text = tierRaw.normalize('NFKC');
    const m = text.match(/([一二三四五六七]|\d+)\s*(?:生命)?[层階阶]/) || text.match(/^\s*([一二三四五六七]|\d+)\s*$/);
    if (m) lifeTier = CHINESE_TIER_MAP[m[1]] || Math.max(1, Math.min(7, Number(m[1])));
  }

  const hasAnyAttr = Object.values(attributes).some((v) => v != null);
  if (!hasAnyAttr && lifeTier == null) return null;

  return {
    name: String(unwrapMvuLeaf(hero.姓名 || hero.名称 || hero.名字) || '主角'),
    lifeTier,
    attributes
  };
}

function inferBlueprintDiscipline(raw) {
  const blob = [
    raw.rawName || '',
    (Array.isArray(raw.tags) ? raw.tags.join(' ') : ''),
    raw.effect || '',
    raw.description || ''
  ].join(' ');
  if (/锻造|锻打|打铁|铁匠|兵刃|铸剑|铸甲/.test(blob)) return 'forging';
  if (/烹饪|料理|烹调|炖煮|菜谱|食谱|汤肴/.test(blob)) return 'cooking';
  if (/裁缝|缝纫|织造|纺织|制衣|长袍|斗篷|织机/.test(blob)) return 'tailoring';
  if (/炼金|药剂|灵药|秘药|调剂|大秘仪|坩埚/.test(blob)) return 'alchemy';
  return null;
}

function extractBlueprintSummary(raw, index, candidateMaterialNames) {
  const cleaned = cleanItemName(raw.rawName);
  const baseName = cleaned.baseName || String(raw.rawName || '').trim();
  const targetProductName = baseName
    .replace(/(?:标准)?(?:图纸|配方书|配方|设计图|图谱|秘方卷轴)$/, '')
    .trim() || baseName;
  const summary = raw.effect || raw.description || '';
  const searchBlob = [summary, raw.description || '', raw.note || ''].join(' ');
  const mentionedMaterials = [];
  const seenMat = new Set();

  if (Array.isArray(candidateMaterialNames)) {
    for (let i = 0; i < candidateMaterialNames.length; i++) {
      const mName = candidateMaterialNames[i];
      if (!mName || mName.length < 2 || seenMat.has(mName)) continue;
      if (searchBlob.indexOf(mName) >= 0) {
        seenMat.add(mName);
        mentionedMaterials.push(mName);
      }
    }
  }

  return {
    id: 'blueprint:' + baseName + '::' + index,
    rawName: raw.rawName,
    name: baseName,
    targetProductName,
    quality: raw.quality || cleaned.detectedQuality || '优良',
    quantity: raw.quantity || 1,
    disciplineHint: inferBlueprintDiscipline(raw),
    tags: Array.isArray(raw.tags) ? raw.tags.slice() : [],
    summary,
    description: raw.description || '',
    effectEntries: Array.isArray(raw.effectEntries) ? raw.effectEntries.slice() : [],
    mentionedMaterials
  };
}

const CRAFT_CREDENTIAL_TIER_LABELS = Object.freeze({
  0: '0阶外行',
  1: '一阶学徒',
  2: '二阶正式',
  3: '三阶专家',
  4: '四阶大师',
  5: '五阶宗师',
  6: '六阶圣匠'
});

const DISCIPLINE_ROLE_PATTERNS = Object.freeze({
  alchemy: /炼金|药剂师|魔药师|调剂师|炼丹|坩埚/,
  forging: /锻造|铁匠|铸剑|铸甲|冶金|打铁|锻炉|铁砧/,
  cooking: /烹饪|厨师|料理师|主厨|调膳|烹调|食谱/,
  tailoring: /裁缝|织造|缝纫|绣娘|织女|制衣|纺纱/
});

const QUALITY_TO_CRAFT_TIER = Object.freeze({
  '普通': 1,
  '优良': 2,
  '稀有': 3,
  '史诗': 4,
  '传说': 5,
  '神话': 6
});

function parseExplicitCraftTierFromText(text) {
  const s = String(text || '');
  if (/大宗师|圣匠|传奇|六阶|6阶|神话/.test(s)) return 6;
  if (/宗师|五阶|5阶|传说/.test(s)) return 5;
  if (/大师|首席|四阶|4阶|史诗/.test(s)) return 4;
  if (/专家|高阶|资深|三阶|3阶|稀有/.test(s)) return 3;
  if (/正式|熟手|中阶|二阶|2阶|优良/.test(s)) return 2;
  if (/学徒|见习|初阶|一阶|1阶|普通/.test(s)) return 1;
  return null;
}

function collectHeroStringList(rawVal) {
  const out = [];
  const leaf = unwrapMvuObjectOrLeaf(rawVal);
  if (typeof leaf === 'string') {
    const parts = leaf.split(/[、，,\/；;\n]+/).map((x) => x.trim()).filter(Boolean);
    out.push(...parts);
  } else if (Array.isArray(leaf)) {
    for (let i = 0; i < leaf.length; i++) {
      const sub = unwrapMvuLeaf(leaf[i]);
      if (typeof sub === 'string' && sub.trim()) out.push(sub.trim());
    }
  } else if (leaf && typeof leaf === 'object') {
    const keys = Object.keys(leaf);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!k || k.startsWith('$') || k.startsWith('_')) continue;
      const v = unwrapMvuLeaf(leaf[k]);
      if (typeof v === 'string' && v.trim()) out.push(k + ' ' + v.trim());
      else out.push(k);
    }
  }
  return out;
}

function collectHeroRecordObjects(rawVal, depth) {
  const d = typeof depth === 'number' ? depth : 3;
  const out = [];
  if (!rawVal || d <= 0) return out;
  const val = unwrapMvuObjectOrLeaf(rawVal);
  if (Array.isArray(val)) {
    for (let i = 0; i < val.length; i++) {
      const it = unwrapMvuObjectOrLeaf(val[i]);
      if (it && typeof it === 'object' && !Array.isArray(it)) {
        out.push({ name: String(unwrapMvuLeaf(it.名称 || it.名字 || it.name) || ''), obj: it });
      }
    }
  } else if (val && typeof val === 'object') {
    const keys = Object.keys(val);
    for (let i = 0; i < keys.length; i++) {
      const k = keys[i];
      if (!k || k.startsWith('$') || k.startsWith('_')) continue;
      const entry = unwrapMvuObjectOrLeaf(val[k]);
      if (entry && typeof entry === 'object' && !Array.isArray(entry)) {
        const hasLeafShape = entry.品质 || entry.类型 || entry.效果 || entry.描述 || entry.标签;
        if (hasLeafShape) {
          out.push({ name: String(unwrapMvuLeaf(entry.名称 || entry.name) || k), obj: entry });
        } else if (k === '内部资产' || k === '工坊' || k === '设施' || k === '固定资产') {
          out.push(...collectHeroRecordObjects(entry, d - 1));
        } else {
          out.push({ name: k, obj: entry });
        }
      } else if (typeof entry === 'string' && entry.trim()) {
        out.push({ name: k, obj: { 描述: entry.trim() } });
      }
    }
  }
  return out;
}

function extractCraftCredentials(statData) {
  const disciplines = ['alchemy', 'forging', 'cooking', 'tailoring'];
  const byDiscipline = {};
  for (let i = 0; i < disciplines.length; i++) {
    byDiscipline[disciplines[i]] = {
      discipline: disciplines[i],
      tier: 0,
      tierLabel: CRAFT_CREDENTIAL_TIER_LABELS[0],
      sources: [],
      recognizedBonuses: []
    };
  }
  if (!statData || typeof statData !== 'object') {
    return { actorName: '主角', lifeTier: null, byDiscipline };
  }
  const hero = statData.主角 || statData.角色 || statData;
  if (!hero || typeof hero !== 'object') {
    return { actorName: '主角', lifeTier: null, byDiscipline };
  }

  const actorStats = extractActorStats(statData);
  const lifeTier = (actorStats && Number.isFinite(actorStats.lifeTier)) ? actorStats.lifeTier : 1;
  const actorName = (actorStats && actorStats.name) || String(unwrapMvuLeaf(hero.姓名 || hero.名称 || hero.名字) || '主角');

  const pushBonus = (discId, label, note) => {
    const bucket = byDiscipline[discId];
    if (!bucket) return;
    const key = label + ' ' + note;
    if (!bucket.recognizedBonuses.some((b) => (b.label + ' ' + b.note) === key)) {
      bucket.recognizedBonuses.push({ label, note });
    }
  };

  // 1) Scan 主角.技能 (read-only)
  const skills = collectHeroRecordObjects(hero.技能 || hero.特长 || hero.专长, 2);
  for (let i = 0; i < skills.length; i++) {
    const sk = skills[i];
    const tags = extractMvuTags(sk.obj.标签 || sk.obj.tags);
    const eff = flattenEffectField(sk.obj.效果 || sk.obj.效果说明);
    const desc = String(unwrapMvuLeaf(sk.obj.描述 || sk.obj.简介) || '');
    const blob = [sk.name, tags.join(' '), eff.text, desc].join(' ');
    const qRaw = String(unwrapMvuLeaf(sk.obj.品质 || sk.obj.品阶) || '').trim();
    const qTier = QUALITY_TO_CRAFT_TIER[qRaw] || parseExplicitCraftTierFromText(blob) || 1;

    const dcMatch = blob.match(/(?:生产|制作|炼金|锻造|烹饪|裁缝)?\s*DC\s*([+-]\s*\d+)/i);
    const bonusMatch = blob.match(/(?:生产|制作|炼金|锻造|烹饪|裁缝)(?:检定)?\s*([+-]\s*\d+)/);

    for (let d = 0; d < disciplines.length; d++) {
      const discId = disciplines[d];
      if (DISCIPLINE_ROLE_PATTERNS[discId].test(blob)) {
        const entry = byDiscipline[discId];
        if (qTier > entry.tier) entry.tier = qTier;
        if (entry.sources.indexOf('技能:' + sk.name) < 0) entry.sources.push('技能:' + sk.name);
        if (dcMatch) {
          pushBonus(discId, sk.name, 'DC' + dcMatch[1].replace(/\s+/g, ''));
        } else if (bonusMatch) {
          pushBonus(discId, sk.name, '检定' + bonusMatch[1].replace(/\s+/g, ''));
        }
      }
    }
  }

  // 2) Scan 主角.身份 & 主角.职业 (bridges opening persona like "三阶炼金魔女" or "炼金魔女")
  const roleTexts = [
    ...collectHeroStringList(hero.身份),
    ...collectHeroStringList(hero.职业),
    ...collectHeroStringList(hero.头衔)
  ];
  for (let i = 0; i < roleTexts.length; i++) {
    const rt = roleTexts[i];
    const explicitTier = parseExplicitCraftTierFromText(rt);
    for (let d = 0; d < disciplines.length; d++) {
      const discId = disciplines[d];
      if (DISCIPLINE_ROLE_PATTERNS[discId].test(rt)) {
        const entry = byDiscipline[discId];
        const derivedTier = explicitTier != null ? explicitTier : lifeTier;
        if (derivedTier > entry.tier) entry.tier = derivedTier;
        if (entry.sources.indexOf('人设:' + rt) < 0) entry.sources.push('人设:' + rt);
      }
    }
  }

  // 3) Scan 主角.装备 & 主角.资产 (read-only display of workshop / tool DC-N or check+N; NEVER folded into dcMod!)
  const gearAndAssets = [
    ...collectHeroRecordObjects(hero.装备, 2),
    ...collectHeroRecordObjects(hero.资产, 3)
  ];
  for (let i = 0; i < gearAndAssets.length; i++) {
    const item = gearAndAssets[i];
    const eff = flattenEffectField(item.obj.效果 || item.obj.效果说明);
    const desc = String(unwrapMvuLeaf(item.obj.描述 || item.obj.简介 || item.obj.说明) || '');
    const tags = extractMvuTags(item.obj.标签 || item.obj.tags);
    const blob = [item.name, tags.join(' '), eff.text, desc].join(' ');
    const dcMatch = blob.match(/DC\s*(-\s*\d+)/i);
    const checkMatch = blob.match(/(?:生产|制作|炼金|锻造|烹饪|裁缝)[^\n，。,;；]{0,12}?([+]\s*\d+)/);
    if (!dcMatch && !checkMatch) continue;

    const note = dcMatch ? ('DC' + dcMatch[1].replace(/\s+/g, '')) : ('检定' + checkMatch[1].replace(/\s+/g, ''));
    let matchedAny = false;
    for (let d = 0; d < disciplines.length; d++) {
      const discId = disciplines[d];
      if (DISCIPLINE_ROLE_PATTERNS[discId].test(blob)) {
        pushBonus(discId, item.name, note);
        matchedAny = true;
      }
    }
    if (!matchedAny && /工坊|制作|生产/.test(blob)) {
      for (let d = 0; d < disciplines.length; d++) {
        pushBonus(disciplines[d], item.name, note);
      }
    }
  }

  for (let d = 0; d < disciplines.length; d++) {
    const entry = byDiscipline[disciplines[d]];
    entry.tier = Math.max(0, Math.min(6, entry.tier));
    entry.tierLabel = CRAFT_CREDENTIAL_TIER_LABELS[entry.tier] || CRAFT_CREDENTIAL_TIER_LABELS[0];
  }

  return {
    actorName,
    lifeTier,
    byDiscipline
  };
}

function scanInventoryForCrafting(statData, catalog, options) {
  const rawInv = locateInventorySource(statData);
  const extracted = extractRawInventoryItems(rawInv);
  const index = buildMatcherIndex(catalog || BUILTIN_OCCULT_CATALOG);
  const matched = [];
  const rawBlueprints = [];
  let filteredCount = 0;
  let plainCount = 0;

  for (let i = 0; i < extracted.items.length; i++) {
    const raw = extracted.items[i];
    const cleaned = cleanItemName(raw.rawName);
    if (isBlueprintRawItem(raw, cleaned.baseName)) {
      rawBlueprints.push({ raw, index: i });
      filteredCount++;
      continue;
    }

    const hit = matchInventoryItem(raw, index, options);
    if (!hit) {
      filteredCount++;
      continue;
    }
    if (hit.matchSource === 'plain-material') {
      plainCount++;
    }
    const materialDcNote = raw.materialDcNote || extractMaterialDcTag(raw.rawName) ||
      extractMaterialDcTag(raw.effect) || extractMaterialDcTag(raw.description) ||
      extractMaterialDcTag(raw.note) || extractMaterialDcTag(raw.occult) || extractMaterialDcTag(raw.quality);
    matched.push({
      stackId: hit.profile.id + '::' + hit.quality + '::' + i,
      rawName: raw.rawName,
      displayName: hit.matchKind === 'derived-form' ? hit.baseName : hit.profile.name,
      quantity: raw.quantity,
      useQty: 1,
      quality: hit.quality,
      matchSource: hit.matchSource,
      matchKind: hit.matchKind,
      alreadyPreprocessed: hit.alreadyPreprocessed,
      tags: Array.isArray(raw.tags) ? raw.tags.slice() : [],
      rawDescription: raw.description || '',
      effectText: raw.effect || '',
      effectEntries: Array.isArray(raw.effectEntries) ? raw.effectEntries.slice() : [],
      materialDcNote,
      parsedMaterialDc: materialDcNote == null ? null : Number(materialDcNote.slice(2)),
      relatedBlueprints: [],
      description: raw.description || raw.effect || raw.occult || '',
      profile: hit.profile
    });
  }

  // Extract blueprints and cross-link mentioned materials back onto matched stacks
  const candidateNames = matched.map((m) => m.displayName);
  const blueprints = rawBlueprints.map((entry) =>
    extractBlueprintSummary(entry.raw, entry.index, candidateNames)
  );

  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    for (let j = 0; j < matched.length; j++) {
      const stack = matched[j];
      if (
        bp.mentionedMaterials.indexOf(stack.displayName) >= 0 &&
        stack.relatedBlueprints.indexOf(bp.name) < 0
      ) {
        stack.relatedBlueprints.push(bp.name);
      }
    }
  }

  return {
    items: matched,
    blueprints,
    rawItems: extracted.items,
    filteredCount,
    plainCount,
    totalRawCount: extracted.items.length,
    sourceShape: extracted.sourceShape,
    actorStats: extractActorStats(statData),
    craftCredentials: extractCraftCredentials(statData)
  };
}

// ---- src/bridge/astariaProvider.js ----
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

// ---- src/bridge/chatInputWriter.js ----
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

// ---- src/ui/icons.js ----
const AOC_SVG_PATHS = Object.freeze({
  // Seven Luminaries (monochrome line art, 24x24)
  sun: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  moon: '<path d="M17.5 14.8A6.8 6.8 0 0 1 9.2 6.5a6.8 6.8 0 1 0 8.3 8.3Z"/>',
  mars: '<circle cx="10" cy="14" r="5"/><path d="M13.6 10.4L19.5 4.5M14.5 4.5h5v5"/>',
  mercury: '<circle cx="12" cy="11" r="4"/><path d="M8.5 5.2a4.2 4.2 0 0 0 7 0M12 15v6M9.5 18.5h5"/>',
  jupiter: '<path d="M7.5 6.5c2.2 0 3.5 1.3 3.5 3.3 0 2.5-2.8 4.2-4.5 4.7h11M14.5 5.5v13"/>',
  venus: '<circle cx="12" cy="9.5" r="4.5"/><path d="M12 14v6.5M9 17.5h6"/>',
  saturn: '<path d="M7 5.5h5M9.5 3.5v12.5c0-3 2.2-4.8 4.5-4.8 2 0 3.2 1.3 3.2 3.1 0 2.2-1.8 3.6-1.8 5.2 0 .7.4 1.3 1.2 1.5"/>',

  // TriPrima symbols
  sulfur: '<path d="M12 3.5L18.5 13h-13L12 3.5ZM12 13v7.5M8.5 17h7"/>',
  mercuryPrima: '<circle cx="12" cy="11" r="3.8"/><path d="M8.5 5.2a4 4 0 0 0 7 0M12 14.8v5.7M9.2 17.8h5.6"/>',
  salt: '<circle cx="12" cy="12" r="7"/><path d="M5 12h14"/>',

  // Four Material Visual Provenance Emblems (v0.3 thumbnail fallback)
  emblemSulfur: '<polygon points="12 2.2 19.2 6.8 19.2 15.2 12 19.8 4.8 15.2 4.8 6.8" opacity=".28"/><path d="M12 4.5L16.8 12.2H7.2L12 4.5Z"/><path d="M12 12.2v8M9 16.5h6M12 4.5v4.2" opacity=".95"/>',
  emblemMercury: '<path d="M12 4.2c2.8 4.2 5.2 7.1 5.2 10a5.2 5.2 0 1 1-10.4 0c0-2.9 2.4-5.8 5.2-10Z"/><path d="M9.5 14.2a2.6 2.6 0 0 0 2.5 2.5" opacity=".75"/><path d="M8.2 3.5a5 5 0 0 0 7.6 0" opacity=".8"/><path d="M6 20.5c1.8.8 10.2.8 12 0" opacity=".45"/>',
  emblemSalt: '<polygon points="12 3 18.8 7 18.8 17 12 21 5.2 17 5.2 7"/><path d="M5.2 12h13.6M12 3v18M8.6 5.2L15.4 18.8M15.4 5.2L8.6 18.8" opacity=".62"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" opacity=".75"/>',
  emblemPlain: '<path d="M6.5 7.5L12 4l5.5 3.5 1.5 7-4 5.5H9L5 14.5l1.5-7Z"/><path d="M9.5 15.5l5-7M11.5 11.2l2.2 1.2M10.2 13.6l2.2 1.2" opacity=".72"/>',

  // Four Crafting Disciplines (graphical switcher icons)
  alchemy: '<path d="M9.5 3.5h5M10.5 3.5v5.2L5.6 17.4A2 2 0 0 0 7.3 20.5h9.4a2 2 0 0 0 1.7-3.1l-4.9-8.7V3.5"/><path d="M7.5 14.5h9"/><circle cx="11" cy="17" r=".9" fill="currentColor" stroke="none"/><circle cx="14" cy="16" r=".7" fill="currentColor" stroke="none"/>',
  forging: '<path d="M3.5 9.5h17v2.5c0 1.8-1.6 3-3.5 3H15l1.5 4.5H7.5L9 15H7c-2 0-3.5-1.2-3.5-3V9.5Z"/><path d="M6.5 9.5V7h11v2.5"/><path d="M12 3.5v2M15.5 4.2l-1 1.4M8.5 4.2l1 1.4"/>',
  cooking: '<path d="M4.5 10.5h15v5.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4v-5.5Z"/><path d="M2.5 11.5h2M19.5 11.5h2M8.5 7.5c0-1.2.8-2 .8-3M12 7.5c0-1.2.8-2 .8-3M15.5 7.5c0-1.2.8-2 .8-3"/>',
  tailoring: '<circle cx="12" cy="12" r="7.5"/><path d="M10.5 3.2h3M7 15.5L17 8.5"/><path d="M9 9.5c2 1.8 4 3.2 6 5" opacity=".7"/>',

  // Stage & Discipline Prep Icons
  mortar: '<path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8 19h8M14 11.5l4.2-6.2a1.2 1.2 0 0 1 2 1.3l-3.4 4.9"/>',
  anvilHammer: '<path d="M14.5 4.5l5 5-2.5 2.5-5-5 2.5-2.5Z"/><path d="M13 11l-7.5 7.5"/>',
  ladle: '<path d="M5 14a4.5 4.5 0 0 0 9 0H5Z"/><path d="M14 14l4.5-9.5"/>',
  needle: '<path d="M19 5L5 19"/><circle cx="17.2" cy="6.8" r="1.2"/><path d="M6 12c3.5-2.5 7.5 2.5 11 0" opacity=".68"/>',

  // Workbench Controls
  eyeClosed: '<path d="M3 12s3.6-5.5 9-5.5S21 12 21 12s-3.6 5.5-9 5.5S3 12 3 12Z"/><path d="M4 4l16 16"/>',
  eyeOpen: '<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/>',
  warning: '<path d="M12 3.8L20.5 19H3.5L12 3.8Z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.5" r=".7" fill="currentColor" stroke="none"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  theme: '<circle cx="12" cy="12" r="6.5"/><path d="M12 5.5v13"/><path d="M12 5.5a6.5 6.5 0 0 1 0 13" fill="currentColor" stroke="none" opacity=".28"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  spark: '<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9L12 3Z"/>',
  drawer: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 13.5h5l1.5 2h4l1.5-2h5"/>',
  trash: '<path d="M5 7h14M9.5 7V4.8h5V7M7.5 7l.8 12.2h7.4l.8-12.2"/>',
  copy: '<rect x="9" y="8" width="10" height="11.5" rx="1.5"/><path d="M6.5 16H5.8A1.3 1.3 0 0 1 4.5 14.7V5.8A1.3 1.3 0 0 1 5.8 4.5h8.4a1.3 1.3 0 0 1 1.3 1.3v.7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l4.5 4.5"/>',
  chevronDown: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  chevronUp: '<path d="M6.5 14.5L12 9l5.5 5.5"/>',
  collapseLeft: '<path d="M15 6l-6 6 6 6"/><path d="M5 5v14" opacity=".6"/>',
  expandRight: '<path d="M9 6l6 6-6 6"/><path d="M19 5v14" opacity=".6"/>',
  sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none"/>',
  loupe: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M14.8 14.8L19.5 19.5"/><path d="M10.5 8.2v4.6M8.2 10.5h4.6" opacity=".78"/>',
  scroll: '<path d="M7 4.5h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2v-1h10.5"/><path d="M7 4.5a2 2 0 0 0-2 2v9h10"/><path d="M8.5 8.5h6M8.5 11.5h4.5" opacity=".75"/>',
  tag: '<path d="M3.8 12.2V5.8a2 2 0 0 1 2-2h6.4l8 8-6.4 6.4-8-8Z"/><circle cx="7.8" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  solventWater: '<polygon points="4.5,6.2 19.5,6.2 12,18.8"/><line x1="8.2" y1="10.2" x2="15.8" y2="10.2" opacity=".75"/>',
  solventOil: '<polygon points="12,5.2 19.5,17.8 4.5,17.8"/><circle cx="12" cy="13.6" r="1.9" fill="currentColor" stroke="none"/>',
  quenchWater: '<path d="M12 3.8L16.8 11.2a5.5 5.5 0 1 1-9.6 0L12 3.8Z"/><path d="M9.5 14.5L12 11l2.5 3.5" opacity=".78"/>',
  quenchOil: '<path d="M12 4.2c3 4.2 5.4 7 5.4 9.8a5.4 5.4 0 1 1-10.8 0c0-2.8 2.4-5.6 5.4-9.8Z"/><circle cx="12" cy="14.2" r="2.1" fill="currentColor" stroke="none"/><path d="M7.5 19.8c2.6 1.1 6.4 1.1 9 0" opacity=".68"/>',
  cookSimmer: '<path d="M5 17.5h14"/><path d="M7.5 14c-1.4-2.1 1.4-4 0-6.2M12 14c-1.4-2.3 1.4-4.2 0-6.8M16.5 14c-1.4-2.1 1.4-4 0-6.2"/>',
  cookSear: '<path d="M12 3.8c2.8 3.1 5.4 5.8 5.4 9.2a5.4 5.4 0 1 1-10.8 0c0-2.2 1.2-4.2 2.6-5.9.3 1.5 1.3 2.3 2.1 2.3.3-1.9.3-3.7.7-5.6Z"/><path d="M9.8 16.5c.7-1.1 1.5-1.8 2.2-2.6.8.9 1.5 1.6 2.2 2.6" opacity=".78"/>',
  weaveDense: '<rect x="5" y="5" width="14" height="14" rx="1.5"/><path d="M5 9.6h14M5 14.4h14M9.6 5v14M14.4 5v14" opacity=".82"/>',
  weaveLight: '<path d="M4 12c4.5-5.2 11.5-5.2 16 0-4.5 5.2-11.5 5.2-16 0Z"/><path d="M7.5 12c2.8-2.2 6.2-2.2 9 0-2.8 2.2-6.2 2.2-9 0Z" opacity=".72"/><path d="M4.5 7.2c3.5 1.2 11.5 1.2 15 0M4.5 16.8c3.5-1.2 11.5-1.2 15 0" opacity=".52"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  windowOpen: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.8"/><path d="M12 4.5v15M3.5 12h17M7.5 8.5l2-1.5M14.5 15.5l2-1.5" opacity=".78"/>',
  crown: '<path d="M3.5 17.5L5.5 7.5l4.2 4.2L12 6l2.3 5.7 4.2-4.2 2 10H3.5Z"/><path d="M5 20h14" opacity=".7"/>',
  flame: '<path d="M12 3.5c2.8 3.2 5.5 6 5.5 9.7a5.5 5.5 0 1 1-11 0c0-2.4 1.3-4.6 2.8-6.4.4 1.6 1.4 2.4 2.2 2.4.3-2 .2-3.8.5-5.7Z"/>',
  book: '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16.5H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z"/><path d="M4.5 19.5A2.5 2.5 0 0 1 7 17h12.5M9 7.5h6.5M9 11h4.5" opacity=".78"/>',
  resizeGrip: '<path d="M20 10L10 20M20 15.5L15.5 20"/>',
  moveGrip: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
  launcher: '<path d="M12 3L19.5 7.5v9L12 21l-7.5-4.5v-9L12 3Z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6"/>'
});

function renderAocIcon(name, size, extraClass) {
  const px = Number.isFinite(size) ? size : 16;
  const cls = extraClass ? 'aoc-icon ' + extraClass : 'aoc-icon';
  const body = AOC_SVG_PATHS[name] || AOC_SVG_PATHS.spark;
  return '<svg class="' + cls + '" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}

// ---- src/ui/stageArt.js ----
const ASTROLABE_CX = 180;
const ASTROLABE_CY = 180;

const LUMINARY_ORDER = [
  { id: 'sun', angle: 0 },
  { id: 'moon', angle: 51.43 },
  { id: 'mars', angle: 102.86 },
  { id: 'mercury', angle: 154.29 },
  { id: 'jupiter', angle: 205.71 },
  { id: 'venus', angle: 257.14 },
  { id: 'saturn', angle: 308.57 }
];

const AST_LAYER_ORDER = Object.freeze([
  'mist',
  'tethers',
  'soul',
  'rank0',
  'rank1',
  'rank2',
  'rank3',
  'rank4'
]);

// C+ Precision Astrolabe Optics:
// Celestial rings, 26 stars, luminary glyphs, and transmutation twin chords NEVER apply gaussian DOF blur,
// keeping every star flare and Bezier chord razor-sharp at all depths.
// Only the central discipline vessel watermark (soul backdrop at 180,180) recedes in opacity and soft DOF
// as materials enter so it never collides visually with center chords or the TriPrima barycenter.
const SOUL_DOF_OPACITY_BY_DEPTH = [0.50, 0.24, 0.20, 0.18, 0.16];
const SOUL_DOF_FILTER_BY_DEPTH = ['', 'url(#aoc-dof-1)', 'url(#aoc-dof-2)', 'url(#aoc-dof-3)', 'url(#aoc-dof-4)'];

function resolveSoulBackdropOptics(activeDepth, allPlain) {
  if (allPlain) {
    return {
      opacity: 0.62,
      filterUrl: '',
      dofDiff: 0
    };
  }
  const diff = Math.max(0, Math.min(4, Number(activeDepth) || 0));
  return {
    opacity: SOUL_DOF_OPACITY_BY_DEPTH[diff],
    filterUrl: SOUL_DOF_FILTER_BY_DEPTH[diff],
    dofDiff: diff
  };
}

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2))
  };
}

function resolveStageVisualState(reaction) {
  if (!reaction || !reaction.ready) return 'idle';
  const f = reaction.flags || {};
  const dcMod = Number(reaction.dcMod) || 0;
  const vol = Number(reaction.volatility) || 0;
  if (f.isInverted) return 'inverted';
  if (f.isThermalClash || f.hasOverload || f.isCookingTaboo || f.isDryStagnant || vol >= 4 || dcMod >= 3) {
    return 'clash';
  }
  if (reaction.polarization) return 'polarized';
  if (reaction.canProduce && ((reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) || f.isThermalSublimated || dcMod <= -2)) {
    return 'harmonic';
  }
  return 'charging';
}

function renderMiniLuminaryGlyph(id, x, y, active) {
  const op = active ? '0.96' : '0.44';
  const sw = active ? '1.3' : '0.92';
  const stroke = active ? 'var(--aoc-vessel-hue)' : 'currentColor';
  let inner = '';
  if (id === 'sun') {
    inner = '<circle cx="0" cy="0" r="4.1" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><circle cx="0" cy="0" r="1.2" fill="' + stroke + '" stroke="none"/>';
  } else if (id === 'moon') {
    inner = '<path d="M1.6-4a4 4 0 1 0 0 8 3.2 3.2 0 0 1 0-8Z" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mars') {
    inner = '<circle cx="-1" cy="1.1" r="3.1" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M1.2-1L4-3.8M1.8-3.8h2.2v2.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mercury') {
    inner = '<circle cx="0" cy="0" r="2.7" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M-2.6-4a2.8 2.8 0 0 0 5.2 0M0 2.7v2.8M-1.8 4.4h3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'jupiter') {
    inner = '<path d="M-3-3.2c2.5 0 3.7 1.4 2.5 3.4L-2.8 1.9h6M1.2-3.8v8.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'venus') {
    inner = '<circle cx="0" cy="-1.4" r="2.9" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M0 1.5v3.8M-2.1 3.7h4.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else {
    inner = '<path d="M-2.5-4.1v7.4M-4-2.1h3M-2.5 0.4c1.9-1.6 4-0.9 4 1.3 0 1.5-0.8 2.5-2.1 3.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  }
  const halo = active
    ? '<circle class="aoc-glyph-halo" cx="0" cy="0" r="8.2" fill="var(--aoc-vessel-hue)" opacity="0.20" stroke="none"/>'
    : '';
  const focusRing = '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="7.8" fill="none" stroke="var(--aoc-accent)" stroke-width="0.8" opacity="0"/>';
  return (
    '<g class="aoc-astro-glyph aoc-astro-target' + (active ? ' aoc-glyph-active' : '') + '"' +
      ' data-aoc-astro-kind="luminary" data-aoc-luminary="' + id + '"' +
      ' transform="translate(' + x + ' ' + y + ')" opacity="' + op + '">' +
      '<circle class="aoc-astro-hit" cx="0" cy="0" r="10.5" fill="transparent" stroke="none"/>' +
      '<g class="aoc-astro-node-kin">' + halo + focusRing + inner + '</g>' +
    '</g>'
  );
}

function buildDialTicks() {
  const parts = [];
  for (let i = 0; i < 72; i++) {
    const deg = i * 5;
    const isMajor = i % 6 === 0;
    const rOuter = 156;
    const rInner = isMajor ? 147 : 151.5;
    const p1 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rOuter, deg);
    const p2 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rInner, deg);
    parts.push(
      '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"' +
      ' stroke="currentColor" stroke-width="' + (isMajor ? '1.05' : '0.6') + '"' +
      ' opacity="' + (isMajor ? '0.54' : '0.24') + '"/>'
    );
  }
  return parts.join('');
}

const CACHED_DIAL_TICKS = buildDialTicks();

function resolveRealSkyAzimuth(skyModel, starName) {
  if (!skyModel || !Array.isArray(skyModel.bodies)) return null;
  for (let i = 0; i < skyModel.bodies.length; i++) {
    const b = skyModel.bodies[i];
    if (b && b.starName === starName && Number.isFinite(b.dialAzimuthDeg)) {
      return b.dialAzimuthDeg;
    }
  }
  return null;
}

function getSlotLeadAngle(items, fallbackDeg, skyModel) {
  for (let i = 0; i < items.length; i++) {
    const stars = items[i] && items[i].profile && Array.isArray(items[i].profile.stars)
      ? items[i].profile.stars
      : [];
    if (stars[0]) {
      const real = resolveRealSkyAzimuth(skyModel, stars[0].starName);
      if (Number.isFinite(real)) return real;
      const st = STAR_LEXICON.find((s) => s.starName === stars[0].starName);
      if (st && Number.isFinite(st.orbitAngle)) return st.orbitAngle;
      const lum = LUMINARY_ORDER.find((l) => l.id === stars[0].luminary);
      if (lum) return lum.angle;
    }
  }
  return fallbackDeg;
}

// Isolated Corner Silk Tethers (pinned to the 4 corner slot orbs so inner astrolabe micro-zoom never detaches them)
function buildCornerTethersBody(hasSlots) {
  return (
    '<g class="aoc-svg-tethers" pointer-events="none">' +
      '<line class="aoc-tether' + (hasSlots.p ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" style="animation-delay:0s;" x1="76" y1="76" x2="18" y2="18" stroke="url(#aoc-tether-tl)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.s ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" style="animation-delay:0.6s;" x1="284" y1="76" x2="342" y2="18" stroke="url(#aoc-tether-tr)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.m ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" style="animation-delay:1.2s;" x1="76" y1="284" x2="18" y2="342" stroke="url(#aoc-tether-bl)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.c ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" style="animation-delay:1.8s;" x1="284" y1="284" x2="342" y2="342" stroke="url(#aoc-tether-br)" stroke-width="0.95"/>' +
    '</g>'
  );
}

// Rank 1 Body: 26-Star Celestial Ring + First-Slot Anchor Ray
// Active stars render on top of dormant stars & satellites so lit stars always take hit-testing priority.
function buildStarFieldBody(activeStarSet, pPt, chordStroke, allPlain, skyModel) {
  if (allPlain) {
    return '<circle class="aoc-star-orbit-ring" cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.7" stroke-dasharray="1.5 6" fill="none" pointer-events="none"/>';
  }
  const baseParts = [
    '<circle class="aoc-star-orbit-ring" cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.68" stroke-dasharray="1.5 4.5" opacity="0.38" fill="none" pointer-events="none"/>'
  ];
  if (pPt) {
    baseParts.push(
      '<line class="aoc-anchor-ray aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pPt.x + '" y2="' + pPt.y + '" stroke="' + chordStroke + '" stroke-width="1.2" opacity="0.84" stroke-dasharray="3 3" pointer-events="none"/>'
    );
  }

  const dormantParts = [];
  const activeParts = [];
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    const st = STAR_LEXICON[i];
    const realAngle = resolveRealSkyAzimuth(skyModel, st.starName);
    const angle = Number.isFinite(realAngle)
      ? realAngle
      : (Number.isFinite(st.orbitAngle) ? st.orbitAngle : (i * (360 / STAR_LEXICON.length)));
    const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 122, angle);
    const active = activeStarSet.has(st.starName);
    const lumPal = LUMINARY_COLOR_PALETTE[st.luminary];
    const color = active && lumPal ? lumPal.hex : 'currentColor';
    if (active) {
      const delay = ((i % 7) * 0.41).toFixed(2);
      activeParts.push(
        '<g class="aoc-star-point aoc-star-active aoc-astro-target"' +
          ' data-aoc-astro-kind="star" data-aoc-star="' + st.starName + '" data-aoc-luminary="' + st.luminary + '"' +
          ' style="--aoc-star-delay:' + delay + 's;">' +
          '<circle class="aoc-astro-hit" cx="' + pt.x + '" cy="' + pt.y + '" r="8.5" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + pt.x + 'px ' + pt.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="8.6" fill="none" stroke="' + color + '" stroke-width="0.85" opacity="0"/>' +
            '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="7.4" fill="' + color + '" opacity="0.24" stroke="none"/>' +
            '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="2.7" fill="' + color + '" stroke="none" opacity="0.98"/>' +
            '<path d="M' + (pt.x - 6).toFixed(1) + ' ' + pt.y + 'H' + (pt.x + 6).toFixed(1) +
              'M' + pt.x + ' ' + (pt.y - 6).toFixed(1) + 'V' + (pt.y + 6).toFixed(1) +
              '" stroke="' + color + '" stroke-width="0.8" opacity="0.84"/>' +
          '</g>' +
        '</g>'
      );
    } else {
      const r = st.tier === 'primary' ? '1.6' : '1.1';
      const op = st.tier === 'primary' ? '0.46' : '0.28';
      dormantParts.push(
        '<g class="aoc-star-point aoc-astro-target"' +
          ' data-aoc-astro-kind="star" data-aoc-star="' + st.starName + '" data-aoc-luminary="' + st.luminary + '">' +
          '<circle class="aoc-astro-hit" cx="' + pt.x + '" cy="' + pt.y + '" r="8" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + pt.x + 'px ' + pt.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="5.4" fill="none" stroke="var(--aoc-accent)" stroke-width="0.75" opacity="0"/>' +
            '<circle class="aoc-star-core" cx="' + pt.x + '" cy="' + pt.y + '" r="' + r + '" fill="currentColor" opacity="' + op + '" stroke="none"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  const extraParts = [];
  // Real-sky extras: the four satellites absent from STAR_LEXICON (晓侍星 / 暮侍星 / 前丝星 / 后丝星)
  if (skyModel && Array.isArray(skyModel.extraBodies)) {
    for (let i = 0; i < skyModel.extraBodies.length; i++) {
      const eb = skyModel.extraBodies[i];
      if (!eb || !Number.isFinite(eb.dialAzimuthDeg)) continue;
      const ept = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 128, eb.dialAzimuthDeg);
      extraParts.push(
        '<g class="aoc-star-point aoc-star-extra aoc-astro-target"' +
          ' data-aoc-astro-kind="extra-star" data-aoc-star-extra="' + eb.name + '">' +
          '<circle class="aoc-astro-hit" cx="' + ept.x + '" cy="' + ept.y + '" r="7.5" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + ept.x + 'px ' + ept.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + ept.x + '" cy="' + ept.y + '" r="4.6" fill="none" stroke="var(--aoc-accent)" stroke-width="0.7" opacity="0"/>' +
            '<circle class="aoc-star-core" cx="' + ept.x + '" cy="' + ept.y + '" r="1.05" fill="currentColor" opacity="0.34" stroke="none"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  const anchorParts = [];
  if (pPt) {
    anchorParts.push(
      '<g class="aoc-slot-anchor-node aoc-astro-target"' +
        ' data-aoc-astro-kind="slot-anchor" data-aoc-slot="primary"' +
        ' transform="translate(' + pPt.x + ' ' + pPt.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.4" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<circle cx="0" cy="0" r="6.8" stroke="' + chordStroke + '" stroke-width="1.05" opacity="0.72" fill="none"/>' +
          '<circle cx="0" cy="0" r="3.3" fill="' + chordStroke + '" stroke="none" opacity="0.98"/>' +
        '</g>' +
      '</g>'
    );
  }

  return baseParts.join('') + dormantParts.join('') + extraParts.join('') + anchorParts.join('') + activeParts.join('');
}

// Rank 2 Body: Directed A -> B Transmutation Chords + TriPrima Base Triangle
// Kinetic Core (.aoc-kin-chords) is isolated from the Optical Shell so CSS shear tremor never overwrites SVG positioning.
function buildChordMatrixBody(pts, flags, visualState, chordStroke, allPlain) {
  const isClash = visualState === 'clash';
  const isDry = Boolean(flags && flags.isDryStagnant);
  const mainDashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="14 5 3 6"' : '');
  const subDashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="6 9 2 7"' : '');

  if (allPlain) {
    return (
      '<g class="aoc-kin-chords" pointer-events="none">' +
        '<circle cx="180" cy="180" r="96" stroke="currentColor" stroke-width="0.75" stroke-dasharray="2 6" fill="none"/>' +
      '</g>'
    );
  }

  const innerParts = [];
  const vS = { x: 180, y: 118 };
  const vM = { x: 126.3, y: 211 };
  const vL = { x: 233.7, y: 211 };
  innerParts.push(
    '<polygon points="' + vS.x + ',' + vS.y + ' ' + vM.x + ',' + vM.y + ' ' + vL.x + ',' + vL.y + '" stroke="currentColor" stroke-width="0.88" opacity="0.40" fill="none" pointer-events="none"/>' +
    '<circle cx="' + vS.x + '" cy="' + vS.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>' +
    '<circle cx="' + vM.x + '" cy="' + vM.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>' +
    '<circle cx="' + vL.x + '" cy="' + vL.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>'
  );

  if (pts.p && pts.s) {
    const midX = (pts.p.x + pts.s.x) / 2;
    const midY = (pts.p.y + pts.s.y) / 2;
    const ctrl1X = Number(((midX + ASTROLABE_CX * 0.45) / 1.45).toFixed(2));
    const ctrl1Y = Number(((midY + ASTROLABE_CY * 0.45) / 1.45).toFixed(2));
    const ctrl2X = Number((midX + (ASTROLABE_CX - midX) * 0.58).toFixed(2));
    const ctrl2Y = Number((midY + (ASTROLABE_CY - midY) * 0.58).toFixed(2));
    innerParts.push(
      '<path class="aoc-chord-strand-main aoc-draw-on-awaken" pathLength="100" d="M' + pts.p.x + ' ' + pts.p.y + ' Q' + ctrl1X + ' ' + ctrl1Y + ' ' + pts.s.x + ' ' + pts.s.y +
        '" stroke="' + chordStroke + '" stroke-width="1.5" opacity="0.96" fill="none" pointer-events="none"' + mainDashAttr + '/>' +
      '<path class="aoc-chord-strand-sub" pathLength="100" d="M' + pts.p.x + ' ' + pts.p.y + ' Q' + ctrl2X + ' ' + ctrl2Y + ' ' + pts.s.x + ' ' + pts.s.y +
        '" stroke="' + chordStroke + '" stroke-width="0.9" opacity="0.54" fill="none" pointer-events="none"' + subDashAttr + '/>' +
      '<circle cx="' + pts.p.x + '" cy="' + pts.p.y + '" r="8.2" stroke="' + chordStroke + '" stroke-width="1.15" opacity="0.74" fill="none" pointer-events="none"/>' +
      '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="secondary" transform="translate(' + pts.s.x + ' ' + pts.s.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.2" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<polygon points="0,-6 6,0 0,6 -6,0" stroke="' + chordStroke + '" stroke-width="1.25" fill="' + chordStroke + '" fill-opacity="0.30"/>' +
        '</g>' +
      '</g>'
    );
  } else if (pts.s) {
    innerParts.push(
      '<line class="aoc-chord-strand-main aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.s.x + '" y2="' + pts.s.y + '" stroke="' + chordStroke + '" stroke-width="1.2" opacity="0.78" pointer-events="none"/>' +
      '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="secondary" transform="translate(' + pts.s.x + ' ' + pts.s.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.2" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<polygon points="0,-6 6,0 0,6 -6,0" stroke="' + chordStroke + '" stroke-width="1.25" fill="' + chordStroke + '" fill-opacity="0.28"/>' +
        '</g>' +
      '</g>'
    );
  }

  return '<g class="aoc-kin-chords">' + innerParts.join('') + '</g>';
}

// Rank 3 Body: Harmonic Mercury Closure Rings + Sublimation/Polarization Seal + Smooth Barycenter Carrier
function buildHarmonicClosureBody(pts, reaction, flags, visualState, chordStroke, allPlain, activeDepth, barycenter) {
  if (allPlain) {
    return '<circle cx="180" cy="180" r="64" stroke="currentColor" stroke-width="0.85" opacity="0.38" fill="none" pointer-events="none"/>';
  }

  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const isInverted = visualState === 'inverted';
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const isSublimated = Boolean(flags && flags.isThermalSublimated);
  const isPolarized = Boolean(reaction && reaction.polarization);
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';
  const eclipseCore = 'var(--aoc-eclipse-core, #0d0c14)';
  const eclipseCorona = 'var(--aoc-eclipse-corona, #b8c4d4)';

  const parts = [];

  if (pts.m || activeDepth >= 3) {
    parts.push(
      '<circle cx="180" cy="180" r="78" stroke="' + chordStroke + '" stroke-width="1.15" opacity="0.74" fill="none" pointer-events="none"/>' +
      '<circle class="aoc-bary-buffer-dashed" cx="180" cy="180" r="70" stroke="' + chordStroke + '" stroke-width="0.68" stroke-dasharray="6 4" opacity="0.48" fill="none" pointer-events="none"/>'
    );
    if (pts.m) {
      parts.push(
        '<line class="aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.m.x + '" y2="' + pts.m.y + '" stroke="' + chordStroke + '" stroke-width="1.05" opacity="0.72" stroke-dasharray="3 3" pointer-events="none"/>' +
        '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="medium" transform="translate(' + pts.m.x + ' ' + pts.m.y + ')">' +
          '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin">' +
            '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="8.4" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
            '<circle cx="0" cy="0" r="4.8" stroke="' + chordStroke + '" stroke-width="1.25" fill="none" opacity="0.92"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  if (isSublimated) {
    parts.push(
      '<circle class="aoc-astro-subl-ring-a" cx="180" cy="180" r="88" stroke="' + goldTone + '" stroke-width="1.15" stroke-dasharray="32 16" opacity="0.84" fill="none" pointer-events="none"/>' +
      '<circle class="aoc-astro-subl-ring-b" cx="180" cy="180" r="82" stroke="' + eclipseCorona + '" stroke-width="1.1" stroke-dasharray="22 18" opacity="0.76" fill="none" pointer-events="none"/>'
    );
  }

  if (isPolarized) {
    parts.push(
      '<circle class="aoc-astro-polar-ring" cx="180" cy="180" r="102" stroke="#e2984a" stroke-width="1.25" stroke-dasharray="14 8" opacity="0.84" fill="none" pointer-events="none"/>'
    );
  }

  // Golden center sanctuary ring + Twin Harmonic Resonance Ripples (revealed in harmonic state)
  parts.push(
    '<circle cx="180" cy="180" r="22" stroke="' + (isGolden ? goldTone : 'currentColor') + '" stroke-width="' + (isGolden ? '1.3' : '0.75') + '" stroke-dasharray="' + (isGolden ? 'none' : '2 4') + '" opacity="' + (isGolden ? '0.90' : '0.32') + '" fill="none" pointer-events="none"/>' +
    '<circle class="aoc-harmonic-ripple aoc-ripple-1" cx="180" cy="180" r="22" stroke="' + goldTone + '" stroke-width="0.9" fill="none" pointer-events="none"/>' +
    '<circle class="aoc-harmonic-ripple aoc-ripple-2" cx="180" cy="180" r="22" stroke="var(--aoc-vessel-hue)" stroke-width="0.75" fill="none" pointer-events="none"/>'
  );

  // Smooth gliding barycenter carrier (origin-centered so CSS transition slides cleanly between ratios)
  const carrierInner = isInverted
    ? '<circle class="aoc-bary-dot" cx="0" cy="0" r="7" fill="' + eclipseCore + '" stroke="' + eclipseCorona + '" stroke-width="1.5"/>' +
      '<circle class="aoc-eclipse-corona" cx="0" cy="0" r="12" fill="none" stroke="' + eclipseCorona + '" stroke-width="0.8" opacity="0.56"/>'
    : '<circle class="aoc-bary-halo" cx="0" cy="0" r="' + (isGolden ? '14' : '9.5') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.24' : '0.08') + '" stroke="none"/>' +
      '<circle class="aoc-bary-dot" cx="0" cy="0" r="' + (hasPrima ? '4.1' : '2.4') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.98' : '0.45') + '" stroke="none"/>';

  parts.push(
    '<g class="aoc-bary-carrier" pointer-events="none" style="transform:translate(' + barycenter.bx + 'px, ' + barycenter.by + 'px);">' +
      carrierInner +
    '</g>'
  );

  const mirrorAttr = isInverted ? ' transform="translate(0 360) scale(1 -1)"' : '';
  return '<g class="aoc-bary-mirror"' + mirrorAttr + '>' + parts.join('') + '</g>';
}

// Base Layer Body (Rank 0 backdrop): Discipline Vessel Soul + Craft Technique Motif
// Sits beneath all astrolabe rings, chords, barycenter and apex crown, and recedes when materials enter.
function buildDisciplineSoulBody(disciplineId, techniqueId) {
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';
  let inner = '';
  if (disciplineId === 'forging') {
    const forgeMotif = techniqueId === 'quench_oil'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="quench_oil">' +
          '<path d="M-15 22C-9 18 -3 26 3 22C9 18 14 25 18 22" stroke="' + goldTone + '" stroke-width="1.15" fill="none" opacity="0.92"/>' +
          '<path d="M-13 26.5C-7 23 -1 29.5 5 26.5C11 23.5 14 28.5 17 26.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" fill="none" opacity="0.8"/>' +
          '<circle cx="0" cy="11.5" r="2.2" fill="' + goldTone + '" fill-opacity="0.28" stroke="' + goldTone + '" stroke-width="0.95"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="quench_water">' +
          '<polygon points="0,7 5,9.8 5,15.5 0,18.3 -5,15.5 -5,9.8" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<path d="M0 4.8V20.5M-6.8 8.8L6.8 16.5M-6.8 16.5L6.8 8.8" stroke="var(--aoc-vessel-hue)" stroke-width="0.85" opacity="0.88"/>' +
        '</g>';
    inner =
      '<path d="M-38 5Q-30 1-20 1H28V7H16Q10 9 9 16V20Q11 27 20 30L22 36H-22L-20 30Q-11 27-9 20V16Q-10 11-14 9Q-28 9-38 5Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" fill="none"/>' +
      '<path d="M-8 16H8" stroke="currentColor" stroke-width="0.7" opacity="0.38"/>' +
      forgeMotif +
      '<g transform="translate(-12 -9) rotate(-6)">' +
        '<path d="M-6 -9L-2.5 -13H2.5L6 -9V6L7.5 9H-7.5L-6 6Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" fill="none"/>' +
        '<path d="M-6 -9H6" stroke="currentColor" stroke-width="0.75" opacity="0.5"/>' +
        '<path d="M6 0H52" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M34 0H52" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" opacity="0.9"/>' +
      '</g>';
  } else if (disciplineId === 'cooking') {
    const cookMotif = techniqueId === 'sear'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="sear">' +
          '<path d="M-18 33L-13 23.5L-8 31L0 19.5L8 31L13 23.5L18 33" stroke="var(--aoc-prima-s, #d97a46)" stroke-width="1.2" fill="var(--aoc-prima-s, #d97a46)" fill-opacity="0.22"/>' +
          '<path d="M-9 -9L-6 -16L-3 -10M2 -11L5 -19L8 -11" stroke="var(--aoc-vessel-hue)" stroke-width="1" opacity="0.86" fill="none"/>' +
          '<circle cx="-11" cy="-18" r="1.3" fill="var(--aoc-prima-s, #d97a46)" stroke="none"/>' +
          '<circle cx="0.5" cy="-22.5" r="1.5" fill="' + goldTone + '" stroke="none"/>' +
          '<circle cx="11" cy="-15.5" r="1.2" fill="var(--aoc-prima-s, #d97a46)" stroke="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="simmer">' +
          '<path d="M-12 -10c-3-5 3-9 0-15M0 -11c-3-6 3-11 0-17M12 -9c-2.5-5 2.5-8 0-13" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.86" fill="none"/>' +
          '<path d="M-16 11C-10 8 -4 14 2 11C8 8 12 13 16 11" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" opacity="0.72" fill="none"/>' +
        '</g>';
    inner =
      '<path d="M-26 -2h52v11c0 12-10 21-26 21s-26-9-26-21v-11Z" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<ellipse cx="0" cy="-2" rx="26" ry="5" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<circle cx="-30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<circle cx="30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<path d="M12 -2l15-21" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<circle cx="28" cy="-24.5" r="1.6" fill="currentColor" stroke="none"/>' +
      cookMotif;
  } else if (disciplineId === 'tailoring') {
    const tailorMotif = techniqueId === 'gossamer'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="gossamer">' +
          '<path d="M-27 -10.5C-11 -21 11 -21 27 -10.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.88" fill="none"/>' +
          '<path d="M-27 10.5C-11 21 11 21 27 10.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.88" fill="none"/>' +
          '<path d="M-12 0C-4 -4 4 4 12 0" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" opacity="0.82" fill="none"/>' +
          '<circle cx="0" cy="0" r="2.1" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" fill="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="brocade">' +
          '<polygon points="0,-7.5 11,0 0,7.5 -11,0" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<path d="M-8 -4.5L8 4.5M-8 4.5L8 -4.5M0 -7.5V7.5M-11 0H11" stroke="var(--aoc-vessel-hue)" stroke-width="0.85" opacity="0.86"/>' +
        '</g>';
    inner =
      '<path d="M-33 0c14-14 52-14 66 0-14 14-52 14-66 0Z" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<path d="M-16 0c7-5 25-5 32 0-7 5-25 5-32 0Z" stroke="currentColor" stroke-width="0.9" opacity="0.75" fill="none"/>' +
      tailorMotif +
      '<path d="M-18 23l36-46" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<ellipse cx="19.5" cy="-25" rx="1.6" ry="3.2" transform="rotate(38 19.5 -25)" stroke="currentColor" stroke-width="0.9" fill="none"/>' +
      '<path d="M19 -23c11 6 14 20 2 32s-26 14-36 10" stroke="currentColor" stroke-width="0.9" stroke-dasharray="2.5 2.5" opacity="0.68" fill="none"/>';
  } else {
    const solventInner = techniqueId === 'oil'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="oil">' +
          '<polygon points="0,0.5 7,12.5 -7,12.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.1" fill="var(--aoc-vessel-hue)" fill-opacity="0.22"/>' +
          '<circle cx="0" cy="8.8" r="1.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="water">' +
          '<polygon points="-7,2 7,2 0,14" stroke="var(--aoc-vessel-hue)" stroke-width="1.1" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<line x1="-4" y1="5.5" x2="4" y2="5.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.9" opacity="0.82"/>' +
        '</g>';
    inner =
      '<path d="M-6 -27h12M-4 -27v12l-13 18a18.5 18.5 0 1 0 34 0l-13-18v-12" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<path d="M-15.5 6c9-3 22-3 31 0" stroke="currentColor" stroke-width="0.85" opacity="0.52" fill="none"/>' +
      '<path d="M-11 28h22" stroke="currentColor" stroke-width="0.9" opacity="0.62" fill="none"/>' +
      solventInner;
  }

  return (
    '<g class="aoc-astro-watermark" transform="translate(180 180)" pointer-events="none">' +
      '<g class="aoc-astro-watermark-kin">' +
        inner +
      '</g>' +
    '</g>'
  );
}

// Rank 4 Body: Apex Catalyst Octagram Crown
function buildFocalHeroBody(pts, chordStroke, visualState, allPlain, activeDepth) {
  const parts = [];
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';

  if (!allPlain && (pts.c || activeDepth >= 4)) {
    const isApexFocal = activeDepth >= 4;
    const apexOp = isApexFocal ? 0.96 : 0.66;
    const glowAttr = isApexFocal ? ' filter="url(#aoc-focal-glow)"' : '';
    const isClash = visualState === 'clash';
    const crownStroke = isClash ? 'var(--aoc-bad, var(--aoc-danger))' : (isApexFocal ? goldTone : chordStroke);
    parts.push(
      '<g class="aoc-astro-apex-crown" opacity="' + apexOp.toFixed(2) + '"' + glowAttr + '>' +
        '<g class="aoc-apex-octagram-outer" pointer-events="none">' +
          '<polygon points="180,108 252,180 180,252 108,180" stroke="' + crownStroke + '" stroke-width="1.15" opacity="0.88" fill="none"/>' +
          '<circle cx="180" cy="108" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="252" cy="180" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="180" cy="252" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="108" cy="180" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
        '</g>' +
        '<g class="aoc-apex-octagram-inner" pointer-events="none">' +
          '<polygon points="129.1,129.1 230.9,129.1 230.9,230.9 129.1,230.9" stroke="' + chordStroke + '" stroke-width="0.7" opacity="0.46" fill="none"/>' +
        '</g>' +
        (pts.c
          ? '<line class="aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.c.x + '" y2="' + pts.c.y + '" stroke="' + crownStroke + '" stroke-width="1.15" opacity="0.84" pointer-events="none"/>' +
            '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="catalyst" transform="translate(' + pts.c.x + ' ' + pts.c.y + ')">' +
              '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
              '<g class="aoc-astro-node-kin">' +
                '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.4" fill="none" stroke="' + crownStroke + '" stroke-width="0.8" opacity="0"/>' +
                '<circle cx="0" cy="0" r="3.4" fill="' + crownStroke + '" stroke="none"/>' +
                '<circle cx="0" cy="0" r="7.4" stroke="' + crownStroke + '" stroke-width="0.85" stroke-dasharray="2.5 2.5" opacity="0.76" fill="none"/>' +
              '</g>' +
            '</g>'
          : '') +
      '</g>'
    );
  }

  return parts.join('');
}

function buildDisciplineStageModel(disciplineId, reaction, slots, options) {
  const disc = disciplineId || 'alchemy';
  const visualState = resolveStageVisualState(reaction);
  const entries = (reaction && Array.isArray(reaction.entries)) ? reaction.entries : [];
  const flags = (reaction && reaction.flags) ? reaction.flags : {};
  const tech = resolveCraftTechnique(
    disc,
    options && (options.craftTechnique || options.craftTechniques),
    options && options.alchemySolvent
  );
  const alchemySolvent = disc === 'alchemy' ? tech.id : 'none';
  const skyModel = (options && options.skyModel && options.skyModel.mode === 'real') ? options.skyModel : null;
  const allPlain = entries.length > 0 && entries.every((e) => e.item && e.item.profile && e.item.profile.domain === 'plain');

  const pItems = normalizeSlotItems(slots && slots.primary);
  const sItems = normalizeSlotItems(slots && slots.secondary);
  const mItems = normalizeSlotItems(slots && slots.medium);
  const cItems = normalizeSlotItems(slots && slots.catalyst);
  const hasSlots = {
    p: pItems.length > 0,
    s: sItems.length > 0,
    m: mItems.length > 0,
    c: cItems.length > 0
  };
  const activeDepth = (hasSlots.p ? 1 : 0) + (hasSlots.s ? 1 : 0) + (hasSlots.m ? 1 : 0) + (hasSlots.c ? 1 : 0);

  const domLums = (reaction && Array.isArray(reaction.dominantLuminaries)) ? reaction.dominantLuminaries : [];
  const activeLumSet = new Set();
  const activeStarSet = new Set();
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item && entries[i].item.profile && Array.isArray(entries[i].item.profile.stars)
      ? entries[i].item.profile.stars
      : [];
    for (let j = 0; j < stars.length; j++) {
      if (stars[j] && stars[j].luminary) activeLumSet.add(stars[j].luminary);
      if (stars[j] && stars[j].starName) activeStarSet.add(stars[j].starName);
    }
  }

  let primaryHue = (domLums[0] && LUMINARY_COLOR_PALETTE[domLums[0].id]) ? LUMINARY_COLOR_PALETTE[domLums[0].id].hex : '#8e887f';
  let secondaryHue = (domLums[1] && LUMINARY_COLOR_PALETTE[domLums[1].id]) ? LUMINARY_COLOR_PALETTE[domLums[1].id].hex : '#5f8fa0';
  if (!allPlain) {
    if (disc === 'alchemy' && tech.id === 'oil') {
      secondaryHue = '#c88c42';
      if (entries.length === 0) primaryHue = '#b9884a';
    } else if (disc === 'forging' && tech.id === 'quench_oil') {
      secondaryHue = '#c4934b';
      if (entries.length === 0) primaryHue = '#b58442';
    } else if (disc === 'cooking' && tech.id === 'sear') {
      secondaryHue = '#d46a3a';
      if (entries.length === 0) primaryHue = '#c46236';
    } else if (disc === 'tailoring' && tech.id === 'gossamer') {
      secondaryHue = '#93bed1';
      if (entries.length === 0) primaryHue = '#8fa9bf';
    }
  }
  if (visualState === 'inverted') {
    primaryHue = '#9fb4c7';
    secondaryHue = '#5e6b7c';
  } else if (allPlain) {
    primaryHue = '#9a9387';
    secondaryHue = '#6d6962';
  }

  const isClash = visualState === 'clash';
  const isPolarized = Boolean(reaction && reaction.polarization);
  const chordStroke = isClash ? 'var(--aoc-bad, var(--aoc-danger))' : (isPolarized ? '#e2984a' : 'var(--aoc-vessel-hue)');

  const primaryLumObj = domLums[0] ? LUMINARY_ORDER.find((l) => l.id === domLums[0].id) : null;
  const dialRotateDeg = (!allPlain && primaryLumObj) ? Number((-primaryLumObj.angle).toFixed(2)) : 0;

  const mistA = isClash ? { cx: 126, cy: 132, r: 96 } : { cx: 155, cy: 155, r: 108 };
  const mistB = isClash ? { cx: 234, cy: 228, r: 96 } : { cx: 205, cy: 205, r: 102 };
  const mistOpacity = entries.length === 0 ? '0.12' : (allPlain ? '0.14' : (activeDepth >= 3 ? '0.28' : '0.22'));

  const pts = {
    p: hasSlots.p ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(pItems, 315, skyModel)) : null,
    s: hasSlots.s ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(sItems, 45, skyModel)) : null,
    m: hasSlots.m ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(mItems, 225, skyModel)) : null,
    c: hasSlots.c ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(cItems, 135, skyModel)) : null
  };

  // Compute TriPrima Barycenter coordinates (smoothly transitioned via CSS transform on .aoc-bary-carrier)
  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const ratios = tp && tp.ratios ? tp.ratios : null;
  const rawS = hasPrima && ratios && Number.isFinite(ratios.sulfur) ? ratios.sulfur : 0.333;
  const rawM = hasPrima && ratios && Number.isFinite(ratios.mercury) ? ratios.mercury : 0.334;
  const rawL = hasPrima && ratios && Number.isFinite(ratios.salt) ? ratios.salt : 0.333;
  const ratioSum = (rawS + rawM + rawL) || 1;
  const barycenter = {
    bx: Number((180 * (rawS / ratioSum) + 126.3 * (rawM / ratioSum) + 233.7 * (rawL / ratioSum)).toFixed(2)),
    by: Number((118 * (rawS / ratioSum) + 211 * (rawM / ratioSum) + 211 * (rawL / ratioSum)).toFixed(2))
  };

  const soulOptics = resolveSoulBackdropOptics(activeDepth, allPlain);

  const defsInnerHtml =
    '<clipPath id="aoc-astrolabe-clip"><circle cx="180" cy="180" r="148"/></clipPath>' +
    '<filter id="aoc-dof-1" x="-8%" y="-8%" width="116%" height="116%"><feGaussianBlur stdDeviation="0.35"/></filter>' +
    '<filter id="aoc-dof-2" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.65"/></filter>' +
    '<filter id="aoc-dof-3" x="-12%" y="-12%" width="124%" height="124%"><feGaussianBlur stdDeviation="0.95"/></filter>' +
    '<filter id="aoc-dof-4" x="-14%" y="-14%" width="128%" height="128%"><feGaussianBlur stdDeviation="1.25"/></filter>' +
    '<filter id="aoc-focal-glow" x="-18%" y="-18%" width="136%" height="136%">' +
      '<feGaussianBlur stdDeviation="1.8" result="b"/>' +
      '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
    '</filter>' +
    '<radialGradient id="aoc-veil-grad-a" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="' + primaryHue + '" stop-opacity="0.92"/>' +
      '<stop offset="62%" stop-color="' + primaryHue + '" stop-opacity="0.22"/>' +
      '<stop offset="100%" stop-color="' + primaryHue + '" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="aoc-veil-grad-b" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="' + secondaryHue + '" stop-opacity="0.86"/>' +
      '<stop offset="62%" stop-color="' + secondaryHue + '" stop-opacity="0.2"/>' +
      '<stop offset="100%" stop-color="' + secondaryHue + '" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<linearGradient id="aoc-tether-tl" x1="18" y1="18" x2="76" y2="76" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-tr" x1="342" y1="18" x2="284" y2="76" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-bl" x1="18" y1="342" x2="76" y2="284" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-br" x1="342" y1="342" x2="284" y2="284" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>';

  const defsSig = primaryHue + '|' + secondaryHue + '|' + chordStroke;

  const mistBodyHtml =
    '<circle class="aoc-mist-orb-a" cx="' + mistA.cx + '" cy="' + mistA.cy + '" r="' + mistA.r + '" fill="url(#aoc-veil-grad-a)" stroke="none" pointer-events="none"/>' +
    '<circle class="aoc-mist-orb-b" cx="' + mistB.cx + '" cy="' + mistB.cy + '" r="' + mistB.r + '" fill="url(#aoc-veil-grad-b)" stroke="none" pointer-events="none"/>';
  const mistSig = isClash ? 'clash' : 'calm';

  const tethersBodyHtml = buildCornerTethersBody(hasSlots);
  const tethersSig = [
    hasSlots.p ? '1' : '0',
    hasSlots.s ? '1' : '0',
    hasSlots.m ? '1' : '0',
    hasSlots.c ? '1' : '0',
    chordStroke
  ].join('|');

  const lumGlyphs = allPlain
    ? ''
    : LUMINARY_ORDER.map((lum) => {
        const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 136, lum.angle);
        return renderMiniLuminaryGlyph(lum.id, pt.x, pt.y, activeLumSet.has(lum.id));
      }).join('');
  const activeLumSig = allPlain ? 'plain' : Array.from(activeLumSet).sort().join(',');

  // Circular disc hit sensor (r=158) strictly bounded inside the dial bezel so outer corner areas never steal pointer events from corner orbs
  const rank0BodyHtml =
    '<circle class="aoc-astro-disc-hit" cx="180" cy="180" r="158" fill="transparent" stroke="none"/>' +
    '<g class="aoc-astro-bezel" pointer-events="none">' +
      '<circle cx="180" cy="180" r="159" stroke="currentColor" stroke-width="0.7" opacity="0.30" fill="none"/>' +
      '<circle cx="180" cy="180" r="146" stroke="currentColor" stroke-width="0.9" opacity="0.48" fill="none"/>' +
      '<path d="M180 12v9M180 339v9M12 180h9M339 180h9" stroke="currentColor" stroke-width="1.1" opacity="0.56"/>' +
      CACHED_DIAL_TICKS +
    '</g>' +
    '<g class="aoc-astrolabe-dial" style="transform:rotate(' + dialRotateDeg + 'deg);">' +
      lumGlyphs +
    '</g>';
  const rank0Opacity = activeDepth === 0 ? 0.90 : 0.94;

  const rank1BodyHtml = buildStarFieldBody(activeStarSet, pts.p, chordStroke, allPlain, skyModel);
  const skySig = skyModel
    ? ('real:' + skyModel.dayIndex + ':' + (skyModel.sun ? skyModel.sun.lonDeg : ''))
    : 'deco';
  const rank1Sig = (allPlain ? 'plain' : Array.from(activeStarSet).sort().join(',')) + '|' + (pts.p ? (pts.p.x + ',' + pts.p.y) : 'none') + '|' + chordStroke + '|' + skySig;
  const rank1Opacity = allPlain ? 0.28 : (activeDepth >= 1 ? 0.98 : 0.48);

  const rank2BodyHtml = buildChordMatrixBody(pts, flags, visualState, chordStroke, allPlain);
  const rank2Sig = [
    allPlain ? 'P' : 'O',
    visualState,
    flags && flags.isDryStagnant ? 'D' : 'N',
    chordStroke,
    pts.p ? (pts.p.x + ',' + pts.p.y) : '-',
    pts.s ? (pts.s.x + ',' + pts.s.y) : '-'
  ].join('|');
  const rank2Opacity = allPlain ? 0.28 : (activeDepth >= 2 ? 0.98 : 0.30);

  const rank3BodyHtml = buildHarmonicClosureBody(pts, reaction, flags, visualState, chordStroke, allPlain, activeDepth, barycenter);
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const rank3Sig = [
    allPlain ? 'P' : 'O',
    hasPrima ? 'H' : '0',
    isGolden ? 'G' : 'n',
    visualState === 'inverted' ? 'I' : 'N',
    flags && flags.isThermalSublimated ? 'S' : 'n',
    isPolarized ? 'Z' : 'n',
    activeDepth >= 3 ? '3' : '0',
    pts.m ? (pts.m.x + ',' + pts.m.y) : '-',
    chordStroke
  ].join('|');
  const rank3Opacity = allPlain
    ? 0.30
    : (activeDepth >= 3 ? 0.96 : (hasPrima ? 0.72 : 0.26));

  const soulBodyHtml = buildDisciplineSoulBody(disc, tech.id);
  const soulSig = disc + '|' + tech.id;

  const rank4BodyHtml = buildFocalHeroBody(pts, chordStroke, visualState, allPlain, activeDepth);
  const rank4Sig = [
    allPlain ? 'P' : 'O',
    visualState,
    activeDepth,
    pts.c ? (pts.c.x + ',' + pts.c.y) : '-',
    chordStroke
  ].join('|');

  return {
    visualState,
    activeDepth,
    dialRotateDeg,
    barycenter,
    rootAttrs: {
      'data-aoc-stage-discipline': disc,
      'data-aoc-stage-state': visualState,
      'data-aoc-stage-depth': String(activeDepth),
      'data-aoc-technique': tech.id,
      'data-aoc-solvent': disc === 'alchemy' ? alchemySolvent : 'none',
      'data-aoc-volatility': String(Number(reaction && reaction.volatility) || 0),
      'data-aoc-slot-count': String(entries.length),
      'data-aoc-real-sky': skyModel ? 'true' : 'false',
      'data-aoc-real-sky-day': skyModel ? String(skyModel.dayIndex) : ''
    },
    defsInnerHtml,
    defsSig,
    layers: {
      mist: {
        rank: null,
        className: 'aoc-astro-mist',
        extraAttrs: ' clip-path="url(#aoc-astrolabe-clip)"',
        opacity: mistOpacity,
        filterUrl: '',
        dofDiff: 0,
        signature: mistSig,
        bodyHtml: mistBodyHtml
      },
      tethers: {
        rank: null,
        className: 'aoc-astro-tethers',
        extraAttrs: '',
        opacity: '1',
        filterUrl: '',
        dofDiff: 0,
        signature: tethersSig,
        bodyHtml: tethersBodyHtml
      },
      soul: {
        rank: 0,
        className: 'aoc-layer-shell aoc-astro-soul-base',
        extraAttrs: '',
        opacity: soulOptics.opacity.toFixed(2),
        filterUrl: soulOptics.filterUrl,
        dofDiff: soulOptics.dofDiff,
        signature: soulSig,
        bodyHtml: soulBodyHtml
      },
      rank0: {
        rank: 0,
        className: 'aoc-layer-shell aoc-astro-depth-0',
        extraAttrs: '',
        opacity: rank0Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: activeLumSig,
        dialInnerHtml: lumGlyphs,
        bodyHtml: rank0BodyHtml
      },
      rank1: {
        rank: 1,
        className: 'aoc-layer-shell aoc-astro-26stars',
        extraAttrs: '',
        opacity: rank1Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank1Sig,
        bodyHtml: rank1BodyHtml
      },
      rank2: {
        rank: 2,
        className: 'aoc-layer-shell aoc-astro-chords',
        extraAttrs: '',
        opacity: rank2Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank2Sig,
        bodyHtml: rank2BodyHtml
      },
      rank3: {
        rank: 3,
        className: 'aoc-layer-shell aoc-astro-barycenter',
        extraAttrs: '',
        opacity: rank3Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank3Sig,
        bodyHtml: rank3BodyHtml
      },
      rank4: {
        rank: 4,
        className: 'aoc-layer-shell aoc-astro-focal-hero',
        extraAttrs: '',
        opacity: '1',
        filterUrl: '',
        dofDiff: 0,
        signature: rank4Sig,
        bodyHtml: rank4BodyHtml
      }
    }
  };
}

function renderLayerShellSvg(key, spec) {
  const filterAttr = spec.filterUrl ? ' filter="' + spec.filterUrl + '"' : '';
  return (
    '<g class="' + spec.className + '" data-aoc-layer="' + key + '" data-aoc-dof-diff="' + (spec.dofDiff || 0) + '"' +
      spec.extraAttrs + ' opacity="' + spec.opacity + '"' + filterAttr + '>' +
      '<g data-aoc-layer-body="' + key + '">' +
        spec.bodyHtml +
      '</g>' +
    '</g>'
  );
}

function renderDisciplineStageSvg(disciplineId, reaction, slots, options) {
  const model = buildDisciplineStageModel(disciplineId, reaction, slots, options);
  const attrs = Object.keys(model.rootAttrs)
    .map((k) => ' ' + k + '="' + model.rootAttrs[k] + '"')
    .join('');
  const layersHtml = AST_LAYER_ORDER.map((k) => renderLayerShellSvg(k, model.layers[k])).join('');
  return (
    '<svg class="aoc-stage-svg aoc-astrolabe-svg" viewBox="0 0 360 360" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      attrs + ' aria-hidden="true">' +
      '<defs>' + model.defsInnerHtml + '</defs>' +
      layersHtml +
    '</svg>'
  );
}

// ---- src/ui/styles.js ----
const AOC_STYLE_ELEMENT_ID = 'aoc-occult-crafting-styles';

const AOC_WORKBENCH_CSS = `
:root {
  --aoc-font-scale: 1;
  --aoc-prima-s: #d97a46;
  --aoc-prima-s-glow: rgba(217, 122, 70, 0.28);
  --aoc-prima-m: #6eb5c0;
  --aoc-prima-m-glow: rgba(110, 181, 192, 0.28);
  --aoc-prima-l: #a599c4;
  --aoc-prima-l-glow: rgba(165, 153, 196, 0.28);
  --aoc-prima-p: #8e887f;
  --aoc-prima-p-glow: rgba(142, 136, 127, 0.18);
  --aoc-vessel-hue: #6eb5c0;
  --aoc-vessel-glow: rgba(110, 181, 192, 0.24);
}

.aoc-portal-root,
.aoc-portal-root * {
  box-sizing: border-box;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
}

.aoc-portal-root {
  font-family: "Noto Serif SC", "Source Han Serif SC", "PingFang SC", "Microsoft YaHei", Georgia, serif;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  line-height: 1.45;
}

/* Default theme: Obsidian Mist Glass (Hazy Obsidian Atelier) */
.aoc-theme-obsidian {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(28, 25, 38, 0.58), rgba(7, 6, 11, 0.80));
  --aoc-shell-bg: rgba(18, 17, 24, 0.86);
  --aoc-shell-fallback-bg: #15141c;
  --aoc-panel-bg: rgba(26, 24, 35, 0.62);
  --aoc-card-bg: rgba(34, 31, 46, 0.58);
  --aoc-card-hover-bg: rgba(46, 42, 62, 0.78);
  --aoc-btn-bg: rgba(34, 31, 46, 0.58);
  --aoc-popover-bg: rgba(21, 19, 29, 0.95);
  --aoc-flyout-bg: rgba(18, 16, 28, 0.985);
  --aoc-sheet-bg: rgba(19, 18, 27, 0.985);
  --aoc-slot-bg: rgba(25, 23, 34, 0.70);
  --aoc-tube-bg: rgba(11, 10, 17, 0.54);
  --aoc-pill-num-bg: rgba(255, 255, 255, 0.10);
  --aoc-inset-track-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.34);
  --aoc-border: rgba(186, 174, 214, 0.15);
  --aoc-border-strong: rgba(214, 184, 132, 0.36);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --aoc-ink: #efe9dc;
  --aoc-ink-secondary: #c1b8cc;
  --aoc-ink-muted: #8b8298;
  --aoc-accent: #d8ad6a;
  --aoc-accent-contrast: #17130e;
  --aoc-accent-soft: rgba(216, 173, 106, 0.17);
  --aoc-accent-glow: 0 0 18px rgba(216, 173, 106, 0.24);
  --aoc-good: #6ec490;
  --aoc-good-soft: rgba(110, 196, 144, 0.16);
  --aoc-good-border: rgba(110, 196, 144, 0.45);
  --aoc-warn: #e2a057;
  --aoc-warn-soft: rgba(226, 160, 87, 0.16);
  --aoc-warn-border: rgba(226, 160, 87, 0.48);
  --aoc-danger: #e26e67;
  --aoc-danger-soft: rgba(226, 110, 103, 0.18);
  --aoc-danger-border: rgba(226, 110, 103, 0.48);
  --aoc-dc-border: rgba(212, 165, 106, 0.48);
  --aoc-role-border: rgba(110, 181, 192, 0.45);
  --aoc-prima-s-ink: #e58c58;
  --aoc-prima-m-ink: #7ec8d4;
  --aoc-prima-l-ink: #b8ace2;
  --aoc-prima-p-ink: #9c958b;
  --aoc-thumb-base-s: rgba(20, 14, 12, 0.35);
  --aoc-thumb-base-m: rgba(12, 19, 22, 0.35);
  --aoc-thumb-base-l: rgba(18, 16, 26, 0.35);
  --aoc-thumb-base-p: rgba(20, 19, 18, 0.30);
  --aoc-bad: var(--aoc-danger);
  --aoc-eclipse-core: #0d0c14;
  --aoc-eclipse-corona: #b8c4d4;
  --aoc-harmonic-gold: #d8ad6a;
  --aoc-shadow-shell: 0 22px 56px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.04);
  --aoc-shadow-float: 0 12px 32px rgba(0, 0, 0, 0.56);
  --aoc-sheet-shadow: 0 -16px 42px rgba(0, 0, 0, 0.72);
}

/* Optional secondary theme: Parchment Vellichor Glass */
.aoc-theme-parchment {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(54, 42, 28, 0.36), rgba(22, 16, 10, 0.62));
  --aoc-shell-bg: rgba(246, 239, 227, 0.90);
  --aoc-shell-fallback-bg: #f4ece0;
  --aoc-panel-bg: rgba(252, 248, 240, 0.72);
  --aoc-card-bg: rgba(255, 252, 246, 0.78);
  --aoc-card-hover-bg: rgba(255, 254, 250, 0.96);
  --aoc-btn-bg: rgba(255, 252, 246, 0.82);
  --aoc-popover-bg: rgba(251, 246, 237, 0.97);
  --aoc-flyout-bg: rgba(250, 244, 232, 0.988);
  --aoc-sheet-bg: rgba(250, 245, 236, 0.988);
  --aoc-slot-bg: rgba(244, 236, 222, 0.78);
  --aoc-tube-bg: rgba(108, 89, 64, 0.13);
  --aoc-pill-num-bg: rgba(122, 92, 56, 0.14);
  --aoc-inset-track-shadow: inset 0 1px 3px rgba(68, 46, 20, 0.16);
  --aoc-border: rgba(122, 98, 68, 0.20);
  --aoc-border-strong: rgba(138, 96, 50, 0.44);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.68);
  --aoc-ink: #281f16;
  --aoc-ink-secondary: #564737;
  --aoc-ink-muted: #7c6c5a;
  --aoc-accent: #864f24;
  --aoc-accent-contrast: #fffaf2;
  --aoc-accent-soft: rgba(134, 79, 36, 0.13);
  --aoc-accent-glow: 0 0 16px rgba(134, 79, 36, 0.18);
  --aoc-good: #2d6b43;
  --aoc-good-soft: rgba(45, 107, 67, 0.13);
  --aoc-good-border: rgba(45, 107, 67, 0.38);
  --aoc-warn: #944d15;
  --aoc-warn-soft: rgba(148, 77, 21, 0.14);
  --aoc-warn-border: rgba(148, 77, 21, 0.40);
  --aoc-danger: #992d25;
  --aoc-danger-soft: rgba(153, 45, 37, 0.14);
  --aoc-danger-border: rgba(153, 45, 37, 0.42);
  --aoc-dc-border: rgba(138, 96, 50, 0.44);
  --aoc-role-border: rgba(26, 109, 122, 0.38);
  --aoc-prima-s-ink: #b54d1e;
  --aoc-prima-m-ink: #1a6d7a;
  --aoc-prima-l-ink: #5b4394;
  --aoc-prima-p-ink: #5f5346;
  --aoc-thumb-base-s: rgba(255, 248, 238, 0.88);
  --aoc-thumb-base-m: rgba(244, 252, 253, 0.88);
  --aoc-thumb-base-l: rgba(248, 245, 255, 0.88);
  --aoc-thumb-base-p: rgba(250, 246, 238, 0.86);
  --aoc-bad: var(--aoc-danger);
  --aoc-eclipse-core: #1e1916;
  --aoc-eclipse-corona: #526378;
  --aoc-harmonic-gold: #9c6324;
  --aoc-shadow-shell: 0 18px 46px rgba(36, 26, 16, 0.30);
  --aoc-shadow-float: 0 10px 26px rgba(36, 26, 16, 0.22);
  --aoc-sheet-shadow: 0 -14px 36px rgba(42, 28, 14, 0.24);
}

/* Keyframes for Central SVG Stage & Micro-Interactions */
@keyframes aocSpinSlow {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}
@keyframes aocSpinReverse {
  from { transform: rotate(360deg); }
  to   { transform: rotate(0deg); }
}
@keyframes aocAuraBreathe {
  0%, 100% { opacity: 0.36; transform: scale(0.96); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.68; transform: scale(1.04); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}
@keyframes aocAuraPulseFast {
  0%, 100% { opacity: 0.35; transform: scale(0.97); }
  50%      { opacity: 0.78; transform: scale(1.05); }
}
@keyframes aocBubbleRise {
  0%   { transform: translateY(10px) scale(0.75); opacity: 0; }
  25%  { opacity: 0.88; }
  100% { transform: translateY(-28px) scale(1.12); opacity: 0; }
}
@keyframes aocWispFloat {
  0%   { transform: translateY(8px); opacity: 0; }
  30%  { opacity: 0.78; }
  100% { transform: translateY(-20px); opacity: 0; }
}
@keyframes aocSparkFly {
  0%   { transform: translate(0, 0) scale(1); opacity: 0.95; }
  100% { transform: translate(var(--aoc-dx, 18px), var(--aoc-dy, -22px)) scale(0.32); opacity: 0; }
}
@keyframes aocStitchFlow {
  from { stroke-dashoffset: 48; }
  to   { stroke-dashoffset: 0; }
}
@keyframes aocVesselTremor {
  0%, 76%, 100% { transform: translate(0, 0); }
  80% { transform: translate(-1.5px, 0.5px); }
  84% { transform: translate(1.5px, -0.5px); }
  88% { transform: translate(-1px, -1px); }
  92% { transform: translate(1px, 0.5px); }
}
@keyframes aocSigilPhantomMain {
  0%   { opacity: 0; transform: scale(1.28); filter: blur(5px); }
  20%  { opacity: 0.94; transform: scale(1); filter: blur(0px); }
  48%  { opacity: 0.78; transform: scale(1.02); filter: blur(0px); }
  100% { opacity: 0; transform: scale(1.18); filter: blur(6px); }
}
@keyframes aocSigilPhantomAfterimage {
  0%   { opacity: 0; transform: scale(1.1); filter: blur(3px); }
  18%  { opacity: 0.42; transform: scale(1); filter: blur(1px); }
  100% { opacity: 0; transform: scale(1.52); filter: blur(8px); }
}
@keyframes aocPopoverIn {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}

.aoc-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}

.aoc-tabular {
  font-variant-numeric: tabular-nums;
}

/* Floating Launcher (Top-Portal): Veiled Astrolabe orb, zero text, monochrome SVG only */
.aoc-launcher {
  position: fixed;
  z-index: 2147482920;
  width: 44px;
  height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  cursor: pointer;
  user-select: none;
  touch-action: none;
}

.aoc-launcher-aura {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--aoc-accent-soft) 0%, transparent 68%);
  opacity: 0.5;
  animation: aocLauncherAura 11s ease-in-out infinite;
  pointer-events: none;
}

.aoc-launcher-ring-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  color: var(--aoc-accent);
  pointer-events: none;
}

.aoc-launcher-dial {
  transform-origin: 22px 22px;
  animation: aocLauncherPrecession 89s linear infinite;
}

.aoc-launcher-soul {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-ink);
  transition: color 220ms ease;
  pointer-events: none;
}

.aoc-launcher-link-dot {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--aoc-ink-muted);
  opacity: 0.55;
  pointer-events: none;
}

.aoc-launcher[data-aoc-mode="astaria-live"] .aoc-launcher-link-dot {
  background: var(--aoc-good);
  box-shadow: 0 0 8px var(--aoc-good);
  animation: aocLauncherLinkPulse 5.6s ease-in-out infinite;
}

.aoc-launcher:hover {
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-shadow-float), var(--aoc-accent-glow);
}

.aoc-launcher:hover .aoc-launcher-soul {
  color: var(--aoc-accent);
}

.aoc-launcher.is-open {
  border-color: var(--aoc-accent);
}

.aoc-launcher.is-open .aoc-launcher-soul {
  color: var(--aoc-accent);
}

.aoc-launcher.is-open .aoc-launcher-dial {
  animation-duration: 19s;
}

.aoc-launcher:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

@keyframes aocLauncherAura {
  0%, 100% { opacity: 0.32; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50% { opacity: 0.7; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocLauncherPrecession {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes aocLauncherLinkPulse {
  0%, 100% { opacity: 0.45; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50% { opacity: 1; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@media (max-width: 959px) {
  .aoc-launcher {
    width: 40px;
    height: 40px;
  }
}

/* Modal Backdrop & Shell (Flex center avoids half-pixel transform blur in WebView2) */
.aoc-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483250;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--aoc-backdrop);
  overflow: hidden;
}

.aoc-overlay.aoc-open {
  display: flex;
}

.aoc-shell {
  position: relative;
  width: min(1120px, calc(100vw - 24px));
  height: min(708px, calc(100vh - 24px));
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--aoc-shell-fallback-bg);
  color: var(--aoc-ink);
  border: 1px solid var(--aoc-border-strong);
  border-radius: 14px;
  box-shadow: var(--aoc-shadow-shell), var(--aoc-rim-highlight);
  overflow: hidden;
}

/* User-dragged / user-resized floating window (desktop only) */
.aoc-shell.aoc-shell-floating {
  position: absolute;
  margin: 0;
  max-width: none;
  max-height: none;
}

.aoc-shell.aoc-shell-interacting {
  user-select: none;
  transition: none;
}

.aoc-header {
  cursor: move;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.aoc-header button,
.aoc-header select,
.aoc-header input {
  cursor: pointer;
}

.aoc-header .aoc-sky-select {
  cursor: pointer;
}

.aoc-resize-handle {
  position: absolute;
  right: 4px;
  bottom: 4px;
  z-index: 12;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 4px;
  box-sizing: border-box;
  border-radius: 0 0 10px 0;
  color: var(--aoc-ink-muted);
  cursor: nwse-resize;
  touch-action: none;
  opacity: 0.55;
  transition: opacity 160ms ease, color 160ms ease;
}

.aoc-resize-handle:hover,
.aoc-shell-interacting .aoc-resize-handle {
  opacity: 1;
  color: var(--aoc-accent);
}

@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .aoc-launcher {
    background: var(--aoc-shell-bg);
    -webkit-backdrop-filter: blur(10px) saturate(125%);
    backdrop-filter: blur(10px) saturate(125%);
  }
  .aoc-popover,
  .aoc-inspector-drawer {
    background: var(--aoc-popover-bg);
    -webkit-backdrop-filter: blur(18px) saturate(130%);
    backdrop-filter: blur(18px) saturate(130%);
  }
}

/* Layer 0: Ambient Aura (decorative only, never wraps text) */
.aoc-ambient-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.aoc-ambient-orb {
  position: absolute;
  left: 50%;
  top: 48%;
  width: 380px;
  height: 380px;
  margin-left: -190px;
  margin-top: -190px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--aoc-vessel-glow) 0%, transparent 68%);
  filter: blur(28px);
  opacity: 0.55;
  transition: background 480ms ease, opacity 480ms ease;
}

.aoc-header,
.aoc-footer {
  position: relative;
  z-index: 1;
}

.aoc-body {
  position: relative;
  z-index: auto;
}

/* Minimalist Top Bar (48px) */
.aoc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 48px;
  padding: 6px 14px;
  background: var(--aoc-panel-bg);
  border-bottom: 1px solid var(--aoc-border);
  box-shadow: var(--aoc-rim-highlight);
  flex-shrink: 0;
}

.aoc-header-left,
.aoc-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-shrink: 0;
}

.aoc-header-center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
}

/* Graphical 4-Discipline Switcher */
.aoc-disc-bar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-disc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 180ms ease, color 180ms ease, border-color 180ms ease;
}

.aoc-disc-btn:hover {
  color: var(--aoc-ink);
  background: var(--aoc-card-hover-bg);
}

.aoc-disc-btn.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-accent-glow);
}

/* Compact Sky Capsule & Offline Preset Select */
.aoc-sky-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  max-width: 240px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-sky-pill:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-ink);
}

.aoc-sky-pill.aoc-live {
  border-color: var(--aoc-good-border);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-sky-select {
  height: 28px;
  max-width: 102px;
  min-width: 0;
  padding: 0 7px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-family: inherit;
}

.aoc-actor-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
}

/* Reveal Toggle (Blackbox vs Open) */
.aoc-reveal-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--aoc-border-strong);
  border-radius: 999px;
  background: var(--aoc-card-bg);
  padding: 2px;
  gap: 2px;
}

.aoc-reveal-opt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-reveal-opt.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

/* Shared Buttons */
.aoc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 150ms ease, background 150ms ease, color 150ms ease;
}

.aoc-btn:hover:not(:disabled) {
  border-color: var(--aoc-accent);
  background: var(--aoc-card-hover-bg);
  color: var(--aoc-accent);
}

.aoc-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.aoc-btn-icon {
  position: relative;
  width: 30px;
  height: 30px;
  padding: 0;
}

.aoc-btn-icon.aoc-has-update-dot::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e2564f;
  box-shadow: 0 0 0 2px var(--aoc-shell-fallback-bg), 0 0 8px rgba(226, 86, 79, 0.7);
  pointer-events: none;
}

.aoc-btn-active {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-btn-active:hover:not(:disabled) {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-primary {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  min-height: 34px;
  padding: 5px 15px;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  box-shadow: var(--aoc-accent-glow);
}

.aoc-btn-primary:hover:not(:disabled) {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  filter: brightness(1.08);
}

.aoc-btn-ghost {
  background: transparent;
}

.aoc-btn-sm {
  min-height: 24px;
  padding: 2px 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-muted {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.35;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
}

.aoc-badge-accent {
  border-color: var(--aoc-border-strong);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-badge-good {
  border-color: var(--aoc-good-border);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

/* Real-sky badge: shown only when the host ephemeris entry is detected */
.aoc-real-sky-badge {
  flex: 0 0 auto;
  white-space: nowrap;
  letter-spacing: 0.04em;
}

.aoc-badge-warn {
  border-color: var(--aoc-warn-border);
  color: var(--aoc-warn);
  background: var(--aoc-warn-soft);
}

.aoc-badge-danger {
  border-color: var(--aoc-danger-border);
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

/* Main Desktop 3-Zone Workspace: Collapsible Inventory | Central Stage | Vertical TriPrima Rail */
.aoc-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 244px minmax(0, 1fr) 204px;
  overflow: hidden;
  transition: grid-template-columns 220ms ease;
}

.aoc-body.aoc-inv-collapsed {
  grid-template-columns: 42px minmax(0, 1fr) 196px;
}

.aoc-col {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Left Column: Collapsible Compact Inventory Grid */
.aoc-col-inventory {
  border-right: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
}

.aoc-inv-collapsed-rail {
  display: none;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px;
  gap: 10px;
  height: 100%;
}

.aoc-body.aoc-inv-collapsed .aoc-inv-expanded {
  display: none;
}

.aoc-body.aoc-inv-collapsed .aoc-inv-collapsed-rail {
  display: flex;
}

.aoc-inv-expanded {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.aoc-inv-head {
  padding: 8px 9px 7px;
  border-bottom: 1px solid var(--aoc-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.aoc-inv-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.aoc-inv-search-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Mobile-only: the fused "which slot am I filling + what is already in it" drawer header. */
.aoc-mobile-slot-dock {
  display: none;
}

.aoc-section-label {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  min-height: 30px;
  margin: 0 !important;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.2;
  box-sizing: border-box;
  vertical-align: middle;
}

select.aoc-input {
  padding: 0 22px 0 8px;
  height: 30px !important;
  min-height: 30px !important;
  line-height: 28px;
  cursor: pointer;
}

.aoc-input:focus {
  outline: none;
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft);
}

.aoc-scope-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
}

.aoc-scope-btn {
  height: 23px;
  padding: 0 5px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-scope-btn.aoc-active {
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
}

.aoc-filter-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.aoc-inv-grid {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: max-content;
  gap: 7px;
}

/* Compact Square Material Tile */
.aoc-inv-card {
  position: relative;
  padding: 7px 6px 5px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  box-shadow: var(--aoc-rim-highlight);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease;
}

.aoc-inv-card:hover {
  border-color: var(--aoc-border-strong);
  background: var(--aoc-card-hover-bg);
}

.aoc-inv-card.aoc-inv-allocated {
  border-color: var(--aoc-border-strong);
}

.aoc-inv-card.aoc-inv-exhausted {
  opacity: 0.46;
  cursor: not-allowed;
  border-style: dashed;
}

.aoc-inv-card.aoc-inv-exhausted:hover {
  border-color: var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-inv-top-meta {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  min-height: 15px;
}

.aoc-inv-qty {
  font-size: 10px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  padding: 0 4px;
  border-radius: 4px;
  background: var(--aoc-tube-bg);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.aoc-inv-qty.aoc-qty-used {
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-inv-qty.aoc-qty-zero {
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

.aoc-inv-used-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
  font-weight: 700;
}

.aoc-inv-wild-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  font-weight: 600;
}

.aoc-inv-plain-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-ink-muted);
  background: var(--aoc-tube-bg);
  font-weight: 600;
}

/* Dual-layer Zero-Broken-Image Thumbnail */
.aoc-thumb {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.aoc-thumb-sm {
  width: 34px;
  height: 34px;
  border-radius: 7px;
}

.aoc-thumb[data-aoc-prima="sulfur"] {
  border-color: rgba(217, 122, 70, 0.45);
  background: radial-gradient(circle, var(--aoc-prima-s-glow), var(--aoc-thumb-base-s));
  color: var(--aoc-prima-s-ink);
}
.aoc-thumb[data-aoc-prima="mercury"] {
  border-color: var(--aoc-role-border);
  background: radial-gradient(circle, var(--aoc-prima-m-glow), var(--aoc-thumb-base-m));
  color: var(--aoc-prima-m-ink);
}
.aoc-thumb[data-aoc-prima="salt"] {
  border-color: rgba(154, 136, 196, 0.44);
  background: radial-gradient(circle, var(--aoc-prima-l-glow), var(--aoc-thumb-base-l));
  color: var(--aoc-prima-l-ink);
}
.aoc-thumb[data-aoc-prima="plain"] {
  border-color: rgba(142, 136, 127, 0.35);
  background: radial-gradient(circle, var(--aoc-prima-p-glow), var(--aoc-thumb-base-p));
  color: var(--aoc-prima-p-ink);
}

.aoc-thumb-emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.aoc-thumb-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 2;
  opacity: 0;
  transition: opacity 220ms ease;
}

.aoc-thumb-img.aoc-img-ready {
  opacity: 1;
}

.aoc-thumb-img.aoc-img-broken {
  display: none !important;
}

.aoc-inv-name {
  width: 100%;
  text-align: center;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-inv-top-right {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.aoc-peek-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 140ms ease, border-color 140ms ease, background 140ms ease;
}

.aoc-peek-btn:hover,
.aoc-peek-btn:focus-visible,
.aoc-peek-btn.aoc-peek-active {
  color: var(--aoc-accent);
  border-color: var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
  outline: none;
}

.aoc-inv-tag-strip {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex-wrap: nowrap;
  overflow: hidden;
  min-height: 16px;
}

.aoc-mini-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 66px;
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-size: 10px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-mini-tag-dc {
  max-width: none;
  flex-shrink: 0;
  border-color: var(--aoc-dc-border);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.aoc-mini-tag-bp {
  flex-shrink: 0;
  padding: 1px 3px;
  color: var(--aoc-good);
  border-color: var(--aoc-good-border);
  background: var(--aoc-good-soft);
}

/* Always-clickable Micro Action Bar on Material Tile (never display:none) */
.aoc-tile-actions {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 2px;
  opacity: 0.78;
  transition: opacity 150ms ease;
}

.aoc-inv-card:hover .aoc-tile-actions,
.aoc-inv-card:focus-within .aoc-tile-actions {
  opacity: 1;
}

.aoc-micro-btn {
  height: 19px;
  padding: 0;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  line-height: 1;
}

.aoc-micro-btn:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-micro-btn.aoc-micro-disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.aoc-micro-btn.aoc-micro-disabled:hover {
  border-color: var(--aoc-border);
  color: var(--aoc-ink-muted);
  background: var(--aoc-tube-bg);
}

/* Center Stage Column */
.aoc-col-center {
  position: relative;
  padding: 10px 14px 8px;
  gap: 10px;
  overflow-y: auto;
  overflow-x: hidden;
  justify-content: space-between;
}

/* 4-Stage Craft Progress Stepper */
.aoc-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  box-shadow: var(--aoc-rim-highlight);
  flex-shrink: 0;
}

.aoc-step-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  min-width: 0;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}

.aoc-step-btn:hover {
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
}

.aoc-step-node {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.aoc-step-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.aoc-step-title {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.aoc-step-sub {
  font-size: 10px;
  color: var(--aoc-ink-muted);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-step-btn.aoc-step-done {
  color: var(--aoc-ink);
}

.aoc-step-btn.aoc-step-done .aoc-step-node {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-step-btn.aoc-step-skipped .aoc-step-node {
  border-style: dashed;
  color: var(--aoc-ink-secondary);
}

.aoc-step-btn.aoc-step-active {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-border-strong);
  color: var(--aoc-ink);
}

.aoc-step-btn.aoc-step-active .aoc-step-node {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

/* Central Interactive Arena: Vast 356px Astrolabe + 4 Orbital Morphing Corner Pods */
.aoc-arena {
  position: relative;
  flex: 1 1 auto;
  min-height: 364px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px 4px;
}

.aoc-stage-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.aoc-stage-wrap {
  position: relative;
  width: 356px;
  height: 356px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Sekiro-inspired Veiled Big Luminary Phantom (100% out-of-flow, zero astrolabe jitter) */
.aoc-sigil-phantom {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 6;
  overflow: visible;
}

.aoc-sigil-phantom-layer {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-sigil-color, var(--aoc-vessel-hue));
  will-change: transform, opacity, filter;
}

.aoc-sigil-phantom-layer svg {
  width: 172px;
  height: 172px;
  stroke-width: 1.55;
  filter: drop-shadow(0 0 26px var(--aoc-sigil-color, var(--aoc-vessel-hue)));
}

.aoc-sigil-phantom-main {
  animation: aocSigilPhantomMain 1200ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.aoc-sigil-phantom-afterimage {
  animation: aocSigilPhantomAfterimage 1200ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.aoc-stage-aura {
  position: absolute;
  inset: 28px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--aoc-vessel-glow) 0%, transparent 72%);
  filter: blur(26px);
  opacity: 0.78;
  pointer-events: none;
  z-index: 0;
  animation: aocAuraBreathe 15s ease-in-out infinite;
}

.aoc-stage-svg {
  position: relative;
  z-index: 1;
  width: 356px;
  height: 356px;
  color: var(--aoc-ink);
  overflow: visible;
  pointer-events: none;
}

/* === The Precision Astrolabe (C+): Zero-Blur Celestial Chords + Micro-Zoom Inspection === */
.aoc-stage-wrap[data-aoc-stage-state="clash"] .aoc-stage-aura {
  animation: aocAuraClashPulse 5.4s cubic-bezier(0.36, 0.07, 0.19, 0.97) infinite;
}

.aoc-stage-wrap[data-aoc-stage-state="harmonic"] .aoc-stage-aura {
  animation: aocAuraHarmonic 9.4s ease-in-out infinite;
}

.aoc-stage-wrap[data-aoc-stage-state="inverted"] .aoc-stage-aura {
  opacity: 0.26;
  filter: blur(30px) saturate(0.45);
  animation: aocAuraEclipse 23s ease-in-out infinite;
}

/* Layer Optical Shells & Mist: crisp vector strokes + bounded micro-zoom (corner tethers remain unscaled) */
.aoc-astrolabe-svg > .aoc-astro-mist,
.aoc-astrolabe-svg .aoc-layer-shell {
  transform-box: view-box;
  transform-origin: 180px 180px;
  transition:
    opacity 520ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="1"] { transform: scale(0.992); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="2"] { transform: scale(0.984); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="3"] { transform: scale(0.976); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="4"] { transform: scale(0.968); }

.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-astro-mist,
.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-layer-shell:not(.aoc-astro-soul-base) {
  transform: scale(1.05);
}

.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-astro-soul-base {
  transform: scale(1.015);
}

/* Circular disc hit zone (r=158) + interactive star / luminary / chord-anchor nodes */
.aoc-astrolabe-svg .aoc-astro-disc-hit {
  pointer-events: all;
}

.aoc-astrolabe-svg .aoc-astro-target {
  pointer-events: all;
  cursor: pointer;
  transition: opacity 160ms ease;
}

.aoc-astrolabe-svg .aoc-astro-node-kin {
  transform-box: view-box;
  transform-origin: 0px 0px;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-astro-focus-ring {
  transition: opacity 160ms ease;
}

.aoc-astrolabe-svg .aoc-astro-target:hover,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus {
  opacity: 1 !important;
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-astro-node-kin,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-astro-node-kin {
  transform: scale(1.52);
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-astro-focus-ring,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-astro-focus-ring {
  opacity: 0.92;
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-star-core,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-star-core {
  opacity: 0.98;
  fill: var(--aoc-accent);
}

/* Top-Portal Crisp Integer-Pixel Astrolabe Star & Luminary Tooltip (WebView2 sharp text, zero SVG text scaling) */
.aoc-astro-tip {
  position: fixed;
  z-index: 2147483285;
  top: 0;
  left: 0;
  display: none;
  flex-direction: column;
  gap: 4px;
  min-width: 172px;
  max-width: min(276px, calc(100vw - 20px));
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-flyout-bg, rgba(11, 15, 24, 0.96));
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  pointer-events: none;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
  transform: none;
}

.aoc-theme-parchment .aoc-astro-tip,
#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-astro-tip {
  background: var(--aoc-flyout-bg, rgba(250, 244, 232, 0.988));
}

.aoc-astro-tip.aoc-tip-visible {
  display: flex;
  animation: aocFlyoutIn 130ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astro-tip-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.aoc-astro-tip-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-astro-hue, var(--aoc-accent));
  flex-shrink: 0;
}

.aoc-astro-tip-name {
  font-size: calc(12.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  line-height: 1.25;
}

.aoc-astro-tip-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  line-height: 1.35;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
}

.aoc-astro-tip-pill-active {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
}

.aoc-astro-tip-line {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.42;
  color: var(--aoc-ink-secondary);
}

.aoc-astro-tip-line strong {
  color: var(--aoc-ink);
  font-weight: 600;
}

/* Rack-Focus Awakening / Refocusing triggered only on depth transitions */
.aoc-astrolabe-svg .aoc-layer-shell.is-awakening {
  animation: aocLayerAwaken 720ms cubic-bezier(0.16, 1, 0.3, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell.is-refocusing {
  animation: aocLayerRefocus 560ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell.is-awakening .aoc-draw-on-awaken {
  animation: aocRayDrawIn 640ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Centered Kinetic Cores (strictly isolated from static SVG coordinate transforms) */
.aoc-astrolabe-svg .aoc-astrolabe-dial,
.aoc-astrolabe-svg .aoc-astro-bezel,
.aoc-astrolabe-svg .aoc-star-orbit-ring,
.aoc-astrolabe-svg .aoc-bary-buffer-dashed,
.aoc-astrolabe-svg .aoc-astro-subl-ring-a,
.aoc-astrolabe-svg .aoc-astro-subl-ring-b,
.aoc-astrolabe-svg .aoc-astro-polar-ring,
.aoc-astrolabe-svg .aoc-harmonic-ripple,
.aoc-astrolabe-svg .aoc-apex-octagram-outer,
.aoc-astrolabe-svg .aoc-apex-octagram-inner,
.aoc-astrolabe-svg .aoc-kin-chords,
.aoc-astrolabe-svg .aoc-mist-orb-a,
.aoc-astrolabe-svg .aoc-mist-orb-b {
  transform-box: view-box;
  transform-origin: 180px 180px;
}

/* Rank -0.5: Deep Ether Mist (prime periods 17s / 23s) */
.aoc-astrolabe-svg .aoc-mist-orb-a {
  animation: aocMistDriftA 29s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-mist-orb-b {
  animation: aocMistDriftB 38s ease-in-out infinite alternate;
}

/* Rank 0: Precession Bezel & Damped Luminary Dial */
.aoc-astrolabe-svg .aoc-astro-bezel {
  animation: aocBezelPrecess 61s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-astrolabe-dial {
  transition: transform 980ms cubic-bezier(0.19, 1, 0.22, 1);
}

.aoc-astrolabe-svg .aoc-glyph-active .aoc-glyph-halo {
  transform-origin: 0px 0px;
  animation: aocGlyphHaloPulse 12.4s ease-in-out infinite;
}

/* Rank 1: 26-Star Orbit Drift, Staggered Star Twinkle & Anchor Ray Flow */
.aoc-astrolabe-svg .aoc-star-orbit-ring {
  animation: aocSpinSlow 148s linear infinite;
}

.aoc-astrolabe-svg .aoc-star-active {
  animation: aocStarTwinkle 10.3s ease-in-out infinite;
  animation-delay: var(--aoc-star-delay, 0s);
}

.aoc-astrolabe-svg .aoc-anchor-ray {
  animation: aocAnchorFlow 8.6s linear infinite;
}

/* Rank 2: Transmutation Twin Chords & Corner Silk Tethers */
.aoc-astrolabe-svg .aoc-chord-strand-sub {
  animation: aocSubStrandBreathe 9.1s ease-in-out infinite;
}

.aoc-stage-svg .aoc-tether {
  stroke-width: 0.85;
  stroke-dasharray: 2 5;
  opacity: 0.16;
  transition: opacity 380ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-stage-svg .aoc-tether.aoc-tether-active {
  stroke-width: 1.05;
  stroke-dasharray: none;
  opacity: 0.72;
  animation: aocTetherPulse 7.6s ease-in-out infinite;
}

/* Rank 3: Smooth Barycenter Carrier, Buffer Ring & Seals */
.aoc-astrolabe-svg .aoc-bary-carrier {
  transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-bary-halo {
  transform-origin: 0px 0px;
  animation: aocBaryHaloBreathe 7.2s ease-in-out infinite;
}

.aoc-astrolabe-svg .aoc-bary-buffer-dashed {
  animation: aocSpinReverse 71s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-a {
  animation: aocSpinSlow 61s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-b {
  animation: aocSpinReverse 48s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-polar-ring {
  animation: aocSpinReverse 38s linear infinite;
}

/* Rank 4: Octagram Escapement Lock & Razor-Sharp Discipline Soul */
.aoc-astrolabe-svg .aoc-apex-octagram-outer {
  animation: aocOctagramEscapement 19s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}

.aoc-astrolabe-svg .aoc-apex-octagram-inner {
  animation: aocOctagramEscapementRev 19s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}

.aoc-astrolabe-svg .aoc-astro-watermark-kin {
  animation: aocSoulPoise 10.7s ease-in-out infinite;
}

/* State: HARMONIC - Golden Mercury Resonance Ripples */
.aoc-astrolabe-svg .aoc-harmonic-ripple {
  opacity: 0;
  pointer-events: none;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-harmonic-ripple {
  animation: aocHarmonicRipple 8.8s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-harmonic-ripple.aoc-ripple-2 {
  animation-delay: -2.6s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-bary-halo {
  animation: aocHarmonicCoreBreathe 8.8s ease-in-out infinite;
}

/* State: POLARIZED - Ratchet Escapement Lock */
.aoc-astrolabe-svg[data-aoc-stage-state="polarized"] .aoc-astro-polar-ring {
  animation: aocPolarRatchet 31s steps(24, end) infinite;
}

/* State: CLASH - Taut Silence + Asymmetric Shear Micro-Tremor + Broken Arc */
.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-kin-chords {
  animation: aocClashShear 6.3s linear infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-chord-strand-main {
  animation: aocClashArcSnap 5.2s steps(2, end) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-chord-strand-sub {
  animation: aocClashArcSnapSub 4.1s steps(3, end) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"][data-aoc-volatility="4"] .aoc-apex-octagram-outer,
.aoc-astrolabe-svg[data-aoc-stage-state="clash"][data-aoc-volatility="5"] .aoc-apex-octagram-outer {
  animation: aocClashCrownTension 7.4s linear infinite;
}

/* State: INVERTED - Cold Eclipse Stasis */
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-astro-bezel,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-star-orbit-ring,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-bary-buffer-dashed {
  animation-duration: 140s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-mist-orb-a,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-mist-orb-b {
  animation-duration: 47s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-astro-watermark-kin {
  animation: none;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-eclipse-corona {
  transform-origin: 0px 0px;
  animation: aocEclipseCorona 14.5s ease-in-out infinite;
}

@keyframes aocLayerAwaken {
  0%   { opacity: 0.14; transform: scale(1.042) rotate(3.2deg); }
  58%  { opacity: 1;    transform: scale(0.996) rotate(-0.35deg); }
  100% { opacity: 1;    transform: scale(1) rotate(0deg); }
}

@keyframes aocLayerRefocus {
  0%   { transform: scale(0.982); }
  100% { transform: scale(1); }
}

@keyframes aocRayDrawIn {
  0%   { stroke-dashoffset: 100; opacity: 0.2; }
  100% { stroke-dashoffset: 0;   opacity: 1; }
}

@keyframes aocMistDriftA {
  0%   { transform: translate(-5px, -3px) scale(0.97); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: translate(0.5px, 1px) scale(1.005); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: translate(6px, 5px) scale(1.04); }
}

@keyframes aocMistDriftB {
  0%   { transform: translate(6px, 4px) scale(1.03); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: translate(0px, -0.5px) scale(0.995); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: translate(-6px, -5px) scale(0.96); }
}

@keyframes aocBezelPrecess {
  0%   { transform: rotate(-2.2deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(2.2deg); }
}

@keyframes aocGlyphHaloPulse {
  0%, 100% { opacity: 0.14; transform: scale(0.92); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.30; transform: scale(1.08); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocStarTwinkle {
  0%, 100% { opacity: 0.72; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 1; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAnchorFlow {
  from { stroke-dashoffset: 24; }
  to   { stroke-dashoffset: 0; }
}

@keyframes aocSubStrandBreathe {
  0%, 100% { opacity: 0.34; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.64; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocTetherPulse {
  0%, 100% { opacity: 0.56; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.86; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocBaryHaloBreathe {
  0%, 100% { opacity: 0.16; transform: scale(0.90); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.32; transform: scale(1.12); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocOctagramEscapement {
  0%   { transform: rotate(-1.6deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(1.6deg); }
}

@keyframes aocOctagramEscapementRev {
  0%   { transform: rotate(1.4deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(-1.4deg); }
}

@keyframes aocSoulPoise {
  0%, 100% { transform: translateY(1px); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { transform: translateY(-1.5px); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocHarmonicRipple {
  0%   { opacity: 0.54; transform: scale(1); }
  100% { opacity: 0;    transform: scale(2.85); }
}

@keyframes aocHarmonicCoreBreathe {
  0%, 100% { opacity: 0.20; transform: scale(0.94); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.42; transform: scale(1.22); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAuraHarmonic {
  0%, 100% { opacity: 0.44; transform: scale(0.97); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.78; transform: scale(1.06); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocPolarRatchet {
  from { transform: rotate(360deg); }
  to   { transform: rotate(0deg); }
}

@keyframes aocClashShear {
  0%, 76%, 100% { transform: translate(1.2px, -0.8px); }
  79%           { transform: translate(-1.6px, 1.1px); }
  83%           { transform: translate(1.9px, -1.3px); }
  87%           { transform: translate(-0.9px, -0.6px); }
  91%           { transform: translate(1.4px, -0.9px); }
}

@keyframes aocClashArcSnap {
  0%, 74%, 100% { stroke-dashoffset: 0;   opacity: 0.94; }
  78%           { stroke-dashoffset: -14; opacity: 0.42; }
  84%           { stroke-dashoffset: -28; opacity: 1; }
}

@keyframes aocClashArcSnapSub {
  0%, 68%, 100% { stroke-dashoffset: 0;  opacity: 0.48; }
  74%           { stroke-dashoffset: 19; opacity: 0.88; }
  82%           { stroke-dashoffset: 38; opacity: 0.22; }
}

@keyframes aocClashCrownTension {
  0%, 82%, 100% { transform: rotate(0deg); }
  85%           { transform: rotate(-1.4deg); }
  89%           { transform: rotate(1.1deg); }
}

@keyframes aocAuraClashPulse {
  0%, 72%, 100% { opacity: 0.38; transform: scale(0.97); }
  80%           { opacity: 0.82; transform: scale(1.05); }
  88%           { opacity: 0.52; transform: scale(0.99); }
}

@keyframes aocEclipseCorona {
  0%, 100% { opacity: 0.34; transform: translate(-0.7px, 0.5px) scale(0.96); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.72; transform: translate(0.7px, -0.5px) scale(1.06); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAuraEclipse {
  0%, 100% { opacity: 0.18; transform: scale(0.94); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.30; transform: scale(0.99); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

/* Stage Footer Tray: Status Pill + Modern Alchemy Solvent Switch */
.aoc-stage-tray {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  /* Keep solvent and sensory capsule on one baseline: longer drop text must not reflow the arena */
  flex-wrap: nowrap;
  min-height: 28px;
  margin-top: -2px;
}

.aoc-stage-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  min-width: 0;
  max-width: min(440px, calc(100% - 130px));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-sizing: border-box;
}

.aoc-vessel-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--aoc-vessel-hue);
  box-shadow: 0 0 8px var(--aoc-vessel-hue);
  flex-shrink: 0;
}

/* Modern Animated Dual-Pole Solvent Switch (Water Aqua <-> Oil Oleum) */
.aoc-solvent-switch {
  position: relative;
  display: inline-grid;
  grid-template-columns: 64px 64px;
  align-items: center;
  width: 132px;
  height: 28px;
  padding: 2px;
  margin: 0;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  cursor: pointer;
  user-select: none;
  font-family: inherit;
  box-sizing: border-box;
  transition: border-color 220ms ease, box-shadow 220ms ease;
}

.aoc-solvent-switch.aoc-hidden {
  display: none;
}

.aoc-solvent-switch:hover {
  border-color: var(--aoc-accent);
}

.aoc-solvent-switch:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-solvent-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 62px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid rgba(114, 196, 214, 0.56);
  background: linear-gradient(180deg, rgba(96, 174, 194, 0.32), rgba(62, 130, 150, 0.22));
  box-shadow: 0 1px 8px rgba(88, 176, 196, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  transform: translateX(0px);
  transition: transform 250ms cubic-bezier(0.22, 1, 0.36, 1), background 240ms ease, border-color 240ms ease, box-shadow 240ms ease;
  pointer-events: none;
  z-index: 0;
}

.aoc-solvent-switch.is-oil .aoc-solvent-thumb,
.aoc-solvent-switch[aria-checked="true"] .aoc-solvent-thumb {
  transform: translateX(64px);
  border-color: rgba(226, 172, 90, 0.66);
  background: linear-gradient(180deg, rgba(214, 152, 66, 0.34), rgba(164, 108, 38, 0.24));
  box-shadow: 0 1px 9px rgba(214, 152, 66, 0.32), inset 0 1px 0 rgba(255, 240, 200, 0.25);
}

.aoc-solvent-opt {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  color: var(--aoc-ink-muted);
  transition: color 200ms ease;
  white-space: nowrap;
}

.aoc-solvent-switch:not(.is-oil) .aoc-solvent-water {
  color: #bceaf5;
}

.aoc-solvent-switch.is-oil .aoc-solvent-oil {
  color: #f6d59e;
}

.aoc-theme-parchment .aoc-solvent-switch:not(.is-oil) .aoc-solvent-water {
  color: #164e5e;
}

.aoc-theme-parchment .aoc-solvent-switch.is-oil .aoc-solvent-oil {
  color: #7c4c12;
}

/* Floating Orbital Star-Orbs + Modern Translucent Stage Expansion */
@keyframes aocOrbPanelIn {
  0% {
    opacity: 0;
    transform: translateY(10px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

.aoc-slot-orb {
  position: absolute;
  z-index: 5;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  color: var(--aoc-ink);
  cursor: pointer;
  outline: none;
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-slot-orb[data-aoc-corner="tl"] { top: 14px; left: 22px; }
.aoc-slot-orb[data-aoc-corner="tr"] { top: 14px; right: 22px; }
.aoc-slot-orb[data-aoc-corner="bl"] { bottom: 14px; left: 22px; }
.aoc-slot-orb[data-aoc-corner="br"] { bottom: 14px; right: 22px; }

.aoc-arena-has-expanded .aoc-slot-orb {
  opacity: 0.22;
  pointer-events: none;
}

.aoc-orb-sphere {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: 999px;
  border: 1px dashed var(--aoc-border-strong);
  background: radial-gradient(circle at 32% 28%, rgba(34, 42, 62, 0.92), rgba(12, 16, 26, 0.90) 70%);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 8px 20px rgba(0, 0, 0, 0.36);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 180ms ease, box-shadow 220ms ease, background 220ms ease;
}

.aoc-theme-parchment .aoc-orb-sphere {
  background: radial-gradient(circle at 32% 28%, rgba(255, 253, 247, 0.96), rgba(235, 224, 204, 0.93) 72%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 6px 16px rgba(68, 46, 20, 0.16);
}

.aoc-slot-orb.aoc-slot-filled .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-border-strong);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 0 18px rgba(212, 169, 98, 0.16), 0 8px 22px rgba(0, 0, 0, 0.36);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="sulfur"] .aoc-orb-sphere {
  border-color: rgba(232, 134, 84, 0.65);
  box-shadow: inset 0 1px 0 rgba(255, 220, 190, 0.22), 0 0 20px rgba(226, 118, 66, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="mercury"] .aoc-orb-sphere {
  border-color: rgba(114, 202, 214, 0.65);
  box-shadow: inset 0 1px 0 rgba(210, 248, 255, 0.22), 0 0 20px rgba(96, 188, 204, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="salt"] .aoc-orb-sphere {
  border-color: rgba(178, 158, 226, 0.65);
  box-shadow: inset 0 1px 0 rgba(236, 226, 255, 0.22), 0 0 20px rgba(154, 132, 212, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled .aoc-orb-sphere {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.90), 0 0 16px rgba(156, 99, 36, 0.16), 0 6px 16px rgba(68, 46, 20, 0.16);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="sulfur"] .aoc-orb-sphere {
  border-color: rgba(181, 77, 30, 0.56);
  box-shadow: inset 0 1px 0 rgba(255, 250, 242, 0.90), 0 0 16px rgba(181, 77, 30, 0.18), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="mercury"] .aoc-orb-sphere {
  border-color: rgba(26, 109, 122, 0.52);
  box-shadow: inset 0 1px 0 rgba(248, 254, 255, 0.90), 0 0 16px rgba(26, 109, 122, 0.17), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="salt"] .aoc-orb-sphere {
  border-color: rgba(91, 67, 148, 0.50);
  box-shadow: inset 0 1px 0 rgba(252, 249, 255, 0.90), 0 0 16px rgba(91, 67, 148, 0.17), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-slot-orb:hover .aoc-orb-sphere,
.aoc-slot-orb:focus-visible .aoc-orb-sphere,
.aoc-slot-orb.aoc-slot-dragover .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 3px var(--aoc-accent-soft), 0 0 24px rgba(212, 169, 98, 0.32), 0 10px 24px rgba(0, 0, 0, 0.38);
}

.aoc-theme-parchment .aoc-slot-orb:hover .aoc-orb-sphere,
.aoc-theme-parchment .aoc-slot-orb:focus-visible .aoc-orb-sphere,
.aoc-theme-parchment .aoc-slot-orb.aoc-slot-dragover .aoc-orb-sphere {
  box-shadow: 0 0 0 3px var(--aoc-accent-soft), 0 0 18px rgba(134, 79, 36, 0.22), 0 8px 18px rgba(68, 46, 20, 0.18);
}

.aoc-slot-orb.aoc-slot-target .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-accent);
}

.aoc-orb-plus {
  color: var(--aoc-ink-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.aoc-orb-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-ink);
}

.aoc-orb-glyph[data-aoc-prima="sulfur"] { color: #f2a274; }
.aoc-orb-glyph[data-aoc-prima="mercury"] { color: #8be0ec; }
.aoc-orb-glyph[data-aoc-prima="salt"] { color: #c8b6f2; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="sulfur"] { color: #b54d1e; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="mercury"] { color: #1a6d7a; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="salt"] { color: #5b4394; }

.aoc-orb-cluster {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 3px;
  max-width: 44px;
}

.aoc-orb-count {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 19px;
  height: 19px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 19px;
  text-align: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.38);
}

.aoc-orb-req-dot {
  position: absolute;
  top: 4px;
  right: 5px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--aoc-accent);
  opacity: 0.78;
}

.aoc-orb-label {
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--aoc-ink-secondary);
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(10, 14, 22, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.14);
  white-space: nowrap;
}

.aoc-theme-parchment .aoc-orb-label {
  background: rgba(246, 240, 228, 0.94);
  border-color: rgba(124, 92, 48, 0.28);
}

/* Expanded Frosted Stage Panel (crisp readable foreground over veiled Astrolabe silhouette) */
.aoc-slot-stage-panel {
  position: absolute;
  inset: 6px 8px;
  z-index: 12;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 16px;
  border: 1px solid rgba(212, 169, 98, 0.38);
  background: rgba(11, 15, 24, 0.84);
  backdrop-filter: blur(10px) saturate(115%);
  -webkit-backdrop-filter: blur(10px) saturate(115%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 12px 30px rgba(0, 0, 0, 0.38);
}

.aoc-slot-stage-panel.aoc-panel-entering {
  animation: aocOrbPanelIn 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.aoc-theme-parchment .aoc-slot-stage-panel {
  border-color: rgba(124, 92, 48, 0.36);
  background: rgba(248, 242, 230, 0.90);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 10px 26px rgba(68, 46, 20, 0.18);
}

.aoc-slot-stage-panel.aoc-slot-dragover {
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft), 0 16px 38px rgba(0, 0, 0, 0.44);
}

.aoc-orb-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.aoc-orb-panel-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}

.aoc-orb-panel-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: rgba(16, 21, 34, 0.76);
  color: var(--aoc-ink-secondary);
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.aoc-theme-parchment .aoc-orb-panel-tab {
  background: rgba(255, 252, 245, 0.82);
}

.aoc-orb-panel-tab:hover {
  border-color: var(--aoc-border-strong);
  color: var(--aoc-ink);
}

.aoc-orb-panel-tab.aoc-active {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-ink);
}

.aoc-orb-tab-num {
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--aoc-pill-num-bg);
  font-size: 10px;
  line-height: 15px;
  text-align: center;
}

.aoc-orb-panel-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.aoc-orb-panel-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.aoc-orb-panel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-orb-item-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 21, 34, 0.86);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.aoc-theme-parchment .aoc-orb-item-row {
  border-color: rgba(124, 92, 48, 0.28);
  background: rgba(255, 252, 245, 0.92);
}

.aoc-orb-item-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.aoc-orb-item-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-orb-item-row .aoc-slot-item-name {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-orb-item-sub {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-orb-panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 20px 14px;
  text-align: center;
}

.aoc-orb-panel-empty-icon {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px dashed var(--aoc-border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-accent);
}

.aoc-orb-panel-empty-title {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-orb-panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

@media (prefers-reduced-motion: reduce) {
  .aoc-slot-stage-panel {
    animation: none;
  }
}

.aoc-slot-items-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 124px;
  overflow-y: auto;
}

.aoc-slot-chip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px 6px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  min-width: 0;
}

.aoc-slot-chip.aoc-orb-item-row {
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 21, 34, 0.86);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.aoc-theme-parchment .aoc-slot-chip.aoc-orb-item-row {
  border-color: rgba(124, 92, 48, 0.28);
  background: rgba(255, 252, 245, 0.92);
}

.aoc-slot-chip-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-slot-chip-top .aoc-thumb-sm {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.aoc-slot-chip-top .aoc-slot-item-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-chip-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-width: 0;
}

.aoc-slot-filled-body {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.aoc-slot-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-slot-item-name {
  font-weight: 700;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-sub {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}

.aoc-slot-qty-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.aoc-slot-mini-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-btn-bg);
  color: var(--aoc-ink-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
}

.aoc-slot-mini-btn:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-ink);
}

.aoc-slot-qty-num {
  min-width: 16px;
  text-align: center;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

/* v0.4.0 Sky Window Switch, Credentials Pill, Polarization Banner & Volatility Meter */
.aoc-sky-window-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-btn-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  cursor: pointer;
  white-space: nowrap;
}

.aoc-sky-window-btn.is-open {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-ink);
}

.aoc-cred-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  max-width: 132px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-polar-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid rgba(226, 152, 74, 0.45);
  background: rgba(226, 152, 74, 0.12);
  color: var(--aoc-ink);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.35;
}

.aoc-vol-meter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
}

.aoc-vol-meter > span {
  white-space: nowrap;
}

.aoc-vol-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.aoc-vol-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--aoc-border-strong);
}

.aoc-vol-dot.is-lit { background: var(--aoc-accent); }
.aoc-vol-dot.is-hot { background: var(--aoc-bad); }

.aoc-grimoire-tabs {
  display: inline-flex;
  gap: 4px;
}

.aoc-prof-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: rgba(212, 165, 106, 0.12);
  color: var(--aoc-accent);
  font-size: 10px;
  font-weight: 700;
}

/* Structured 2-Row Target Control Deck under Arena:
   Row 1: [ 半成品|成品 ] + [ 造物名称输入框 | (o ) 自拟 ] + [ 清空全槽 ]
   Row 2: [ 品质基准DC ] + [ 数量 ] + [ (o ) 图纸 ] + (右侧) [ 图纸/秘方手札 ] */
.aoc-target-bar {
  display: flex;
  align-items: center;
  gap: 5px 6px;
  flex-wrap: wrap;
  padding: 6px 9px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  flex-shrink: 0;
}

.aoc-target-bar > * {
  margin: 0 !important;
  align-self: center;
}

.aoc-target-bar > [data-aoc-role="tier-toggle"] {
  order: 1;
}

.aoc-target-bar > .aoc-target-name-wrap {
  order: 2;
}

.aoc-target-bar > [data-aoc-action="clear-all-slots"] {
  order: 3;
  width: 30px;
  height: 30px;
  min-height: 30px;
  padding: 0;
  flex-shrink: 0;
}

.aoc-target-bar::before {
  content: '';
  order: 4;
  flex: 0 0 100%;
  height: 0;
}

.aoc-target-bar > .aoc-target-quality-wrap {
  order: 5;
}

.aoc-target-bar > .aoc-target-qty-wrap {
  order: 6;
}

.aoc-target-bar > .aoc-blueprint-toggle {
  order: 7;
}

.aoc-target-bar > [data-aoc-role="bp-pill-slot"] {
  order: 8;
  margin-left: auto;
}

.aoc-tier-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 2px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  box-sizing: border-box;
  flex-shrink: 0;
}

.aoc-tier-pill button {
  height: 24px;
  padding: 0 8px;
  margin: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.aoc-tier-pill button.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-target-name-wrap {
  display: inline-flex;
  align-items: stretch;
  flex: 1 1 200px;
  min-width: 0;
  height: 30px;
}

.aoc-target-name-wrap > .aoc-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  min-height: 30px;
  border-radius: 7px 0 0 7px;
  transition: background 180ms ease, border-color 180ms ease, color 180ms ease;
}

.aoc-target-name-wrap > .aoc-input:focus {
  position: relative;
  z-index: 1;
}

.aoc-target-name-wrap.is-auto-name > .aoc-input,
.aoc-input.aoc-input-auto-name {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-border-strong);
  color: var(--aoc-accent);
  font-weight: 600;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  cursor: default;
}

.aoc-switch.aoc-autoname-toggle {
  flex: 0 0 auto;
  height: 30px;
  min-height: 30px;
  gap: 5px;
  padding: 0 8px 0 7px;
  border: 1px solid var(--aoc-border);
  border-left: none;
  border-radius: 0 7px 7px 0;
  background: var(--aoc-tube-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  transition: background 180ms ease, border-color 180ms ease, color 160ms ease;
}

.aoc-switch.aoc-autoname-toggle:hover {
  background: var(--aoc-card-hover-bg);
}

.aoc-switch.aoc-autoname-toggle .aoc-switch-track {
  width: 30px;
  height: 16px;
}

.aoc-switch.aoc-autoname-toggle .aoc-switch-thumb {
  top: 1px;
  left: 1px;
  width: 12px;
  height: 12px;
}

.aoc-switch.aoc-autoname-toggle.is-on,
.aoc-switch.aoc-autoname-toggle[aria-checked="true"] {
  border-color: var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
}

.aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
.aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
  transform: translateX(14px);
}

.aoc-target-quality-wrap {
  display: inline-flex;
  align-items: center;
  width: 114px;
  height: 30px;
}

.aoc-target-qty-wrap {
  display: inline-flex;
  align-items: center;
  width: 58px;
  height: 30px;
}

.aoc-target-bar [data-aoc-role="bp-pill-slot"] {
  display: inline-flex;
  align-items: center;
}

.aoc-target-bar [data-aoc-role="bp-pill-slot"]:empty {
  display: none;
}

.aoc-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  min-height: 30px;
  margin: 0;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  box-sizing: border-box;
  transition: color 160ms ease;
}

.aoc-switch:hover {
  color: var(--aoc-ink);
}

.aoc-switch:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-switch-track {
  position: relative;
  display: inline-block;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  flex-shrink: 0;
  transition: background 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
}

.aoc-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: var(--aoc-ink-secondary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.34);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease;
}

.aoc-theme-parchment .aoc-switch:not(.is-on):not([aria-checked="true"]) .aoc-switch-thumb {
  background: #fffdf8;
  box-shadow: 0 1px 2px rgba(68, 46, 20, 0.28), 0 0 0 1px rgba(122, 92, 56, 0.28);
}

.aoc-switch.is-on .aoc-switch-track,
.aoc-switch[aria-checked="true"] .aoc-switch-track {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-accent-glow), inset 0 1px 1px rgba(255, 255, 255, 0.28);
}

.aoc-switch.is-on .aoc-switch-thumb,
.aoc-switch[aria-checked="true"] .aoc-switch-thumb {
  transform: translateX(16px);
  background: #fffaf0;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.42), 0 0 6px rgba(255, 248, 226, 0.65);
}

.aoc-switch.is-on .aoc-switch-label,
.aoc-switch[aria-checked="true"] .aoc-switch-label {
  color: var(--aoc-accent);
  font-weight: 700;
}

.aoc-warnings-row {
  position: absolute;
  left: 96px;
  right: 96px;
  top: 68px;
  z-index: 9;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 5px;
  max-height: 58px;
  overflow-y: auto;
  pointer-events: none;
}

.aoc-warnings-row > * {
  pointer-events: none;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: var(--aoc-shadow-float);
}

.aoc-warnings-row:empty {
  display: none;
}

.aoc-alert {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  border: 1px solid var(--aoc-warn-border);
  background: var(--aoc-warn-soft);
  color: var(--aoc-warn);
}

.aoc-alert-danger {
  border-color: var(--aoc-danger-border);
  background: var(--aoc-danger-soft);
  color: var(--aoc-danger);
}

/* Right Column: Vertical TriPrima Glass Liquid Tubes */
.aoc-col-preview {
  border-left: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  padding: 10px 10px 8px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  overflow-y: auto;
}

.aoc-preview-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.aoc-preview-head-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.aoc-preview-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.aoc-gauges-rail {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
  padding: 6px 2px;
}

.aoc-gauge-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-gauge-val {
  font-size: 10px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  min-height: 14px;
  font-variant-numeric: tabular-nums;
}

.aoc-gauge-tube {
  position: relative;
  width: 22px;
  height: 142px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  overflow: hidden;
}

.aoc-gauge-liquid {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border-radius: 999px;
  transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1), filter 320ms ease;
}

.aoc-gauge-liquid.aoc-liq-s {
  background: linear-gradient(180deg, #efb086 0%, var(--aoc-prima-s) 45%, #8f3f1c 100%);
  box-shadow: 0 0 12px var(--aoc-prima-s-glow);
}
.aoc-gauge-liquid.aoc-liq-m {
  background: linear-gradient(180deg, #a6dde6 0%, var(--aoc-prima-m) 45%, #376e78 100%);
  box-shadow: 0 0 12px var(--aoc-prima-m-glow);
}
.aoc-gauge-liquid.aoc-liq-l {
  background: linear-gradient(180deg, #cdc3e6 0%, var(--aoc-prima-l) 45%, #5c507a 100%);
  box-shadow: 0 0 12px var(--aoc-prima-l-glow);
}

[data-aoc-preview-mode="blackbox"] .aoc-gauge-liquid {
  filter: blur(1.4px);
  opacity: 0.84;
}

.aoc-gauge-golden-band {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 25%;
  height: 25%;
  border-top: 1px dashed var(--aoc-good);
  border-bottom: 1px dashed var(--aoc-good);
  background: rgba(110, 196, 144, 0.16);
  pointer-events: none;
}

.aoc-gauge-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
  width: 100%;
}

.aoc-gauge-label {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
}

.aoc-gauge-sub {
  font-size: 9.5px;
  line-height: 1.2;
  color: var(--aoc-ink-muted);
  text-align: center;
  overflow-wrap: anywhere;
}
.aoc-thermo-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.aoc-thermo-bar {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--aoc-tube-bg);
  border: 1px solid var(--aoc-border);
  overflow: hidden;
}

.aoc-thermo-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--aoc-vessel-hue);
  transition: width 320ms ease;
}

.aoc-fragment-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
}

.aoc-fragment {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-card-bg);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--aoc-ink-secondary);
}

.aoc-open-bonus-card {
  padding: 7px 6px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.aoc-bonus-big {
  font-size: calc(14px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-accent);
  font-variant-numeric: tabular-nums;
}

.aoc-bonus-sub {
  font-size: 10px;
  color: var(--aoc-ink-secondary);
  line-height: 1.3;
}

/* Floating Popover Cards (Sky Detail & Preprocess Workshop) */
.aoc-popover {
  position: absolute;
  z-index: 20;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  padding: 12px 14px;
  display: none;
  flex-direction: column;
  gap: 8px;
  animation: aocPopoverIn 180ms ease;
}

.aoc-popover.aoc-visible {
  display: flex;
}

.aoc-sky-popover {
  top: 54px;
  left: 250px;
  width: min(360px, calc(100% - 24px));
}

.aoc-settings-popover {
  top: 54px;
  right: 14px;
  width: min(408px, calc(100% - 24px));
  max-height: calc(100vh - 76px);
  overflow-y: auto;
  overscroll-behavior: contain;
  z-index: 32;
}

.aoc-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-settings-label {
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
}

.aoc-scale-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.aoc-scale-value {
  min-width: 48px;
  text-align: center;
  color: var(--aoc-accent);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 700;
}

.aoc-settings-divider {
  height: 1px;
  background: var(--aoc-border);
  margin: 2px 0;
}

.aoc-settings-hint {
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.45;
}

.aoc-version-card {
  border: 1px solid var(--aoc-border);
  border-radius: 10px;
  padding: 10px;
  background: linear-gradient(135deg, var(--aoc-card-bg), transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-version-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.aoc-version-kicker {
  display: block;
  color: var(--aoc-ink-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.2;
  letter-spacing: 0.16em;
}

.aoc-version-number {
  margin-top: 3px;
  color: var(--aoc-ink);
  font-family: Georgia, "Times New Roman", serif;
  font-size: calc(26px * var(--aoc-font-scale, 1));
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0.02em;
  font-variant-numeric: lining-nums tabular-nums;
}

.aoc-version-number > span {
  margin-right: 3px;
  color: var(--aoc-accent);
  font-size: 0.48em;
  vertical-align: 0.28em;
}

.aoc-version-meta {
  display: block;
  margin-top: 4px;
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
}

.aoc-version-badge {
  flex: 0 0 auto;
  padding: 3px 7px;
  border: 1px solid var(--aoc-border);
  border-radius: 999px;
  color: var(--aoc-ink-secondary);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.2;
}

.aoc-version-badge.aoc-update-available {
  border-color: rgba(226, 160, 87, 0.55);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-version-badge.aoc-update-crossline {
  border-color: rgba(226, 160, 87, 0.4);
  color: var(--aoc-warn);
}

.aoc-channel-pill {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}

.aoc-update-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid var(--aoc-border);
  border-radius: 7px;
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  outline: none;
}

.aoc-update-input:focus {
  border-color: var(--aoc-accent);
}

.aoc-update-input[hidden] {
  display: none;
}

.aoc-update-status {
  min-width: 0;
  color: var(--aoc-ink-secondary);
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.aoc-update-status.aoc-update-error { color: var(--aoc-warn); }
.aoc-update-status.aoc-update-success { color: var(--aoc-accent); }

.aoc-update-actions {
  flex-wrap: nowrap;
}

.aoc-update-note {
  margin: 0;
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.4;
}

.aoc-prompt-textarea {
  width: 100%;
  min-height: 96px;
  resize: vertical;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;
}

.aoc-prompt-textarea:focus {
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft);
}

.aoc-prompt-vars {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-var-chip {
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: 10.5px;
  cursor: pointer;
  font-family: inherit;
}

.aoc-settings-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.aoc-var-chip:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-prep-popover {
  top: 56px;
  left: 14px;
  right: 14px;
  max-width: 520px;
  margin: 0 auto;
}

.aoc-bp-pill {
  color: var(--aoc-good);
  border-color: var(--aoc-good-border);
  background: var(--aoc-good-soft);
}

.aoc-bp-popover {
  left: 14px;
  right: 14px;
  bottom: 58px;
  max-width: 460px;
  margin: 0 auto;
  z-index: 22;
}

.aoc-bp-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-bp-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-bp-card-title {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-bp-card-summary {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  line-height: 1.45;
}

/* Top-Portal Singleton Material Floating Tag Flyout (WebView2 sharp integer coordinates) */
.aoc-item-flyout {
  position: fixed;
  z-index: 2147483280;
  top: 0;
  left: 0;
  width: 304px;
  max-height: min(460px, calc(100vh - 24px));
  overflow-y: auto;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-flyout-bg, rgba(18, 16, 28, 0.985));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  color: var(--aoc-ink);
  padding: 11px 12px;
  display: none;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
}

.aoc-theme-parchment .aoc-item-flyout,
#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-item-flyout {
  background: var(--aoc-flyout-bg, rgba(250, 244, 232, 0.988));
}

.aoc-item-flyout.aoc-flyout-visible {
  display: flex;
  animation: aocFlyoutIn 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-item-flyout.aoc-flyout-pinned {
  pointer-events: auto;
}

@keyframes aocFlyoutIn {
  0% { opacity: 0; transform: translateY(4px); }
  100% { opacity: 1; transform: translateY(0); }
}

.aoc-flyout-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.aoc-flyout-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-flyout-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-flyout-name {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  line-height: 1.25;
}

.aoc-flyout-stars {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-accent);
  font-weight: 600;
}

.aoc-flyout-close {
  display: none;
  min-width: 24px;
  height: 24px;
  padding: 0;
  flex-shrink: 0;
}

.aoc-item-flyout.aoc-flyout-pinned .aoc-flyout-close {
  display: inline-flex;
}

.aoc-flyout-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  line-height: 1.25;
}

.aoc-tag-chip.aoc-tag-dc {
  border-color: var(--aoc-dc-border);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-variant-numeric: tabular-nums;
}

.aoc-tag-chip.aoc-tag-role {
  border-color: var(--aoc-role-border);
  color: var(--aoc-prima-m-ink);
}

.aoc-flyout-occult {
  padding: 7px 9px;
  border-radius: 8px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-card-bg);
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.42;
}

.aoc-flyout-occult-line {
  color: var(--aoc-ink);
}

.aoc-flyout-occult-head {
  font-weight: 700;
  color: var(--aoc-accent);
}

.aoc-flyout-prima-metrics {
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  font-weight: 600;
}

.aoc-flyout-effects {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-flyout-effect-item {
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.44;
  color: var(--aoc-ink-secondary);
}

.aoc-theme-parchment .aoc-flyout-effect-item {
  background: var(--aoc-slot-bg);
}

.aoc-flyout-effect-key {
  font-weight: 700;
  color: var(--aoc-ink);
  margin-right: 4px;
}

.aoc-flyout-desc {
  margin: 0;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.48;
  color: var(--aoc-ink-secondary);
}

.aoc-flyout-bp-hint {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-good-border);
  background: var(--aoc-good-soft);
  color: var(--aoc-good);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
}

/* Bottom Slide-Over Inspector Drawer (Operators + Full Riddle + Action Preview) */
.aoc-inspector-drawer {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 54px;
  z-index: 18;
  max-height: 54%;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  padding: 12px 14px;
  display: none;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  animation: aocPopoverIn 180ms ease;
}

.aoc-inspector-drawer.aoc-visible {
  display: flex;
}

.aoc-inspector-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: 10px;
}

.aoc-op-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-op-item {
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-op-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-weight: 700;
}

.aoc-riddle-box {
  padding: 8px 10px;
  border-radius: 7px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-card-bg);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.5;
}

.aoc-pre-preview {
  margin: 0;
  padding: 8px 9px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.46;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 170px;
  overflow-y: auto;
}

/* Footer Whisper Bar + Primary Action + Overwrite Confirm */
.aoc-footer {
  border-top: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  padding: 7px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-footer-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.aoc-whisper-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-whisper-text {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-footer-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-confirm-strip {
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--aoc-warn-border);
  background: var(--aoc-warn-soft);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-confirm-text {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink);
  min-width: 0;
  flex: 1 1 220px;
}

.aoc-confirm-btns {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-mobile-only {
  display: none;
}

@media (prefers-reduced-motion: reduce) {
  .aoc-stage-aura,
  .aoc-stage-svg *,
  .aoc-stage-wrap,
  .aoc-sigil-phantom-layer,
  .aoc-item-flyout,
  .aoc-astro-tip {
    animation: none !important;
    transition: none !important;
  }
  .aoc-launcher-aura,
  .aoc-launcher-dial,
  .aoc-launcher-link-dot {
    animation: none !important;
  }
  .aoc-launcher-soul {
    transition: none !important;
  }
}

/* Mobile Narrow Viewport (<= 959px, verified at 390x844) */
@media (max-width: 959px) {
  .aoc-overlay {
    /* Mobile SillyTavern's transformed html can have zero layout height. */
    height: 100vh;
    height: 100dvh;
    padding: 0;
  }

  .aoc-header {
    cursor: default;
    touch-action: auto;
  }

  .aoc-resize-handle {
    display: none;
  }

  .aoc-shell {
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-width: 100vw;
    max-height: 100vh;
    max-height: 100dvh;
    border-radius: 0;
    border: none;
    transform: none;
  }

  /* Two fixed rows: [4 disciplines] [4 tool icons] / [sky capsule + window + preset] [blackbox|open] */
  .aoc-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    padding: 4px 8px;
    gap: 3px 6px;
    min-height: 0;
  }

  .aoc-header-left,
  .aoc-header-center,
  .aoc-header-right {
    display: contents;
  }

  .aoc-header::after {
    content: '';
    order: 5;
    flex: 0 0 100%;
    height: 0;
  }

  .aoc-disc-bar {
    order: 1;
    margin-right: auto;
  }

  .aoc-header-right > .aoc-btn-icon {
    order: 2;
    width: 30px;
    height: 30px;
  }

  .aoc-sky-pill {
    order: 6;
    flex: 1 1 0;
    min-width: 0;
    max-width: none;
    height: 26px;
    padding: 0 8px;
  }

  .aoc-sky-window-btn {
    order: 7;
    flex-shrink: 0;
    height: 26px;
  }

  .aoc-sky-select {
    order: 8;
    flex: 0 1 96px;
    min-width: 0;
    max-width: 104px;
    height: 26px;
  }

  .aoc-real-sky-badge {
    order: 9;
    flex-shrink: 0;
  }

  .aoc-reveal-switch {
    order: 10;
    margin-left: auto;
    flex-shrink: 0;
  }

  .aoc-disc-btn {
    height: 28px;
    padding: 0 7px;
  }

  .aoc-disc-label {
    display: none;
  }

  .aoc-actor-pill,
  .aoc-desktop-only {
    display: none;
  }

  .aoc-mobile-only {
    display: inline-flex;
  }

  .aoc-body,
  .aoc-body.aoc-inv-collapsed {
    /* Let both bottom sheets anchor to the shell, outside this scrollport. */
    position: static;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* Anchor to the viewport-sized shell, not SillyTavern's transformed root. */
  .aoc-col-inventory {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: 58vh;
    height: 58dvh;
    min-height: 360px;
    max-height: 520px;
    z-index: 2147483265;
    border-right: none;
    border-top: 1px solid var(--aoc-border-strong);
    border-radius: 14px 14px 0 0;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    display: none;
  }

  .aoc-inv-collapsed-rail {
    display: none !important;
  }

  .aoc-body.aoc-inv-collapsed .aoc-inv-expanded {
    display: flex;
  }

  /* Dock: slot tabs + the already-filled rows of the focused slot, always visible while picking. */
  .aoc-mobile-slot-dock {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 7px 10px 6px;
    border-bottom: 1px solid var(--aoc-border);
    flex-shrink: 0;
  }

  .aoc-dock-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .aoc-dock-head-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .aoc-dock-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }

  .aoc-dock-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 34px;
    padding: 0 4px;
    border-radius: 8px;
    border: 1px solid var(--aoc-border);
    background: var(--aoc-tube-bg);
    color: var(--aoc-ink-secondary);
    font-family: inherit;
    font-size: calc(11px * var(--aoc-font-scale, 1));
    font-weight: 600;
    cursor: pointer;
    min-width: 0;
  }

  .aoc-dock-tab-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .aoc-dock-tab-num {
    flex-shrink: 0;
    min-width: 15px;
    height: 15px;
    padding: 0 3px;
    border-radius: 8px;
    background: var(--aoc-pill-num-bg);
    font-size: 10px;
    line-height: 15px;
    text-align: center;
  }

  .aoc-dock-tab.aoc-dock-req {
    border-color: var(--aoc-warn);
  }

  .aoc-dock-tab.aoc-active {
    border-color: var(--aoc-accent);
    background: var(--aoc-accent);
    color: var(--aoc-accent-contrast);
    box-shadow: var(--aoc-accent-glow);
  }

  .aoc-dock-tab.aoc-active .aoc-dock-tab-num {
    background: rgba(255, 255, 255, 0.22);
  }

  .aoc-mobile-slot-tray {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-height: 98px;
    overflow-y: auto;
  }

  .aoc-dock-tray-empty {
    font-size: calc(11px * var(--aoc-font-scale, 1));
    color: var(--aoc-ink-muted);
    padding: 7px 8px;
    border-radius: 7px;
    border: 1px dashed var(--aoc-border);
    text-align: center;
  }

  .aoc-dock-tray-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .aoc-mobile-slot-tray .aoc-orb-item-row {
    padding: 3px 8px;
    gap: 8px;
  }

  .aoc-mobile-slot-tray .aoc-orb-item-sub {
    display: none;
  }

  .aoc-mobile-slot-tray .aoc-thumb {
    width: 26px;
    height: 26px;
  }

  .aoc-mobile-slot-tray .aoc-slot-qty-ctrl {
    gap: 4px;
  }

  .aoc-mobile-slot-tray .aoc-slot-mini-btn {
    width: 28px;
    height: 28px;
    border-radius: 6px;
  }

  .aoc-mobile-slot-tray .aoc-slot-qty-num {
    min-width: 18px;
    text-align: center;
  }

  /* Search + scope share one row; the drawer title now lives in the dock. */
  .aoc-col-inventory .aoc-inv-title-row {
    display: none;
  }

  .aoc-col-inventory .aoc-inv-head {
    padding: 6px 10px 5px;
    gap: 4px;
  }

  .aoc-inv-search-row {
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }

  .aoc-inv-search-row .aoc-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 26px;
  }

  .aoc-inv-search-row .aoc-scope-switch {
    flex: 0 0 108px;
  }

  .aoc-col-inventory .aoc-filter-row .aoc-btn {
    height: 26px;
    min-width: 34px;
  }

  /* Single-column wide cards: name + tags on the left, qty/peek on the right, big touch row below. */
  .aoc-inv-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding: 6px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-inv-card {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr) auto;
    grid-template-areas:
      "thumb name meta"
      "thumb tags meta"
      "actions actions actions";
    align-items: center;
    gap: 3px 8px;
    padding: 6px 8px;
  }

  .aoc-inv-card > .aoc-thumb {
    grid-area: thumb;
    width: 32px;
    height: 32px;
  }

  .aoc-inv-card > .aoc-inv-name {
    grid-area: name;
    text-align: left;
  }

  .aoc-inv-card > .aoc-inv-tag-strip {
    grid-area: tags;
    justify-content: flex-start;
  }

  .aoc-inv-card > .aoc-inv-top-meta {
    grid-area: meta;
    width: auto;
    min-height: 0;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    gap: 4px;
  }

  .aoc-inv-card > .aoc-tile-actions {
    grid-area: actions;
    gap: 5px;
    opacity: 1;
  }

  .aoc-inv-card .aoc-micro-btn {
    height: 26px;
    font-size: 11px;
    border-radius: 6px;
  }

  .aoc-inv-card .aoc-micro-btn.aoc-micro-target {
    border-color: var(--aoc-accent);
    color: var(--aoc-accent);
    background: var(--aoc-accent-soft);
  }

  .aoc-inv-card .aoc-peek-btn {
    width: 30px;
    height: 30px;
  }

  .aoc-theme-parchment .aoc-col-inventory,
  .aoc-theme-parchment .aoc-col-preview,
  .aoc-theme-parchment .aoc-inspector-drawer {
    background: rgba(250, 245, 236, 0.985);
    box-shadow: 0 -14px 36px rgba(42, 28, 14, 0.24), var(--aoc-rim-highlight);
  }

  .aoc-col-inventory.aoc-drawer-open {
    display: flex;
  }

  .aoc-col-center {
    flex: 1 1 auto;
    width: 100%;
    height: auto;
    min-height: auto;
    overflow: visible;
    padding: 8px 10px 6px;
    gap: 8px;
    justify-content: space-between;
  }

  .aoc-stepper {
    padding: 3px 4px;
    gap: 3px;
  }

  .aoc-step-btn {
    padding: 3px 4px;
    gap: 4px;
    justify-content: center;
  }

  .aoc-step-sub {
    display: none;
  }

  .aoc-step-node {
    width: 18px;
    height: 18px;
  }

  /* Mobile Arena: Astrolabe (top) + 4 Floating Orbs in a single crisp row below + Full-Stage Glass Expansion */
  .aoc-arena {
    position: relative;
    flex: 1 1 auto;
    height: auto;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: center;
    justify-items: center;
    gap: 6px;
    padding: 4px 4px 6px;
  }

  .aoc-stage-tray {
    flex-shrink: 0;
    margin-top: 2px;
    gap: 6px;
  }

  .aoc-stage-center {
    grid-column: 1 / 5;
    order: -1;
    padding: 0;
    align-self: start;
  }

  .aoc-stage-wrap,
  .aoc-stage-svg {
    /* Sheet closed: let the dial use the freed height instead of leaving a dead band. */
    width: clamp(176px, calc(100vh - 492px), 300px);
    width: clamp(176px, calc(100dvh - 492px), 300px);
    height: clamp(176px, calc(100vh - 492px), 300px);
    height: clamp(176px, calc(100dvh - 492px), 300px);
  }

  .aoc-shell.aoc-has-sheet .aoc-stage-wrap,
  .aoc-shell.aoc-has-sheet .aoc-stage-svg {
    /* Sheet open: shrink so the sheet never crops the dial. */
    width: clamp(132px, calc(42vh - 150px), 216px);
    width: clamp(132px, calc(42dvh - 150px), 216px);
    height: clamp(132px, calc(42vh - 150px), 216px);
    height: clamp(132px, calc(42dvh - 150px), 216px);
  }

  .aoc-slot-orb,
  .aoc-slot-orb[data-aoc-corner="tl"],
  .aoc-slot-orb[data-aoc-corner="tr"],
  .aoc-slot-orb[data-aoc-corner="bl"],
  .aoc-slot-orb[data-aoc-corner="br"] {
    position: static;
    top: auto;
    right: auto;
    bottom: auto;
    left: auto;
  }

  .aoc-orb-sphere {
    width: 54px;
    height: 54px;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .aoc-slot-stage-panel {
    /* Mobile never shows the desktop stage overlay; the drawer dock replaces it. */
    display: none;
  }

  .aoc-cred-pill,
  .aoc-actor-pill,
  .aoc-sky-window-btn .aoc-desktop-text {
    display: none;
  }

  .aoc-warnings-row {
    left: 8px;
    right: 8px;
    top: 44px;
    max-height: 82px;
  }

  .aoc-warnings-row .aoc-alert {
    padding: 4px 8px;
    font-size: calc(11px * var(--aoc-font-scale, 1));
    line-height: 1.3;
  }

  /* TriPrima & Vessel Preview becomes slide-up bottom drawer with 3 full-width horizontal liquid channels */
  .aoc-col-preview {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: auto;
    max-height: 74vh;
    max-height: 74dvh;
    z-index: 2147483265;
    border-left: none;
    border-top: 1px solid var(--aoc-border-strong);
    border-radius: 14px 14px 0 0;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 10px;
    overflow-y: auto;
    display: none;
  }

  .aoc-col-preview.aoc-preview-drawer-open {
    display: flex;
  }

  .aoc-col-preview .aoc-preview-head {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    text-align: left;
    max-width: none;
    width: 100%;
    gap: 8px;
  }

  .aoc-col-preview .aoc-preview-head-main {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    text-align: left;
  }

  .aoc-col-preview .aoc-gauges-rail {
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 2px 0;
  }

  .aoc-col-preview .aoc-gauge-col {
    display: grid;
    grid-template-columns: 100px minmax(0, 1fr) 38px;
    align-items: center;
    gap: 10px;
    padding: 8px 11px;
    border-radius: 9px;
    border: 1px solid var(--aoc-border);
    background: rgba(34, 31, 46, 0.78);
  }

  .aoc-theme-parchment .aoc-col-preview .aoc-gauge-col {
    background: rgba(255, 252, 246, 0.88);
  }

  .aoc-col-preview[data-aoc-preview-mode="blackbox"] .aoc-gauge-col {
    grid-template-columns: 56px minmax(0, 1fr);
  }

  .aoc-col-preview[data-aoc-preview-mode="blackbox"] .aoc-gauge-val {
    display: none;
  }

  .aoc-col-preview .aoc-gauge-meta {
    order: 1;
    align-items: flex-start;
    text-align: left;
  }

  .aoc-col-preview .aoc-gauge-sub {
    text-align: left;
  }

  .aoc-col-preview .aoc-gauge-tube {
    order: 2;
    width: 100%;
    height: 14px;
  }

  .aoc-col-preview .aoc-gauge-liquid {
    top: 2px;
    bottom: 2px;
    left: 2px;
    right: auto;
    height: auto !important;
    width: var(--aoc-liq-fill, 6%);
    transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1), filter 320ms ease;
  }

  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-s {
    background: linear-gradient(90deg, #8f3f1c 0%, var(--aoc-prima-s) 55%, #efb086 100%);
  }
  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-m {
    background: linear-gradient(90deg, #376e78 0%, var(--aoc-prima-m) 55%, #a6dde6 100%);
  }
  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-l {
    background: linear-gradient(90deg, #5c507a 0%, var(--aoc-prima-l) 55%, #cdc3e6 100%);
  }

  .aoc-col-preview .aoc-gauge-golden-band {
    top: 0;
    bottom: 0;
    left: 25%;
    width: 25%;
    right: auto;
    height: auto;
    border-top: none;
    border-bottom: none;
    border-left: 1px dashed var(--aoc-good);
    border-right: 1px dashed var(--aoc-good);
  }

  .aoc-col-preview .aoc-gauge-val {
    order: 3;
    min-width: 34px;
    min-height: 0;
    text-align: right;
    font-size: calc(11px * var(--aoc-font-scale, 1));
  }

  .aoc-sky-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 78px;
    z-index: 2147483270;
  }

  .aoc-settings-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 78px;
    max-height: calc(100vh - 92px);
    max-height: calc(100dvh - 92px);
    z-index: 2147483270;
  }

  .aoc-prep-popover {
    left: 8px;
    right: 8px;
    top: 40px;
    z-index: 2147483272;
  }

  .aoc-bp-popover {
    left: 8px;
    right: 8px;
    bottom: 88px;
    z-index: 2147483270;
  }

  .aoc-peek-btn {
    width: 24px;
    height: 24px;
  }

  .aoc-item-flyout {
    left: 10px !important;
    right: 10px !important;
    top: 52px !important;
    width: auto !important;
    max-height: 44vh;
    transform: none !important;
    z-index: 2147483280;
  }

  .aoc-item-flyout.aoc-flyout-visible {
    animation: none;
  }

  .aoc-inspector-drawer {
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 76vh;
    max-height: 76dvh;
    z-index: 32;
    border-radius: 14px 14px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-inspector-grid {
    grid-template-columns: 1fr;
  }

  .aoc-target-bar {
    padding: 5px 7px;
    gap: 4px 5px;
  }

  /* Lock the target bar to two rows: [tier | name | clear] / [quality | qty | blueprint | grimoire] */
  .aoc-target-bar > [data-aoc-role="tier-toggle"] {
    order: 1;
  }

  .aoc-target-bar > .aoc-target-name-wrap {
    order: 2;
    flex: 1 1 120px;
    min-width: 0;
  }

  .aoc-target-bar > [data-aoc-action="clear-all-slots"] {
    order: 3;
    width: 30px;
    height: 30px;
  }

  .aoc-target-bar::before {
    content: '';
    order: 4;
    flex: 0 0 100%;
    height: 0;
  }

  .aoc-target-quality-wrap {
    order: 5;
    width: 104px;
  }

  .aoc-target-qty-wrap {
    order: 6;
    width: 48px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle {
    order: 7;
  }

  .aoc-target-bar > [data-aoc-role="bp-pill-slot"] {
    order: 8;
    flex: 1 1 auto;
    min-width: 0;
    margin-left: 0;
    display: flex;
    justify-content: flex-end;
  }

  .aoc-target-name-wrap.is-auto-name > .aoc-input,
  .aoc-input.aoc-input-auto-name {
    padding: 0 5px;
    font-size: calc(10.5px * var(--aoc-font-scale, 1));
    letter-spacing: -0.02em;
  }

  .aoc-switch.aoc-autoname-toggle {
    padding: 0 6px 0 5px;
    gap: 4px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-track {
    width: 28px;
    height: 16px;
  }

  .aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
  .aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(12px);
  }

  .aoc-footer {
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-footer-main {
    flex-wrap: wrap;
    gap: 6px;
  }

  .aoc-whisper-strip {
    width: 100%;
  }

  .aoc-footer-actions {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .aoc-footer-actions > .aoc-btn {
    min-height: 36px;
  }

  .aoc-footer-actions > [data-aoc-action="produce"] {
    flex: 1 1 auto;
    justify-content: center;
  }
}

/* Ultra-narrow mobile viewports (<= 400px, e.g. SillyTavern 360x704): guarantee strict 2-row target bar & zero auto-name clipping */
@media (max-width: 400px) {
  .aoc-target-bar {
    padding: 5px 6px;
    gap: 4px;
  }

  .aoc-target-bar .aoc-tier-pill button {
    padding: 0 6px;
  }

  .aoc-target-bar > [data-aoc-action="clear-all-slots"] {
    width: 26px;
    height: 28px;
    min-height: 28px;
  }

  .aoc-switch.aoc-autoname-toggle {
    padding: 0 5px 0 4px;
    gap: 3px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-track {
    width: 26px;
    height: 15px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-thumb {
    width: 11px;
    height: 11px;
  }

  .aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
  .aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(11px);
  }

  .aoc-target-quality-wrap {
    width: 96px;
  }

  .aoc-target-quality-wrap > select.aoc-input {
    padding: 0 18px 0 6px;
  }

  .aoc-target-qty-wrap {
    width: 44px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle {
    gap: 4px;
    padding: 0 2px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle .aoc-switch-track {
    width: 30px;
    height: 18px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle .aoc-switch-thumb {
    width: 12px;
    height: 12px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle.is-on .aoc-switch-thumb,
  .aoc-target-bar > .aoc-blueprint-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(12px);
  }
}

/* Short mobile viewports (SillyTavern 360x704): keep the orb row thumb-sized under the smaller dial. */
@media (max-width: 959px) and (max-height: 760px) {
  .aoc-orb-sphere {
    width: 50px;
    height: 50px;
  }

  .aoc-col-center {
    padding: 6px 8px;
    gap: 6px;
  }
}
`;

function injectAocStyles(doc) {
  if (!doc || !doc.head) return null;
  let styleEl = doc.getElementById(AOC_STYLE_ELEMENT_ID);
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = AOC_STYLE_ELEMENT_ID;
    styleEl.textContent = AOC_WORKBENCH_CSS;
    doc.head.appendChild(styleEl);
  } else if (styleEl.textContent !== AOC_WORKBENCH_CSS) {
    styleEl.textContent = AOC_WORKBENCH_CSS;
  }
  return styleEl;
}

function removeAocStyles(doc) {
  if (!doc) return;
  const styleEl = doc.getElementById(AOC_STYLE_ELEMENT_ID);
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl);
  }
}

// ---- src/ui/floatingLauncher.js ----
const AOC_LAUNCHER_ID = 'aoc-floating-launcher';
const AOC_HUD_APPLET_ID = 'astaria-occult-crafting-applet';

function createFloatingLauncher(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const onOpen = (options && options.onOpen) || function () {};
  const onToggle = (options && options.onToggle) || onOpen;
  const isOpenFn = (options && options.isOpen) || function () { return false; };

  if (!win || !doc) {
    return {
      updateTheme() {},
      updateModeBadge() {},
      updateDiscipline() {},
      updateOpenState() {},
      destroy() {}
    };
  }

  // Clean up any stale launcher from previous script reload
  const stale = doc.getElementById(AOC_LAUNCHER_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  let currentDiscipline = (options && options.initialDiscipline && CRAFT_DISCIPLINES[options.initialDiscipline])
    ? options.initialDiscipline
    : (CRAFT_DISCIPLINES[prefs.discipline] ? prefs.discipline : 'alchemy');
  let currentMode = 'standalone-fallback';
  let currentOpen = Boolean(isOpenFn());

  const btn = doc.createElement('button');
  btn.id = AOC_LAUNCHER_ID;
  btn.type = 'button';
  const initTheme = prefs.theme === 'parchment' ? 'parchment' : 'obsidian';
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + initTheme +
    (currentOpen ? ' is-open' : '');
  btn.setAttribute('data-aoc-theme', initTheme);
  btn.setAttribute('data-aoc-role', 'launcher');
  btn.setAttribute('data-aoc-mode', currentMode);
  btn.setAttribute('data-aoc-discipline', currentDiscipline);
  btn.setAttribute('aria-expanded', currentOpen ? 'true' : 'false');

  btn.innerHTML =
    '<span class="aoc-launcher-aura" aria-hidden="true"></span>' +
    '<svg class="aoc-launcher-ring-svg" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">' +
      '<circle cx="22" cy="22" r="19.5" stroke="currentColor" stroke-width="0.75" opacity="0.34"/>' +
      '<g class="aoc-launcher-dial">' +
        '<circle cx="22" cy="22" r="16.5" stroke="currentColor" stroke-width="0.85" stroke-dasharray="1.5 3.6" opacity="0.62"/>' +
        '<path d="M22 3.5v2.5M22 38v2.5M3.5 22H6M38 22h2.5M8.9 8.9l1.6 1.6M33.5 33.5l1.6 1.6M35.1 8.9l-1.6 1.6M10.5 33.5l-1.6 1.6" stroke="currentColor" stroke-width="1" opacity="0.72" stroke-linecap="round"/>' +
      '</g>' +
    '</svg>' +
    '<span class="aoc-launcher-soul" data-aoc-role="launcher-soul" aria-hidden="true">' + renderAocIcon(currentDiscipline, 17) + '</span>' +
    '<span class="aoc-launcher-link-dot" data-aoc-role="launcher-badge" aria-hidden="true"></span>';

  const $soul = btn.querySelector('[data-aoc-role="launcher-soul"]');

  function syncAriaLabel() {
    const discObj = CRAFT_DISCIPLINES[currentDiscipline] || CRAFT_DISCIPLINES.alchemy;
    const modeLabel = currentMode === 'astaria-live' ? '星联在线' : '独立离线';
    const actionLabel = currentOpen ? '点击收起' : '点击展开';
    btn.setAttribute('aria-label', '阿斯塔利亚神秘学调剂台（当前：' + discObj.name + ' · ' + modeLabel + ' · ' + actionLabel + '）');
  }

  syncAriaLabel();

  function resolveLauncherSize(vw) {
    return vw <= 959 ? 40 : 44;
  }

  function readViewportBox() {
    const vv = win.visualViewport;
    const docEl = doc.documentElement;
    const rawW = (vv && vv.width > 0 ? vv.width : 0) || win.innerWidth || (docEl && docEl.clientWidth) || 1280;
    const rawH = (vv && vv.height > 0 ? vv.height : 0) || win.innerHeight || (docEl && docEl.clientHeight) || 800;
    const offsetLeft = vv && Number.isFinite(vv.offsetLeft) ? Math.max(0, Math.round(vv.offsetLeft)) : 0;
    const offsetTop = vv && Number.isFinite(vv.offsetTop) ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    return {
      vw: Math.max(200, Math.round(rawW)),
      vh: Math.max(200, Math.round(rawH)),
      offsetLeft,
      offsetTop
    };
  }

  function applyClampedPosition(pos) {
    const { vw, vh, offsetLeft, offsetTop } = readViewportBox();
    const size = resolveLauncherSize(vw);
    const isNarrow = vw <= 959;
    const marginX = isNarrow ? 12 : 18;
    const marginBottom = isNarrow ? 116 : 92;
    const minEdge = 8;
    const minX = offsetLeft + minEdge;
    const maxX = Math.max(minX, offsetLeft + vw - size - minEdge);
    const minY = offsetTop + minEdge;
    const maxY = Math.max(minY, offsetTop + vh - size - minEdge);
    const defaultX = aocClamp(offsetLeft + vw - size - marginX, minX, maxX);
    const defaultY = aocClamp(offsetTop + vh - size - marginBottom, minY, maxY);
    const x = pos && Number.isFinite(pos.x)
      ? aocClamp(Math.round(pos.x), minX, maxX)
      : defaultX;
    const y = pos && Number.isFinite(pos.y)
      ? aocClamp(Math.round(pos.y), minY, maxY)
      : defaultY;
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
    return { x, y };
  }

  let savedUserPos = prefs.launcherPos && Number.isFinite(prefs.launcherPos.x) && Number.isFinite(prefs.launcherPos.y)
    ? { x: Math.round(prefs.launcherPos.x), y: Math.round(prefs.launcherPos.y) }
    : null;
  let currentPos = applyClampedPosition(savedUserPos);

  // Mobile-browser safe tap + drag state machine:
  // - Never call setPointerCapture on pointerdown before drag threshold (iOS Safari / mobile browsers drop synthetic click).
  // - Use 10px Euclidean slop for touch/pen so thumb pad roll doesn't get misclassified as a drag.
  // - Fire toggle directly on touch pointerup / touchend and dedupe trailing synthetic click within 420ms.
  const TAP_DEDUPE_MS = 420;
  let dragging = false;
  let activePointerId = null;
  let activePointerType = 'mouse';
  let pointerCaptured = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;
  let lastDirectToggleAt = 0;
  let suppressClickUntil = 0;

  let touchTracking = false;
  let touchMoved = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchOrigX = 0;
  let touchOrigY = 0;

  function dragThresholdFor(pointerType) {
    return pointerType === 'mouse' ? 5 : 10;
  }

  function triggerDirectToggle() {
    const now = Date.now();
    if (now - lastDirectToggleAt < TAP_DEDUPE_MS) return;
    lastDirectToggleAt = now;
    onToggle();
  }

  function releaseCaptureSafe(pointerId) {
    if (!pointerCaptured || pointerId == null) return;
    pointerCaptured = false;
    try {
      btn.releasePointerCapture(pointerId);
    } catch (_) {}
  }

  function onPointerDown(ev) {
    if (ev.isPrimary === false) return;
    if (ev.button != null && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (ev.stopPropagation) ev.stopPropagation();
    dragging = true;
    activePointerId = ev.pointerId != null ? ev.pointerId : null;
    activePointerType = ev.pointerType || 'mouse';
    pointerCaptured = false;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = btn.getBoundingClientRect();
    origX = Math.round(rect.left);
    origY = Math.round(rect.top);
  }

  function onPointerMove(ev) {
    if (!dragging) return;
    if (activePointerId != null && ev.pointerId != null && ev.pointerId !== activePointerId) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!moved && Math.hypot(dx, dy) > dragThresholdFor(activePointerType)) {
      moved = true;
      if (activePointerId != null && typeof btn.setPointerCapture === 'function') {
        try {
          btn.setPointerCapture(activePointerId);
          pointerCaptured = true;
        } catch (_) {}
      }
    }
    if (moved) {
      if (ev.cancelable && ev.preventDefault) ev.preventDefault();
      currentPos = applyClampedPosition({ x: origX + dx, y: origY + dy });
    }
  }

  function onPointerUp(ev) {
    if (!dragging) return;
    if (activePointerId != null && ev && ev.pointerId != null && ev.pointerId !== activePointerId) return;
    const wasMoved = moved;
    const pType = (ev && ev.pointerType) || activePointerType;
    const pId = ev && ev.pointerId != null ? ev.pointerId : activePointerId;
    dragging = false;
    moved = false;
    activePointerId = null;
    releaseCaptureSafe(pId);

    if (wasMoved) {
      suppressClickUntil = Date.now() + TAP_DEDUPE_MS;
      savedUserPos = { x: currentPos.x, y: currentPos.y };
      saveAocPrefs({ launcherPos: savedUserPos }, win);
      return;
    }
    if (pType && pType !== 'mouse') {
      triggerDirectToggle();
    }
  }

  function onPointerCancel(ev) {
    if (!dragging) return;
    const pId = ev && ev.pointerId != null ? ev.pointerId : activePointerId;
    dragging = false;
    moved = false;
    activePointerId = null;
    releaseCaptureSafe(pId);
  }

  // Legacy / mobile-browser touch fallback when PointerEvent click synthesis is suppressed by host drawers
  function onTouchStart(ev) {
    if (ev.stopPropagation) ev.stopPropagation();
    if (dragging) return; // PointerEvent session already active
    const t = ev.touches && ev.touches[0];
    if (!t) return;
    touchTracking = true;
    touchMoved = false;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    const rect = btn.getBoundingClientRect();
    touchOrigX = Math.round(rect.left);
    touchOrigY = Math.round(rect.top);
  }

  function onTouchMove(ev) {
    if (!touchTracking || dragging) return;
    const t = ev.touches && ev.touches[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (!touchMoved && Math.hypot(dx, dy) > 10) {
      touchMoved = true;
    }
    if (touchMoved) {
      if (ev.cancelable && ev.preventDefault) ev.preventDefault();
      currentPos = applyClampedPosition({ x: touchOrigX + dx, y: touchOrigY + dy });
    }
  }

  function onTouchEnd(ev) {
    if (ev.stopPropagation) ev.stopPropagation();
    if (!touchTracking) return;
    const wasMoved = touchMoved;
    touchTracking = false;
    touchMoved = false;
    if (wasMoved) {
      suppressClickUntil = Date.now() + TAP_DEDUPE_MS;
      savedUserPos = { x: currentPos.x, y: currentPos.y };
      saveAocPrefs({ launcherPos: savedUserPos }, win);
      return;
    }
    triggerDirectToggle();
  }

  function onTouchCancel() {
    touchTracking = false;
    touchMoved = false;
  }

  function onClick(ev) {
    const now = Date.now();
    if (moved || now < suppressClickUntil) {
      moved = false;
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (now - lastDirectToggleAt < TAP_DEDUPE_MS) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    onToggle();
  }

  function onResize() {
    currentPos = applyClampedPosition(savedUserPos);
  }

  btn.addEventListener('pointerdown', onPointerDown);
  win.addEventListener('pointermove', onPointerMove);
  win.addEventListener('pointerup', onPointerUp);
  win.addEventListener('pointercancel', onPointerCancel);
  btn.addEventListener('touchstart', onTouchStart, { passive: true });
  btn.addEventListener('touchmove', onTouchMove, { passive: false });
  btn.addEventListener('touchend', onTouchEnd);
  btn.addEventListener('touchcancel', onTouchCancel);
  btn.addEventListener('click', onClick);
  win.addEventListener('resize', onResize);
  if (win.visualViewport && typeof win.visualViewport.addEventListener === 'function') {
    win.visualViewport.addEventListener('resize', onResize);
  }

  let pendingDomReady = null;
  if (doc.body) {
    doc.body.appendChild(btn);
  } else {
    pendingDomReady = () => {
      pendingDomReady = null;
      const mountRoot = doc.body || doc.documentElement;
      if (mountRoot && !btn.parentNode) {
        mountRoot.appendChild(btn);
        currentPos = applyClampedPosition(savedUserPos);
      }
    };
    doc.addEventListener('DOMContentLoaded', pendingDomReady, { once: true });
  }

  // Optional read-only HUD applet registration when AstariaWeather.ui is present
  let hudAppletRegistered = false;
  function tryRegisterHudApplet() {
    if (hudAppletRegistered) return;
    try {
      const aw = win.AstariaWeather;
      if (aw && aw.ui && typeof aw.ui.registerHudApplet === 'function') {
        const ok = aw.ui.registerHudApplet({
          id: AOC_HUD_APPLET_ID,
          label: '神秘学调剂台',
          toolbarLabel: '调剂台',
          title: '打开阿斯塔利亚神秘学生产调剂台',
          order: 120,
          showInToolbar: true,
          isCornerPop: false,
          hudDraggable: false,
          isOpen: () => Boolean(isOpenFn()),
          open: () => onOpen(),
          toggle: () => onToggle(),
          close: () => {
            if (options && typeof options.onClose === 'function') options.onClose();
          }
        });
        hudAppletRegistered = Boolean(ok);
      }
    } catch (_) {
      // Standalone fallback remains intact
    }
  }

  tryRegisterHudApplet();

  return {
    element: btn,
    updateTheme(themeName) {
      const nextTheme = themeName === 'parchment' ? 'parchment' : 'obsidian';
      btn.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
      btn.classList.add('aoc-theme-' + nextTheme);
      btn.setAttribute('data-aoc-theme', nextTheme);
    },
    updateModeBadge(mode) {
      currentMode = mode === 'astaria-live' ? 'astaria-live' : 'standalone-fallback';
      btn.setAttribute('data-aoc-mode', currentMode);
      syncAriaLabel();
      tryRegisterHudApplet();
    },
    updateDiscipline(disciplineId) {
      if (!CRAFT_DISCIPLINES[disciplineId]) return;
      currentDiscipline = disciplineId;
      btn.setAttribute('data-aoc-discipline', currentDiscipline);
      if ($soul) {
        $soul.innerHTML = renderAocIcon(currentDiscipline, 17);
      }
      syncAriaLabel();
    },
    updateOpenState(isOpen) {
      currentOpen = Boolean(isOpen);
      btn.classList.toggle('is-open', currentOpen);
      btn.setAttribute('aria-expanded', currentOpen ? 'true' : 'false');
      syncAriaLabel();
    },
    destroy() {
      if (pendingDomReady) {
        doc.removeEventListener('DOMContentLoaded', pendingDomReady);
        pendingDomReady = null;
      }
      btn.removeEventListener('pointerdown', onPointerDown);
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerCancel);
      btn.removeEventListener('touchstart', onTouchStart);
      btn.removeEventListener('touchmove', onTouchMove);
      btn.removeEventListener('touchend', onTouchEnd);
      btn.removeEventListener('touchcancel', onTouchCancel);
      btn.removeEventListener('click', onClick);
      win.removeEventListener('resize', onResize);
      if (win.visualViewport && typeof win.visualViewport.removeEventListener === 'function') {
        win.visualViewport.removeEventListener('resize', onResize);
      }
      if (btn.parentNode) {
        btn.parentNode.removeChild(btn);
      }
      if (hudAppletRegistered) {
        try {
          if (win.AstariaWeather && win.AstariaWeather.ui && typeof win.AstariaWeather.ui.unregisterHudApplet === 'function') {
            win.AstariaWeather.ui.unregisterHudApplet(AOC_HUD_APPLET_ID);
          }
        } catch (_) {}
        hudAppletRegistered = false;
      }
    }
  };
}

// ---- src/ui/craftingWorkbench.js ----
const AOC_WORKBENCH_OVERLAY_ID = 'aoc-workbench-overlay';

const PARCHMENT_HUE_MAP = Object.freeze({
  '#d49a3a': '#9c6318',
  '#c84b31': '#a83820',
  '#b97a63': '#8c4f3a',
  '#9fb4c7': '#49657d',
  '#5f9ea0': '#246b70',
  '#5e9668': '#2e6e3c',
  '#7a6c8e': '#594870',
  '#6eb5c0': '#1f707e'
});

function resolveThemeAwareHue(hex, themeName) {
  const norm = String(hex || '').trim().toLowerCase();
  if (!norm) return '';
  if (themeName === 'parchment' && PARCHMENT_HUE_MAP[norm]) {
    return PARCHMENT_HUE_MAP[norm];
  }
  return hex;
}

function hexToRgbaGlow(hex, alpha) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return 'rgba(110, 181, 192, ' + alpha + ')';
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

function renderMaterialThumb(profile, small) {
  const emblem = resolveMaterialVisualEmblem(profile);
  const sizeCls = small ? ' aoc-thumb-sm' : '';
  const iconSize = small ? 16 : 21;
  const imgUrl = profile && profile.imageUrl ? String(profile.imageUrl) : '';
  const imgHtml = imgUrl
    ? '<img class="aoc-thumb-img" src="' + aocEscapeHtml(imgUrl) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />'
    : '';
  return '<span class="aoc-thumb' + sizeCls + '" data-aoc-prima="' + emblem.prima + '">' +
    '<span class="aoc-thumb-emblem">' + renderAocIcon(emblem.key, iconSize) + '</span>' +
    imgHtml +
  '</span>';
}

const TECHNIQUE_DISCIPLINE_KEYS = ['alchemy', 'forging', 'cooking', 'tailoring'];

function normalizeCraftTechniquesMap(raw, legacySolvent) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasExplicit = Object.keys(src).length > 0;
  const out = {};
  for (let i = 0; i < TECHNIQUE_DISCIPLINE_KEYS.length; i++) {
    const id = TECHNIQUE_DISCIPLINE_KEYS[i];
    const shell = getDisciplineShell(id);
    const sw = shell && shell.techniqueSwitch;
    if (!sw) continue;
    const v = src[id];
    out[id] = v === sw.right.id ? sw.right.id : sw.left.id;
  }
  if (!hasExplicit && legacySolvent === 'oil' && out.alchemy === 'water') {
    out.alchemy = 'oil';
  }
  return out;
}

function createCraftingWorkbench(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const provider = options && options.provider;
  const scriptWin = options && options.scriptWin ? options.scriptWin : win;
  const onThemeChange = (options && options.onThemeChange) || function () {};
  const onDisciplineChange = (options && options.onDisciplineChange) || function () {};
  const onOpenStateChange = (options && options.onOpenStateChange) || function () {};

  if (!win || !doc || !doc.body) {
    return {
      isOpen() { return false; },
      open() {},
      close() {},
      toggle() {},
      getState() { return null; },
      destroy() {}
    };
  }

  const stale = doc.getElementById(AOC_WORKBENCH_OVERLAY_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  if (provider && typeof provider.setManualSkyPreset === 'function' && prefs.manualSkyPreset) {
    provider.setManualSkyPreset(prefs.manualSkyPreset);
  }

  const state = {
    open: false,
    disposed: false,
    theme: prefs.theme === 'parchment' ? 'parchment' : 'obsidian',
    revealMode: prefs.revealMode === 'open' ? 'open' : 'blackbox',
    discipline: prefs.discipline || 'alchemy',
    invScope: prefs.invScope === 'occult' ? 'occult' : 'all',
    fontScale: Number.isFinite(prefs.fontScale) ? Math.min(1.3, Math.max(0.9, prefs.fontScale)) : 1,
    updateChannel: ['stable', 'dev', 'custom'].includes(prefs.updateChannel) ? prefs.updateChannel : 'stable',
    updateRepo: typeof prefs.updateRepo === 'string' ? prefs.updateRepo : '',
    updateManifestUrl: typeof prefs.updateManifestUrl === 'string' ? prefs.updateManifestUrl : '',
    windowRect: prefs.windowRect && Number.isFinite(prefs.windowRect.w) ? { ...prefs.windowRect } : null,
    windowInteract: null,
    windowSuppressClick: false,
    updateStatus: null,
    updateBusy: false,
    updateError: '',
    craftTechniques: normalizeCraftTechniquesMap(prefs.craftTechniques, prefs.alchemySolvent),
    alchemySolvent: prefs.alchemySolvent === 'oil' ? 'oil' : 'water',
    openSkyWindow: Boolean(prefs.openSkyWindow),
    customPromptEnabled: Boolean(prefs.customPromptEnabled),
    customPromptMode: prefs.customPromptMode === 'append' ? 'append' : 'replace',
    customPromptText: (typeof prefs.customPromptText === 'string' && prefs.customPromptText.trim())
      ? prefs.customPromptText
      : DEFAULT_CUSTOM_PROMPT_TEMPLATE,
    autoTargetName: Boolean(prefs.autoTargetName),
    invCollapsed: false,
    craftTier: 'final',
    targetName: '',
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    searchQuery: '',
    invFilter: 'all',
    drawerOpen: false,
    previewDrawerOpen: false,
    pendingTargetSlot: null,
    expandedSlot: null,
    lastRenderedExpandedSlot: null,
    lastMobileViewport: null,
    skyPopoverOpen: false,
    settingsPopoverOpen: false,
    preprocessOpen: false,
    inspectorOpen: false,
    blueprintPopoverOpen: false,
    grimoireTab: 'blueprints',
    preprocessItem: null,
    preprocessMethodId: 'grind',
    preprocessQty: 1,
    slots: {
      primary: [],
      secondary: [],
      medium: [],
      catalyst: []
    },
    inventory: [],
    blueprints: [],
    rawItems: [],
    filteredCount: 0,
    plainCount: 0,
    sourceShape: 'empty',
    actorStats: null,
    craftCredentials: null,
    actorGrimoire: null,
    statusMessage: '',
    pendingConfirm: null,
    dropPulseTimer: null,
    sealCloseTimer: null,
    flyoutItemKey: null,
    flyoutPinned: false,
    flyoutOpenTimer: null,
    flyoutCloseTimer: null,
    longPressTimer: null,
    longPressHandled: false,
    longPressStartX: 0,
    longPressStartY: 0,
    lastSkyModel: null,
    astroFocusKey: null,
    astroTipPinned: false,
    astroTipTargetEl: null,
    astroTipSettleTimer: null
  };

  const overlay = doc.createElement('div');
  overlay.id = AOC_WORKBENCH_OVERLAY_ID;
  overlay.className = 'aoc-portal-root aoc-overlay aoc-theme-' + state.theme;
  overlay.setAttribute('data-aoc-theme', state.theme);
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '阿斯塔利亚 · 神秘学生产调剂台');
  overlay.setAttribute('data-aoc-role', 'workbench-overlay');

  overlay.innerHTML =
    '<div class="aoc-shell" data-aoc-role="workbench">' +
      '<div class="aoc-ambient-layer"><div class="aoc-ambient-orb"></div></div>' +
      '<div class="aoc-resize-handle" data-aoc-role="resize-handle" aria-hidden="true">' + renderAocIcon('resizeGrip', 14) + '</div>' +
      '<header class="aoc-header" data-aoc-section="header"></header>' +
      '<div class="aoc-popover aoc-sky-popover" data-aoc-section="sky-popover"></div>' +
      '<div class="aoc-popover aoc-settings-popover" data-aoc-section="settings-popover">' +
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' + renderAocIcon('settings', 14) + ' 叙事与显示设置</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-settings-row aoc-display-row">' +
          '<span class="aoc-settings-label">界面字号</span>' +
          '<div class="aoc-scale-stepper" role="group" aria-label="界面字号缩放">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-icon" data-aoc-action="adjust-font-scale" data-aoc-value="-1" aria-label="缩小界面字号">−</button>' +
            '<output class="aoc-scale-value aoc-tabular" data-aoc-role="font-scale-value">100%</output>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-icon" data-aoc-action="adjust-font-scale" data-aoc-value="1" aria-label="放大界面字号">+</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-font-scale">重置</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<div class="aoc-settings-row aoc-display-row">' +
          '<span class="aoc-settings-label">窗口位置与大小</span>' +
          '<div class="aoc-scale-stepper">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-window-rect">重置窗口</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-hint">拖动顶部标题栏可移动窗口，拖动右下角斜纹可缩放；仅桌面端生效，位置与尺寸仅存本机。</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<div class="aoc-settings-row">' +
          '<button type="button" role="switch" aria-checked="false" aria-label="启用自定义叙事提示词" class="aoc-switch" data-aoc-action="toggle-custom-prompt" data-aoc-input="custom-prompt-enabled">' +
            '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
            '<span class="aoc-switch-label">启用自定义提示词</span>' +
          '</button>' +
          '<div class="aoc-tier-pill" role="group" aria-label="自定义提示词生效方式">' +
            '<button type="button" data-aoc-action="set-custom-prompt-mode" data-aoc-value="replace">替换默认</button>' +
            '<button type="button" data-aoc-action="set-custom-prompt-mode" data-aoc-value="append">追加在后</button>' +
          '</div>' +
        '</div>' +
        '<textarea class="aoc-prompt-textarea" data-aoc-input="custom-prompt" placeholder="编辑行动文本中的成器叙事方向提示词..."></textarea>' +
        '<div class="aoc-settings-row">' +
          '<div class="aoc-prompt-vars">' +
            '<span class="aoc-muted">占位符:</span>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{行业}}">{{行业}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{目标}}">{{目标}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{品质}}">{{品质}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{征兆}}">{{征兆}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{DC修正}}">{{DC修正}}</button>' +
          '</div>' +
          '<div class="aoc-settings-actions">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-custom-prompt">恢复默认</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-custom-prompt">清空</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<section class="aoc-version-card" aria-label="版本与热更新">' +
          '<div class="aoc-version-head">' +
            '<div>' +
              '<span class="aoc-version-kicker">ASTARIA OCCULT ATELIER</span>' +
              '<div class="aoc-version-number"><span>v</span>' + aocEscapeHtml(AOC_VERSION) + '</div>' +
              '<span class="aoc-version-meta">本地脚本 · 规范 ' + aocEscapeHtml(AOC_BUILD_META.specVersion) + '</span>' +
            '</div>' +
            '<span class="aoc-version-badge" data-aoc-role="update-badge">当前版本</span>' +
          '</div>' +
          '<div class="aoc-tier-pill aoc-channel-pill" role="group" aria-label="热更新渠道">' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="stable">正式版</button>' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="dev">开发版</button>' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="custom">自定义</button>' +
          '</div>' +
          '<input class="aoc-update-input" data-aoc-input="update-repo" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="GitHub 仓库：owner/repo" aria-label="热更新 GitHub 仓库" />' +
          '<input class="aoc-update-input" data-aoc-input="update-manifest" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="自定义清单 URL（JSON：version / url / notes）" aria-label="自定义更新清单地址" hidden />' +
          '<div class="aoc-update-status" data-aoc-role="update-status" role="status" aria-live="polite">填写发布仓库后即可检查更新；未配置时不会发起网络请求。</div>' +
          '<div class="aoc-settings-row aoc-update-actions">' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="check-updates">检查更新</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-primary" data-aoc-action="apply-update" disabled>本次会话热更新</button>' +
          '</div>' +
          '<p class="aoc-update-note">热更新前会校验版本与入口并保留回滚；离线内嵌包刷新后恢复，如需永久固定请重新导入新版 JSON。</p>' +
        '</section>' +
      '</div>' +
      '<div class="aoc-body" data-aoc-role="body-grid">' +
        '<aside class="aoc-col aoc-col-inventory" data-aoc-section="inventory">' +
          '<div class="aoc-inv-collapsed-rail">' +
            '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="toggle-inv-collapse" title="展开素材匣">' +
              renderAocIcon('expandRight', 15) +
            '</button>' +
            '<span class="aoc-muted" style="writing-mode:vertical-rl;letter-spacing:2px;">素材匣</span>' +
          '</div>' +
          '<div class="aoc-inv-expanded">' +
            '<div class="aoc-mobile-slot-dock aoc-mobile-only" data-aoc-role="mobile-slot-dock"></div>' +
            '<div class="aoc-inv-head">' +
              '<div class="aoc-inv-title-row">' +
                '<span class="aoc-section-label">' + renderAocIcon('drawer', 13) + ' 素材匣 <span class="aoc-muted aoc-tabular" data-aoc-role="inv-count"></span></span>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-desktop-only" data-aoc-action="toggle-inv-collapse" title="收折素材匣">' +
                  renderAocIcon('collapseLeft', 13) +
                '</button>' +
              '</div>' +
              '<div class="aoc-inv-search-row">' +
                '<input type="search" class="aoc-input" data-aoc-input="search" placeholder="搜真名 / 别名 / 星曜..." />' +
                '<div class="aoc-scope-switch" data-aoc-role="inv-scope"></div>' +
              '</div>' +
              '<div class="aoc-filter-row" data-aoc-role="inv-filters"></div>' +
            '</div>' +
            '<div class="aoc-inv-grid" data-aoc-role="inv-list"></div>' +
          '</div>' +
        '</aside>' +
        '<main class="aoc-col aoc-col-center" data-aoc-section="center">' +
          '<div class="aoc-stepper" data-aoc-role="stepper"></div>' +
          '<div class="aoc-popover aoc-prep-popover" data-aoc-section="preprocess"></div>' +
          '<div class="aoc-arena" data-aoc-role="arena"></div>' +
          '<div class="aoc-stage-tray" data-aoc-role="stage-tray">' +
            '<div class="aoc-stage-caption" data-aoc-role="stage-caption"></div>' +
            '<button type="button" role="switch" aria-checked="false" aria-label="工艺二元开关" class="aoc-solvent-switch" data-aoc-role="technique-switch" data-aoc-action="toggle-technique">' +
              '<span class="aoc-solvent-thumb" aria-hidden="true"></span>' +
            '</button>' +
          '</div>' +
          '<div class="aoc-target-bar" data-aoc-role="target-bar">' +
            '<div class="aoc-tier-pill" data-aoc-role="tier-toggle"></div>' +
            '<div class="aoc-target-name-wrap" data-aoc-role="target-name-wrap">' +
              '<input id="aoc-target-name" type="text" class="aoc-input" data-aoc-input="target-name" placeholder="例：镜霜隐息露" />' +
              '<button type="button" role="switch" aria-checked="false" aria-label="把名字交给正文生成" class="aoc-switch aoc-autoname-toggle" data-aoc-action="toggle-auto-name" data-aoc-input="auto-target-name" title="开启后将造物名字交给正文按所投材料自拟">' +
                '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
                '<span class="aoc-switch-label">自拟</span>' +
              '</button>' +
            '</div>' +
            '<div class="aoc-target-quality-wrap">' +
              '<select id="aoc-target-quality" class="aoc-input" data-aoc-input="target-quality" aria-label="目标品质"></select>' +
            '</div>' +
            '<div class="aoc-target-qty-wrap">' +
              '<input id="aoc-target-qty" type="number" min="1" max="99" class="aoc-input aoc-tabular" data-aoc-input="target-qty" value="1" aria-label="数量" />' +
            '</div>' +
            '<button type="button" role="switch" aria-checked="false" aria-label="持图纸批量制作" class="aoc-switch aoc-blueprint-toggle" data-aoc-action="toggle-blueprint" data-aoc-input="blueprint" title="开启后允许成品批量制作（需持有图纸）">' +
              '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
              '<span class="aoc-switch-label">图纸</span>' +
            '</button>' +
            '<span data-aoc-role="bp-pill-slot"></span>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-all-slots" title="清空全槽">' +
              renderAocIcon('trash', 13) +
            '</button>' +
          '</div>' +
          '<div class="aoc-popover aoc-bp-popover" data-aoc-section="bp-popover"></div>' +
          '<div class="aoc-warnings-row" data-aoc-role="warnings-area"></div>' +
        '</main>' +
        '<section class="aoc-col aoc-col-preview" data-aoc-section="preview"></section>' +
      '</div>' +
      '<div class="aoc-inspector-drawer" data-aoc-section="inspector"></div>' +
      '<footer class="aoc-footer" data-aoc-section="footer"></footer>' +
    '</div>' +
    '<aside class="aoc-item-flyout" data-aoc-role="item-flyout" role="region" aria-label="材料神秘学档案速览" aria-hidden="true"></aside>' +
    '<div class="aoc-astro-tip" data-aoc-role="astro-tip" role="tooltip" aria-hidden="true"></div>';

  doc.body.appendChild(overlay);

  const $shell = overlay.querySelector('[data-aoc-role="workbench"]');
  const $resizeHandle = overlay.querySelector('[data-aoc-role="resize-handle"]');
  const $header = overlay.querySelector('[data-aoc-section="header"]');
  const $skyPopover = overlay.querySelector('[data-aoc-section="sky-popover"]');
  const $settingsPopover = overlay.querySelector('[data-aoc-section="settings-popover"]');
  const $customPromptSwitch = overlay.querySelector('[data-aoc-input="custom-prompt-enabled"]');
  const $customPromptTextarea = overlay.querySelector('[data-aoc-input="custom-prompt"]');
  const $fontScaleValue = overlay.querySelector('[data-aoc-role="font-scale-value"]');
  const $updateRepoInput = overlay.querySelector('[data-aoc-input="update-repo"]');
  const $updateManifestInput = overlay.querySelector('[data-aoc-input="update-manifest"]');
  const $updateBadge = overlay.querySelector('[data-aoc-role="update-badge"]');
  const $updateStatus = overlay.querySelector('[data-aoc-role="update-status"]');
  const $applyUpdateButton = overlay.querySelector('[data-aoc-action="apply-update"]');
  const $bodyGrid = overlay.querySelector('[data-aoc-role="body-grid"]');
  const $invPanel = overlay.querySelector('[data-aoc-section="inventory"]');
  const $invCount = overlay.querySelector('[data-aoc-role="inv-count"]');
  const $invScope = overlay.querySelector('[data-aoc-role="inv-scope"]');
  const $invFilters = overlay.querySelector('[data-aoc-role="inv-filters"]');
  const $invList = overlay.querySelector('[data-aoc-role="inv-list"]');
  const $mobileSlotDock = overlay.querySelector('[data-aoc-role="mobile-slot-dock"]');
  const $stepper = overlay.querySelector('[data-aoc-role="stepper"]');
  const $preprocess = overlay.querySelector('[data-aoc-section="preprocess"]');
  const $bpPopover = overlay.querySelector('[data-aoc-section="bp-popover"]');
  const $bpPillSlot = overlay.querySelector('[data-aoc-role="bp-pill-slot"]');
  const $arena = overlay.querySelector('[data-aoc-role="arena"]');
  const $stageCaption = overlay.querySelector('[data-aoc-role="stage-caption"]');
  const $solventSwitch = overlay.querySelector('[data-aoc-role="technique-switch"]');

  function getCurrentTechnique() {
    return resolveCraftTechnique(state.discipline, state.craftTechniques, state.alchemySolvent);
  }

  function isTechniqueRight(tech) {
    const sw = getDisciplineShell(state.discipline).techniqueSwitch;
    return Boolean(sw && tech && tech.id === sw.right.id);
  }
  const $tierToggle = overlay.querySelector('[data-aoc-role="tier-toggle"]');
  const $warningsArea = overlay.querySelector('[data-aoc-role="warnings-area"]');
  const $preview = overlay.querySelector('[data-aoc-section="preview"]');
  const $inspector = overlay.querySelector('[data-aoc-section="inspector"]');
  const $footer = overlay.querySelector('[data-aoc-section="footer"]');
  const $flyout = overlay.querySelector('[data-aoc-role="item-flyout"]');
  const $astroTip = overlay.querySelector('[data-aoc-role="astro-tip"]');
  const AST_LAYER_KEYS = ['mist', 'tethers', 'soul', 'rank0', 'rank1', 'rank2', 'rank3', 'rank4'];

  const $searchInput = overlay.querySelector('[data-aoc-input="search"]');
  const $targetNameWrap = overlay.querySelector('[data-aoc-role="target-name-wrap"]');
  const $targetNameInput = overlay.querySelector('[data-aoc-input="target-name"]');
  const $autoNameSwitch = overlay.querySelector('[data-aoc-input="auto-target-name"]');
  const $targetQualitySelect = overlay.querySelector('[data-aoc-input="target-quality"]');
  const $targetQtyInput = overlay.querySelector('[data-aoc-input="target-qty"]');
  const $blueprintSwitch = overlay.querySelector('[data-aoc-input="blueprint"]');

  function syncTargetNameControls(shell, forceRestoreValue) {
    const autoOn = Boolean(state.autoTargetName);
    if ($targetNameWrap) {
      $targetNameWrap.classList.toggle('is-auto-name', autoOn);
    }
    if ($autoNameSwitch) {
      $autoNameSwitch.setAttribute('aria-checked', autoOn ? 'true' : 'false');
      $autoNameSwitch.classList.toggle('is-on', autoOn);
    }
    if ($targetNameInput) {
      $targetNameInput.placeholder = (shell && shell.targetPlaceholder) || '例：镜霜隐息露';
      $targetNameInput.readOnly = autoOn;
      $targetNameInput.classList.toggle('aoc-input-auto-name', autoOn);
      if (autoOn) {
        if ($targetNameInput.value !== AUTO_TARGET_NAME_TOKEN) {
          $targetNameInput.value = AUTO_TARGET_NAME_TOKEN;
        }
        $targetNameInput.setAttribute('title', '已开启交由正文自拟名字；关闭右侧「自拟」开关可恢复手填');
      } else {
        $targetNameInput.removeAttribute('title');
        if (forceRestoreValue || $targetNameInput.value === AUTO_TARGET_NAME_TOKEN) {
          $targetNameInput.value = state.targetName || '';
        }
      }
    }
  }

  $targetQualitySelect.innerHTML = QUALITY_TIERS.map(
    (q) => '<option value="' + q.id + '">' + q.id + ' DC' + q.baseDc + '</option>'
  ).join('');
  $targetQualitySelect.value = state.targetQuality;

  // Capture-phase delegated image load/error fallback (zero inline onerror, zero console noise)
  function onThumbImgLoad(ev) {
    const t = ev.target;
    if (t && t.classList && t.classList.contains('aoc-thumb-img')) {
      t.classList.add('aoc-img-ready');
      t.classList.remove('aoc-img-broken');
    }
  }
  function onThumbImgError(ev) {
    const t = ev.target;
    if (t && t.classList && t.classList.contains('aoc-thumb-img')) {
      t.classList.add('aoc-img-broken');
      t.classList.remove('aoc-img-ready');
    }
  }
  overlay.addEventListener('load', onThumbImgLoad, true);
  overlay.addEventListener('error', onThumbImgError, true);

  function refreshInventoryFromHost() {
    if (provider && typeof provider.refreshCelestialLorebook === 'function') {
      provider.refreshCelestialLorebook(true);
    }
    const statData = readHostStatData(win);
    const catalog = provider ? provider.listOccultCatalog() : null;
    const scanned = scanInventoryForCrafting(statData, catalog, {
      includePlainMaterials: state.invScope === 'all'
    });
    state.inventory = scanned.items;
    state.blueprints = Array.isArray(scanned.blueprints) ? scanned.blueprints : [];
    state.rawItems = Array.isArray(scanned.rawItems) ? scanned.rawItems : [];
    state.filteredCount = scanned.filteredCount;
    state.plainCount = scanned.plainCount || 0;
    state.sourceShape = scanned.sourceShape;
    state.actorStats = scanned.actorStats;
    state.craftCredentials = scanned.craftCredentials || null;

    const actorName = (scanned.craftCredentials && scanned.craftCredentials.actorName) ||
      (scanned.actorStats && scanned.actorStats.name) || '主角';
    const loaded = loadActorGrimoire(actorName, win);
    const synced = syncGrimoireWithBackpack(loaded, state.rawItems);
    state.actorGrimoire = synced.grimoire;
    if (synced.promotedRecipes && synced.promotedRecipes.length > 0) {
      saveActorGrimoire(actorName, synced.grimoire, win);
      state.statusMessage = '自研秘方已验证转正：' + synced.promotedRecipes.map((r) => '《' + r.targetName + '》').join('、');
    }
  }

  function clearFlyoutTimers() {
    if (state.flyoutOpenTimer) {
      clearTimeout(state.flyoutOpenTimer);
      state.flyoutOpenTimer = null;
    }
    if (state.flyoutCloseTimer) {
      clearTimeout(state.flyoutCloseTimer);
      state.flyoutCloseTimer = null;
    }
  }

  function hideItemFlyout(force) {
    clearFlyoutTimers();
    if (!force && state.flyoutPinned) return;
    state.flyoutItemKey = null;
    state.flyoutPinned = false;
    $flyout.classList.remove('aoc-flyout-visible', 'aoc-flyout-pinned');
    $flyout.setAttribute('aria-hidden', 'true');
  }

  function renderItemFlyoutMarkup(item) {
    if (!item || !item.profile) return '';
    const profile = item.profile;
    const allocations = computeSlotAllocations(state.inventory, state);
    const baseStackId = (item.preprocessMeta && item.preprocessMeta.sourceStackId) || item.stackId;
    const alloc = (baseStackId && allocations.byStackId[baseStackId]) || {
      totalCount: item.quantity || item.useQty || 1,
      remainingCount: item.quantity != null ? item.quantity : (item.useQty || 1)
    };
    const stars = Array.isArray(profile.stars) ? profile.stars : [];
    const primaryStar = stars[0];
    const primaryLum = primaryStar && LUMINARIES[primaryStar.luminary] ? LUMINARIES[primaryStar.luminary] : null;
    const starHeaderText = profile.domain === 'plain'
      ? '凡尘原料 · 未具星曜定性'
      : (primaryLum
        ? primaryLum.name + ' · ' + stars.map((s) => s.starName).join(' / ')
        : (profile.category || '神秘学素材'));
    const starIconKey = primaryLum ? primaryLum.id : 'emblemPlain';

    // MVU tags + material DC badge
    const mvuTags = Array.isArray(item.tags) ? item.tags : [];
    const tagChips = [];
    for (let i = 0; i < mvuTags.length; i++) {
      const t = mvuTags[i];
      const isRoleTag = /主材|副材|辅料|催化|炼金|锻造|烹饪|裁缝/.test(t);
      tagChips.push(
        '<span class="aoc-tag-chip' + (isRoleTag ? ' aoc-tag-role' : '') + '">' +
          renderAocIcon('tag', 10) + ' ' + aocEscapeHtml(t) +
        '</span>'
      );
    }
    if (item.materialDcNote) {
      tagChips.push(
        '<span class="aoc-tag-chip aoc-tag-dc" title="原版材料固有DC修正（正文检定时自动计入原版基础DC）">原版材料 ' +
          aocEscapeHtml(item.materialDcNote) +
        '</span>'
      );
    }
    if (item.preprocessMeta && item.preprocessMeta.applied) {
      tagChips.push('<span class="aoc-tag-chip aoc-tag-role">已前道：' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>');
    }

    // Occult clause (blackbox hides numeric triPrima; open mode reveals S/M/L & Heat)
    const kwText = Array.isArray(profile.aspectKeywords) && profile.aspectKeywords.length > 0
      ? profile.aspectKeywords.join('、')
      : '';
    const isOpenMode = state.revealMode === 'open';
    const tp = profile.triPrima || { sulfur: 0, mercury: 0, salt: 0 };
    const pol = profile.polarity || { heat: 0, order: 0 };
    const heatSign = pol.heat > 0 ? '+' + pol.heat : String(pol.heat || 0);
    const metricsLine = isOpenMode && profile.domain !== 'plain'
      ? '<div class="aoc-flyout-prima-metrics aoc-tabular">S ' + tp.sulfur.toFixed(2) + ' · M ' + tp.mercury.toFixed(2) + ' · L ' + tp.salt.toFixed(2) + ' ｜ 寒热 ' + heatSign + '</div>'
      : '';

    // Structured effects
    const effectEntries = Array.isArray(item.effectEntries) ? item.effectEntries : [];
    let effectsHtml = '';
    if (effectEntries.length > 0) {
      effectsHtml = '<div class="aoc-flyout-effects" data-aoc-role="flyout-effects">' +
        effectEntries.map((ef) =>
          '<div class="aoc-flyout-effect-item">' +
            '<span class="aoc-flyout-effect-key">' + aocEscapeHtml(ef.key) + '：</span>' +
            '<span>' + aocEscapeHtml(ef.value) + '</span>' +
          '</div>'
        ).join('') +
      '</div>';
    } else if (item.effectText) {
      effectsHtml = '<div class="aoc-flyout-effects" data-aoc-role="flyout-effects">' +
        '<div class="aoc-flyout-effect-item">' + aocEscapeHtml(item.effectText) + '</div>' +
      '</div>';
    }

    const descText = item.rawDescription || item.description || '';
    const descHtml = descText
      ? '<p class="aoc-flyout-desc">' + aocEscapeHtml(descText) + '</p>'
      : '';

    const relBps = Array.isArray(item.relatedBlueprints) ? item.relatedBlueprints : [];
    const bpHintHtml = relBps.length > 0
      ? '<div class="aoc-flyout-bp-hint">' +
          renderAocIcon('scroll', 12) +
          '<span>配方记载于：' + aocEscapeHtml(relBps.map((n) => '《' + n + '》').join('、')) + '</span>' +
        '</div>'
      : '';

    return '<div class="aoc-flyout-head">' +
        renderMaterialThumb(profile, true) +
        '<div class="aoc-flyout-title-wrap">' +
          '<div class="aoc-flyout-name-row">' +
            '<span class="aoc-flyout-name">' + aocEscapeHtml(item.displayName || profile.name) + '</span>' +
            '<span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(item.quality || '普通') + '</span>' +
            '<span class="aoc-badge aoc-tabular">余 ' + alloc.remainingCount + '/' + alloc.totalCount + '</span>' +
          '</div>' +
          '<div class="aoc-flyout-stars">' +
            renderAocIcon(starIconKey, 12) +
            '<span>' + aocEscapeHtml(starHeaderText) + '</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-flyout-close" data-aoc-action="close-flyout" aria-label="关闭材料速览">' +
          renderAocIcon('close', 12) +
        '</button>' +
      '</div>' +
      (tagChips.length > 0 ? '<div class="aoc-flyout-tags" data-aoc-role="flyout-tags">' + tagChips.join('') + '</div>' : '') +
      '<div class="aoc-flyout-occult">' +
        '<div class="aoc-flyout-occult-line"><span class="aoc-flyout-occult-head">' + aocEscapeHtml(profile.essenceHead || '定性') + '</span>' +
          (kwText ? ' · ' + aocEscapeHtml(kwText) : '') +
        '</div>' +
        metricsLine +
      '</div>' +
      effectsHtml +
      descHtml +
      bpHintHtml;
  }

  function positionItemFlyout(anchorEl) {
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    if (vw <= 959 || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') {
      $flyout.style.left = '';
      $flyout.style.top = '';
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    const fw = Math.round($flyout.offsetWidth || 304);
    const fh = Math.round(Math.min($flyout.offsetHeight || 240, vh - 24));
    let left = Math.round(rect.right + 10);
    if (left + fw > vw - 12) {
      left = Math.round(rect.left - fw - 10);
    }
    left = Math.round(Math.max(12, Math.min(left, vw - fw - 12)));
    const top = Math.round(Math.max(12, Math.min(rect.top, vh - fh - 12)));
    $flyout.style.left = left + 'px';
    $flyout.style.top = top + 'px';
  }

  function showItemFlyout(item, anchorEl, pinned) {
    if (!item || !item.profile) return;
    clearFlyoutTimers();
    state.flyoutItemKey = item.stackId || item.displayName;
    state.flyoutPinned = Boolean(pinned);
    $flyout.innerHTML = renderItemFlyoutMarkup(item);
    $flyout.classList.add('aoc-flyout-visible');
    $flyout.classList.toggle('aoc-flyout-pinned', Boolean(pinned));
    $flyout.setAttribute('aria-hidden', 'false');
    positionItemFlyout(anchorEl);
  }

  function scheduleHoverFlyout(item, anchorEl) {
    if (!item || (win.innerWidth || 1280) <= 959) return;
    if (state.flyoutPinned) return;
    clearFlyoutTimers();
    // Instant seamless swap when flyout is already visible; gentle 130ms intent delay on initial entry
    if ($flyout.classList.contains('aoc-flyout-visible')) {
      showItemFlyout(item, anchorEl, false);
      return;
    }
    state.flyoutOpenTimer = setTimeout(() => {
      state.flyoutOpenTimer = null;
      if (state.open && !state.flyoutPinned) {
        showItemFlyout(item, anchorEl, false);
      }
    }, 130);
  }

  function scheduleHideHoverFlyout() {
    if (state.flyoutPinned) return;
    if (state.flyoutOpenTimer) {
      clearTimeout(state.flyoutOpenTimer);
      state.flyoutOpenTimer = null;
    }
    if (state.flyoutCloseTimer) clearTimeout(state.flyoutCloseTimer);
    state.flyoutCloseTimer = setTimeout(() => {
      state.flyoutCloseTimer = null;
      if (!state.flyoutPinned) {
        hideItemFlyout(false);
      }
    }, 90);
  }

  function computeCurrentReaction() {
    const skyContext = provider ? provider.getSkyContext() : null;
    // 真实星象：仅当宿主存在并渲染了「阿斯塔利亚实时星历」条目时才激活，否则 null（装饰布局）
    const skyModel = computeRealSky({
      ephemeris: skyContext && skyContext.ephemeris,
      time: skyContext && skyContext.time
    });
    const verifiedRecipe = findVerifiedSelfRecipe(state.actorGrimoire, {
      discipline: state.discipline,
      targetName: state.targetName,
      autoTargetName: state.autoTargetName,
      slots: state.slots
    });
    const reaction = evaluateCraftingReaction({
      discipline: state.discipline,
      craftTier: state.craftTier,
      slots: state.slots,
      skyContext,
      openSkyWindow: state.openSkyWindow,
      targetQuality: state.targetQuality,
      quantity: state.quantity,
      hasBlueprint: state.hasBlueprint,
      hasVerifiedSelfRecipe: Boolean(verifiedRecipe),
      actorStats: state.actorStats,
      actorGrimoire: state.actorGrimoire
    });
    const technique = getCurrentTechnique();
    const composed = composeBlackboxAndRiddle(reaction, {
      alchemySolvent: technique.id,
      craftTechnique: technique,
      craftTechniques: state.craftTechniques
    });
    const actionText = reaction.ready
      ? buildReactionActionText({
          reaction,
          composed,
          skyContext,
          targetName: state.targetName,
          autoTargetName: state.autoTargetName,
          verifiedRecipeName: verifiedRecipe && verifiedRecipe.targetName,
          alchemySolvent: technique.id,
          craftTechnique: technique,
          craftTechniques: state.craftTechniques,
          customPromptEnabled: state.customPromptEnabled,
          customPromptMode: state.customPromptMode,
          customPromptText: state.customPromptText
        })
      : '';
    return { skyContext, skyModel, reaction, composed, actionText, verifiedRecipe };
  }

  function triggerDropPulse(slotKey, itemEntry) {
    const wrap = overlay.querySelector('.aoc-stage-wrap');
    if (!wrap) return;

    // Spawn Sekiro-inspired centered big veiled luminary phantom (100% out-of-flow, zero layout jitter)
    const stars = itemEntry && itemEntry.profile && Array.isArray(itemEntry.profile.stars) ? itemEntry.profile.stars : [];
    const lumId = stars[0] && LUMINARIES[stars[0].luminary] ? stars[0].luminary : null;
    if (!lumId) return;

    const palette = LUMINARY_COLOR_PALETTE[lumId];
    const sigilColor = palette ? palette.hex : '#d4a56a';

    const stale = wrap.querySelector('.aoc-sigil-phantom');
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);

    const phantom = doc.createElement('div');
    phantom.className = 'aoc-sigil-phantom';
    phantom.setAttribute('aria-hidden', 'true');
    phantom.style.setProperty('--aoc-sigil-color', sigilColor);
    const glyphSvg = renderAocIcon(lumId, 148);
    phantom.innerHTML =
      '<span class="aoc-sigil-phantom-layer aoc-sigil-phantom-afterimage">' + glyphSvg + '</span>' +
      '<span class="aoc-sigil-phantom-layer aoc-sigil-phantom-main">' + glyphSvg + '</span>';
    wrap.appendChild(phantom);

    if (state.dropPulseTimer) clearTimeout(state.dropPulseTimer);
    state.dropPulseTimer = setTimeout(() => {
      if (phantom.parentNode) phantom.parentNode.removeChild(phantom);
      state.dropPulseTimer = null;
    }, 960);
  }

  function renderInlineMiniTags(item, maxTags) {
    const hasDcBadge = Boolean(item.materialDcNote && item.materialDcNote !== 'DC+0' && item.materialDcNote !== 'DC-0');
    const limit = maxTags != null ? maxTags : (hasDcBadge ? 1 : 2);
    const chips = [];
    const qualityName = String(item.quality || '').trim();
    const rawTags = Array.isArray(item.tags) ? item.tags : [];
    let added = 0;
    for (let i = 0; i < rawTags.length && added < limit; i++) {
      const t = String(rawTags[i] || '').trim();
      if (!t || t === qualityName) continue;
      chips.push('<span class="aoc-mini-tag">' + aocEscapeHtml(t) + '</span>');
      added++;
    }
    if (added === 0 && item.profile) {
      const stars = Array.isArray(item.profile.stars) ? item.profile.stars : [];
      const lum = stars[0] && LUMINARIES[stars[0].luminary] ? LUMINARIES[stars[0].luminary].name : '';
      const fallbackTag = lum
        ? lum + (item.profile.essenceHead ? '·' + item.profile.essenceHead : '')
        : (item.profile.domain === 'plain' ? '常规原料' : (item.profile.essenceHead || ''));
      if (fallbackTag) {
        chips.push('<span class="aoc-mini-tag">' + aocEscapeHtml(fallbackTag) + '</span>');
      }
    }
    if (hasDcBadge) {
      chips.push('<span class="aoc-mini-tag aoc-mini-tag-dc">' + aocEscapeHtml(item.materialDcNote) + '</span>');
    }
    if (Array.isArray(item.relatedBlueprints) && item.relatedBlueprints.length > 0) {
      chips.push('<span class="aoc-mini-tag aoc-mini-tag-bp" aria-label="关联背包图纸">' + renderAocIcon('scroll', 10) + '</span>');
    }
    return chips.join('');
  }

  function renderHeader(skyContext, reaction, skyModel) {
    const discKeys = ['alchemy', 'forging', 'cooking', 'tailoring'];
    const headerShell = getDisciplineShell(state.discipline);
    const discButtonsHtml = discKeys.map((id) => {
      const d = CRAFT_DISCIPLINES[id];
      const activeCls = state.discipline === id ? ' aoc-active' : '';
      return '<button type="button" class="aoc-disc-btn' + activeCls + '" data-aoc-action="set-discipline" data-aoc-value="' + id + '" title="' + aocEscapeHtml(d.name + ' · ' + d.attribute + '检定') + '">' +
        renderAocIcon(id, 15) +
        '<span class="aoc-disc-label">' + d.name + '</span>' +
      '</button>';
    }).join('');

    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    let skyCapsuleText = '独立离线模式';
    if (isLive) {
      const moons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      const moonTags = [];
      if (moons && moons.redMoon && moons.redMoon.tidalStrength >= 1) moonTags.push('赤月潮');
      if (moons && moons.silverMoon && moons.silverMoon.tidalStrength >= 1) moonTags.push('银月潮');
      if (moons && moons.cyanMoon && moons.cyanMoon.tidalStrength >= 1) moonTags.push('青月潮');
      const weatherStr = (skyContext.activeSkyOccult || []).map((a) => a.name).slice(0, 1).join('');
      skyCapsuleText = ['星联在线', moonTags.join('·') || weatherStr || '星历同步'].filter(Boolean).join(' · ');
    }

    const manualPresetHtml = !isLive && provider && typeof provider.listManualSkyPresets === 'function'
      ? '<select class="aoc-sky-select" data-aoc-input="manual-sky" aria-label="离线模拟天时">' +
        provider.listManualSkyPresets().map((p) => {
          const sel = p.id === provider.getManualSkyPreset() ? ' selected' : '';
          return '<option value="' + aocEscapeHtml(p.id) + '"' + sel + '>' + aocEscapeHtml(p.label) + '</option>';
        }).join('') +
        '</select>'
      : '';

    let actorPillHtml = '';
    if (state.actorStats) {
      const discAttr = reaction.discipline.attribute;
      const attrVal = state.actorStats.attributes ? state.actorStats.attributes[discAttr] : null;
      const advice = reaction.dicePoolAdvice ? reaction.dicePoolAdvice.label.replace(/骰池.*$/, '') : '';
      const parts = [];
      if (attrVal != null) parts.push(discAttr + ' ' + attrVal);
      if (advice) parts.push(advice);
      if (parts.length > 0) {
        actorPillHtml = '<span class="aoc-actor-pill aoc-tabular" title="只读参考角色属性">' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
    }

    let credPillHtml = '';
    const discCred = state.craftCredentials && state.craftCredentials.byDiscipline
      ? state.craftCredentials.byDiscipline[state.discipline]
      : null;
    if (discCred && (discCred.tier > 0 || (discCred.recognizedBonuses && discCred.recognizedBonuses.length > 0))) {
      const bonusCount = (discCred.recognizedBonuses || []).length;
      const labelText = discCred.tierLabel + (bonusCount > 0 ? ' · 增益×' + bonusCount : '');
      const fullTitle = '只读识别角色生产资历（不重复计入神秘学DC修正）：' +
        [discCred.tierLabel, ...(discCred.sources || []), ...(discCred.recognizedBonuses || []).map((b) => b.label + ' ' + b.note)].join(' / ');
      credPillHtml = '<span class="aoc-cred-pill aoc-tabular" data-aoc-role="cred-pill" title="' + aocEscapeHtml(fullTitle) + '">' + aocEscapeHtml(labelText) + '</span>';
    }

    const skyWinBtnHtml =
      '<button type="button" class="aoc-sky-window-btn' + (state.openSkyWindow ? ' is-open' : '') + '" data-aoc-action="toggle-sky-window" aria-pressed="' + (state.openSkyWindow ? 'true' : 'false') + '" title="室内工坊默认屏蔽天象；点击推开天窗引入室外星潮与气象矩阵">' +
        renderAocIcon('windowOpen', 12) +
        '<span class="aoc-desktop-text">' + (state.openSkyWindow ? '已开窗' : '引天象') + '</span>' +
      '</button>';

    const isOpenMode = state.revealMode === 'open';
    $header.innerHTML =
      '<div class="aoc-header-left">' +
        '<div class="aoc-disc-bar" role="tablist" aria-label="四大生产行业">' + discButtonsHtml + '</div>' +
      '</div>' +
      '<div class="aoc-header-center">' +
        '<button type="button" class="aoc-sky-pill' + (isLive ? ' aoc-live' : '') + '" data-aoc-role="sky-status" data-aoc-action="toggle-sky-popover" title="点击查看天幕星历明细">' +
          renderAocIcon(isLive ? 'moon' : 'mercury', 13) +
          '<span>' + aocEscapeHtml(skyCapsuleText) + '</span>' +
          renderAocIcon('chevronDown', 12) +
        '</button>' +
        skyWinBtnHtml +
        manualPresetHtml +
        (skyModel
          ? '<span class="aoc-badge aoc-badge-good aoc-real-sky-badge" data-aoc-role="real-sky-badge" aria-label="已接入阿斯塔利亚天穹设定：星盘按真实天穹方位排布">真实星象</span>'
          : '') +
      '</div>' +
      '<div class="aoc-header-right">' +
        credPillHtml +
        actorPillHtml +
        '<div class="aoc-reveal-switch" role="group" aria-label="' + aocEscapeHtml(headerShell.vesselStatusTitle) + '预览视角">' +
          '<button type="button" class="aoc-reveal-opt' + (!isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="blackbox" title="默认纯黑箱感官模式">' +
            renderAocIcon('eyeClosed', 12) + ' 黑箱' +
          '</button>' +
          '<button type="button" class="aoc-reveal-opt' + (isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="open" title="切换明牌解析三原素与DC修正">' +
            renderAocIcon('eyeOpen', 12) + ' 明牌' +
          '</button>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-icon' + (state.customPromptEnabled && state.customPromptText.trim() ? ' aoc-btn-active' : '') + (state.updateStatus && state.updateStatus.ok && state.updateStatus.hasUpdate && state.updateStatus.sameLineSafe ? ' aoc-has-update-dot' : '') + '" data-aoc-action="toggle-settings-popover" aria-label="界面、提示词与更新设置" title="界面、提示词与更新设置">' +
          renderAocIcon('settings', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="refresh-inv" title="只读刷新背包">' +
          renderAocIcon('refresh', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="toggle-theme" title="切换暗雾曜石 / 秘卷暖雾主题">' +
          renderAocIcon('theme', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="close" aria-label="关闭调剂台">' +
          renderAocIcon('close', 14) +
        '</button>' +
      '</div>';
  }

  function renderSkyPopover(skyContext, skyModel) {
    $skyPopover.classList.toggle('aoc-visible', Boolean(state.skyPopoverOpen));
    if (!state.skyPopoverOpen) return;

    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    const periodMap = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
    const t = skyContext && skyContext.time;
    const pad2 = (n) => (Number(n) < 10 ? '0' + Number(n) : String(Number(n)));
    const hmText = (t && t.hour != null && Number.isFinite(Number(t.hour)))
      ? (' ' + pad2(Math.floor(Number(t.hour))) + ':' + pad2(t.minute != null && Number.isFinite(Number(t.minute)) ? Math.floor(Number(t.minute)) : 0))
      : '';
    const yearPrefix = (t && Number(t.year) > 1) ? (Number(t.year) + '年') : '';
    const timeText = t ? (yearPrefix + t.month + '月' + t.day + '日' + hmText + ' · ' + (periodMap[t.period] || t.period)) : '未接入星历时钟';
    const loc = skyContext && skyContext.location;
    const locText = loc ? (loc.regionName + (loc.gateMode === 'sanctuary' ? '（室内庇护）' : '（露天原野）')) : '独立工坊室内';
    const weatherText = (skyContext && skyContext.activeSkyOccult && skyContext.activeSkyOccult.length > 0)
      ? skyContext.activeSkyOccult.map((a) => a.name).join(' / ')
      : '天象平稳';

    const moons = skyContext && skyContext.ephemeris && skyContext.ephemeris.threeMoons;
    const moonBadges = [];
    if (moons && moons.redMoon) moonBadges.push('<span class="aoc-badge' + (moons.redMoon.tidalStrength >= 1 ? ' aoc-badge-warn' : '') + '">赤月 · ' + aocEscapeHtml(moons.redMoon.phaseText || '平') + '</span>');
    if (moons && moons.silverMoon) moonBadges.push('<span class="aoc-badge' + (moons.silverMoon.tidalStrength >= 1 ? ' aoc-badge-accent' : '') + '">银月 · ' + aocEscapeHtml(moons.silverMoon.phaseText || '平') + '</span>');
    if (moons && moons.cyanMoon) moonBadges.push('<span class="aoc-badge' + (moons.cyanMoon.tidalStrength >= 1 ? ' aoc-badge-good' : '') + '">青月 · ' + aocEscapeHtml(moons.cyanMoon.phaseText || '平') + '</span>');

    const starTags = (skyContext && skyContext.ephemeris && Array.isArray(skyContext.ephemeris.highlightedStars) && skyContext.ephemeris.highlightedStars.length > 0)
      ? skyContext.ephemeris.highlightedStars.map((s) => '<span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(s.starName) + '</span>').join('')
      : '<span class="aoc-muted">无高亮星体</span>';

    let realSkyHtml = '';
    if (skyModel) {
      const periodCn = { morning: '晨', noon: '午', dusk: '暮', night: '夜' }[skyModel.period] || skyModel.period;
      const visibleBodies = skyModel.bodies
        .filter((b) => b.visible && b.kind !== 'ring' && b.kind !== 'aggregate')
        .sort((a, b) => a.magnitudeRank - b.magnitudeRank)
        .slice(0, 8);
      const bodyBadges = visibleBodies.map((b) =>
        '<span class="aoc-badge aoc-badge-accent" title="' + aocEscapeHtml(b.visibilityNote + (b.note ? ' · ' + b.note : '')) + '">' +
          aocEscapeHtml(b.starName) + ' ' + Math.round(b.lonDeg) + '°' +
        '</span>'
      ).join('');
      const phenRows = skyModel.phenomena.length > 0
        ? skyModel.phenomena.map((p) =>
            '<div class="aoc-op-item"><div class="aoc-op-top"><span>' + aocEscapeHtml(p.name) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(p.detail) + '</div></div>'
          ).join('')
        : '<div class="aoc-muted">暂无特殊天象</div>';
      const sourceLabel = skyModel.activationSource === 'celestial-lorebook'
        ? '真实星象（天穹世界书已接入）'
        : '真实星象（星历条目已接入）';
      const sourceDetailParts = [];
      if (skyModel.matchedBookName) sourceDetailParts.push(skyModel.matchedBookName);
      if (Array.isArray(skyModel.matchedEntries) && skyModel.matchedEntries.length > 0) {
        sourceDetailParts.push(skyModel.matchedEntries.join(' / '));
      }
      const sourceDetailHtml = sourceDetailParts.length > 0
        ? '<div class="aoc-muted">' + aocEscapeHtml(sourceDetailParts.join(' · ')) + '</div>'
        : '';
      const clockStamp = skyModel.year + '年' + skyModel.month + '月' + skyModel.day + '日 ' +
        pad2(skyModel.hourInt != null ? skyModel.hourInt : Math.floor(skyModel.hour || 0)) + ':' +
        pad2(skyModel.minuteInt != null ? skyModel.minuteInt : 0) + ' · ' + periodCn;
      realSkyHtml =
        '<div class="aoc-op-item" data-aoc-role="real-sky-summary">' +
          '<div class="aoc-op-top"><span>' + aocEscapeHtml(sourceLabel) + '</span>' +
            '<span class="aoc-badge aoc-badge-good">' + aocEscapeHtml(clockStamp) + '</span></div>' +
          sourceDetailHtml +
          '<div class="aoc-muted">太阳黄经 ' + skyModel.sun.lonDeg + '° · 星环' +
            (skyModel.ring.brightness === 'bright' ? '较亮' : (skyModel.ring.brightness === 'dim' ? '较暗' : '隐没')) + '</div>' +
        '</div>' +
        '<div class="aoc-filter-row">' + bodyBadges + '</div>' +
        phenRows;
    }

    $skyPopover.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('moon', 14) + ' 天幕星历明细 · ' + (isLive ? '星联实时' : '离线推演') + '</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      '<div class="aoc-op-item">' +
        '<div class="aoc-op-top"><span>时空坐标</span><span class="aoc-muted">' + aocEscapeHtml(timeText) + '</span></div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(locText + ' · ' + weatherText) + '</div>' +
      '</div>' +
      '<div class="aoc-filter-row">' + (moonBadges.join('') || '<span class="aoc-muted">三月潮汐平稳</span>') + '</div>' +
      '<div class="aoc-filter-row">' + starTags + '</div>' +
      realSkyHtml;
  }

  function renderSettingsPopover() {
    $settingsPopover.classList.toggle('aoc-visible', Boolean(state.settingsPopoverOpen));
    if ($customPromptSwitch) {
      $customPromptSwitch.setAttribute('aria-checked', state.customPromptEnabled ? 'true' : 'false');
      $customPromptSwitch.classList.toggle('is-on', Boolean(state.customPromptEnabled));
    }
    const modeBtns = $settingsPopover.querySelectorAll('[data-aoc-action="set-custom-prompt-mode"]');
    for (let i = 0; i < modeBtns.length; i++) {
      const m = modeBtns[i].getAttribute('data-aoc-value');
      modeBtns[i].classList.toggle('aoc-active', m === state.customPromptMode);
    }
    if ($customPromptTextarea && doc.activeElement !== $customPromptTextarea) {
      $customPromptTextarea.value = state.customPromptText || '';
    }
    if ($fontScaleValue) $fontScaleValue.textContent = Math.round(state.fontScale * 100) + '%';
    const channelBtns = $settingsPopover.querySelectorAll('[data-aoc-action="set-update-channel"]');
    for (let i = 0; i < channelBtns.length; i++) {
      channelBtns[i].classList.toggle('aoc-active', channelBtns[i].getAttribute('data-aoc-value') === state.updateChannel);
    }
    if ($updateRepoInput && doc.activeElement !== $updateRepoInput) $updateRepoInput.value = state.updateRepo;
    if ($updateManifestInput && doc.activeElement !== $updateManifestInput) $updateManifestInput.value = state.updateManifestUrl;
    if ($updateRepoInput) $updateRepoInput.hidden = state.updateChannel === 'custom';
    if ($updateManifestInput) $updateManifestInput.hidden = state.updateChannel !== 'custom';

    const status = state.updateStatus;
    if ($updateBadge) {
      $updateBadge.classList.toggle('aoc-update-available', Boolean(status && status.ok && status.hasUpdate && status.sameLineSafe));
      $updateBadge.classList.toggle('aoc-update-crossline', Boolean(status && status.ok && status.hasUpdate && !status.sameLineSafe));
      $updateBadge.textContent = state.updateBusy
        ? '检测中'
        : (status && status.ok && status.hasUpdate
          ? ('可更新 v' + status.remoteVersion.replace(/^v/, ''))
          : (status && status.ok ? '已是最新' : '当前版本'));
    }
    if ($updateStatus) {
      $updateStatus.classList.toggle('aoc-update-error', Boolean(state.updateError || (status && !status.ok)));
      $updateStatus.classList.toggle('aoc-update-success', Boolean(status && status.ok && status.hasUpdate));
      $updateStatus.textContent = state.updateBusy
        ? '正在连接更新渠道…'
        : (state.updateError || (status && status.message) || (status && status.ok
          ? (status.hasUpdate
            ? ('发现 v' + status.remoteVersion.replace(/^v/, '') + (status.sameLine ? ' · 同线安全更新' : ' · 跨小版本，请核对兼容性'))
            : '当前渠道未发现更新。')
          : '填写发布仓库后即可检查更新；未配置时不会发起网络请求。'));
    }
    if ($applyUpdateButton) {
      $applyUpdateButton.disabled = state.updateBusy || !status || !status.ok || !status.hasUpdate;
      $applyUpdateButton.textContent = state.updateBusy ? '处理中…' : '本次会话热更新';
    }
  }

  const SHELL_MIN_WIDTH = 860;
  const SHELL_MIN_HEIGHT = 560;
  const WINDOW_DRAG_THRESHOLD = 4;

  // Single mobile/desktop boundary: everything <= 959px uses the combined bottom-sheet model.
  function isMobileViewport() {
    return !win || !win.innerWidth || win.innerWidth <= 959;
  }

  function isWindowFloatingDisabled() {
    return isMobileViewport();
  }

  // One place that enforces "only one transient layer open at a time", so the mobile
  // bottom sheets, the top popovers and the slot overlay can never stack on each other.
  function clearAstroFocusNodes() {
    const focused = $arena ? $arena.querySelectorAll('.aoc-astro-target.is-astro-focus') : [];
    for (let i = 0; i < focused.length; i++) {
      focused[i].classList.remove('is-astro-focus');
    }
  }

  function setAstrolabeZoom(active) {
    const $wrap = $arena ? $arena.querySelector('.aoc-stage-wrap') : null;
    if (!$wrap) return;
    const allow = Boolean(active && !state.expandedSlot);
    $wrap.classList.toggle('is-astro-zoomed', allow);
  }

  function hideAstroTip(clearZoom) {
    if (state.astroTipSettleTimer) {
      clearTimeout(state.astroTipSettleTimer);
      state.astroTipSettleTimer = null;
    }
    state.astroFocusKey = null;
    state.astroTipPinned = false;
    state.astroTipTargetEl = null;
    clearAstroFocusNodes();
    if ($astroTip) {
      $astroTip.classList.remove('aoc-tip-visible');
      $astroTip.setAttribute('aria-hidden', 'true');
    }
    if (clearZoom) {
      setAstrolabeZoom(false);
    }
  }

  function getAstroTargetKey(targetEl) {
    if (!targetEl || !targetEl.getAttribute) return '';
    const kind = targetEl.getAttribute('data-aoc-astro-kind') || '';
    if (kind === 'star') return 'star:' + (targetEl.getAttribute('data-aoc-star') || '');
    if (kind === 'luminary') return 'luminary:' + (targetEl.getAttribute('data-aoc-luminary') || '');
    if (kind === 'extra-star') return 'extra-star:' + (targetEl.getAttribute('data-aoc-star-extra') || '');
    if (kind === 'slot-anchor') return 'slot-anchor:' + (targetEl.getAttribute('data-aoc-slot') || '');
    return '';
  }

  function collectSlotMatchesForStar(starName) {
    const shell = getDisciplineShell(state.discipline);
    const matches = [];
    const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let i = 0; i < slotKeys.length; i++) {
      const sk = slotKeys[i];
      const items = normalizeSlotItems(state.slots[sk]);
      for (let j = 0; j < items.length; j++) {
        const it = items[j];
        const stars = it && it.profile && Array.isArray(it.profile.stars) ? it.profile.stars : [];
        if (stars.some((s) => s && s.starName === starName)) {
          const orbLabel = (shell.slots[sk] && shell.slots[sk].orbLabel) || sk;
          matches.push(orbLabel + '·' + (it.displayName || (it.profile && it.profile.name) || '材料'));
        }
      }
    }
    return matches;
  }

  function collectActiveStarsForLuminary(lumId) {
    const seen = new Set();
    const list = [];
    const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let i = 0; i < slotKeys.length; i++) {
      const items = normalizeSlotItems(state.slots[slotKeys[i]]);
      for (let j = 0; j < items.length; j++) {
        const stars = items[j] && items[j].profile && Array.isArray(items[j].profile.stars)
          ? items[j].profile.stars
          : [];
        for (let k = 0; k < stars.length; k++) {
          if (stars[k] && stars[k].luminary === lumId && stars[k].starName && !seen.has(stars[k].starName)) {
            seen.add(stars[k].starName);
            list.push(stars[k].starName);
          }
        }
      }
    }
    return list;
  }

  function renderAstroTipMarkup(targetEl) {
    if (!targetEl || !targetEl.getAttribute) return '';
    const kind = targetEl.getAttribute('data-aoc-astro-kind');
    const isOpenMode = state.revealMode === 'open';
    const skyModel = state.lastSkyModel;
    const shell = getDisciplineShell(state.discipline);

    if (kind === 'star') {
      const starName = targetEl.getAttribute('data-aoc-star') || '';
      const st = getStarInfo(starName) || STAR_LEXICON.find((s) => s.starName === starName);
      if (!st) return '';
      const lum = LUMINARIES[st.luminary];
      const pal = LUMINARY_COLOR_PALETTE[st.luminary];
      const hue = resolveThemeAwareHue((pal && pal.hex) || '', state.theme);
      const slotMatches = collectSlotMatchesForStar(st.starName);
      const tierText = (lum ? lum.name : '') + (st.tier === 'primary' ? '主星' : '次星');
      const realBody = skyModel ? findRealSkyBody(skyModel, st.starName) : null;
      const skyLine = realBody
        ? '<div class="aoc-astro-tip-line aoc-tabular">天穹实测：黄经 ' + Math.round(realBody.lonDeg) + '°' +
            (realBody.visibilityNote ? ' · ' + aocEscapeHtml(realBody.visibilityNote) : '') +
          '</div>'
        : '';
      const slotLine = slotMatches.length > 0
        ? '<div class="aoc-astro-tip-line"><strong>已点亮：</strong>' + aocEscapeHtml(slotMatches.join('、')) + '</div>'
        : '<div class="aoc-astro-tip-line">星位静默（投入对应星曜材料可唤醒）</div>';
      let openLine = '';
      if (isOpenMode && st.dTri && st.field) {
        const tempSign = st.field.temp > 0 ? '+' + st.field.temp : String(st.field.temp || 0);
        const fluxSign = st.field.flux > 0 ? '+' + st.field.flux : String(st.field.flux || 0);
        openLine = '<div class="aoc-astro-tip-line aoc-tabular">星偏：寒热 ' + tempSign + ' · 动静 ' + fluxSign + '</div>';
      }
      return (
        '<div class="aoc-astro-tip-head"' + (hue ? ' style="--aoc-astro-hue:' + hue + ';"' : '') + '>' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon(st.luminary || 'spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(st.starName) + '</span>' +
          '<span class="aoc-astro-tip-pill">' + aocEscapeHtml(tierText) + '</span>' +
          (st.traitLabel ? '<span class="aoc-astro-tip-pill' + (slotMatches.length > 0 ? ' aoc-astro-tip-pill-active' : '') + '">' + aocEscapeHtml(st.traitLabel) + '</span>' : '') +
        '</div>' +
        slotLine +
        skyLine +
        openLine
      );
    }

    if (kind === 'luminary') {
      const lumId = targetEl.getAttribute('data-aoc-luminary') || '';
      const lum = LUMINARIES[lumId];
      if (!lum) return '';
      const pal = LUMINARY_COLOR_PALETTE[lumId];
      const hue = resolveThemeAwareHue((pal && pal.hex) || '', state.theme);
      const activeStars = collectActiveStarsForLuminary(lumId);
      const statusLine = activeStars.length > 0
        ? '<div class="aoc-astro-tip-line"><strong>已共鸣星曜：</strong>' + aocEscapeHtml(activeStars.join('、')) + '</div>'
        : '<div class="aoc-astro-tip-line">当前未投入该曜属材料</div>';
      const openLine = isOpenMode && lum.triPrima
        ? '<div class="aoc-astro-tip-line aoc-tabular">基底：S ' + lum.triPrima.sulfur.toFixed(1) + ' · M ' + lum.triPrima.mercury.toFixed(1) + ' · L ' + lum.triPrima.salt.toFixed(1) + '</div>'
        : '';
      return (
        '<div class="aoc-astro-tip-head"' + (hue ? ' style="--aoc-astro-hue:' + hue + ';"' : '') + '>' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon(lumId, 14) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(lum.name) + '</span>' +
          '<span class="aoc-astro-tip-pill' + (activeStars.length > 0 ? ' aoc-astro-tip-pill-active' : '') + '">' + aocEscapeHtml(lum.title) + '</span>' +
        '</div>' +
        '<div class="aoc-astro-tip-line">司职：' + aocEscapeHtml(lum.role) + '</div>' +
        statusLine +
        openLine
      );
    }

    if (kind === 'extra-star') {
      const satName = targetEl.getAttribute('data-aoc-star-extra') || '';
      const satMeta = EXTRA_SATELLITES.find((s) => s.name === satName);
      const eb = skyModel && Array.isArray(skyModel.extraBodies)
        ? skyModel.extraBodies.find((b) => b && b.name === satName)
        : null;
      return (
        '<div class="aoc-astro-tip-head">' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon('spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(satName) + '</span>' +
          '<span class="aoc-astro-tip-pill">伴行卫星</span>' +
        '</div>' +
        '<div class="aoc-astro-tip-line">绕行母星：' + aocEscapeHtml((satMeta && satMeta.parent) || '主星') +
          (eb && Number.isFinite(eb.dialAzimuthDeg) ? ' · 黄经 ' + Math.round(eb.dialAzimuthDeg) + '°' : '') +
        '</div>'
      );
    }

    if (kind === 'slot-anchor') {
      const slotKey = targetEl.getAttribute('data-aoc-slot') || 'primary';
      const slotDef = (shell.slots && shell.slots[slotKey]) || { orbLabel: slotKey };
      const items = normalizeSlotItems(state.slots[slotKey]);
      if (items.length === 0) return '';
      let leadStar = null;
      for (let i = 0; i < items.length; i++) {
        const stars = items[i] && items[i].profile && Array.isArray(items[i].profile.stars)
          ? items[i].profile.stars
          : [];
        if (stars[0]) {
          leadStar = stars[0];
          break;
        }
      }
      const itemNames = items.map((it) => it.displayName || (it.profile && it.profile.name) || '材料').join('、');
      const bothAB = normalizeSlotItems(state.slots.primary).length > 0 && normalizeSlotItems(state.slots.secondary).length > 0;
      const chordNote = (bothAB && (slotKey === 'primary' || slotKey === 'secondary'))
        ? '<div class="aoc-astro-tip-line">嬗变双弦已贯通（' + aocEscapeHtml(shell.slots.primary.orbLabel + ' → ' + shell.slots.secondary.orbLabel) + '）</div>'
        : '';
      return (
        '<div class="aoc-astro-tip-head">' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon((leadStar && leadStar.luminary) || 'spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(slotDef.orbLabel + '星锚') + '</span>' +
          (leadStar ? '<span class="aoc-astro-tip-pill aoc-astro-tip-pill-active">' + aocEscapeHtml('锚定：' + leadStar.starName) + '</span>' : '') +
        '</div>' +
        '<div class="aoc-astro-tip-line"><strong>投入：</strong>' + aocEscapeHtml(itemNames) + '</div>' +
        chordNote
      );
    }

    return '';
  }

  function positionAstroTip(targetEl) {
    if (!$astroTip || !targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    const rect = targetEl.getBoundingClientRect();
    const tw = Math.round($astroTip.offsetWidth || 196);
    const th = Math.round($astroTip.offsetHeight || 64);
    let left = Math.round(rect.left + rect.width / 2 - tw / 2);
    left = Math.round(Math.max(10, Math.min(left, vw - tw - 10)));
    let top = Math.round(rect.top - th - 10);
    if (top < 10) {
      top = Math.round(rect.bottom + 10);
    }
    top = Math.round(Math.max(10, Math.min(top, vh - th - 10)));
    $astroTip.style.left = left + 'px';
    $astroTip.style.top = top + 'px';
  }

  function showAstroTip(targetEl, pinned) {
    if (!$astroTip || !targetEl || state.expandedSlot) return;
    const html = renderAstroTipMarkup(targetEl);
    if (!html) return;
    if (state.astroTipSettleTimer) {
      clearTimeout(state.astroTipSettleTimer);
      state.astroTipSettleTimer = null;
    }
    clearAstroFocusNodes();
    targetEl.classList.add('is-astro-focus');
    state.astroFocusKey = getAstroTargetKey(targetEl);
    state.astroTipPinned = Boolean(pinned);
    state.astroTipTargetEl = targetEl;
    $astroTip.innerHTML = html;
    $astroTip.classList.add('aoc-tip-visible');
    $astroTip.setAttribute('aria-hidden', 'false');
    positionAstroTip(targetEl);
    // Re-snap integer pixel coordinates once the 300ms disc micro-zoom transition settles
    state.astroTipSettleTimer = setTimeout(() => {
      state.astroTipSettleTimer = null;
      if (state.open && state.astroTipTargetEl === targetEl && targetEl.isConnected && $astroTip.classList.contains('aoc-tip-visible')) {
        positionAstroTip(targetEl);
      }
    }, 310);
  }

  function closeTransientLayers(keep) {
    if (keep !== 'astro') {
      hideAstroTip(true);
    }
    if (keep !== 'drawer') {
      state.drawerOpen = false;
      state.pendingTargetSlot = null;
    }
    if (keep !== 'preview') state.previewDrawerOpen = false;
    if (keep !== 'inspector') state.inspectorOpen = false;
    if (keep !== 'sky') state.skyPopoverOpen = false;
    if (keep !== 'settings') state.settingsPopoverOpen = false;
    if (keep !== 'blueprint') state.blueprintPopoverOpen = false;
    if (keep !== 'preprocess' && state.preprocessOpen) {
      state.preprocessOpen = false;
      state.preprocessItem = null;
    }
    if (keep !== 'slot') state.expandedSlot = null;
    hideItemFlyout(true);
  }

  function clampWindowRect(rect) {
    const vw = Math.max(1, Math.round(win.innerWidth));
    const vh = Math.max(1, Math.round(win.innerHeight));
    const w = Math.round(Math.min(Math.max(rect.w, Math.min(SHELL_MIN_WIDTH, vw)), vw));
    const h = Math.round(Math.min(Math.max(rect.h, Math.min(SHELL_MIN_HEIGHT, vh)), vh));
    const x = Math.round(Math.min(Math.max(rect.x, 0), Math.max(0, vw - w)));
    const y = Math.round(Math.min(Math.max(rect.y, 0), Math.max(0, vh - h)));
    return { x, y, w, h };
  }

  function applyWindowRect() {
    if (!$shell) return;
    if (isWindowFloatingDisabled() || !state.windowRect) {
      $shell.classList.remove('aoc-shell-floating');
      $shell.style.left = '';
      $shell.style.top = '';
      $shell.style.width = '';
      $shell.style.height = '';
      return;
    }
    const rect = clampWindowRect(state.windowRect);
    state.windowRect = rect;
    $shell.classList.add('aoc-shell-floating');
    $shell.style.left = rect.x + 'px';
    $shell.style.top = rect.y + 'px';
    $shell.style.width = rect.w + 'px';
    $shell.style.height = rect.h + 'px';
  }

  function beginWindowInteract(mode, ev, pending) {
    if (isWindowFloatingDisabled() || !ev || ev.button > 0) return false;
    const origin = $shell.getBoundingClientRect();
    state.windowInteract = {
      mode,
      pending: Boolean(pending),
      moved: false,
      startX: ev.clientX,
      startY: ev.clientY,
      origin: { x: origin.left, y: origin.top, w: origin.width, h: origin.height }
    };
    if (!pending) {
      $shell.classList.add('aoc-shell-interacting');
      ev.preventDefault();
    }
    return true;
  }

  // Whole title bar is draggable: buttons only become a drag after the pointer travels
  // past WINDOW_DRAG_THRESHOLD, so a plain click keeps its original meaning.
  function onHeaderPointerDown(ev) {
    const target = ev && ev.target;
    if (target && target.closest && target.closest('select, input, textarea, [data-aoc-input]')) return;
    state.windowSuppressClick = false;
    beginWindowInteract('move', ev, true);
  }

  function onHeaderClickCapture(ev) {
    if (!state.windowSuppressClick) return;
    state.windowSuppressClick = false;
    ev.stopPropagation();
    ev.preventDefault();
  }

  function onResizeHandlePointerDown(ev) {
    beginWindowInteract('resize', ev, false);
  }

  function onWindowPointerMove(ev) {
    const session = state.windowInteract;
    if (!session) return;
    const dx = ev.clientX - session.startX;
    const dy = ev.clientY - session.startY;
    if (session.pending) {
      if (Math.abs(dx) < WINDOW_DRAG_THRESHOLD && Math.abs(dy) < WINDOW_DRAG_THRESHOLD) return;
      session.pending = false;
      session.moved = true;
      if ($shell) $shell.classList.add('aoc-shell-interacting');
    } else {
      session.moved = true;
    }
    state.windowRect = clampWindowRect(session.mode === 'move'
      ? { x: session.origin.x + dx, y: session.origin.y + dy, w: session.origin.w, h: session.origin.h }
      : { x: session.origin.x, y: session.origin.y, w: session.origin.w + dx, h: session.origin.h + dy });
    applyWindowRect();
  }

  function endWindowInteract() {
    const session = state.windowInteract;
    if (!session) return;
    state.windowInteract = null;
    if ($shell) $shell.classList.remove('aoc-shell-interacting');
    if (!session.moved) return;
    if (session.mode === 'move') {
      state.windowSuppressClick = true;
      setTimeout(() => { state.windowSuppressClick = false; }, 0);
    }
    saveAocPrefs({ windowRect: state.windowRect }, win);
  }

  function resetWindowRect() {
    state.windowRect = null;
    state.windowInteract = null;
    saveAocPrefs({ windowRect: null }, win);
    applyWindowRect();
  }

  function applyFontScale(next) {
    state.fontScale = Math.round(Math.min(1.3, Math.max(0.9, next)) * 100) / 100;
    overlay.style.setProperty('--aoc-font-scale', String(state.fontScale));
    saveAocPrefs({ fontScale: state.fontScale }, win);
    renderSettingsPopover();
  }

  function setUpdateChannel(channel) {
    state.updateChannel = ['stable', 'dev', 'custom'].includes(channel) ? channel : 'stable';
    state.updateStatus = null;
    state.updateError = '';
    saveAocPrefs({ updateChannel: state.updateChannel }, win);
    renderSettingsPopover();
  }

  async function runUpdateCheck(force) {
    if (state.updateBusy) return;
    state.updateBusy = true;
    state.updateError = '';
    renderSettingsPopover();
    let storage = null;
    try { storage = win.localStorage; } catch (_) {}
    const result = await checkAocUpdates({
      currentVersion: AOC_VERSION,
      channel: state.updateChannel,
      repo: state.updateRepo,
      manifestUrl: state.updateManifestUrl,
      storage,
      force: Boolean(force)
    });
    state.updateBusy = false;
    state.updateStatus = result;
    if (!result.ok && result.message) state.updateError = result.message;
    renderSettingsPopover();
  }

  async function applyDownloadedUpdate() {
    const status = state.updateStatus;
    if (!status || !status.ok || !status.hasUpdate || state.updateBusy) return;
    state.updateBusy = true;
    state.updateError = '';
    renderSettingsPopover();
    const downloaded = await downloadAocUpdate(status);
    if (!downloaded.ok) {
      state.updateBusy = false;
      state.updateError = downloaded.message || '新版下载或校验失败。';
      renderSettingsPopover();
      return;
    }
    const result = await hotUpdateAocInSession({
      host: scriptWin,
      topWin: win,
      code: downloaded.code,
      evalCode: (code) => (0, eval)(code),
      closePanel: () => close(),
      isDestroyed: () => state.disposed
    });
    if (!result.ok) {
      state.updateBusy = false;
      state.updateError = result.message || '热更新失败：' + result.reason;
      renderSettingsPopover();
    }
  }


  function renderInventory() {
    $bodyGrid.classList.toggle('aoc-inv-collapsed', Boolean(state.invCollapsed));
    $invPanel.classList.toggle('aoc-drawer-open', Boolean(state.drawerOpen));
    $invCount.textContent = '(' + state.inventory.length + ')';
    renderMobileSlotDock();
    const activeTargetSlot = ['primary', 'secondary', 'medium', 'catalyst'].indexOf(state.pendingTargetSlot) >= 0
      ? state.pendingTargetSlot
      : null;

    $invScope.innerHTML =
      '<button type="button" class="aoc-scope-btn' + (state.invScope === 'all' ? ' aoc-active' : '') + '" data-aoc-action="set-inv-scope" data-aoc-value="all">全部原料</button>' +
      '<button type="button" class="aoc-scope-btn' + (state.invScope === 'occult' ? ' aoc-active' : '') + '" data-aoc-action="set-inv-scope" data-aoc-value="occult">仅星曜定性</button>';

    const filters = [
      { id: 'all', label: '全' },
      { id: 'material', label: '材' },
      { id: 'plant', label: '植' },
      { id: 'blue-lamp', label: '野' }
    ];
    if (state.invScope === 'all') {
      filters.push({ id: 'plain', label: '凡' });
    } else if (state.invFilter === 'plain') {
      state.invFilter = 'all';
    }

    $invFilters.innerHTML = filters.map((f) => {
      const cls = state.invFilter === f.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-inv-filter" data-aoc-value="' + f.id + '">' + f.label + '</button>';
    }).join('');

    const q = state.searchQuery.trim().toLowerCase();
    const list = state.inventory.filter((item) => {
      if (state.invFilter === 'material' && item.profile.domain !== 'material' && item.profile.domain !== 'creature_drop') return false;
      if (state.invFilter === 'plant' && item.profile.domain !== 'plant') return false;
      if (state.invFilter === 'blue-lamp' && item.matchSource !== 'blue-lamp') return false;
      if (state.invFilter === 'plain' && item.profile.domain !== 'plain') return false;
      if (!q) return true;
      const haystack = [
        item.displayName,
        item.rawName,
        item.quality,
        (item.tags || []).join(' '),
        item.effectText || '',
        item.profile.occultRaw,
        (item.profile.aliases || []).join(' '),
        (item.profile.stars || []).map((s) => s.starName + (LUMINARIES[s.luminary] ? LUMINARIES[s.luminary].name : '')).join(' ')
      ].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });

    if (list.length === 0) {
      $invList.innerHTML = '<div class="aoc-muted" style="grid-column:1/-1;padding:14px 4px;text-align:center;">暂无匹配原料</div>';
      return;
    }

    const allocations = computeSlotAllocations(state.inventory, state);

    $invList.innerHTML = list.map((item) => {
      const shortQuality = String(item.quality || '普通').slice(0, 1);
      const alloc = allocations.byStackId[item.stackId] || {
        totalCount: item.quantity,
        allocatedCount: 0,
        remainingCount: item.quantity,
        isExhausted: item.quantity <= 0
      };
      const isExhausted = Boolean(alloc.isExhausted);
      const isAllocated = alloc.allocatedCount > 0;

      const leftBadges = [];
      if (item.matchSource === 'blue-lamp') {
        leftBadges.push('<span class="aoc-inv-wild-tag">蓝灯自解</span>');
      } else if (item.profile.domain === 'plain') {
        leftBadges.push('<span class="aoc-inv-plain-tag">凡尘</span>');
      }
      if (isExhausted) {
        leftBadges.push('<span class="aoc-inv-used-tag">已耗尽</span>');
      }
      const sourceBadge = leftBadges.length > 0 ? '<span style="display:inline-flex;gap:2px;flex-wrap:wrap;">' + leftBadges.join('') + '</span>' : '<span></span>';

      const qtyText = isAllocated
        ? '余' + alloc.remainingCount + '/' + alloc.totalCount
        : shortQuality + '×' + alloc.totalCount;
      const qtyCls = isExhausted
        ? 'aoc-inv-qty aoc-qty-zero'
        : (isAllocated ? 'aoc-inv-qty aoc-qty-used' : 'aoc-inv-qty');

      const cardCls = 'aoc-inv-card' +
        (isExhausted ? ' aoc-inv-exhausted' : (isAllocated ? ' aoc-inv-allocated' : ''));

      const prepOk = canAllocateToPreprocess(state.inventory, state, item, 1).ok;
      const pOk = canAllocateToSlot(state.inventory, state, 'primary', item).ok;
      const sOk = canAllocateToSlot(state.inventory, state, 'secondary', item).ok;
      const mOk = canAllocateToSlot(state.inventory, state, 'medium', item).ok;
      const cOk = canAllocateToSlot(state.inventory, state, 'catalyst', item).ok;

      const miniTagsHtml = renderInlineMiniTags(item);

      return '<div class="' + cardCls + '" draggable="' + (isExhausted ? 'false' : 'true') + '" aria-disabled="' + (isExhausted ? 'true' : 'false') + '" tabindex="0" data-aoc-item="' + aocEscapeHtml(item.displayName) + '" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" data-aoc-remaining="' + alloc.remainingCount + '" data-aoc-total="' + alloc.totalCount + '" data-aoc-allocated="' + alloc.allocatedCount + '" data-aoc-exhausted="' + (isExhausted ? 'true' : 'false') + '">' +
        '<div class="aoc-inv-top-meta">' +
          sourceBadge +
          '<span class="aoc-inv-top-right">' +
            '<span class="' + qtyCls + '" data-aoc-role="item-qty">' + aocEscapeHtml(qtyText) + '</span>' +
            '<button type="button" class="aoc-peek-btn" data-aoc-action="peek-item" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" aria-label="查看材料档案详情">' + renderAocIcon('loupe', 11) + '</button>' +
          '</span>' +
        '</div>' +
        renderMaterialThumb(item.profile, false) +
        '<div class="aoc-inv-name">' + aocEscapeHtml(item.displayName) + '</div>' +
        '<div class="aoc-inv-tag-strip" data-aoc-role="card-tags">' + miniTagsHtml + '</div>' +
        '<div class="aoc-tile-actions">' +
          '<button type="button" class="aoc-micro-btn' + (prepOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (prepOk ? 'false' : 'true') + '" data-aoc-action="to-preprocess" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="送入前道基础加工">' + aocEscapeHtml(getDisciplineShell(state.discipline).prepMicroLabel) + '</button>' +
          '<button type="button" class="aoc-micro-btn' + (pOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'primary' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (pOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="primary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 A">主</button>' +
          '<button type="button" class="aoc-micro-btn' + (sOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'secondary' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (sOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="secondary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 B">副</button>' +
          '<button type="button" class="aoc-micro-btn' + (mOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'medium' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (mOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="medium" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 C">中</button>' +
          '<button type="button" class="aoc-micro-btn' + (cOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'catalyst' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (cOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="catalyst" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 D">催</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderStepper(reaction) {
    const shell = getDisciplineShell(state.discipline);
    const hasPreprocessed = reaction.entries.some((e) => e.item.preprocessMeta && e.item.preprocessMeta.applied);
    const hasPrimary = normalizeSlotItems(state.slots.primary).length > 0;
    const hasSecondary = normalizeSlotItems(state.slots.secondary).length > 0;
    const hasMedium = normalizeSlotItems(state.slots.medium).length > 0;
    const hasCatalyst = normalizeSlotItems(state.slots.catalyst).length > 0;

    $stepper.innerHTML = shell.steps.map((step) => {
      let stateCls = '';
      if (step.index === 0) {
        if (state.preprocessOpen) stateCls = ' aoc-step-active';
        else if (hasPreprocessed) stateCls = ' aoc-step-done';
        else if (hasPrimary) stateCls = ' aoc-step-skipped';
      } else if (step.index === 1) {
        if (state.pendingTargetSlot === 'primary') stateCls = ' aoc-step-active';
        else if (hasPrimary) stateCls = ' aoc-step-done';
      } else if (step.index === 2) {
        if (state.pendingTargetSlot === 'secondary' || state.pendingTargetSlot === 'medium') stateCls = ' aoc-step-active';
        else if (hasSecondary || hasMedium) stateCls = ' aoc-step-done';
      } else if (step.index === 3) {
        if (state.pendingTargetSlot === 'catalyst') stateCls = ' aoc-step-active';
        else if (hasCatalyst || reaction.canProduce) stateCls = ' aoc-step-done';
      }

      return '<button type="button" class="aoc-step-btn' + stateCls + '" data-aoc-action="click-step" data-aoc-step="' + step.index + '">' +
        '<span class="aoc-step-node">' + aocEscapeHtml(step.roman) + '</span>' +
        '<span class="aoc-step-text">' +
          '<span class="aoc-step-title">' + aocEscapeHtml(step.label) + '</span>' +
          '<span class="aoc-step-sub">' + aocEscapeHtml(step.sub) + '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function renderPreprocessPopover() {
    const shell = getDisciplineShell(state.discipline);
    $preprocess.classList.toggle('aoc-visible', Boolean(state.preprocessOpen));
    if (!state.preprocessOpen) return;

    const methods = listPreprocessMethods(state.discipline);
    const activeMethod = getPreprocessMethod(state.discipline, state.preprocessMethodId);
    state.preprocessMethodId = activeMethod.id;

    const prepIconMap = {
      alchemy: 'mortar',
      forging: 'anvilHammer',
      cooking: 'ladle',
      tailoring: 'needle'
    };

    const methodBtns = methods.map((m) => {
      const cls = m.id === activeMethod.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-prep-method" data-aoc-value="' + m.id + '">' + aocEscapeHtml(m.label) + '</button>';
    }).join('');

    let bodyHtml = '';
    if (!state.preprocessItem) {
      bodyHtml = '<div class="aoc-muted">点素材卡上的「' + aocEscapeHtml(shell.prepMicroLabel) + '」字按钮投入原料，可先柔化转化再入主/副槽，或直接发起无检定基础加工。</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active aoc-mobile-only" data-aoc-action="open-drawer">' +
          renderAocIcon('drawer', 12) + ' 打开素材匣选材' +
        '</button>';
    } else {
      const previewItem = applyPreprocessTransform(state.preprocessItem, activeMethod.id, state.discipline, state.preprocessQty);
      bodyHtml =
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' +
            renderMaterialThumb(state.preprocessItem.profile, true) +
            '<span>' + aocEscapeHtml(state.preprocessItem.displayName) + ' → ' + aocEscapeHtml(previewItem.displayName) + '</span>' +
          '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-preprocess">' + renderAocIcon('trash', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-filter-row">' + methodBtns + '</div>' +
        '<div class="aoc-filter-row">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="commit-preprocess" data-aoc-slot="primary">入' + aocEscapeHtml(shell.slots.primary.title) + '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="commit-preprocess" data-aoc-slot="secondary">入' + aocEscapeHtml(shell.slots.secondary.title) + '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="produce-preprocess-only">直发基础加工</button>' +
        '</div>';
    }

    $preprocess.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon(prepIconMap[state.discipline] || 'mortar', 14) + ' ' + aocEscapeHtml(shell.preprocessTitle) + '</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      bodyHtml;
  }

  function renderSlotOrb(slotDef, corner) {
    const key = slotDef.key;
    const items = normalizeSlotItems(state.slots[key]);
    const isExpanded = state.expandedSlot === key;
    const isTarget = state.pendingTargetSlot === key;
    const shellForOrb = getDisciplineShell(state.discipline);
    const shortTag = (shellForOrb.slots[key] && shellForOrb.slots[key].orbLabel) || slotDef.title.slice(0, 2);
    const totalUseQty = items.reduce((acc, it) => acc + Math.max(1, parseInt(it.useQty, 10) || 1), 0);

    const cls = 'aoc-slot aoc-slot-orb' +
      (items.length > 0 ? ' aoc-slot-filled' : '') +
      (isTarget ? ' aoc-slot-target' : '') +
      (isExpanded ? ' aoc-slot-expanded' : '');

    let coreHtml = '';
    let leadPrima = 'plain';
    if (items.length === 0) {
      coreHtml = '<span class="aoc-orb-plus">' + renderAocIcon('plus', 15) + '</span>';
    } else if (items.length === 1) {
      const emb = resolveMaterialVisualEmblem(items[0].profile);
      leadPrima = emb.prima;
      coreHtml = '<span class="aoc-orb-glyph aoc-orb-glyph-single" data-aoc-prima="' + emb.prima + '">' +
        renderAocIcon(emb.key, 24) +
      '</span>';
    } else {
      const emb0 = resolveMaterialVisualEmblem(items[0].profile);
      leadPrima = emb0.prima;
      coreHtml = '<span class="aoc-orb-cluster aoc-orb-cluster-' + Math.min(3, items.length) + '">' +
        items.slice(0, 3).map((it) => {
          const emb = resolveMaterialVisualEmblem(it.profile);
          return '<span class="aoc-orb-glyph" data-aoc-prima="' + emb.prima + '">' + renderAocIcon(emb.key, 15) + '</span>';
        }).join('') +
      '</span>';
    }

    const badgeHtml = items.length > 0
      ? '<span class="aoc-orb-count aoc-tabular">' + (totalUseQty > items.length ? totalUseQty : items.length) + '</span>'
      : (slotDef.required ? '<span class="aoc-orb-req-dot" aria-hidden="true"></span>' : '');

    const slotItemAttr = items.length > 0
      ? ' data-aoc-slot-item="' + aocEscapeHtml(items[0].displayName) + '"'
      : '';

    return '<button type="button" class="' + cls + '" data-aoc-corner="' + corner + '" data-aoc-slot="' + key + '" data-aoc-prima="' + leadPrima + '" data-aoc-action="pick-slot"' + slotItemAttr + ' aria-expanded="' + (isExpanded ? 'true' : 'false') + '" aria-label="' + aocEscapeHtml(slotDef.title + '（已装 ' + items.length + '/' + MAX_ITEMS_PER_SLOT + '）') + '">' +
      '<span class="aoc-orb-sphere">' +
        coreHtml +
        badgeHtml +
      '</span>' +
      '<span class="aoc-orb-label">' + aocEscapeHtml(shortTag) + '</span>' +
    '</button>';
  }

  // Shared "one filled slot entry" row used by the desktop stage overlay and the mobile dock tray.
  function renderSlotItemRow(key, item, idx) {
    const prepBadge = item.preprocessMeta && item.preprocessMeta.applied
      ? '<span class="aoc-badge aoc-badge-good">前道·' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>'
      : '';
    const prof = getMaterialProficiency(state.actorGrimoire, item.profile && item.profile.name);
    const profBadge = prof && prof.tier > 0
      ? '<span class="aoc-prof-tag">' + aocEscapeHtml(prof.label) + '</span>'
      : '';
    const stars = (item.profile && Array.isArray(item.profile.stars)) ? item.profile.stars : [];
    const starText = stars.length > 0
      ? stars.map((s) => s.starName).join(' / ')
      : (item.profile && item.profile.domain === 'plain' ? '凡尘原料' : '');
    const occultSub = [starText, item.profile && item.profile.essenceHead].filter(Boolean).join(' · ');

    return '<div class="aoc-slot-chip aoc-orb-item-row" data-aoc-slot="' + key + '" data-aoc-item-idx="' + idx + '" data-aoc-slot-item="' + aocEscapeHtml(item.displayName) + '">' +
      renderMaterialThumb(item.profile, false) +
      '<div class="aoc-orb-item-main">' +
        '<div class="aoc-orb-item-head">' +
          '<span class="aoc-slot-item-name">' + aocEscapeHtml(item.displayName) + '</span>' +
          '<span class="aoc-badge aoc-badge-accent aoc-tabular">' + aocEscapeHtml(item.quality) + '</span>' +
          prepBadge +
          profBadge +
        '</div>' +
        (occultSub ? '<div class="aoc-orb-item-sub">' + aocEscapeHtml(occultSub) + '</div>' : '') +
      '</div>' +
      '<div class="aoc-slot-qty-ctrl">' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="adjust-slot-qty" data-aoc-slot="' + key + '" data-aoc-value="' + idx + ':-1" aria-label="减少一件">' + renderAocIcon('minus', 10) + '</button>' +
        '<span class="aoc-slot-qty-num aoc-tabular">' + (item.useQty || 1) + '</span>' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="adjust-slot-qty" data-aoc-slot="' + key + '" data-aoc-value="' + idx + ':1" aria-label="增加一件">' + renderAocIcon('plus', 10) + '</button>' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="peek-slot" data-aoc-slot="' + key + '" data-aoc-value="' + idx + '" aria-label="查看详情">' + renderAocIcon('loupe', 10) + '</button>' +
        '<button type="button" class="aoc-slot-mini-btn aoc-slot-mini-close" data-aoc-action="remove-slot-item" data-aoc-slot="' + key + '" data-aoc-value="' + idx + '" aria-label="移出材料">' + renderAocIcon('close', 10) + '</button>' +
      '</div>' +
    '</div>';
  }

  // Mobile-only: the drawer header that fuses "which slot am I filling" with "what is already in it",
  // so the player never has to close the sheet to see or edit the four slots.
  function renderMobileSlotDock() {
    if (!$mobileSlotDock) return;
    const shell = getDisciplineShell(state.discipline);
    const slotOrder = ['primary', 'secondary', 'medium', 'catalyst'];
    const active = state.pendingTargetSlot && shell.slots[state.pendingTargetSlot] ? state.pendingTargetSlot : 'primary';
    const items = normalizeSlotItems(state.slots[active]);
    const slotDef = shell.slots[active];

    const tabsHtml = slotOrder.map((sk) => {
      const def = shell.slots[sk];
      const cnt = normalizeSlotItems(state.slots[sk]).length;
      const cls = 'aoc-dock-tab' +
        (sk === active ? ' aoc-active' : '') +
        (def.required && cnt === 0 ? ' aoc-dock-req' : '') +
        (cnt > 0 ? ' aoc-dock-filled' : '');
      return '<button type="button" class="' + cls + '" data-aoc-action="select-drawer-slot" data-aoc-slot="' + sk + '" aria-pressed="' + (sk === active ? 'true' : 'false') + '">' +
        '<span class="aoc-dock-tab-name">' + aocEscapeHtml(def.title) + '</span>' +
        '<span class="aoc-dock-tab-num aoc-tabular">' + cnt + '</span>' +
      '</button>';
    }).join('');

    const trayHtml = items.length === 0
      ? '<div class="aoc-dock-tray-empty">点选下方原料直接投入【' + aocEscapeHtml(slotDef.title) + '】· 同槽可混投 ' + MAX_ITEMS_PER_SLOT + ' 种</div>'
      : '<div class="aoc-dock-tray-list">' + items.map((item, idx) => renderSlotItemRow(active, item, idx)).join('') + '</div>';

    $mobileSlotDock.innerHTML =
      '<div class="aoc-dock-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('drawer', 13) + ' 配料素材匣 <span class="aoc-muted aoc-tabular">(' + state.inventory.length + ')</span></span>' +
        '<span class="aoc-dock-head-actions">' +
          (items.length > 0
            ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + active + '">' + renderAocIcon('trash', 12) + ' 清空本槽</button>'
            : '') +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="close-drawer">' + renderAocIcon('check', 13) + ' 完成</button>' +
        '</span>' +
      '</div>' +
      '<div class="aoc-dock-tabs">' + tabsHtml + '</div>' +
      '<div class="aoc-mobile-slot-tray" data-aoc-role="mobile-slot-tray" data-aoc-slot="' + active + '">' + trayHtml + '</div>';
  }

  function renderExpandedSlotPanel(shell) {
    const key = state.expandedSlot;
    if (!key || !shell.slots[key] || isMobileViewport()) {
      state.lastRenderedExpandedSlot = null;
      return '';
    }
    const shouldAnimate = state.lastRenderedExpandedSlot !== key;
    state.lastRenderedExpandedSlot = key;
    const slotDef = shell.slots[key];
    const items = normalizeSlotItems(state.slots[key]);
    const slotOrder = ['primary', 'secondary', 'medium', 'catalyst'];

    const tabsHtml = slotOrder.map((sk) => {
      const def = shell.slots[sk];
      const cnt = normalizeSlotItems(state.slots[sk]).length;
      const act = sk === key ? ' aoc-active' : '';
      return '<button type="button" class="aoc-orb-panel-tab' + act + '" data-aoc-action="expand-slot" data-aoc-slot="' + sk + '">' +
        '<span>' + aocEscapeHtml(def.title) + '</span>' +
        '<span class="aoc-orb-tab-num aoc-tabular">' + cnt + '</span>' +
      '</button>';
    }).join('');

    let bodyHtml = '';
    if (items.length === 0) {
      bodyHtml =
        '<div class="aoc-orb-panel-empty">' +
          '<div class="aoc-orb-panel-empty-icon">' + renderAocIcon('plus', 18) + '</div>' +
          '<div class="aoc-orb-panel-empty-title">' + aocEscapeHtml(slotDef.title) + ' 尚未投入原料</div>' +
          '<div class="aoc-muted">' + aocEscapeHtml(slotDef.hint) + ' · 支持同槽混投最多 ' + MAX_ITEMS_PER_SLOT + ' 种材料，点击左侧素材匣或直接拖入此处</div>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active aoc-mobile-only" data-aoc-action="open-drawer">' +
            renderAocIcon('drawer', 12) + ' 打开素材匣选材' +
          '</button>' +
        '</div>';
    } else {
      bodyHtml = '<div class="aoc-orb-panel-list">' +
        items.map((item, idx) => renderSlotItemRow(key, item, idx)).join('') +
      '</div>';
    }

    return '<div class="aoc-slot aoc-slot-stage-panel' + (shouldAnimate ? ' aoc-panel-entering' : '') + '" data-aoc-role="slot-stage-panel" data-aoc-slot="' + key + '">' +
      '<div class="aoc-orb-panel-head">' +
        '<div class="aoc-orb-panel-tabs">' + tabsHtml + '</div>' +
        '<div class="aoc-orb-panel-actions">' +
          (items.length > 0
            ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + key + '" aria-label="清空本槽">' + renderAocIcon('trash', 11) + ' 清空</button>'
            : '') +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="collapse-slot" aria-label="收起悬浮槽">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="aoc-orb-panel-body">' + bodyHtml + '</div>' +
      '<div class="aoc-orb-panel-foot">' +
        '<span class="aoc-muted">当前装填 ' + items.length + '/' + MAX_ITEMS_PER_SLOT + ' · 左侧点选或拖入原料可继续追加</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="collapse-slot">收起回星盘</button>' +
      '</div>' +
    '</div>';
  }

  function renderBlueprintPopover() {
    const shell = getDisciplineShell(state.discipline);
    const bps = Array.isArray(state.blueprints) ? state.blueprints : [];
    const selfRecipes = (state.actorGrimoire && Array.isArray(state.actorGrimoire.recipes)) ? state.actorGrimoire.recipes : [];
    const totalCount = bps.length + selfRecipes.length;

    if (totalCount > 0) {
      $bpPillSlot.innerHTML =
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-bp-pill" data-aoc-action="toggle-bp-popover" title="查看背包图纸与角色' + aocEscapeHtml(shell.selfRecipeLabel) + '簿">' +
          renderAocIcon('book', 12) + ' ' + aocEscapeHtml(shell.grimoirePillLabel) + '(' + totalCount + ')' +
        '</button>';
    } else {
      $bpPillSlot.innerHTML = '';
      state.blueprintPopoverOpen = false;
    }

    $bpPopover.classList.toggle('aoc-visible', Boolean(state.blueprintPopoverOpen && totalCount > 0));
    if (!state.blueprintPopoverOpen || totalCount === 0) return;

    const activeTab = (state.grimoireTab === 'recipes' && selfRecipes.length > 0) || bps.length === 0 ? 'recipes' : 'blueprints';

    let bodyHtml = '';
    if (activeTab === 'blueprints') {
      bodyHtml = bps.length > 0
        ? bps.map((bp, idx) => {
            const matHint = bp.mentionedMaterials && bp.mentionedMaterials.length > 0
              ? '<div class="aoc-muted">提及原料：' + aocEscapeHtml(bp.mentionedMaterials.join(' · ')) + '</div>'
              : '';
            return '<div class="aoc-bp-card">' +
              '<div class="aoc-bp-card-head">' +
                '<span class="aoc-bp-card-title">' + aocEscapeHtml(bp.name) + ' <span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(bp.quality) + '</span></span>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="apply-blueprint" data-aoc-value="' + idx + '">套用目标</button>' +
              '</div>' +
              (bp.summary ? '<div class="aoc-bp-card-summary">' + aocEscapeHtml(bp.summary) + '</div>' : '') +
              matHint +
            '</div>';
          }).join('')
        : '<div class="aoc-muted">背包暂无标准生产图纸。</div>';
    } else {
      bodyHtml = selfRecipes.length > 0
        ? selfRecipes.map((rec) => {
            const badgeHtml = rec.status === 'verified'
              ? '<span class="aoc-badge aoc-badge-good">已认证 · 可批量</span>'
              : '<span class="aoc-badge">待验证（成器入包自动转正）</span>';
            const snap = rec.slotsSnapshot || {};
            const flatMats = ['primary', 'secondary', 'medium', 'catalyst'].reduce((acc, sk) => {
              const arr = Array.isArray(snap[sk]) ? snap[sk] : [];
              for (let k = 0; k < arr.length; k++) acc.push((arr[k].displayName || arr[k].name) + '×' + (arr[k].useQty || 1));
              return acc;
            }, []);
            const matSummary = flatMats.join(' + ');
            return '<div class="aoc-bp-card">' +
              '<div class="aoc-bp-card-head">' +
                '<span class="aoc-bp-card-title">' + aocEscapeHtml(rec.targetName) + ' ' + badgeHtml + '</span>' +
                '<span class="aoc-inv-top-right">' +
                  '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="apply-self-recipe" data-aoc-value="' + aocEscapeHtml(rec.id) + '">一键装填</button>' +
                  '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="delete-self-recipe" data-aoc-value="' + aocEscapeHtml(rec.id) + '" aria-label="删除' + aocEscapeHtml(shell.selfRecipeLabel) + '">' + renderAocIcon('trash', 11) + '</button>' +
                '</span>' +
              '</div>' +
              '<div class="aoc-muted">' + aocEscapeHtml(matSummary) + '</div>' +
            '</div>';
          }).join('')
        : '<div class="aoc-muted">尚无' + aocEscapeHtml(shell.selfRecipeLabel) + '，发起一次生产后自动记入本角色手札。</div>';
    }

    $bpPopover.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<div class="aoc-grimoire-tabs">' +
          '<button type="button" class="aoc-btn aoc-btn-sm' + (activeTab === 'blueprints' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-grimoire-tab" data-aoc-value="blueprints">背包图纸(' + bps.length + ')</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm' + (activeTab === 'recipes' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-grimoire-tab" data-aoc-value="recipes">' + aocEscapeHtml(shell.selfRecipeLabel) + '(' + selfRecipes.length + ')</button>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      bodyHtml;
  }

  function patchAstrolabeSvg($wrap, model) {
    if (!$wrap || !model) return;
    const $svg = $wrap.querySelector('.aoc-astrolabe-svg');
    if (!$svg) return;

    const prevDepth = Number($svg.getAttribute('data-aoc-stage-depth') || 0);
    const nextDepth = model.activeDepth;
    const prefersReduced = typeof win.matchMedia === 'function' &&
      win.matchMedia('(prefers-reduced-motion: reduce)').matches;

    $wrap.setAttribute('data-aoc-stage-state', model.visualState);
    const attrKeys = Object.keys(model.rootAttrs);
    for (let i = 0; i < attrKeys.length; i++) {
      $svg.setAttribute(attrKeys[i], model.rootAttrs[attrKeys[i]]);
    }

    if ($svg._aocDefsSig !== model.defsSig) {
      const $defs = $svg.querySelector('defs');
      if ($defs) $defs.innerHTML = model.defsInnerHtml;
      $svg._aocDefsSig = model.defsSig;
    }

    const layerKeys = AST_LAYER_KEYS;
    for (let i = 0; i < layerKeys.length; i++) {
      const key = layerKeys[i];
      const spec = model.layers[key];
      const $layer = $svg.querySelector('[data-aoc-layer="' + key + '"]');
      if (!$layer || !spec) continue;

      if ($layer._aocSig !== spec.signature) {
        if (key === 'rank0' && typeof spec.dialInnerHtml === 'string') {
          const $dialNode = $layer.querySelector('.aoc-astrolabe-dial');
          if ($dialNode) $dialNode.innerHTML = spec.dialInnerHtml;
          else {
            const $body = $layer.querySelector('[data-aoc-layer-body="' + key + '"]');
            if ($body) $body.innerHTML = spec.bodyHtml;
          }
        } else {
          const $body = $layer.querySelector('[data-aoc-layer-body="' + key + '"]');
          if ($body) $body.innerHTML = spec.bodyHtml;
        }
        $layer._aocSig = spec.signature;
      }

      $layer.setAttribute('opacity', spec.opacity);
      $layer.setAttribute('data-aoc-dof-diff', String(spec.dofDiff || 0));

      const prevDiff = Number($layer._aocPrevDiff || 0);
      const nextDiff = Number(spec.dofDiff || 0);
      if ($layer._aocFilterTimer) {
        clearTimeout($layer._aocFilterTimer);
        $layer._aocFilterTimer = null;
      }
      if (!prefersReduced && nextDiff > prevDiff && spec.filterUrl) {
        $layer._aocFilterTimer = setTimeout(() => {
          $layer._aocFilterTimer = null;
          if ($layer.isConnected) $layer.setAttribute('filter', spec.filterUrl);
        }, 140);
      } else if (spec.filterUrl) {
        $layer.setAttribute('filter', spec.filterUrl);
      } else {
        $layer.removeAttribute('filter');
      }
      $layer._aocPrevDiff = nextDiff;

      if (!prefersReduced && nextDepth !== prevDepth && spec.rank !== null) {
        $layer.classList.remove('is-awakening', 'is-refocusing');
        if (nextDepth > prevDepth && spec.rank === nextDepth) {
          void $layer.getBoundingClientRect();
          $layer.classList.add('is-awakening');
        } else if (nextDepth < prevDepth && spec.rank === nextDepth) {
          void $layer.getBoundingClientRect();
          $layer.classList.add('is-refocusing');
        }
      }
    }

    const $dial = $svg.querySelector('.aoc-astrolabe-dial');
    if ($dial) $dial.style.transform = 'rotate(' + model.dialRotateDeg + 'deg)';
    const $bary = $svg.querySelector('.aoc-bary-carrier');
    if ($bary && model.barycenter) {
      $bary.style.transform = 'translate(' + model.barycenter.bx + 'px, ' + model.barycenter.by + 'px)';
    }
  }

  function renderArenaAndTargetBar(reaction, composed, skyModel) {
    const shell = getDisciplineShell(state.discipline);
    const stageState = resolveStageVisualState(reaction);
    const bb = composed.blackbox;
    const stageModel = buildDisciplineStageModel(state.discipline, reaction, state.slots, {
      alchemySolvent: getCurrentTechnique().id,
      craftTechnique: getCurrentTechnique(),
      craftTechniques: state.craftTechniques,
      skyModel
    });

    const rawVesselHex = bb.vesselHex || '#6eb5c0';
    $shell.style.setProperty('--aoc-vessel-hue', resolveThemeAwareHue(rawVesselHex, state.theme) || '#6eb5c0');
    $shell.style.setProperty('--aoc-vessel-glow', hexToRgbaGlow(rawVesselHex, state.theme === 'parchment' ? 0.22 : 0.28));

    $arena.classList.toggle('aoc-arena-has-expanded', Boolean(state.expandedSlot));

    const orbSpecs = [
      { key: 'primary', html: renderSlotOrb(shell.slots.primary, 'tl') },
      { key: 'secondary', html: renderSlotOrb(shell.slots.secondary, 'tr') },
      { key: 'medium', html: renderSlotOrb(shell.slots.medium, 'bl') },
      { key: 'catalyst', html: renderSlotOrb(shell.slots.catalyst, 'br') }
    ];
    const panelHtml = renderExpandedSlotPanel(shell);

    const existingWrap = $arena.querySelector('.aoc-stage-wrap');
    if (!existingWrap) {
      $arena.innerHTML =
        orbSpecs[0].html +
        orbSpecs[1].html +
        '<div class="aoc-stage-center">' +
          '<div class="aoc-stage-wrap" data-aoc-stage-state="' + stageState + '">' +
            '<div class="aoc-stage-aura"></div>' +
            renderDisciplineStageSvg(state.discipline, reaction, state.slots, {
              alchemySolvent: getCurrentTechnique().id,
              craftTechnique: getCurrentTechnique(),
              craftTechniques: state.craftTechniques,
              skyModel
            }) +
          '</div>' +
        '</div>' +
        orbSpecs[2].html +
        orbSpecs[3].html +
        panelHtml;
      const mountedSvg = $arena.querySelector('.aoc-astrolabe-svg');
      if (mountedSvg) {
        mountedSvg._aocDefsSig = stageModel.defsSig;
        AST_LAYER_KEYS.forEach((k) => {
          const $l = mountedSvg.querySelector('[data-aoc-layer="' + k + '"]');
          if ($l && stageModel.layers[k]) {
            $l._aocSig = stageModel.layers[k].signature;
            $l._aocPrevDiff = Number(stageModel.layers[k].dofDiff || 0);
          }
        });
      }
      $arena._aocOrbCache = {
        primary: orbSpecs[0].html,
        secondary: orbSpecs[1].html,
        medium: orbSpecs[2].html,
        catalyst: orbSpecs[3].html
      };
      $arena._aocPanelCache = panelHtml;
    } else {
      // Patch corner orbs in-place without destroying the persistent astrolabe SVG timeline
      const cache = $arena._aocOrbCache || {};
      for (let i = 0; i < orbSpecs.length; i++) {
        const sp = orbSpecs[i];
        if (cache[sp.key] !== sp.html) {
          const oldOrb = $arena.querySelector('.aoc-slot-orb[data-aoc-slot="' + sp.key + '"]');
          if (oldOrb) {
            const tpl = doc.createElement('div');
            tpl.innerHTML = sp.html;
            if (tpl.firstElementChild) oldOrb.replaceWith(tpl.firstElementChild);
          }
          cache[sp.key] = sp.html;
        }
      }
      $arena._aocOrbCache = cache;

      // Patch expanded stage overlay without touching central SVG
      if ($arena._aocPanelCache !== panelHtml) {
        const oldPanel = $arena.querySelector('.aoc-slot-stage-panel');
        if (!panelHtml) {
          if (oldPanel) oldPanel.remove();
        } else {
          const tpl = doc.createElement('div');
          tpl.innerHTML = panelHtml;
          const nextPanel = tpl.firstElementChild;
          if (nextPanel) {
            if (oldPanel) oldPanel.replaceWith(nextPanel);
            else $arena.appendChild(nextPanel);
          }
        }
        $arena._aocPanelCache = panelHtml;
      }

      // Keyed in-place patch of the 5-layer living astrolabe SVG
      patchAstrolabeSvg(existingWrap, stageModel);
    }

    if ($stageCaption) {
      $stageCaption.innerHTML =
        '<span class="aoc-vessel-dot"></span>' +
        '<span>' + aocEscapeHtml(shell.vesselStatusTitle + ' · ' + bb.vesselColorName) + '</span>' +
        '<span class="aoc-muted">' + aocEscapeHtml(bb.thermalState) + '</span>';
    }
    if ($solventSwitch) {
      const sw = shell.techniqueSwitch;
      const tech = getCurrentTechnique();
      const isRight = isTechniqueRight(tech);
      const sig = state.discipline + '|' + sw.inputAttr + '|' + tech.id;
      if ($solventSwitch._aocTechSig !== sig) {
        $solventSwitch._aocTechSig = sig;
        $solventSwitch.setAttribute('data-aoc-input', sw.inputAttr);
        $solventSwitch.setAttribute('aria-label', sw.ariaLabel);
        $solventSwitch.innerHTML =
          '<span class="aoc-solvent-thumb" aria-hidden="true"></span>' +
          '<span class="aoc-solvent-opt aoc-solvent-water">' + renderAocIcon(sw.left.icon, 12) + ' ' + aocEscapeHtml(sw.left.short) + '</span>' +
          '<span class="aoc-solvent-opt aoc-solvent-oil">' + renderAocIcon(sw.right.icon, 12) + ' ' + aocEscapeHtml(sw.right.short) + '</span>';
      }
      $solventSwitch.classList.remove('aoc-hidden');
      $solventSwitch.classList.toggle('is-oil', isRight);
      $solventSwitch.setAttribute('aria-checked', isRight ? 'true' : 'false');
    }

    // Target bar controls
    $tierToggle.innerHTML =
      '<button type="button" class="' + (state.craftTier === 'semi' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="semi">半成品</button>' +
      '<button type="button" class="' + (state.craftTier === 'final' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="final">成品</button>';
    syncTargetNameControls(shell, false);
    const hasBp = Boolean(state.hasBlueprint);
    $blueprintSwitch.setAttribute('aria-checked', hasBp ? 'true' : 'false');
    $blueprintSwitch.classList.toggle('is-on', hasBp);

    const alerts = [];
    const allocations = computeSlotAllocations(state.inventory, state);
    if (allocations.hasShortage) {
      const shortageDesc = allocations.overAllocatedItems
        .map((it) => '「' + it.displayName + '」需 ' + it.allocatedCount + ' 份但仅有 ' + it.totalCount + ' 份')
        .join('；');
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="stock-shortage">' + renderAocIcon('warning', 13) + '<span>库存余量不足：' + aocEscapeHtml(shortageDesc) + '，请调低制作份数或调整槽位。</span></div>');
    }
    if (reaction.downgradeWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="same-quality">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.downgradeWarning) + '</span></div>');
    }
    if (reaction.controlledLicenseWarning) {
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="controlled">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.controlledLicenseWarning) + '</span></div>');
    }
    if (reaction.blueprintWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="blueprint">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.blueprintWarning) + '</span></div>');
    }
    $warningsArea.innerHTML = alerts.join('');
  }

  function renderPreviewRail(reaction, composed) {
    const isOpen = state.revealMode === 'open';
    const tp = reaction.triPrima;
    const bb = composed.blackbox;

    const sPct = Math.round((tp.ratios.sulfur || 0) * 100);
    const mPct = Math.round((tp.ratios.mercury || 0) * 100);
    const lPct = Math.round((tp.ratios.salt || 0) * 100);

    // Liquid heights: minimal 8% shimmer when ready so tubes feel alive, 0% when idle
    const sH = reaction.ready ? Math.max(sPct > 0 ? 10 : 4, sPct) : 6;
    const mH = reaction.ready ? Math.max(mPct > 0 ? 10 : 4, mPct) : 6;
    const lH = reaction.ready ? Math.max(lPct > 0 ? 10 : 4, lPct) : 6;

    $preview.setAttribute('data-aoc-preview-mode', state.revealMode);
    $preview.classList.toggle('aoc-preview-drawer-open', Boolean(state.previewDrawerOpen));

    const previewShell = getDisciplineShell(state.discipline);
    const triSub = previewShell.triPrimaSub || {};
    const mobileCloseBtnHtml =
      '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="close-preview-drawer">' +
        renderAocIcon('close', 13) + ' 收起' +
      '</button>';

    const headHtml = isOpen
      ? '<div class="aoc-preview-head">' +
          '<div class="aoc-preview-head-main">' +
            '<span class="aoc-preview-title">' + renderAocIcon('eyeOpen', 13) + ' 明牌算子与 DC 修正解析</span>' +
            '<span class="aoc-badge' + (tp.inGoldenMercuryBand ? ' aoc-badge-good' : '') + '">' +
              (reaction.mutationMeta && reaction.mutationMeta.name ? aocEscapeHtml(reaction.mutationMeta.name) : (tp.inGoldenMercuryBand ? aocEscapeHtml(previewShell.goldenBandTitle) : '三原素分布')) +
            '</span>' +
          '</div>' +
          mobileCloseBtnHtml +
        '</div>'
      : '<div class="aoc-preview-head">' +
          '<div class="aoc-preview-head-main">' +
            '<span class="aoc-preview-title">' + renderAocIcon('eyeClosed', 13) + ' ' + aocEscapeHtml(previewShell.blackboxWindowTitle) + '</span>' +
            '<span class="aoc-badge">盲测态</span>' +
          '</div>' +
          mobileCloseBtnHtml +
        '</div>';

    const gaugesHtml =
      '<div class="aoc-gauges-rail">' +
        '<div class="aoc-gauge-col" data-aoc-prima="sulfur">' +
          '<span class="aoc-gauge-val">' + (isOpen ? sPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-s" style="--aoc-liq-fill:' + sH + '%;height:' + sH + '%;"></div></div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('sulfur', 11) + (isOpen ? ' 硫 S' : ' 硫') + '</span>' +
            (isOpen && triSub.sulfur ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.sulfur) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="aoc-gauge-col" data-aoc-prima="mercury">' +
          '<span class="aoc-gauge-val">' + (isOpen ? mPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube">' +
            (isOpen ? '<div class="aoc-gauge-golden-band" title="25%-50% ' + aocEscapeHtml(previewShell.goldenBandTitle) + '区间"></div>' : '') +
            '<div class="aoc-gauge-liquid aoc-liq-m" style="--aoc-liq-fill:' + mH + '%;height:' + mH + '%;"></div>' +
          '</div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('mercuryPrima', 11) + (isOpen ? ' 汞 M' : ' 汞') + '</span>' +
            (isOpen && triSub.mercury ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.mercury) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="aoc-gauge-col" data-aoc-prima="salt">' +
          '<span class="aoc-gauge-val">' + (isOpen ? lPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-l" style="--aoc-liq-fill:' + lH + '%;height:' + lH + '%;"></div></div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('salt', 11) + (isOpen ? ' 盐 L' : ' 盐') + '</span>' +
            (isOpen && triSub.salt ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.salt) + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    const vol = Number(reaction.volatility) || 0;
    const volDots = [1, 2, 3, 4, 5].map((n) => {
      const cls = n <= vol ? (vol >= 4 ? ' is-hot' : ' is-lit') : '';
      return '<span class="aoc-vol-dot' + cls + '"></span>';
    }).join('');
    const volMeterHtml =
      '<div class="aoc-vol-meter" title="' + aocEscapeHtml(previewShell.volHintTitle) + '">' +
        '<span>' + renderAocIcon('flame', 11) + ' ' + aocEscapeHtml(bb.volatilityLabel || '平缓可控') + '</span>' +
        '<span class="aoc-vol-dots" aria-hidden="true">' + volDots + '</span>' +
      '</div>';

    const polarMasterySuffix = isOpen && reaction.polarization && Number(reaction.polarization.masteryShift)
      ? ' · 精益线 ' + reaction.polarization.masteryShift
      : '';
    const polarHtml = reaction.polarization
      ? '<div class="aoc-polar-banner" data-aoc-role="polarization-banner">' +
          renderAocIcon('crown', 13) +
          '<span><strong>' + aocEscapeHtml(reaction.polarization.name) + '</strong>' +
            (isOpen
              ? ' · ' + aocEscapeHtml(reaction.polarization.rangeAdvice + polarMasterySuffix)
              : ' · 单极星芒高悬') +
          '</span>' +
        '</div>'
      : '';

    let bottomHtml = '';
    if (!isOpen) {
      const fragsHtml = (bb.fragments || []).map((f) => '<span class="aoc-fragment">' + aocEscapeHtml(f) + '</span>').join('');
      bottomHtml =
        volMeterHtml +
        polarHtml +
        '<div class="aoc-thermo-wrap">' +
          '<div class="aoc-thermo-bar" title="' + aocEscapeHtml(previewShell.thermoHintTitle) + '"><div class="aoc-thermo-fill" style="width:' + bb.thermalLevel + '%;"></div></div>' +
          '<div class="aoc-fragment-list">' + fragsHtml + '</div>' +
          (reaction.ready && bb.lossSensory ? '<div class="aoc-muted" style="font-size:10.5px;line-height:1.35;">' + aocEscapeHtml(bb.lossSensory) + '</div>' : '') +
        '</div>';
    } else {
      const dcMod = Number(reaction.dcMod) || 0;
      const dcBigText = dcMod < 0
        ? '配伍 ' + formatDcMod(dcMod) + '（增益）'
        : (dcMod > 0 ? '配伍 ' + formatDcMod(dcMod) + '（增难）' : '配伍 DC ±0');
      const formatSignedDelta = (n) => {
        const v = Number(n) || 0;
        return v > 0 ? '+' + v : (v < 0 ? String(v) : '±0');
      };
      const bd = reaction.ready ? reaction.dcBreakdown : null;
      let breakdownSubHtml = '';
      if (bd) {
        const parts = ['仪式 ' + formatSignedDelta(bd.ritualDcMod)];
        if (bd.abTameDc) parts.push('驯主材 -' + bd.abTameDc);
        if (bd.auxCalibratedExemptDc) parts.push('免辅媒 -' + bd.auxCalibratedExemptDc);
        if (Array.isArray(bd.auxUncalibratedSlots) && bd.auxUncalibratedSlots.length) {
          const pctText = bd.auxUncalibratedSlots.map((s) => s.exemptPercent + '%').join('/');
          parts.push('未标辅媒免 ' + pctText);
        }
        if (bd.floorAdjustmentDc) parts.push('保底回补 +' + bd.floorAdjustmentDc);
        breakdownSubHtml = '<span class="aoc-bonus-sub" data-aoc-role="open-dc-breakdown">' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
      bottomHtml =
        volMeterHtml +
        polarHtml +
        '<div class="aoc-open-bonus-card" data-aoc-role="open-bonus-banner" data-aoc-dcmod="' + dcMod + '">' +
          '<span class="aoc-bonus-big">' + aocEscapeHtml(dcBigText) + '</span>' +
          '<span class="aoc-bonus-sub">原版基准 DC ' + reaction.baseDc + ' · 含材最终保底 ≥' + reaction.dcFloor + '</span>' +
          breakdownSubHtml +
          (reaction.directedSubstate ? '<span class="aoc-bonus-sub">' + aocEscapeHtml(reaction.directedSubstate.label) + '</span>' : '') +
          (reaction.clampNote ? '<span class="aoc-bonus-sub">' + aocEscapeHtml(reaction.clampNote) + '</span>' : '') +
        '</div>';
    }

    $preview.innerHTML = headHtml + gaugesHtml + bottomHtml;
  }

  function renderInspectorDrawer(reaction, composed, actionText) {
    $inspector.classList.toggle('aoc-visible', Boolean(state.inspectorOpen));
    if (!state.inspectorOpen) return;

    const isOpen = state.revealMode === 'open';
    const bb = composed.blackbox;

    if (!isOpen) {
      $inspector.innerHTML =
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' + renderAocIcon('eyeClosed', 14) + ' ' + aocEscapeHtml(getDisciplineShell(state.discipline).inspectorBlackboxTitle) + '</span>' +
          '<div class="aoc-filter-row">' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="set-reveal" data-aoc-value="open">' + renderAocIcon('eyeOpen', 12) + ' 切换明牌查看算子</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-riddle-box">' +
          '<div>' + aocEscapeHtml(bb.sensoryVisual) + '</div>' +
          '<div class="aoc-muted" style="margin-top:4px;">' + aocEscapeHtml(bb.balanceHint + ' ' + bb.skyWhisper + ' ' + (bb.lossSensory || '')) + '</div>' +
        '</div>';
      return;
    }

    const opRowsHtml = reaction.allModifiers.length > 0
      ? reaction.allModifiers.map((op) => {
          const badgeCls = op.delta < 0 ? 'aoc-badge-good' : (op.delta > 0 ? 'aoc-badge-danger' : 'aoc-badge-accent');
          return '<div class="aoc-op-item">' +
            '<div class="aoc-op-top"><span>' + aocEscapeHtml(op.name) + '</span><span class="aoc-badge ' + badgeCls + '">' + aocEscapeHtml(formatDcModLabel(op.delta)) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(op.detail) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="aoc-muted">当前未触发特殊神秘学配伍算子（DC ±0）。</div>';

    let ledgerRowsHtml = '';
    if (reaction.ready && reaction.dcBreakdown) {
      const bd = reaction.dcBreakdown;
      const formatSignedDelta = (n) => {
        const v = Number(n) || 0;
        return v > 0 ? '+' + v : (v < 0 ? String(v) : '±0');
      };
      const summaryParts = [
        '星轨仪式 ' + formatSignedDelta(bd.ritualDcMod) + (bd.backlashDc ? '（含反噬 +' + bd.backlashDc + '）' : ''),
        '驯主副材 ' + (bd.abTameDc ? '-' + bd.abTameDc : '±0'),
        '已标辅媒免阻 ' + (bd.auxCalibratedExemptDc ? '-' + bd.auxCalibratedExemptDc : '±0')
      ];
      if (bd.floorAdjustmentDc) summaryParts.push('保底回补 +' + bd.floorAdjustmentDc);
      summaryParts.push('含材最终保底 ≥' + reaction.dcFloor);
      const dcBadgeCls = reaction.dcMod < 0 ? 'aoc-badge-good' : (reaction.dcMod > 0 ? 'aoc-badge-danger' : 'aoc-badge-accent');
      const rows = [
        '<div class="aoc-op-item" data-aoc-ledger="dc-summary">' +
          '<div class="aoc-op-top"><span>阶位驯材与配伍总账（' + aocEscapeHtml(reaction.effectiveQuality || '普通') + '）</span>' +
            '<span class="aoc-badge ' + dcBadgeCls + '">' + aocEscapeHtml(formatDcModLabel(reaction.dcMod)) + '</span></div>' +
          '<div class="aoc-muted">' + aocEscapeHtml(summaryParts.join(' · ')) + '</div>' +
        '</div>'
      ];
      if (Array.isArray(bd.auxUncalibratedSlots) && bd.auxUncalibratedSlots.length) {
        const auxLabels = bd.auxUncalibratedSlots.map(({ slotKey, slotIndex, exemptPercent }) => {
          const entry = (reaction.entries || []).find((c) => c.slotKey === slotKey && c.slotIndex === slotIndex);
          const item = entry && entry.item;
          const label = entry
            ? entry.slotLabel + '[' + (item.displayName || item.profile.name) + '(' + (item.quality || '普通') + ')]'
            : (slotKey === 'medium' ? '中和辅媒' : '引星辅媒') + '[未命名材料]';
          return label + ' 免计 ' + exemptPercent + '%（计余下 ' + (100 - exemptPercent) + '%）';
        });
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="aux-uncalibrated">' +
            '<div class="aoc-op-top"><span>未标定辅媒顺应免阻</span><span class="aoc-badge aoc-badge-good">按项折免</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(auxLabels.join('；') + '；独立结算不并入总账。') + '</div>' +
          '</div>'
        );
      }
      const ms = reaction.masteryShifts || {};
      const totalMastery = (Number(ms.polarization) || 0) + (Number(ms.refinement) || 0);
      if (totalMastery < 0) {
        const msParts = [];
        if (ms.polarization) msParts.push('极端偏科 ' + ms.polarization);
        if (ms.refinement) msParts.push('半成品提纯 ' + ms.refinement);
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="mastery-shift">' +
            '<div class="aoc-op-top"><span>高阶精益线迁移</span><span class="aoc-badge aoc-badge-good">' + aocEscapeHtml('精益线 ' + totalMastery) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(msParts.join(' · ') + '（不改变成败基础 DC）') + '</div>' +
          '</div>'
        );
      }
      const natOne = reaction.protection && reaction.protection.naturalOne;
      if (natOne) {
        const protBadge = natOne.rerollOnce ? '重骰 + 保核' : '守恒保核';
        const protDetail = '守恒星辰[' + natOne.starName + ']护持：d20=1 时' +
          (natOne.rerollOnce ? '可重骰一次，若仍大失败则' : '') + '主副核心材料最多损毁一半。';
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="protection">' +
            '<div class="aoc-op-top"><span>稳态守恒契约</span><span class="aoc-badge aoc-badge-good">' + aocEscapeHtml(protBadge) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(protDetail) + '</div>' +
          '</div>'
        );
      }
      if (reaction.inscriptionAnchor) {
        const anchor = reaction.inscriptionAnchor;
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="inscription-anchor">' +
            '<div class="aoc-op-top"><span>微弱法则 / 铭文锚定</span><span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(anchor.starName) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(anchor.domain + '（仅在检定成功或达精益线时生效）') + '</div>' +
          '</div>'
        );
      }
      ledgerRowsHtml = rows.join('');
    }

    $inspector.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('sliders', 14) + ' 明牌算子明细与行动文本预览</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      '<div class="aoc-inspector-grid">' +
        '<div class="aoc-op-list">' +
          opRowsHtml +
          ledgerRowsHtml +
          (composed.riddle && composed.riddle.fullText
            ? '<div class="aoc-riddle-box">' + aocEscapeHtml(composed.riddle.fullText) + '</div>'
            : '') +
        '</div>' +
        '<div>' +
          (actionText
            ? '<pre class="aoc-pre-preview">' + aocEscapeHtml(actionText) + '</pre>'
            : '<div class="aoc-muted">请至少填入主材与副材以生成行动文本预览。</div>') +
        '</div>' +
      '</div>';
  }

  function renderFooter(reaction, composed) {
    const shell = getDisciplineShell(state.discipline);
    const bb = composed.blackbox;
    let confirmHtml = '';
    if (state.pendingConfirm) {
      confirmHtml =
        '<div class="aoc-confirm-strip" data-aoc-role="overwrite-confirm">' +
          '<div class="aoc-confirm-text">' +
            '<strong>输入框已有草稿：</strong>「' + aocEscapeHtml(state.pendingConfirm.existingPreview) + '」' +
          '</div>' +
          '<div class="aoc-confirm-btns">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="confirm-append">追加到末尾</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-replace">替换现有内容</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-copy">仅复制到剪贴板</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="confirm-cancel">取消</button>' +
          '</div>' +
        '</div>';
    }

    const allocations = computeSlotAllocations(state.inventory, state);
    const whisperMsg = state.statusMessage || (reaction.ready ? bb.sensoryVisual : bb.balanceHint);
    const canProduce = Boolean(reaction.canProduce) && !allocations.hasShortage;

    $footer.innerHTML =
      confirmHtml +
      '<div class="aoc-footer-main">' +
        '<div class="aoc-whisper-strip">' +
          renderAocIcon('spark', 13) +
          '<span class="aoc-whisper-text" data-aoc-role="status-msg" title="' + aocEscapeHtml(whisperMsg) + '">' + aocEscapeHtml(whisperMsg) + '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-mobile-only' + (state.previewDrawerOpen ? ' aoc-btn-active' : '') + '" data-aoc-action="toggle-preview-drawer" title="展开三原素与状态视窗">' +
            renderAocIcon('mercuryPrima', 12) + ' 三原素' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector" title="展开算子明细与行动文本预览">' +
            renderAocIcon(state.inspectorOpen ? 'chevronDown' : 'chevronUp', 12) + ' 明细' +
          '</button>' +
        '</div>' +
        '<div class="aoc-footer-actions">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="open-drawer">' +
            renderAocIcon('drawer', 13) + ' 素材匣(' + state.inventory.length + ')' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="copy-action"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('copy', 13) + ' 复制' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-primary" data-aoc-action="produce"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('spark', 14) + ' ' + aocEscapeHtml(shell.produceLabel) +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function syncSheetClass() {
    if (!$shell) return;
    $shell.classList.toggle('aoc-has-sheet', Boolean(state.drawerOpen || state.previewDrawerOpen || state.inspectorOpen));
  }

  function renderAll() {
    overlay.classList.toggle('aoc-open', Boolean(state.open));
    overlay.style.setProperty('--aoc-font-scale', String(state.fontScale));
    applyWindowRect();
    overlay.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
    overlay.classList.add('aoc-theme-' + state.theme);
    overlay.setAttribute('data-aoc-theme', state.theme);
    const { skyContext, skyModel, reaction, composed, actionText } = computeCurrentReaction();
    state.lastSkyModel = skyModel;
    if (state.expandedSlot && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
      hideAstroTip(true);
    }
    renderHeader(skyContext, reaction, skyModel);
    renderSkyPopover(skyContext, skyModel);
    renderSettingsPopover();
    renderInventory();
    syncSheetClass();
    renderStepper(reaction);
    renderPreprocessPopover();
    renderArenaAndTargetBar(reaction, composed, skyModel);
    renderBlueprintPopover();
    renderPreviewRail(reaction, composed);
    renderInspectorDrawer(reaction, composed, actionText);
    renderFooter(reaction, composed);
  }

  function findInventoryByStackId(stackId) {
    return state.inventory.find((it) => it.stackId === stackId) || null;
  }

  function pickAutoTargetSlot() {
    if (state.pendingTargetSlot) return state.pendingTargetSlot;
    if (normalizeSlotItems(state.slots.primary).length === 0) return 'primary';
    if (normalizeSlotItems(state.slots.secondary).length === 0) return 'secondary';
    if (normalizeSlotItems(state.slots.medium).length === 0) return 'medium';
    if (normalizeSlotItems(state.slots.catalyst).length === 0) return 'catalyst';
    return 'primary';
  }

  function assignItemToSlot(slotKey, itemEntry, assignOpts) {
    if (!itemEntry || ['primary', 'secondary', 'medium', 'catalyst'].indexOf(slotKey) < 0) return false;
    const currentList = normalizeSlotItems(state.slots[slotKey]);
    const existingIdx = currentList.findIndex((it) =>
      it.stackId && itemEntry.stackId && it.stackId === itemEntry.stackId &&
      Boolean(it.preprocessMeta && it.preprocessMeta.applied) === Boolean(itemEntry.preprocessMeta && itemEntry.preprocessMeta.applied)
    );
    const shouldReplace = Boolean(assignOpts && assignOpts.replaceSlot) || (existingIdx < 0 && currentList.length >= MAX_ITEMS_PER_SLOT);

    const check = canAllocateToSlot(state.inventory, state, slotKey, itemEntry, {
      ...(assignOpts || {}),
      replaceSlot: shouldReplace
    });
    if (!check.ok) {
      state.statusMessage = check.reason || '该材料可用余量不足，已被其他槽位占用。';
      renderAll();
      return false;
    }
    if (assignOpts && assignOpts.releasePreprocess) {
      state.preprocessItem = null;
      state.preprocessOpen = false;
    }
    if (shouldReplace) {
      state.slots[slotKey] = [{ ...itemEntry, useQty: itemEntry.useQty || 1 }];
    } else if (existingIdx >= 0) {
      const next = currentList.slice();
      next[existingIdx] = {
        ...next[existingIdx],
        useQty: (next[existingIdx].useQty || 1) + (itemEntry.useQty || 1)
      };
      state.slots[slotKey] = next;
    } else {
      state.slots[slotKey] = [...currentList, { ...itemEntry, useQty: itemEntry.useQty || 1 }];
    }
    if (slotKey === 'primary' && itemEntry.quality) {
      state.targetQuality = itemEntry.quality;
      $targetQualitySelect.value = state.targetQuality;
    }
    state.pendingConfirm = null;
    state.statusMessage = '';
    if (isMobileViewport()) {
      // Mobile keeps the combined sheet open and stays locked on the slot just filled, so the
      // player can keep tapping materials (same-slot mixing) without reopening anything.
      state.pendingTargetSlot = slotKey;
    } else {
      state.pendingTargetSlot = null;
      state.drawerOpen = false;
    }
    hideItemFlyout(true);
    renderAll();
    triggerDropPulse(slotKey, itemEntry);
    return true;
  }

  function recordCurrentAttemptToGrimoire() {
    const actorName = (state.craftCredentials && state.craftCredentials.actorName) ||
      (state.actorStats && state.actorStats.name) || '主角';
    const nextGrim = recordCraftAttempt(state.actorGrimoire, {
      discipline: state.discipline,
      targetName: state.autoTargetName ? '' : state.targetName,
      autoTargetName: state.autoTargetName,
      targetQuality: state.targetQuality,
      slots: state.slots,
      craftTechnique: getCurrentTechnique().id,
      alchemySolvent: state.discipline === 'alchemy' ? getCurrentTechnique().id : null
    });
    state.actorGrimoire = saveActorGrimoire(actorName, nextGrim, win);
  }

  async function dispatchActionText(actionText, mode, sourceLabel, isMainReaction) {
    if (!actionText) return;
    hideItemFlyout(true);
    const res = await writeTextToChatInput(actionText, { mode: mode || 'auto', win });
    if (res.status === 'needs-confirm') {
      // Bottom sheets would cover the confirm bar, so fold them before asking.
      if (isMobileViewport()) {
        state.drawerOpen = false;
        state.previewDrawerOpen = false;
        state.inspectorOpen = false;
      }
      state.pendingConfirm = {
        actionText,
        existingPreview: res.existingPreview || '（已有内容）',
        sourceLabel: sourceLabel || '生产行动文本',
        isMainReaction: Boolean(isMainReaction)
      };
      state.statusMessage = '检测到聊天输入框非空，请选择追加、替换或仅复制。';
      renderAll();
      return;
    }
    state.pendingConfirm = null;
    if (res.status === 'written') {
      if (isMainReaction) recordCurrentAttemptToGrimoire();
      state.statusMessage = '已将' + (sourceLabel || '生产行动文本') + '填入聊天输入框。';
      renderAll();
      const wrap = overlay.querySelector('.aoc-stage-wrap');
      const prefersReduced = typeof win.matchMedia === 'function' &&
        win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (wrap && !prefersReduced) {
        wrap.classList.add('aoc-stage-sealing');
        if (state.sealCloseTimer) clearTimeout(state.sealCloseTimer);
        state.sealCloseTimer = setTimeout(() => {
          state.sealCloseTimer = null;
          close();
        }, 210);
      } else {
        close();
      }
      return;
    }
    if (res.status === 'copied' || res.status === 'copied-no-textarea') {
      if (isMainReaction) recordCurrentAttemptToGrimoire();
      state.statusMessage = res.status === 'copied-no-textarea'
        ? '未定位到聊天输入框，已复制到剪贴板。'
        : '已将行动文本复制到剪贴板。';
      renderAll();
      return;
    }
    state.statusMessage = '未能写入输入框，可在明牌明细中手动复制。';
    renderAll();
  }

  // Click delegation on overlay
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      close();
      return;
    }

    const actionEl = ev.target && ev.target.closest ? ev.target.closest('[data-aoc-action]') : null;
    if (actionEl) {
      const action = actionEl.getAttribute('data-aoc-action');
      if (action !== 'set-reveal') {
        hideAstroTip(true);
      }
      const val = actionEl.getAttribute('data-aoc-value');
      const slotKey = actionEl.getAttribute('data-aoc-slot');
      const stackId = actionEl.getAttribute('data-aoc-stack');

      if (action === 'close') {
        close();
      } else if (action === 'close-popovers') {
        state.skyPopoverOpen = false;
        state.settingsPopoverOpen = false;
        state.blueprintPopoverOpen = false;
        state.expandedSlot = null;
        if (state.preprocessOpen) {
          state.preprocessOpen = false;
          state.preprocessItem = null;
        }
        renderAll();
      } else if (action === 'toggle-sky-popover') {
        if (state.skyPopoverOpen) {
          state.skyPopoverOpen = false;
        } else {
          closeTransientLayers('sky');
          state.skyPopoverOpen = true;
        }
        renderAll();
      } else if (action === 'toggle-settings-popover') {
        if (state.settingsPopoverOpen) {
          state.settingsPopoverOpen = false;
        } else {
          closeTransientLayers('settings');
          state.settingsPopoverOpen = true;
        }
        renderAll();
        if (state.settingsPopoverOpen) runUpdateCheck(false);
      } else if (action === 'adjust-font-scale') {
        applyFontScale(state.fontScale + (val === '-1' ? -0.05 : 0.05));
      } else if (action === 'reset-font-scale') {
        applyFontScale(1);
      } else if (action === 'reset-window-rect') {
        resetWindowRect();
      } else if (action === 'set-update-channel') {
        setUpdateChannel(val);
      } else if (action === 'check-updates') {
        runUpdateCheck(true);
      } else if (action === 'apply-update') {
        applyDownloadedUpdate();
      } else if (action === 'toggle-custom-prompt') {
        state.customPromptEnabled = !state.customPromptEnabled;
        saveAocPrefs({ customPromptEnabled: state.customPromptEnabled }, win);
        renderAll();
      } else if (action === 'set-custom-prompt-mode') {
        state.customPromptMode = val === 'replace' ? 'replace' : 'append';
        saveAocPrefs({ customPromptMode: state.customPromptMode }, win);
        renderAll();
      } else if (action === 'insert-prompt-var' && val && $customPromptTextarea) {
        const start = typeof $customPromptTextarea.selectionStart === 'number'
          ? $customPromptTextarea.selectionStart
          : state.customPromptText.length;
        const end = typeof $customPromptTextarea.selectionEnd === 'number'
          ? $customPromptTextarea.selectionEnd
          : start;
        const nextText = state.customPromptText.slice(0, start) + val + state.customPromptText.slice(end);
        state.customPromptText = nextText;
        $customPromptTextarea.value = nextText;
        saveAocPrefs({ customPromptText: nextText }, win);
        $customPromptTextarea.focus();
        try { $customPromptTextarea.setSelectionRange(start + val.length, start + val.length); } catch (_) {}
        if (state.inspectorOpen) {
          const { reaction, composed, actionText } = computeCurrentReaction();
          renderInspectorDrawer(reaction, composed, actionText);
        }
      } else if (action === 'reset-custom-prompt') {
        state.customPromptText = DEFAULT_CUSTOM_PROMPT_TEMPLATE;
        if ($customPromptTextarea) $customPromptTextarea.value = DEFAULT_CUSTOM_PROMPT_TEMPLATE;
        saveAocPrefs({ customPromptText: DEFAULT_CUSTOM_PROMPT_TEMPLATE }, win);
        renderAll();
      } else if (action === 'clear-custom-prompt') {
        state.customPromptText = '';
        if ($customPromptTextarea) $customPromptTextarea.value = '';
        saveAocPrefs({ customPromptText: '' }, win);
        renderAll();
      } else if (action === 'toggle-sky-window') {
        state.openSkyWindow = !state.openSkyWindow;
        saveAocPrefs({ openSkyWindow: state.openSkyWindow }, win);
        state.statusMessage = state.openSkyWindow
          ? '已推开工坊天窗，室外天象与星潮正汇入反应阵列。'
          : '已闭合工坊天窗，室内静谧庇护屏蔽外界天象波动。';
        renderAll();
      } else if (action === 'toggle-bp-popover') {
        if (state.blueprintPopoverOpen) {
          state.blueprintPopoverOpen = false;
        } else {
          closeTransientLayers('blueprint');
          state.blueprintPopoverOpen = true;
        }
        renderAll();
      } else if (action === 'set-grimoire-tab') {
        state.grimoireTab = val === 'recipes' ? 'recipes' : 'blueprints';
        renderBlueprintPopover();
      } else if (action === 'apply-self-recipe') {
        const rec = state.actorGrimoire && Array.isArray(state.actorGrimoire.recipes)
          ? state.actorGrimoire.recipes.find((r) => r.id === val)
          : null;
        if (rec) {
          state.discipline = CRAFT_DISCIPLINES[rec.discipline] ? rec.discipline : state.discipline;
          state.targetName = rec.targetName || '';
          if (state.autoTargetName) {
            state.autoTargetName = false;
            saveAocPrefs({ autoTargetName: false }, win);
          }
          syncTargetNameControls(getDisciplineShell(state.discipline), true);
          if (rec.quality && QUALITY_TIERS.some((q) => q.id === rec.quality)) {
            state.targetQuality = rec.quality;
            $targetQualitySelect.value = state.targetQuality;
          }
          state.slots = { primary: [], secondary: [], medium: [], catalyst: [] };
          const missing = [];
          const snap = rec.slotsSnapshot || {};
          const skList = ['primary', 'secondary', 'medium', 'catalyst'];
          for (let sIdx = 0; sIdx < skList.length; sIdx++) {
            const sk = skList[sIdx];
            const arr = Array.isArray(snap[sk]) ? snap[sk] : [];
            for (let i = 0; i < arr.length; i++) {
              const m = arr[i];
              const found = state.inventory.find((it) =>
                (it.profile && it.profile.name === m.name) || it.displayName === m.displayName || it.displayName === m.name
              );
              if (found) {
                state.slots[sk].push({ ...found, useQty: Math.max(1, m.useQty || 1) });
              } else {
                missing.push(m.displayName || m.name);
              }
            }
          }
          state.blueprintPopoverOpen = false;
          state.statusMessage = missing.length > 0
            ? '已装填' + getDisciplineShell(state.discipline).selfRecipeLabel + '《' + rec.targetName + '》，缺少原料：' + missing.join('、')
            : '已一键装填' + getDisciplineShell(state.discipline).selfRecipeLabel + '《' + rec.targetName + '》' + (rec.status === 'verified' ? '（已认证，可批量投产）。' : '（待验证）。');
          renderAll();
        }
      } else if (action === 'delete-self-recipe') {
        const actorName = (state.craftCredentials && state.craftCredentials.actorName) ||
          (state.actorStats && state.actorStats.name) || '主角';
        state.actorGrimoire = saveActorGrimoire(actorName, deleteSelfRecipe(state.actorGrimoire, val), win);
        renderAll();
      } else if (action === 'apply-blueprint') {
        const bpIdx = parseInt(val, 10);
        const bp = Number.isFinite(bpIdx) ? state.blueprints[bpIdx] : null;
        if (bp) {
          state.targetName = bp.targetProductName || bp.name;
          if (state.autoTargetName) {
            state.autoTargetName = false;
            saveAocPrefs({ autoTargetName: false }, win);
          }
          syncTargetNameControls(getDisciplineShell(state.discipline), true);
          if (bp.quality && QUALITY_TIERS.some((q) => q.id === bp.quality)) {
            state.targetQuality = bp.quality;
            $targetQualitySelect.value = state.targetQuality;
          }
          if (bp.disciplineHint && CRAFT_DISCIPLINES[bp.disciplineHint]) {
            state.discipline = bp.disciplineHint;
          }
          state.craftTier = 'final';
          state.hasBlueprint = true;
          state.blueprintPopoverOpen = false;
          state.statusMessage = '已套用背包图纸《' + bp.name + '》并开启持图纸批量开关。';
          renderAll();
        }
      } else if (action === 'peek-item') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        const anchor = actionEl.closest('.aoc-inv-card') || actionEl;
        if (found) {
          const samePinned = state.flyoutPinned && state.flyoutItemKey === found.stackId;
          if (samePinned) {
            hideItemFlyout(true);
          } else {
            showItemFlyout(found, anchor, true);
          }
        }
      } else if (action === 'peek-slot' && slotKey) {
        ev.stopPropagation();
        const list = normalizeSlotItems(state.slots[slotKey]);
        const idx = val != null ? parseInt(val, 10) : 0;
        const item = list[Number.isFinite(idx) && idx >= 0 ? idx : 0] || list[0];
        const anchor = actionEl.closest('.aoc-slot') || actionEl;
        if (item) {
          const key = item.stackId || item.displayName;
          if (state.flyoutPinned && state.flyoutItemKey === key) {
            hideItemFlyout(true);
          } else {
            showItemFlyout(item, anchor, true);
          }
        }
      } else if (action === 'adjust-slot-qty' && slotKey && val) {
        ev.stopPropagation();
        const parts = String(val).split(':');
        const idx = parseInt(parts[0], 10);
        const delta = parseInt(parts[1], 10);
        const list = normalizeSlotItems(state.slots[slotKey]).slice();
        const target = list[idx];
        if (target && Number.isFinite(delta)) {
          const nextQty = (target.useQty || 1) + delta;
          if (nextQty <= 0) {
            list.splice(idx, 1);
            state.slots[slotKey] = list;
            state.statusMessage = '';
            renderAll();
          } else {
            const simSlots = { ...state.slots, [slotKey]: list.map((it, i) => (i === idx ? { ...it, useQty: nextQty } : it)) };
            const simAlloc = computeSlotAllocations(state.inventory, { ...state, slots: simSlots });
            if (simAlloc.hasShortage) {
              state.statusMessage = '该材料可用余量不足，无法再增加件数。';
              renderAll();
            } else {
              state.slots[slotKey] = simSlots[slotKey];
              state.statusMessage = '';
              renderAll();
            }
          }
        }
      } else if (action === 'remove-slot-item' && slotKey) {
        ev.stopPropagation();
        const idx = parseInt(val, 10);
        const list = normalizeSlotItems(state.slots[slotKey]).slice();
        if (Number.isFinite(idx) && idx >= 0 && idx < list.length) {
          list.splice(idx, 1);
          state.slots[slotKey] = list;
          state.pendingConfirm = null;
          state.statusMessage = '';
          hideItemFlyout(true);
          renderAll();
        }
      } else if (action === 'close-flyout') {
        ev.stopPropagation();
        hideItemFlyout(true);
      } else if (action === 'toggle-inspector') {
        if (state.inspectorOpen) {
          state.inspectorOpen = false;
        } else {
          closeTransientLayers('inspector');
          state.inspectorOpen = true;
        }
        renderAll();
      } else if (action === 'toggle-inv-collapse') {
        state.invCollapsed = !state.invCollapsed;
        renderInventory();
      } else if (action === 'refresh-inv') {
        refreshInventoryFromHost();
        state.statusMessage = '已刷新背包（识别 ' + state.inventory.length + ' 种原料）。';
        renderAll();
      } else if (action === 'toggle-theme') {
        state.theme = state.theme === 'obsidian' ? 'parchment' : 'obsidian';
        saveAocPrefs({ theme: state.theme }, win);
        onThemeChange(state.theme);
        renderAll();
      } else if (action === 'set-discipline' && CRAFT_DISCIPLINES[val]) {
        state.discipline = val;
        state.expandedSlot = null;
        const methods = listPreprocessMethods(val);
        state.preprocessMethodId = methods[0].id;
        saveAocPrefs({ discipline: val }, win);
        try { onDisciplineChange(val); } catch (_) {}
        renderAll();
      } else if (action === 'set-reveal') {
        state.revealMode = val === 'open' ? 'open' : 'blackbox';
        saveAocPrefs({ revealMode: state.revealMode }, win);
        renderAll();
        if (state.astroTipTargetEl && state.astroTipTargetEl.isConnected && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
          $astroTip.innerHTML = renderAstroTipMarkup(state.astroTipTargetEl);
          positionAstroTip(state.astroTipTargetEl);
        }
        if (state.flyoutItemKey && $flyout.classList.contains('aoc-flyout-visible')) {
          const allSlotItems = ['primary', 'secondary', 'medium', 'catalyst'].reduce(
            (acc, k) => acc.concat(normalizeSlotItems(state.slots[k])),
            []
          );
          const activeItem = findInventoryByStackId(state.flyoutItemKey) ||
            allSlotItems.find((s) => s && (s.stackId === state.flyoutItemKey || s.displayName === state.flyoutItemKey));
          if (activeItem) {
            $flyout.innerHTML = renderItemFlyoutMarkup(activeItem);
          }
        }
      } else if (action === 'set-inv-scope') {
        state.invScope = val === 'occult' ? 'occult' : 'all';
        saveAocPrefs({ invScope: state.invScope }, win);
        refreshInventoryFromHost();
        renderAll();
      } else if (action === 'set-inv-filter') {
        state.invFilter = val || 'all';
        renderInventory();
      } else if (action === 'open-drawer') {
        if (state.drawerOpen) {
          state.drawerOpen = false;
          state.pendingTargetSlot = null;
        } else {
          closeTransientLayers('drawer');
          state.drawerOpen = true;
          if (isMobileViewport()) {
            state.pendingTargetSlot = state.pendingTargetSlot || pickAutoTargetSlot();
          }
        }
        renderAll();
      } else if (action === 'close-drawer') {
        state.drawerOpen = false;
        state.pendingTargetSlot = null;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'select-drawer-slot' && slotKey) {
        ev.stopPropagation();
        state.pendingTargetSlot = slotKey;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'toggle-preview-drawer') {
        if (state.previewDrawerOpen) {
          state.previewDrawerOpen = false;
        } else {
          closeTransientLayers('preview');
          state.previewDrawerOpen = true;
        }
        renderAll();
      } else if (action === 'open-preview-drawer') {
        closeTransientLayers('preview');
        state.previewDrawerOpen = true;
        renderAll();
      } else if (action === 'close-preview-drawer') {
        state.previewDrawerOpen = false;
        renderAll();
      } else if (action === 'click-step') {
        const stepIdx = parseInt(actionEl.getAttribute('data-aoc-step'), 10);
        if (stepIdx === 0) {
          if (state.preprocessOpen) {
            state.preprocessOpen = false;
            state.preprocessItem = null;
          } else {
            closeTransientLayers('preprocess');
            state.preprocessOpen = true;
          }
          renderAll();
        } else {
          let target = 'primary';
          if (stepIdx === 1) target = 'primary';
          else if (stepIdx === 2) target = normalizeSlotItems(state.slots.secondary).length === 0 ? 'secondary' : 'medium';
          else if (stepIdx === 3) target = 'catalyst';
          if (isMobileViewport()) {
            closeTransientLayers('drawer');
            state.pendingTargetSlot = target;
            state.drawerOpen = true;
          } else {
            if (state.preprocessOpen) {
              state.preprocessOpen = false;
              state.preprocessItem = null;
            }
            state.pendingTargetSlot = target;
          }
          renderAll();
        }
      } else if (action === 'pick-slot' && slotKey) {
        hideItemFlyout(true);
        if (isMobileViewport()) {
          // Mobile has no dead overlay panel: the orb opens the combined sheet locked on this slot.
          closeTransientLayers('drawer');
          state.expandedSlot = null;
          state.pendingTargetSlot = slotKey;
          state.drawerOpen = true;
        } else if (state.expandedSlot === slotKey) {
          state.expandedSlot = null;
        } else {
          state.expandedSlot = slotKey;
          state.pendingTargetSlot = slotKey;
        }
        renderAll();
      } else if (action === 'expand-slot' && slotKey) {
        ev.stopPropagation();
        state.expandedSlot = slotKey;
        state.pendingTargetSlot = slotKey;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'collapse-slot') {
        ev.stopPropagation();
        state.expandedSlot = null;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'assign-slot') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        if (found) assignItemToSlot(slotKey, found);
      } else if (action === 'clear-slot' && slotKey) {
        ev.stopPropagation();
        state.slots[slotKey] = [];
        state.pendingConfirm = null;
        state.statusMessage = '';
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'clear-all-slots') {
        state.slots = { primary: [], secondary: [], medium: [], catalyst: [] };
        state.expandedSlot = null;
        state.preprocessItem = null;
        state.preprocessOpen = false;
        state.pendingConfirm = null;
        state.statusMessage = '已清空全槽，材料余量已全部归还。';
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'to-preprocess') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        if (found) {
          const prepCheck = canAllocateToPreprocess(state.inventory, state, found, 1);
          if (!prepCheck.ok) {
            state.statusMessage = prepCheck.reason || '该材料可用余量不足，无法重复送入前道加工。';
            renderAll();
            return;
          }
          state.preprocessItem = found;
          state.preprocessOpen = true;
          state.skyPopoverOpen = false;
          state.settingsPopoverOpen = false;
          state.blueprintPopoverOpen = false;
          state.preprocessQty = 1;
          if (!isMobileViewport()) {
            state.drawerOpen = false;
          }
          state.statusMessage = '';
          renderAll();
        }
      } else if (action === 'set-prep-method') {
        state.preprocessMethodId = val;
        renderPreprocessPopover();
      } else if (action === 'clear-preprocess') {
        state.preprocessItem = null;
        state.statusMessage = '';
        renderAll();
      } else if (action === 'commit-preprocess') {
        if (state.preprocessItem) {
          const transformed = applyPreprocessTransform(
            state.preprocessItem,
            state.preprocessMethodId,
            state.discipline,
            state.preprocessQty
          );
          if (transformed) {
            assignItemToSlot(slotKey || 'primary', transformed, { releasePreprocess: true });
          }
        }
      } else if (action === 'produce-preprocess-only') {
        if (state.preprocessItem) {
          const transformed = applyPreprocessTransform(
            state.preprocessItem,
            state.preprocessMethodId,
            state.discipline,
            state.preprocessQty
          );
          const text = buildPreprocessActionText({
            discipline: state.discipline,
            preprocessedItem: transformed
          });
          state.preprocessItem = null;
          state.preprocessOpen = false;
          dispatchActionText(text, 'auto', '基础加工文本');
        }
      } else if (action === 'set-tier') {
        state.craftTier = val === 'semi' ? 'semi' : 'final';
        renderAll();
      } else if (action === 'toggle-auto-name') {
        state.autoTargetName = !state.autoTargetName;
        saveAocPrefs({ autoTargetName: state.autoTargetName }, win);
        syncTargetNameControls(getDisciplineShell(state.discipline), true);
        renderAll();
      } else if (action === 'toggle-blueprint') {
        state.hasBlueprint = !state.hasBlueprint;
        renderAll();
      } else if (action === 'toggle-technique' || action === 'toggle-solvent') {
        const sw = getDisciplineShell(state.discipline).techniqueSwitch;
        const cur = getCurrentTechnique();
        const nextId = cur.id === sw.right.id ? sw.left.id : sw.right.id;
        state.craftTechniques[state.discipline] = nextId;
        if (state.discipline === 'alchemy') {
          state.alchemySolvent = nextId === 'oil' ? 'oil' : 'water';
        }
        saveAocPrefs({ craftTechniques: { ...state.craftTechniques }, alchemySolvent: state.alchemySolvent }, win);
        renderAll();
      } else if (action === 'produce') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'auto', '生产制作文本', true);
      } else if (action === 'copy-action') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'copy', '生产制作文本', true);
      } else if (action === 'confirm-append' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'append', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-replace' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'replace', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-copy' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'copy', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-cancel') {
        state.pendingConfirm = null;
        state.statusMessage = '已取消写入，保留原草稿。';
        renderAll();
      }
      return;
    }

    // Suppress click right after mobile long-press peek
    if (state.longPressHandled) {
      state.longPressHandled = false;
      return;
    }

    // Direct click on a material tile assigns to active/next empty slot
    const cardEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-inv-card[data-aoc-stack]') : null;
    if (cardEl) {
      hideAstroTip(true);
      const found = findInventoryByStackId(cardEl.getAttribute('data-aoc-stack'));
      if (found) {
        assignItemToSlot(pickAutoTargetSlot(), found);
      }
      return;
    }

    // Tap / click on an astrolabe star, luminary glyph, extra satellite, or chord anchor node
    const astroTarget = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind]') : null;
    if (astroTarget && !state.expandedSlot) {
      const targetKey = getAstroTargetKey(astroTarget);
      if (state.astroTipPinned && state.astroFocusKey === targetKey && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
        hideAstroTip(true);
        return;
      }
      const hasOpenMobileSheet = isMobileViewport() && Boolean(state.drawerOpen || state.previewDrawerOpen || state.inspectorOpen);
      if (hasOpenMobileSheet) {
        state.drawerOpen = false;
        state.previewDrawerOpen = false;
        state.inspectorOpen = false;
        state.pendingTargetSlot = null;
        renderAll();
        const refreshedTarget = targetKey.startsWith('star:')
          ? $arena.querySelector('.aoc-astro-target[data-aoc-star="' + targetKey.slice(5) + '"]')
          : (targetKey.startsWith('luminary:')
              ? $arena.querySelector('.aoc-astro-target[data-aoc-luminary="' + targetKey.slice(9) + '"]')
              : astroTarget);
        setAstrolabeZoom(true);
        showAstroTip(refreshedTarget || astroTarget, true);
        return;
      }
      setAstrolabeZoom(true);
      showAstroTip(astroTarget, true);
      return;
    }

    if (($astroTip && $astroTip.classList.contains('aoc-tip-visible')) || ($arena && $arena.querySelector('.aoc-stage-wrap.is-astro-zoomed'))) {
      hideAstroTip(true);
    }

    // Mobile outside-sheet tap dismisses open bottom drawers cleanly
    if (isMobileViewport() && ev.target && ev.target.closest) {
      if (state.previewDrawerOpen && !ev.target.closest('[data-aoc-section="preview"]')) {
        state.previewDrawerOpen = false;
        renderAll();
        return;
      }
      if (state.drawerOpen && !ev.target.closest('[data-aoc-section="inventory"], [data-aoc-role="item-flyout"], [data-aoc-section="preprocess"]')) {
        state.drawerOpen = false;
        state.pendingTargetSlot = null;
        renderAll();
        return;
      }
      if (state.inspectorOpen && !ev.target.closest('[data-aoc-section="inspector"]')) {
        state.inspectorOpen = false;
        renderAll();
      }
    }
  });

  // Desktop hover / keyboard focus flyout triggers (auto-flipping integer-pixel Top-Portal card)
  function resolveFlyoutTargetFromEvent(target) {
    if (!target || !target.closest) return null;
    const invCard = target.closest('.aoc-inv-card[data-aoc-stack]');
    if (invCard) {
      const found = findInventoryByStackId(invCard.getAttribute('data-aoc-stack'));
      return found ? { item: found, anchor: invCard } : null;
    }
    const chipEl = target.closest('.aoc-slot-chip[data-aoc-slot]');
    if (chipEl) {
      const slotKey = chipEl.getAttribute('data-aoc-slot');
      const idx = parseInt(chipEl.getAttribute('data-aoc-item-idx'), 10);
      const list = slotKey ? normalizeSlotItems(state.slots[slotKey]) : [];
      const item = list[Number.isFinite(idx) ? idx : 0] || list[0];
      return item ? { item, anchor: chipEl.closest('.aoc-slot') || chipEl } : null;
    }
    const filledSlot = target.closest('.aoc-slot-filled[data-aoc-slot]');
    if (filledSlot) {
      const slotKey = filledSlot.getAttribute('data-aoc-slot');
      const list = slotKey ? normalizeSlotItems(state.slots[slotKey]) : [];
      const item = list[0] || null;
      return item ? { item, anchor: filledSlot } : null;
    }
    return null;
  }

  overlay.addEventListener('mouseover', (ev) => {
    if (!isMobileViewport() && !state.expandedSlot) {
      const astroTarget = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind]') : null;
      if (astroTarget) {
        if (!ev.relatedTarget || !astroTarget.contains(ev.relatedTarget)) {
          setAstrolabeZoom(true);
          if (!state.astroTipPinned) {
            showAstroTip(astroTarget, false);
          }
        }
        return;
      }
      const discHit = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-disc-hit') : null;
      if (discHit) {
        setAstrolabeZoom(true);
        if (!state.astroTipPinned) {
          hideAstroTip(false);
        }
        return;
      }
      if (!state.astroTipPinned) {
        hideAstroTip(true);
      }
    }
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.relatedTarget && resolved.anchor.contains(ev.relatedTarget)) return;
    scheduleHoverFlyout(resolved.item, resolved.anchor);
  });

  overlay.addEventListener('mouseout', (ev) => {
    if (!isMobileViewport()) {
      const fromAstro = ev.target && ev.target.closest
        ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind], .aoc-astro-disc-hit')
        : null;
      if (fromAstro) {
        const toTarget = ev.relatedTarget && ev.relatedTarget.closest
          ? ev.relatedTarget.closest('.aoc-astro-target[data-aoc-astro-kind]')
          : null;
        const toDisc = ev.relatedTarget && ev.relatedTarget.closest
          ? ev.relatedTarget.closest('.aoc-astro-disc-hit')
          : null;
        if (toTarget) {
          // Moving onto another star/glyph target; mouseover transitions tooltip seamlessly
        } else if (toDisc) {
          if (!state.astroTipPinned) {
            hideAstroTip(false);
          }
        } else if (!state.astroTipPinned) {
          hideAstroTip(true);
        }
      }
    }
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.relatedTarget && resolved.anchor.contains(ev.relatedTarget)) return;
    scheduleHideHoverFlyout();
  });

  overlay.addEventListener('focusin', (ev) => {
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved || (win.innerWidth || 1280) <= 959) return;
    if (!state.flyoutPinned) {
      showItemFlyout(resolved.item, resolved.anchor, false);
    }
  });

  // Mobile long-press (380ms with <8px movement) safely peeks without breaking scroll or tap-to-assign
  overlay.addEventListener('touchstart', (ev) => {
    if (!ev.touches || ev.touches.length !== 1) return;
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.target && ev.target.closest && ev.target.closest('button')) return;
    state.longPressHandled = false;
    state.longPressStartX = ev.touches[0].clientX;
    state.longPressStartY = ev.touches[0].clientY;
    if (state.longPressTimer) clearTimeout(state.longPressTimer);
    state.longPressTimer = setTimeout(() => {
      state.longPressTimer = null;
      state.longPressHandled = true;
      showItemFlyout(resolved.item, resolved.anchor, true);
    }, 380);
  }, { passive: true });

  overlay.addEventListener('touchmove', (ev) => {
    if (!state.longPressTimer || !ev.touches || ev.touches.length !== 1) return;
    const dx = Math.abs(ev.touches[0].clientX - state.longPressStartX);
    const dy = Math.abs(ev.touches[0].clientY - state.longPressStartY);
    if (dx >= 8 || dy >= 8) {
      clearTimeout(state.longPressTimer);
      state.longPressTimer = null;
    }
  }, { passive: true });

  function cancelLongPressTimer() {
    if (state.longPressTimer) {
      clearTimeout(state.longPressTimer);
      state.longPressTimer = null;
    }
  }
  overlay.addEventListener('touchend', cancelLongPressTimer, { passive: true });
  overlay.addEventListener('touchcancel', cancelLongPressTimer, { passive: true });

  // HTML5 Drag & Drop from Inventory Tile onto Any Satellite Crystal Slot
  overlay.addEventListener('dragstart', (ev) => {
    hideItemFlyout(true);
    hideAstroTip(true);
    const cardEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-inv-card[data-aoc-stack]') : null;
    if (!cardEl || !ev.dataTransfer) return;
    if (cardEl.getAttribute('draggable') !== 'true' || cardEl.getAttribute('data-aoc-exhausted') === 'true') {
      ev.preventDefault();
      return;
    }
    ev.dataTransfer.setData('text/plain', cardEl.getAttribute('data-aoc-stack') || '');
    ev.dataTransfer.effectAllowed = 'copy';
  });

  overlay.addEventListener('dragover', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (!slotEl) return;
    ev.preventDefault();
    slotEl.classList.add('aoc-slot-dragover');
  });

  overlay.addEventListener('dragleave', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (slotEl) slotEl.classList.remove('aoc-slot-dragover');
  });

  overlay.addEventListener('drop', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (!slotEl) return;
    ev.preventDefault();
    slotEl.classList.remove('aoc-slot-dragover');
    const stackId = ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '';
    const found = findInventoryByStackId(stackId);
    const slotKey = slotEl.getAttribute('data-aoc-slot');
    if (found && slotKey) {
      assignItemToSlot(slotKey, found);
    }
  });

  // Stable form input listeners (no focus loss on typing)
  $searchInput.addEventListener('input', () => {
    state.searchQuery = $searchInput.value;
    renderInventory();
  });

  $targetNameInput.addEventListener('input', () => {
    if (state.autoTargetName) {
      $targetNameInput.value = AUTO_TARGET_NAME_TOKEN;
      return;
    }
    state.targetName = $targetNameInput.value;
    if (state.inspectorOpen) {
      const { reaction, composed, actionText } = computeCurrentReaction();
      renderInspectorDrawer(reaction, composed, actionText);
    }
  });

  $targetQualitySelect.addEventListener('change', () => {
    state.targetQuality = $targetQualitySelect.value;
    renderAll();
  });

  $targetQtyInput.addEventListener('input', () => {
    const num = Math.max(1, Math.min(99, parseInt($targetQtyInput.value, 10) || 1));
    state.quantity = num;
    renderAll();
  });

  if ($customPromptTextarea) {
    $customPromptTextarea.addEventListener('input', () => {
      state.customPromptText = $customPromptTextarea.value;
      saveAocPrefs({ customPromptText: state.customPromptText }, win);
      if (state.inspectorOpen) {
        const { reaction, composed, actionText } = computeCurrentReaction();
        renderInspectorDrawer(reaction, composed, actionText);
      }
    });
  }

  if ($updateRepoInput) {
    $updateRepoInput.addEventListener('input', () => {
      state.updateRepo = $updateRepoInput.value;
      state.updateStatus = null;
      state.updateError = '';
      saveAocPrefs({ updateRepo: state.updateRepo }, win);
      renderSettingsPopover();
    });
  }
  if ($updateManifestInput) {
    $updateManifestInput.addEventListener('input', () => {
      state.updateManifestUrl = $updateManifestInput.value;
      state.updateStatus = null;
      state.updateError = '';
      saveAocPrefs({ updateManifestUrl: state.updateManifestUrl }, win);
      renderSettingsPopover();
    });
  }

  overlay.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const inputType = t.getAttribute('data-aoc-input');
    if (inputType === 'manual-sky' && provider && typeof provider.setManualSkyPreset === 'function') {
      provider.setManualSkyPreset(t.value);
      saveAocPrefs({ manualSkyPreset: t.value }, win);
      renderAll();
    }
  });

  function onKeyDown(ev) {
    if (!state.open || ev.key !== 'Escape') return;
    if ($astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
      hideAstroTip(true);
      return;
    }
    if ($flyout.classList.contains('aoc-flyout-visible')) {
      hideItemFlyout(true);
      return;
    }
    if (state.skyPopoverOpen || state.settingsPopoverOpen || state.preprocessOpen || state.inspectorOpen || state.blueprintPopoverOpen || state.previewDrawerOpen || state.drawerOpen) {
      state.skyPopoverOpen = false;
      state.settingsPopoverOpen = false;
      state.blueprintPopoverOpen = false;
      state.previewDrawerOpen = false;
      state.drawerOpen = false;
      if (state.preprocessOpen) {
        state.preprocessOpen = false;
        state.preprocessItem = null;
      }
      state.inspectorOpen = false;
      renderAll();
      return;
    }
    close();
  }
  win.addEventListener('keydown', onKeyDown);
  if ($header) $header.addEventListener('pointerdown', onHeaderPointerDown);
  if ($header) $header.addEventListener('click', onHeaderClickCapture, true);
  if ($resizeHandle) $resizeHandle.addEventListener('pointerdown', onResizeHandlePointerDown);
  win.addEventListener('pointermove', onWindowPointerMove);
  win.addEventListener('pointerup', endWindowInteract);
  win.addEventListener('pointercancel', endWindowInteract);
  win.addEventListener('resize', applyWindowRect);

  // Crossing the 959px boundary must never leave a desktop-only overlay or a mobile-only sheet behind.
  function onViewportBreakpointChange() {
    const mobile = isMobileViewport();
    if (state.lastMobileViewport === mobile) return;
    state.lastMobileViewport = mobile;
    hideAstroTip(true);
    if (mobile) {
      if (state.expandedSlot) {
        state.pendingTargetSlot = state.expandedSlot;
        state.expandedSlot = null;
        state.drawerOpen = true;
      }
    } else {
      state.drawerOpen = false;
      state.previewDrawerOpen = false;
      state.pendingTargetSlot = null;
    }
    if (state.open) renderAll();
  }
  win.addEventListener('resize', onViewportBreakpointChange);

  const unsubProvider = provider && typeof provider.subscribe === 'function'
    ? provider.subscribe(() => {
        if (state.open) {
          refreshInventoryFromHost();
          renderAll();
        }
      })
    : null;

  function open() {
    refreshInventoryFromHost();
    state.open = true;
    state.pendingConfirm = null;
    state.drawerOpen = false;
    state.previewDrawerOpen = false;
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    state.expandedSlot = null;
    state.pendingTargetSlot = null;
    hideItemFlyout(true);
    hideAstroTip(true);
    renderAll();
    try { onOpenStateChange(true); } catch (_) {}
  }

  function close() {
    if (state.sealCloseTimer) {
      clearTimeout(state.sealCloseTimer);
      state.sealCloseTimer = null;
    }
    cancelLongPressTimer();
    hideItemFlyout(true);
    hideAstroTip(true);
    state.open = false;
    state.drawerOpen = false;
    state.previewDrawerOpen = false;
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    state.pendingConfirm = null;
    state.expandedSlot = null;
    state.pendingTargetSlot = null;
    overlay.classList.remove('aoc-open');
    try { onOpenStateChange(false); } catch (_) {}
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  return {
    element: overlay,
    isOpen() { return state.open; },
    open,
    close,
    toggle,
    refreshInventory() {
      refreshInventoryFromHost();
      if (state.open) renderAll();
    },
    getState() {
      const { skyContext, reaction, composed, actionText } = computeCurrentReaction();
      return {
        open: state.open,
        theme: state.theme,
        revealMode: state.revealMode,
        discipline: state.discipline,
        invScope: state.invScope,
        craftTier: state.craftTier,
        autoTargetName: state.autoTargetName,
        openSkyWindow: state.openSkyWindow,
        inventoryCount: state.inventory.length,
        blueprintsCount: state.blueprints.length,
        blueprints: state.blueprints,
        craftCredentials: state.craftCredentials,
        actorGrimoire: state.actorGrimoire,
        plainCount: state.plainCount,
        filteredCount: state.filteredCount,
        sourceShape: state.sourceShape,
        allocations: computeSlotAllocations(state.inventory, state),
        skyContext,
        reaction,
        composed,
        actionText
      };
    },
    destroy() {
      if (state.disposed) return;
      state.disposed = true;
      if (state.dropPulseTimer) clearTimeout(state.dropPulseTimer);
      if (state.sealCloseTimer) clearTimeout(state.sealCloseTimer);
      clearFlyoutTimers();
      hideAstroTip(true);
      cancelLongPressTimer();
      overlay.removeEventListener('load', onThumbImgLoad, true);
      overlay.removeEventListener('error', onThumbImgError, true);
      win.removeEventListener('keydown', onKeyDown);
      if ($header) $header.removeEventListener('pointerdown', onHeaderPointerDown);
      if ($header) $header.removeEventListener('click', onHeaderClickCapture, true);
      if ($resizeHandle) $resizeHandle.removeEventListener('pointerdown', onResizeHandlePointerDown);
      win.removeEventListener('pointermove', onWindowPointerMove);
      win.removeEventListener('pointerup', endWindowInteract);
      win.removeEventListener('pointercancel', endWindowInteract);
      win.removeEventListener('resize', applyWindowRect);
      win.removeEventListener('resize', onViewportBreakpointChange);
      if (typeof unsubProvider === 'function') {
        try { unsubProvider(); } catch (_) {}
      }
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    }
  };
}

// ---- src/main.js ----
const AOC_GLOBAL_INSTANCE_KEY = '__AOC_INSTANCE__';
const AOC_GLOBAL_API_KEY = '__AOC_API__';
const AOC_ACTIVE_TOKEN_KEY = '__AOC_ACTIVE_TOKEN__';

function readSafeFrameElement(win) {
  if (!win) return null;
  try {
    return win.frameElement || null;
  } catch (_) {
    return null;
  }
}

function sweepOrphanTopNodes(topWin) {
  const doc = topWin && topWin.document;
  if (!doc) return;
  const ids = [AOC_LAUNCHER_ID, AOC_WORKBENCH_OVERLAY_ID, AOC_STYLE_ELEMENT_ID, 'aoc-styles'];
  for (let i = 0; i < ids.length; i++) {
    const el = doc.getElementById(ids[i]);
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  const strayFlyouts = doc.querySelectorAll('.aoc-item-flyout[data-aoc-role="item-flyout"], .aoc-astro-tip[data-aoc-role="astro-tip"]');
  for (let i = 0; i < strayFlyouts.length; i++) {
    if (strayFlyouts[i].parentNode) {
      strayFlyouts[i].parentNode.removeChild(strayFlyouts[i]);
    }
  }
  try {
    if (topWin.AstariaWeather && topWin.AstariaWeather.ui &&
        typeof topWin.AstariaWeather.ui.unregisterHudApplet === 'function') {
      topWin.AstariaWeather.ui.unregisterHudApplet(AOC_HUD_APPLET_ID);
    }
  } catch (_) {}
}

function bootstrapAstariaOccultCrafting(customWin) {
  const scriptWin = customWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(scriptWin);
  if (!topWin || !topWin.document) {
    return null;
  }

  // 1. Cleanly tear down any previous instance to prevent duplicate launchers/listeners on reload
  if (topWin[AOC_GLOBAL_INSTANCE_KEY] && typeof topWin[AOC_GLOBAL_INSTANCE_KEY].destroy === 'function') {
    try {
      topWin[AOC_GLOBAL_INSTANCE_KEY].destroy();
    } catch (_) {}
  }

  // 2. Issue unique instance token so async unload/observer callbacks from retired iframes never kill a newer instance
  const instanceToken = 'aoc-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  topWin[AOC_ACTIVE_TOKEN_KEY] = instanceToken;

  const isSandboxIframe = Boolean(scriptWin && scriptWin !== topWin);
  const initialFrameEl = isSandboxIframe ? readSafeFrameElement(scriptWin) : null;

  const prefs = loadAocPrefs(topWin);
  injectAocStyles(topWin.document);

  const provider = createOccultWorldProvider(topWin, prefs.manualSkyPreset);
  let launcher = null;

  const workbench = createCraftingWorkbench({
    win: topWin,
    scriptWin: scriptWin || topWin,
    provider,
    onThemeChange(themeName) {
      if (launcher) launcher.updateTheme(themeName);
    },
    onDisciplineChange(disciplineId) {
      if (launcher && typeof launcher.updateDiscipline === 'function') {
        launcher.updateDiscipline(disciplineId);
      }
    },
    onOpenStateChange(isOpen) {
      if (launcher && typeof launcher.updateOpenState === 'function') {
        launcher.updateOpenState(isOpen);
      }
    }
  });

  launcher = createFloatingLauncher({
    win: topWin,
    initialDiscipline: prefs.discipline || 'alchemy',
    isOpen: () => workbench.isOpen(),
    onOpen: () => workbench.open(),
    onClose: () => workbench.close(),
    onToggle: () => workbench.toggle()
  });
  launcher.updateModeBadge(provider.mode);

  const unsubMode = provider.subscribe(() => {
    if (launcher) launcher.updateModeBadge(provider.mode);
  });

  let destroyed = false;
  let frameObserver = null;
  let frameHeartbeatTimer = null;

  function isCurrentActiveInstance() {
    return topWin[AOC_ACTIVE_TOKEN_KEY] === instanceToken;
  }

  function detachSandboxWatchers() {
    if (frameHeartbeatTimer !== null) {
      try {
        topWin.clearInterval(frameHeartbeatTimer);
      } catch (_) {
        clearInterval(frameHeartbeatTimer);
      }
      frameHeartbeatTimer = null;
    }
    if (frameObserver) {
      try { frameObserver.disconnect(); } catch (_) {}
      frameObserver = null;
    }
    if (isSandboxIframe && scriptWin) {
      const evs = ['pagehide', 'beforeunload', 'unload'];
      for (let i = 0; i < evs.length; i++) {
        try { scriptWin.removeEventListener(evs[i], onSandboxUnload); } catch (_) {}
      }
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    detachSandboxWatchers();

    if (typeof unsubMode === 'function') {
      try { unsubMode(); } catch (_) {}
    }
    if (launcher) {
      try { launcher.destroy(); } catch (_) {}
      launcher = null;
    }
    if (workbench) {
      try { workbench.destroy(); } catch (_) {}
    }
    if (provider) {
      try { provider.destroy(); } catch (_) {}
    }

    // Only remove shared top-document style / orphan nodes / active token if this instance still owns the active token
    if (isCurrentActiveInstance()) {
      removeAocStyles(topWin.document);
      sweepOrphanTopNodes(topWin);
      topWin[AOC_ACTIVE_TOKEN_KEY] = null;
      delete topWin[AOC_ACTIVE_TOKEN_KEY];
    }
    if (topWin[AOC_GLOBAL_INSTANCE_KEY] === api) {
      delete topWin[AOC_GLOBAL_INSTANCE_KEY];
    }
    if (topWin[AOC_GLOBAL_API_KEY] === api) {
      delete topWin[AOC_GLOBAL_API_KEY];
    }
    if (isSandboxIframe && scriptWin) {
      try {
        if (scriptWin[AOC_GLOBAL_API_KEY] === api) {
          delete scriptWin[AOC_GLOBAL_API_KEY];
        }
      } catch (_) {}
    }
  }

  function onSandboxUnload() {
    if (destroyed) return;
    if (!isCurrentActiveInstance()) {
      destroyed = true;
      detachSandboxWatchers();
      return;
    }
    destroy();
  }

  function isSandboxDisconnected() {
    if (!isSandboxIframe || !scriptWin) return false;
    try {
      if (scriptWin.closed === true) return true;
      if (initialFrameEl) {
        if (initialFrameEl.isConnected === false) return true;
        const curFe = readSafeFrameElement(scriptWin);
        if (!curFe || curFe.isConnected === false) return true;
      }
      if (!scriptWin.document || !scriptWin.document.defaultView) return true;
      return false;
    } catch (_) {
      return true;
    }
  }

  // Quadruple Sandbox Teardown Guards (scriptWin unload events + topWin MutationObserver + topWin 1200ms heartbeat)
  if (isSandboxIframe) {
    const evs = ['pagehide', 'beforeunload', 'unload'];
    for (let i = 0; i < evs.length; i++) {
      try { scriptWin.addEventListener(evs[i], onSandboxUnload, { once: true }); } catch (_) {}
    }

    if (initialFrameEl && typeof topWin.MutationObserver === 'function') {
      try {
        const watchRoot = topWin.document.documentElement || initialFrameEl.parentNode;
        if (watchRoot) {
          frameObserver = new topWin.MutationObserver(() => {
            if (!isCurrentActiveInstance()) {
              detachSandboxWatchers();
              return;
            }
            if (!initialFrameEl.isConnected || isSandboxDisconnected()) {
              onSandboxUnload();
            }
          });
          frameObserver.observe(watchRoot, { childList: true, subtree: true });
        }
      } catch (_) {
        frameObserver = null;
      }
    }

    const setIntervalFn = typeof topWin.setInterval === 'function' ? topWin.setInterval.bind(topWin) : setInterval;
    frameHeartbeatTimer = setIntervalFn(() => {
      if (!isCurrentActiveInstance()) {
        detachSandboxWatchers();
        return;
      }
      if (isSandboxDisconnected()) {
        onSandboxUnload();
      }
    }, 1200);
  }

  const api = {
    version: AOC_VERSION,
    modId: AOC_MOD_ID,
    meta: AOC_BUILD_META,
    token: instanceToken,
    getMode: () => provider.mode,
    open: () => workbench.open(),
    close: () => workbench.close(),
    toggle: () => workbench.toggle(),
    isOpen: () => workbench.isOpen(),
    refreshInventory: () => workbench.refreshInventory(),
    getDiagnostics: () => ({
      version: AOC_VERSION,
      mode: provider.mode,
      catalogSize: provider.listOccultCatalog().length,
      state: workbench.getState()
    }),
    destroy
  };

  topWin[AOC_GLOBAL_INSTANCE_KEY] = api;
  topWin[AOC_GLOBAL_API_KEY] = api;
  if (isSandboxIframe) {
    try {
      scriptWin[AOC_GLOBAL_API_KEY] = api;
    } catch (_) {}
  }

  return api;
}

// Auto-bootstrap in browser runtime (skip automatic DOM mount under Node unit tests)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const startAoc = () => {
    try {
      bootstrapAstariaOccultCrafting(window);
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[astaria-occult-crafting] bootstrap failed:', err);
      }
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startAoc, { once: true });
  } else {
    startAoc();
  }
}
})();
