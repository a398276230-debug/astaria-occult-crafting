// @name 阿斯塔利亚 · 神秘学生产调剂台
// @version v0.3.2
// @description 独立跨 Mod 可插拔纯前端神秘学生产调剂台（100% 只读 stat_data，点生产直填酒馆输入框）
(() => {
  'use strict';
// ---- src/versioning.js ----
const AOC_VERSION = '0.3.2';
const AOC_MOD_ID = 'astaria-occult-crafting';
const AOC_SCRIPT_NAME = '阿斯塔利亚 · 神秘学生产调剂台';
const AOC_STORAGE_KEY = 'aoc_prefs_v1';
const AOC_DEFAULT_UPDATE_REPO = 'a398276230-debug/astaria-occult-crafting';
const AOC_SCRIPT_UUID = 'c9d4e7a1-5b82-4f39-9c10-6a2b8e4d7f31';

const AOC_BUILD_META = Object.freeze({
  version: AOC_VERSION,
  modId: AOC_MOD_ID,
  scriptName: AOC_SCRIPT_NAME,
  storageKey: AOC_STORAGE_KEY,
  specVersion: 'v0.3'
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
    polarity: { heat: 2, order: 1 },
    role: '提纯赋性、驱散腐毒、稳定升华'
  },
  mars: {
    id: 'mars',
    name: '火曜',
    title: '狂暴之硫',
    triPrima: { sulfur: 1.2, mercury: 0.0, salt: 0.0 },
    polarity: { heat: 3, order: -2 },
    role: '猛烈催化、破壁熔炼、高危放大'
  },
  venus: {
    id: 'venus',
    name: '金曜',
    title: '芬芳之硫与柔润之汞',
    triPrima: { sulfur: 0.5, mercury: 0.6, salt: 0.0 },
    polarity: { heat: 1, order: 0 },
    role: '芳香浸提、感官致幻、柔化暴烈'
  },
  moon: {
    id: 'moon',
    name: '月曜',
    title: '流动之汞',
    triPrima: { sulfur: 0.0, mercury: 1.1, salt: 0.0 },
    polarity: { heat: -1, order: -1 },
    role: '灵性溶剂、镜像双相、牵引潮汐'
  },
  mercury: {
    id: 'mercury',
    name: '水曜',
    title: '调和之汞',
    triPrima: { sulfur: 0.0, mercury: 1.0, salt: 0.2 },
    polarity: { heat: 0, order: 2 },
    role: '万能中和剂、降噪稳态、精准控时'
  },
  jupiter: {
    id: 'jupiter',
    name: '木曜',
    title: '生命之汞与温润之盐',
    triPrima: { sulfur: 0.1, mercury: 0.6, salt: 0.6 },
    polarity: { heat: 1, order: 1 },
    role: '有机生发、草木基底、缓冲毒性'
  },
  saturn: {
    id: 'saturn',
    name: '土曜',
    title: '恒定与死寂之盐',
    triPrima: { sulfur: 0.0, mercury: 0.0, salt: 1.2 },
    polarity: { heat: -3, order: 3 },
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

const STAR_LEXICON = aocDeepFreeze([
  // 日曜 (2)
  { starName: '太阳', aliases: ['烈日'], luminary: 'sun', tier: 'primary', weight: 1.0 },
  { starName: '长明星', aliases: [], luminary: 'sun', tier: 'secondary', weight: 0.7 },
  // 火曜 (3)
  { starName: '炽炬星', aliases: ['炽炬'], luminary: 'mars', tier: 'primary', weight: 1.0 },
  { starName: '赤月', aliases: ['火月'], luminary: 'mars', tier: 'secondary', weight: 0.7 },
  { starName: '离调星', aliases: ['离调'], luminary: 'mars', tier: 'secondary', weight: 0.7, extraSalt: 0.3 },
  // 金曜 (3)
  { starName: '潜日星', aliases: ['潜日'], luminary: 'venus', tier: 'primary', weight: 1.0 },
  { starName: '破晓星', aliases: ['晓侍星'], luminary: 'venus', tier: 'secondary', weight: 0.7 },
  { starName: '暮光星', aliases: ['暮侍星'], luminary: 'venus', tier: 'secondary', weight: 0.7 },
  // 月曜 (4)
  { starName: '三轮明月', aliases: ['三轮明月总司', '明月总司'], luminary: 'moon', tier: 'primary', weight: 1.0 },
  { starName: '双子星', aliases: ['双子'], luminary: 'moon', tier: 'primary', weight: 1.0, inversionCapable: true },
  { starName: '银侍星', aliases: ['银侍'], luminary: 'moon', tier: 'secondary', weight: 0.7 },
  { starName: '月坠', aliases: [], luminary: 'moon', tier: 'secondary', weight: 0.7 },
  // 水曜 (4)
  { starName: '时钟星', aliases: ['时钟'], luminary: 'mercury', tier: 'primary', weight: 1.0 },
  { starName: '钟摆星', aliases: ['钟摆'], luminary: 'mercury', tier: 'secondary', weight: 0.7 },
  { starName: '前刻星', aliases: ['前丝星'], luminary: 'mercury', tier: 'secondary', weight: 0.7 },
  { starName: '后刻星', aliases: ['后丝星'], luminary: 'mercury', tier: 'secondary', weight: 0.7 },
  // 木曜 (4)
  { starName: '苍帝星', aliases: ['苍帝'], luminary: 'jupiter', tier: 'primary', weight: 1.0 },
  { starName: '天帷星', aliases: ['天帷'], luminary: 'jupiter', tier: 'primary', weight: 1.0 },
  { starName: '青月', aliases: ['风月'], luminary: 'jupiter', tier: 'secondary', weight: 0.7 },
  { starName: '苍冕星', aliases: ['苍冕'], luminary: 'jupiter', tier: 'secondary', weight: 0.7 },
  // 土曜 (6)
  { starName: '守望星', aliases: ['守望'], luminary: 'saturn', tier: 'primary', weight: 1.0 },
  { starName: '白极星', aliases: ['白极'], luminary: 'saturn', tier: 'primary', weight: 1.0 },
  { starName: '渊瞳星', aliases: ['渊瞳'], luminary: 'saturn', tier: 'primary', weight: 1.0, inversionCapable: true, tabooInCooking: true },
  { starName: '银月', aliases: ['霜月'], luminary: 'saturn', tier: 'secondary', weight: 0.7 },
  { starName: '紫魄星', aliases: ['紫魄'], luminary: 'saturn', tier: 'secondary', weight: 0.7, inversionCapable: true, tabooInCooking: true },
  { starName: '老银色星环', aliases: ['银色星环'], luminary: 'saturn', tier: 'secondary', weight: 0.7 }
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
      polarity: { heat: 0, order: 0 }
    };
  }
  let s = 0;
  let m = 0;
  let l = 0;
  let heatSum = 0;
  let orderSum = 0;
  let weightSum = 0;

  for (let i = 0; i < stars.length; i++) {
    const anchor = stars[i];
    const info = getStarInfo(anchor.starName);
    const lum = LUMINARIES[anchor.luminary || (info && info.luminary)];
    if (!lum) continue;
    const w = info ? info.weight : (anchor.tier === 'secondary' ? 0.7 : 1.0);
    s += lum.triPrima.sulfur * w;
    m += lum.triPrima.mercury * w;
    l += lum.triPrima.salt * w + (info && info.extraSalt ? info.extraSalt : 0);
    heatSum += lum.polarity.heat * w;
    orderSum += lum.polarity.order * w;
    weightSum += w;
  }

  const normWeight = weightSum > 0 ? weightSum : 1;
  return {
    triPrima: {
      sulfur: aocRound2(s),
      mercury: aocRound2(m),
      salt: aocRound2(l)
    },
    polarity: {
      heat: aocRound2(heatSum / normWeight),
      order: aocRound2(orderSum / normWeight)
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
  const { triPrima, polarity } = computeTriPrimaFromStars(stars);

  return {
    occultRaw: text,
    essenceHead: essenceHead || (stars[0] ? LUMINARIES[stars[0].luminary].name : '未定'),
    aspectKeywords,
    stars,
    triPrima,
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
    polarity: parsed.polarity
  };
}

// Four-Discipline "One Engine, Four Craft Shells" authoritative presentation dictionary (v0.3)
const DISCIPLINE_WORKSHOP_SHELLS = aocDeepFreeze({
  alchemy: {
    id: 'alchemy',
    vesselStatusTitle: '釜象',
    preprocessTitle: '黑化研炼台（基础加工）',
    steps: [
      { index: 0, roman: 'I', label: '黑化', sub: '前道研炼', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '白化', sub: '主材基液', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '中化', sub: '辅材调和', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '黄化', sub: '引星结晶', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', title: '主材基液', hint: '定药体与基准品阶', required: true, actionPrefix: '主材' },
      secondary: { key: 'secondary', title: '辅材药魂', hint: '合炼配伍保品阶', required: true, actionPrefix: '副材' },
      medium: { key: 'medium', title: '中和灵媒', hint: '柔汞桥接化冲突', required: false, actionPrefix: '辅料中和' },
      catalyst: { key: 'catalyst', title: '引星药引', hint: '借星潮或镜像翻转', required: false, actionPrefix: '引星催化' }
    },
    targetPlaceholder: '例：镜霜隐息露 / 赤月爆燃瓶',
    produceLabel: '炼制成器',
    preprocessJoinText: '，再入釜配伍',
    riddleHeading: '釜中征兆与成器叙事方向'
  },
  forging: {
    id: 'forging',
    vesselStatusTitle: '砧火',
    preprocessTitle: '熔坯除杂炉（基础加工）',
    steps: [
      { index: 0, roman: 'I', label: '熔坯', sub: '熔锭碎矿', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '锻打', sub: '定骨咬合', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '淬火', sub: '冷却敛锋', slotTarget: 'medium' },
      { index: 3, roman: 'IV', label: '铭纹', sub: '嵌晶点化', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', title: '器胚 / 刃身', hint: '主材定骨与品阶', required: true, actionPrefix: '器胚主材' },
      secondary: { key: 'secondary', title: '护手 / 柄材骨架', hint: '辅件咬合保品阶', required: true, actionPrefix: '骨架副材' },
      medium: { key: 'medium', title: '淬火油 / 冷却液', hint: '中和炉温防脆裂', required: false, actionPrefix: '淬火中和' },
      catalyst: { key: 'catalyst', title: '铭文 / 嵌晶', hint: '引星点化赋器魂', required: false, actionPrefix: '铭文催化' }
    },
    targetPlaceholder: '例：白极寒铁短刃 / 守望重盾',
    produceLabel: '锻打造成器',
    preprocessJoinText: '，再上砧锻合',
    riddleHeading: '砧火征兆与成器叙事方向'
  },
  cooking: {
    id: 'cooking',
    vesselStatusTitle: '锅气',
    preprocessTitle: '切配腌渍案（基础加工）',
    steps: [
      { index: 0, roman: 'I', label: '备料', sub: '切配腌渍', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '文火', sub: '主材入锅', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '融味', sub: '高汤调和', slotTarget: 'secondary' },
      { index: 3, roman: 'IV', label: '收汁', sub: '秘辛点睛', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', title: '主食材', hint: '菜肴主体与品阶', required: true, actionPrefix: '主食材(主材)' },
      secondary: { key: 'secondary', title: '配膳辅材', hint: '风味衬底保品阶', required: true, actionPrefix: '配膳副材' },
      medium: { key: 'medium', title: '提鲜高汤 / 佐料', hint: '味觉调和融寒热', required: false, actionPrefix: '高汤调和' },
      catalyst: { key: 'catalyst', title: '星露秘辛', hint: '引星调味点睛', required: false, actionPrefix: '秘辛点睛' }
    },
    targetPlaceholder: '例：青月安神浓汤 / 祝圣金麦饼',
    produceLabel: '烹调成馔',
    preprocessJoinText: '，再入锅烹调',
    riddleHeading: '锅气征兆与成肴叙事方向'
  },
  tailoring: {
    id: 'tailoring',
    vesselStatusTitle: '梭韵',
    preprocessTitle: '纺线熟制架（基础加工）',
    steps: [
      { index: 0, roman: 'I', label: '理线', sub: '纺线熟制', slotTarget: 'preprocess' },
      { index: 1, roman: 'II', label: '剪裁', sub: '衣料立型', slotTarget: 'primary' },
      { index: 2, roman: 'III', label: '缀饰', sub: '丝线染合', slotTarget: 'medium' },
      { index: 3, roman: 'IV', label: '封边', sub: '绣饰赋纹', slotTarget: 'catalyst' }
    ],
    slots: {
      primary: { key: 'primary', title: '主布匹 / 魔皮', hint: '衣料主体与品阶', required: true, actionPrefix: '主料(主材)' },
      secondary: { key: 'secondary', title: '里衬与骨撑', hint: '辅材定型保品阶', required: true, actionPrefix: '里衬副材' },
      medium: { key: 'medium', title: '秘法丝线 / 染剂', hint: '缝合调和顺气机', required: false, actionPrefix: '丝染调和' },
      catalyst: { key: 'catalyst', title: '星纹纽扣 / 封印绣饰', hint: '引星点缀锁灵韵', required: false, actionPrefix: '绣饰点缀' }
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
    // Mathematical guardrail: strictly zero TriPrima so pure plain crafting never fakes +2 occult harmony
    triPrima: { sulfur: 0, mercury: 0, salt: 0 },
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

  // Soften extreme heat/cold toward neutral 0
  const origHeat = origProfile.polarity ? origProfile.polarity.heat : 0;
  const origOrder = origProfile.polarity ? origProfile.polarity.order : 0;
  let nextHeat = isPlain ? 0 : origHeat;
  if (!isPlain && Math.abs(origHeat) > 0.2) {
    const sign = origHeat > 0 ? 1 : -1;
    nextHeat = sign * Math.max(0, Math.abs(origHeat) - method.heatSoften);
  }
  const nextOrder = isPlain ? 0 : aocRound2(origOrder + method.orderDelta);

  const transformedProfile = {
    ...origProfile,
    triPrima: {
      sulfur: nextS,
      mercury: nextM,
      salt: nextL
    },
    polarity: {
      heat: aocRound2(nextHeat),
      order: nextOrder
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

function resolveEffectiveBatchQty(state) {
  const craftTier = (state && state.craftTier) || 'final';
  const rawQty = Math.max(1, parseInt((state && state.quantity) || 1, 10) || 1);
  const hasBlueprint = Boolean(state && state.hasBlueprint);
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

  // 1. Count allocations from all 4 reaction slots (including preprocessed items derived from raw stackId)
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    const slotKey = ALLOCATION_SLOT_KEYS[i];
    const slotItem = slots[slotKey];
    if (!slotItem) continue;
    const key = resolveItemAllocationKey(slotItem);
    if (!key) continue;
    const entry = ensureEntry(key, slotItem);
    const perUnit = Math.max(1, parseInt(slotItem.useQty || 1, 10) || 1);
    const used = perUnit * batchQty;
    entry.slotAllocatedCount += used;
    entry.allocatedCount += used;
    entry.occupiedBy.push(slotKey);
  }

  // 2. Count active preprocess staging allocation (prevents using the same raw unit in both preprocess and a reaction slot)
  if (state.preprocessItem) {
    const prepItem = state.preprocessItem;
    const key = resolveItemAllocationKey(prepItem);
    if (key) {
      const entry = ensureEntry(key, prepItem);
      const prepQty = Math.max(1, parseInt(state.preprocessQty || prepItem.useQty || 1, 10) || 1);
      entry.preprocessAllocatedCount += prepQty;
      entry.allocatedCount += prepQty;
      entry.occupiedBy.push('preprocess');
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
    effectiveBatchQty: batchQty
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
  const batchQty = resolveEffectiveBatchQty(state);
  const perUnit = Math.max(1, parseInt(opts.neededPerUnit || candidateItem.useQty || 1, 10) || 1);
  const needed = opts.neededQty != null ? Math.max(1, parseInt(opts.neededQty, 10) || 1) : perUnit * batchQty;

  // Simulate releasing the current target slot (and preprocess staging when committing from preprocess)
  const simulatedSlots = { ...(state.slots || {}) };
  simulatedSlots[targetSlotKey] = null;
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

  // Release whatever is currently staged in preprocess before evaluating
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

// ---- src/core/reactionOperators.js ----
const INVERSION_KEYWORD_RE = /反转|悖论|双相|剥离|颠倒|死寂|镜影|逆转/;
const TAILORING_KEYWORD_RE = /纤维|亚麻|皮|绒|羽|膜|织|隔绝|轻盈|柔润|庇护|流光|丝|壳/;

function collectSlotEntries(slots, disciplineId) {
  const ordered = [];
  const shell = getDisciplineShell(disciplineId || 'alchemy');
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const item = slots && slots[key];
    if (item && item.profile) {
      ordered.push({
        slotKey: key,
        slotLabel: shell.slots[key].actionPrefix,
        item
      });
    }
  }
  return ordered;
}

function downgradeQualityByOne(qualityId) {
  const idx = QUALITY_TIERS.findIndex((q) => q.id === qualityId);
  if (idx <= 0) return '普通';
  return QUALITY_TIERS[idx - 1].id;
}

function getHigherQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier >= infoB.tier ? infoA.id : infoB.id;
}

function getLowerQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier <= infoB.tier ? infoA.id : infoB.id;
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

function evaluateCraftingReaction(input) {
  const disciplineId = (input && input.discipline && CRAFT_DISCIPLINES[input.discipline])
    ? input.discipline
    : 'alchemy';
  const discipline = CRAFT_DISCIPLINES[disciplineId];
  const craftTier = input && input.craftTier === 'semi' ? 'semi' : 'final';
  const slots = (input && input.slots) || {};
  const skyContext = (input && input.skyContext) || null;
  const quantity = Math.max(1, parseInt(input && input.quantity, 10) || 1);
  const hasBlueprint = Boolean(input && input.hasBlueprint);
  const actorStats = (input && input.actorStats) || null;

  const entries = collectSlotEntries(slots, disciplineId);
  const primary = slots.primary && slots.primary.profile ? slots.primary : null;
  const secondary = slots.secondary && slots.secondary.profile ? slots.secondary : null;
  const medium = slots.medium && slots.medium.profile ? slots.medium : null;
  const catalyst = slots.catalyst && slots.catalyst.profile ? slots.catalyst : null;

  // Determine requested target quality & check same-quality dual-material rule
  const primaryQ = primary ? (primary.quality || '普通') : '普通';
  const secondaryQ = secondary ? (secondary.quality || primaryQ) : null;
  const requestedQuality = (input && input.targetQuality) || primaryQ;

  // Count distinct material names matching requestedQuality across primary/secondary/medium
  const coreForQuality = [primary, secondary, medium].filter(Boolean);
  const matchingDistinctNames = new Set();
  for (let i = 0; i < coreForQuality.length; i++) {
    const q = coreForQuality[i].quality || '普通';
    if (q === requestedQuality) {
      matchingDistinctNames.add(coreForQuality[i].profile.name);
    }
  }
  const hasBothCoreSlots = Boolean(primary && secondary);
  const primarySecondarySameQuality = Boolean(primary && secondary && primaryQ === secondaryQ);
  const sameQualityMet = hasBlueprint
    ? true
    : (hasBothCoreSlots && (primarySecondarySameQuality || matchingDistinctNames.size >= 2));

  let effectiveQuality = requestedQuality;
  let downgradeWarning = null;
  if (!hasBothCoreSlots) {
    downgradeWarning = '半成品/成品需至少投入主材与副材各 1 份，否则无法完整触发配伍。';
  } else if (!sameQualityMet) {
    const lowerQ = getLowerQuality(primaryQ, secondaryQ);
    effectiveQuality = lowerQ !== requestedQuality ? lowerQ : downgradeQualityByOne(requestedQuality);
    downgradeWarning = '同品质投入物不足 2 种（主材[' + primaryQ + '] / 副材[' + secondaryQ + ']）：按原版协议产出品质将自动降级为[' + effectiveQuality + ']';
  }

  const effectiveQualityInfo = getQualityInfo(effectiveQuality);

  // Check [史诗]+ controlled material license requirement
  const controlledItems = entries
    .filter((e) => getQualityInfo(e.item.quality || '普通').controlled)
    .map((e) => (e.item.displayName || e.item.profile.name) + '(' + (e.item.quality || '史诗') + ')');
  const controlledLicenseWarning = (effectiveQualityInfo.controlled || controlledItems.length > 0)
    ? '涉及[史诗]+ 管制材料或目标品质（' + (controlledItems.join('、') || effectiveQuality) + '），按原版协议需确认协会/公会管制许可与徽记前置。'
    : null;

  // Check blueprint batch restriction for final products
  const effectiveQuantity = (craftTier === 'final' && !hasBlueprint) ? 1 : quantity;
  const blueprintWarning = (craftTier === 'final' && quantity > 1 && !hasBlueprint)
    ? '无对应图纸时成品强制单件制作（已按 1 件计算，勾选持有图纸后可批量）。'
    : null;

  // Aggregate TriPrima, Heat, Order, Stars, Luminaries
  let sumS = 0;
  let sumM = 0;
  let sumL = 0;
  let maxHeat = -Infinity;
  let minHeat = Infinity;
  let heatTotal = 0;
  let orderTotal = 0;
  let dryPenaltyReduction = 0;

  const starItemCount = new Map(); // starName -> Set of slotKeys containing that star
  const luminarySet = new Set();
  const slotLuminaries = [];
  const primarySecondaryStars = new Set();
  let hasPreprocessed = false;

  for (let i = 0; i < entries.length; i++) {
    const { slotKey, item } = entries[i];
    const p = item.profile;
    const isPlain = p.domain === 'plain';
    // Mathematical guardrail: plain materials contribute strictly zero TriPrima & polarity
    const tp = isPlain ? { sulfur: 0, mercury: 0, salt: 0 } : (p.triPrima || { sulfur: 0, mercury: 0, salt: 0 });
    const pol = isPlain ? { heat: 0, order: 0 } : (p.polarity || { heat: 0, order: 0 });

    sumS += tp.sulfur;
    sumM += tp.mercury;
    sumL += tp.salt;

    if (pol.heat > maxHeat) maxHeat = pol.heat;
    if (pol.heat < minHeat) minHeat = pol.heat;
    heatTotal += pol.heat;
    orderTotal += pol.order;

    if (item.preprocessMeta && item.preprocessMeta.applied) {
      hasPreprocessed = true;
      dryPenaltyReduction = Math.max(dryPenaltyReduction, item.preprocessMeta.dryPenaltyReduction || 0.15);
    }

    const stars = isPlain ? [] : (Array.isArray(p.stars) ? p.stars : []);
    const thisLums = new Set();
    for (let j = 0; j < stars.length; j++) {
      const st = stars[j];
      luminarySet.add(st.luminary);
      thisLums.add(st.luminary);
      if (!starItemCount.has(st.starName)) {
        starItemCount.set(st.starName, new Set());
      }
      starItemCount.get(st.starName).add(slotKey);
      if (slotKey === 'primary' || slotKey === 'secondary') {
        primarySecondaryStars.add(st.starName);
      }
    }
    slotLuminaries.push({ slotKey, luminaries: thisLums });
  }

  const count = entries.length;
  const occultEntryCount = entries.filter((e) => e.item.profile.domain !== 'plain').length;
  const hasOccultInput = occultEntryCount > 0;
  const totalTri = sumS + sumM + sumL;
  const mercuryRatio = totalTri > 0 ? aocRound2(sumM / totalTri) : 0;
  const sulfurRatio = totalTri > 0 ? aocRound2(sumS / totalTri) : 0;
  const saltRatio = totalTri > 0 ? aocRound2(sumL / totalTri) : 0;
  const avgHeat = count > 0 ? aocRound2(heatTotal / count) : 0;
  const avgOrder = count > 0 ? aocRound2(orderTotal / count) : 0;
  const heatSpan = count >= 2 ? aocRound2(maxHeat - minHeat) : 0;

  const operators = [];
  const skyModifiers = [];
  let isInverted = false;
  let isDryStagnant = false;
  let isThermalClash = false;
  let isThermalSublimated = false;
  let isCookingTaboo = false;
  let hasOverload = false;

  if (count > 0 && hasOccultInput) {
    // Operator 1: TriPrima Golden Bridge (+2) vs Dry Stagnation (-2)
    if (sumS >= 0.5 && sumM >= 0.5 && sumL >= 0.5 && mercuryRatio >= 0.25 && mercuryRatio <= 0.5) {
      operators.push({
        id: 'triprima-harmony',
        name: '三原素圆融',
        delta: 2,
        category: 'operator',
        detail: '硫(' + aocRound2(sumS) + ')·汞(' + aocRound2(sumM) + ')·盐(' + aocRound2(sumL) + ')俱全且汞桥占比 ' + Math.round(mercuryRatio * 100) + '% 落入黄金区间'
      });
    } else if (sumS >= 0.8 && sumL >= 0.8 && sumM < Math.max(0.05, 0.2 - dryPenaltyReduction * 0.2)) {
      isDryStagnant = true;
      operators.push({
        id: 'dry-stagnant',
        name: '干涸滞涩',
        delta: -2,
        category: 'operator',
        detail: '烈硫(' + aocRound2(sumS) + ')与死盐(' + aocRound2(sumL) + ')无足够灵汞(' + aocRound2(sumM) + ')牵引，炉底干涩'
      });
    }

    // Operator 2: Thermal Clash (-3) vs Mercury/Soft-Mercury Sublimation (+2)
    if (heatSpan >= 5) {
      const mediumStars = medium && medium.profile && Array.isArray(medium.profile.stars)
        ? medium.profile.stars
        : [];
      const hasNeutralizer = mediumStars.some(
        (st) => st.luminary === 'mercury' || st.luminary === 'jupiter' || st.luminary === 'venus'
      );
      if (hasNeutralizer) {
        isThermalSublimated = true;
        operators.push({
          id: 'thermal-sublimation',
          name: '调和升华',
          delta: 2,
          category: 'operator',
          detail: '寒热极差达 ' + heatSpan + '，经槽位 C 柔汞媒介(' + (medium.displayName || medium.profile.name) + ')桥接化克为生'
        });
      } else {
        isThermalClash = true;
        operators.push({
          id: 'thermal-clash',
          name: '寒热激突',
          delta: -3,
          category: 'operator',
          detail: '投入物寒热极差达 ' + heatSpan + ' 且缺少水曜/木曜/金曜中和媒介，炸炉风险剧增'
        });
      }
    }

    // Operator 3: Star Resonance (+1) vs Excessive Overload (-3)
    const sharedPairStars = [];
    starItemCount.forEach((slotSet, starName) => {
      if (slotSet.size === 2) {
        sharedPairStars.push(starName);
      }
    });

    const allMarsOnly = occultEntryCount >= 3 && luminarySet.size === 1 && luminarySet.has('mars');
    const allSaturnOnly = occultEntryCount >= 3 && luminarySet.size === 1 && luminarySet.has('saturn');
    if (allMarsOnly || allSaturnOnly) {
      hasOverload = true;
      const overloadLabel = allMarsOnly ? '全火曜' : '全土曜';
      operators.push({
        id: 'luminary-overload',
        name: '偏亢过载',
        delta: -3,
        category: 'operator',
        detail: count + ' 味投入物全部堆叠' + overloadLabel + '且无异曜牵制，反应失控过载'
      });
    } else if (sharedPairStars.length > 0) {
      operators.push({
        id: 'star-resonance',
        name: '同星叠奏',
        delta: 1,
        category: 'operator',
        detail: '2 味投入物共享【' + sharedPairStars[0] + '】星位，权能纯度凝聚'
      });
    }

    // Operator 4: Mirror Polarity Inversion via Slot D (Catalyst) (-2)
    if (catalyst && catalyst.profile) {
      const catStars = Array.isArray(catalyst.profile.stars) ? catalyst.profile.stars : [];
      const hasInversionStar = catStars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.inversionCapable);
      });
      const catText = (catalyst.profile.essenceHead || '') + ' ' +
        (catalyst.profile.aspectKeywords || []).join(' ') + ' ' +
        (catalyst.profile.occultRaw || '');
      const hasInversionWord = INVERSION_KEYWORD_RE.test(catText);
      if (hasInversionStar || hasInversionWord) {
        isInverted = true;
        operators.push({
          id: 'mirror-inversion',
          name: '镜像翻转',
          delta: -2,
          category: 'operator',
          detail: '引星催化[' + (catalyst.displayName || catalyst.profile.name) + ']引发极性反转，主副材权能向暗面/逆向折射'
        });
      }
    }

    // Operator 5: Four Discipline Affinities (+1; Cooking Taboo -4)
    if (disciplineId === 'alchemy') {
      if ((luminarySet.has('mercury') || luminarySet.has('moon')) && !isDryStagnant) {
        operators.push({
          id: 'discipline-alchemy',
          name: '炼金汞媒契合',
          delta: 1,
          category: 'discipline',
          detail: '水曜/月曜灵汞参与调剂且未干涸，契合炼金法度'
        });
      }
    } else if (disciplineId === 'forging') {
      if ((luminarySet.has('mars') || luminarySet.has('sun')) && luminarySet.has('saturn')) {
        operators.push({
          id: 'discipline-forging',
          name: '锻造火盐淬炼',
          delta: 1,
          category: 'discipline',
          detail: '火曜/日曜熔炼之硫与土曜淬火之盐齐备，契合锻造炉火'
        });
      }
    } else if (disciplineId === 'cooking') {
      const hasTabooStar = entries.some((e) =>
        (e.item.profile.stars || []).some((st) => {
          const info = getStarInfo(st.starName);
          return Boolean(info && info.tabooInCooking);
        })
      );
      if (hasTabooStar) {
        isCookingTaboo = true;
        operators.push({
          id: 'discipline-cooking-taboo',
          name: '禁忌入膳',
          delta: -4,
          category: 'discipline',
          detail: '误投渊瞳星/紫魄星腐毒死寂之材入菜，锅气反噬'
        });
      } else if (luminarySet.has('jupiter') || luminarySet.has('venus')) {
        operators.push({
          id: 'discipline-cooking',
          name: '烹饪生机芬芳',
          delta: 1,
          category: 'discipline',
          detail: '木曜生机或金曜芬芳作底，契合秘香汤锅调膳'
        });
      }
    } else if (disciplineId === 'tailoring') {
      const hasTailorTrait = luminarySet.has('venus') || luminarySet.has('moon') || luminarySet.has('jupiter') ||
        entries.some((e) => e.item.profile.domain !== 'plain' && TAILORING_KEYWORD_RE.test(
          (e.item.profile.category || '') + ' ' + (e.item.profile.occultRaw || '') + ' ' + (e.item.profile.name || '')
        ));
      if (hasTailorTrait) {
        operators.push({
          id: 'discipline-tailoring',
          name: '裁缝柔韧织魔',
          delta: 1,
          category: 'discipline',
          detail: '含柔韧流光或庇护织线定性，契合附魔织梭'
        });
      }
    }

    // Sky & Three Moons Ephemeris Modifiers (positive = favorable, negative = adverse)
    if (skyContext && skyContext.ready) {
      // 1) Celestial homology with activeSkyOccult & ephemeris.highlightedStars (max +2)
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
      for (let i = 0; i < skyStars.length; i++) {
        const candidate = skyStars[i];
        if (!candidate.star || !primarySecondaryStars.has(candidate.star.starName)) continue;
        const delta = candidate.star.tier === 'primary' ? 2 : 1;
        if (!bestHomology || delta > bestHomology.delta) {
          bestHomology = {
            starName: candidate.star.starName,
            tier: candidate.star.tier,
            sourceName: candidate.sourceName,
            delta
          };
        }
      }
      if (bestHomology) {
        skyModifiers.push({
          id: 'sky-homology',
          name: bestHomology.tier === 'primary' ? '天时主星同源' : '天时次星同源',
          delta: bestHomology.delta,
          category: 'sky',
          detail: bestHomology.sourceName + '与主副材共享【' + bestHomology.starName + '】星位共鸣'
        });
      }

      // 2) Three Moons Tide
      const threeMoons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      if (threeMoons) {
        if (threeMoons.redMoon && threeMoons.redMoon.tidalStrength >= 1) {
          if (luminarySet.has('mars') || (luminarySet.has('sun') && avgHeat >= 1)) {
            skyModifiers.push({
              id: 'tide-red-moon-boost',
              name: '赤月潮汐增幅',
              delta: 1,
              category: 'tide',
              detail: '赤月盈满（' + (threeMoons.redMoon.phaseText || '潮涨') + '）助燃火系熔炼与烈性调剂'
            });
          } else if (!luminarySet.has('mars') && !luminarySet.has('sun') && avgHeat <= -1.5) {
            skyModifiers.push({
              id: 'tide-red-moon-counter',
              name: '赤月逆潮',
              delta: -1,
              category: 'tide',
              detail: '赤月盈满之热潮牵制纯寒霜凝晶'
            });
          }
        }
        if (threeMoons.silverMoon && threeMoons.silverMoon.tidalStrength >= 1) {
          if (luminarySet.has('saturn') || avgHeat <= -1) {
            skyModifiers.push({
              id: 'tide-silver-moon-boost',
              name: '银月潮汐同源',
              delta: 1,
              category: 'tide',
              detail: '银月盈满（' + (threeMoons.silverMoon.phaseText || '潮涨') + '）助益凝晶、封存与冷淬'
            });
          }
        }
        if (threeMoons.cyanMoon && threeMoons.cyanMoon.tidalStrength >= 1) {
          const hasPlant = entries.some((e) => e.item.profile.domain === 'plant');
          if (luminarySet.has('jupiter') || hasPlant || disciplineId === 'cooking' || disciplineId === 'tailoring') {
            skyModifiers.push({
              id: 'tide-cyan-moon-boost',
              name: '青月潮汐滋养',
              delta: 1,
              category: 'tide',
              detail: '青月盈满（' + (threeMoons.cyanMoon.phaseText || '潮涨') + '）滋养草木魔药、料理与织魔'
            });
          }
        }
      }

      // 3) Extreme Weather Alchemical Counter-Hedge (only outside sanctuary)
      const gateMode = skyContext.location && skyContext.location.gateMode;
      if (gateMode !== 'sanctuary' && Array.isArray(skyContext.activeSkyOccult)) {
        const hasBlizzard = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'blizzard');
        const hasScorch = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'scorch');
        if (hasBlizzard && avgHeat >= 1.8 && !luminarySet.has('saturn')) {
          skyModifiers.push({
            id: 'sky-counter-blizzard',
            name: '逆天象对冲（严寒压火）',
            delta: -2,
            category: 'sky',
            detail: '露天酷寒封山天象下强炼纯火曜/日曜造物，炉火受压'
          });
        } else if (hasScorch && avgHeat <= -1.5 && !luminarySet.has('mars') && !luminarySet.has('sun')) {
          skyModifiers.push({
            id: 'sky-counter-scorch',
            name: '逆天象对冲（酷暑融霜）',
            delta: -2,
            category: 'sky',
            detail: '露天酷暑炙烤天象下强凝寒霜造物，霜晶易散'
          });
        }
      }
    }
  }

  // Immutable Base DC + Check Bonus Guardrails:
  // checkBonus clamped to [-6, +5], and positive bonus capped at min(5, max(0, baseDc - max(4, ceil(baseDc * 0.5))))
  const allModifiers = [...operators, ...skyModifiers];
  const rawCheckBonus = allModifiers.reduce((acc, op) => acc + op.delta, 0);
  const rangeClampedBonus = aocClamp(rawCheckBonus, -6, 5);

  const baseDc = effectiveQualityInfo.baseDc;
  const maxPositiveBonus = Math.min(5, Math.max(0, baseDc - Math.max(4, Math.ceil(baseDc * 0.5))));
  const checkBonus = Math.min(rangeClampedBonus, maxPositiveBonus);
  const wasClamped = checkBonus !== rawCheckBonus;

  let clampNote = null;
  if (rawCheckBonus > 5 || rawCheckBonus < -6) {
    clampNote = '已按 [-6, +5] 护栏裁剪';
  }
  if (rangeClampedBonus > maxPositiveBonus) {
    clampNote = '触发低阶基准保底上限：' + effectiveQuality + '品质基准 DC ' + baseDc + ' 保持不变，正向检定加值封顶 +' + maxPositiveBonus;
  }

  // Dominant luminaries sorted by appearance count
  const lumCounts = {};
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item.profile.stars || [];
    for (let j = 0; j < stars.length; j++) {
      const lid = stars[j].luminary;
      lumCounts[lid] = (lumCounts[lid] || 0) + (stars[j].tier === 'primary' ? 1.0 : 0.7);
    }
  }
  const dominantLuminaries = Object.keys(lumCounts)
    .sort((a, b) => lumCounts[b] - lumCounts[a])
    .map((id) => ({ id, name: LUMINARIES[id] ? LUMINARIES[id].name : id, weight: aocRound2(lumCounts[id]) }));

  return {
    ready: count > 0,
    canProduce: hasBothCoreSlots,
    discipline,
    craftTier,
    quantity: effectiveQuantity,
    requestedQuantity: quantity,
    hasBlueprint,
    entries,
    requestedQuality,
    effectiveQuality,
    baseDc,
    rawCheckBonus,
    checkBonus,
    maxPositiveBonus,
    wasClamped,
    clampNote,
    sameQualityMet,
    downgradeWarning,
    controlledLicenseWarning,
    blueprintWarning,
    hasPreprocessed,
    dicePoolAdvice: computeDicePoolAdvice(actorStats, effectiveQualityInfo.tier),
    triPrima: {
      sulfur: aocRound2(sumS),
      mercury: aocRound2(sumM),
      salt: aocRound2(sumL),
      total: aocRound2(totalTri),
      ratios: {
        sulfur: sulfurRatio,
        mercury: mercuryRatio,
        salt: saltRatio
      },
      inGoldenMercuryBand: sumS >= 0.5 && sumM >= 0.5 && sumL >= 0.5 && mercuryRatio >= 0.25 && mercuryRatio <= 0.5
    },
    polarity: {
      avgHeat,
      avgOrder,
      maxHeat: count > 0 ? aocRound2(maxHeat) : 0,
      minHeat: count > 0 ? aocRound2(minHeat) : 0,
      heatSpan
    },
    flags: {
      isInverted,
      isDryStagnant,
      isThermalClash,
      isThermalSublimated,
      isCookingTaboo,
      hasOverload
    },
    dominantLuminaries,
    operators,
    skyModifiers,
    allModifiers
  };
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

function sanitizeNoStatNumbers(text) {
  // Hard guardrail: strip any accidental numeric game stat expressions like +15%, +20点, 1d20, 攻击力+5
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
  const heat = reaction.polarity ? reaction.polarity.avgHeat : 0;
  const isOilSolvent = discId === 'alchemy' && options && options.alchemySolvent === 'oil';

  if (flags.isCookingTaboo) {
    return '锅中汤汁泛起诡异的墨紫冷泡，蒸气带着刺鼻苦涩与寒意，宛如禁忌阴影在汤面翻卷';
  }
  const vesselPlace = discId === 'forging'
    ? '砧火中'
    : (discId === 'cooking' ? '锅中' : (discId === 'tailoring' ? '绷面上' : '釜中'));
  if (flags.isThermalClash) {
    return vesselPlace + '冷焰与霜雾剧烈冲撞，壁面发出细密的脆响与爆裂火星，气机躁烈难驯';
  }
  if (flags.isThermalSublimated) {
    return '柔润灵媒化作桥梁托住冰火两极，' + vesselPlace + '浮起半澄半炽的双色光环，静极而生威';
  }
  if (flags.hasOverload) {
    return '过载的同源星力在器皿深处呼啸堆叠，炉壁嗡鸣震颤，光晕刺目欲溢';
  }
  if (flags.isInverted) {
    return vesselPlace + '浮起一层暗银镜膜，原本升腾的光色悄然倒卷沉入器底，映出与常理相反的幽微倒影';
  }
  if (flags.isDryStagnant) {
    return '器底干涩焦鸣，结晶与灰屑彼此排斥凝滞，似缺一缕灵液牵引成流';
  }

  if (discId === 'forging') {
    if (heat >= 1.5) return '炉火吐出致密的金赤长舌，金属胚体泛起匀称的熔纹，敲击间回声清越沉厚';
    if (heat <= -1.0) return '寒淬水雾在胚体表面凝出细密霜纹，冷光内敛，刃脊似有月色流走';
    return '砧台火色温润沉稳，铁髓与星辉在锤息间缓慢咬合，渐渐现出凝练纹理';
  }
  if (discId === 'cooking') {
    if (heat >= 1.2) return '汤锅滚起细密金泡，焦香与草木辛韵随热气扶摇直上，令周遭空气微醺暖融';
    if (heat <= -0.8) return '清汤表面浮着一层薄如晨露的冷香雾气，色泽澄明剔透，令人心神一静';
    return '锅中沸腾匀称柔和，草木与果蜜的余香交织回环，化作温润不散的氤氲气雾';
  }
  if (discId === 'tailoring') {
    if (heat >= 1.2) return '织梭穿梭间丝缕泛起微暖辉泽，针脚密实而暗藏锋芒，布面似有流火轻拂';
    if (heat <= -0.8) return '丝线在冷光下显出银霜般柔滑的垂坠感，经纬交错处几乎吸尽周遭杂音';
    return '经纬线在梭影中轻柔贴合，料面流转着内敛而匀称的微光，触感温顺服帖';
  }

  // Default: alchemy
  if (isOilSolvent) {
    if (heat >= 1.5) return '釜中秘油泛起浓稠琥珀热纹，赤金油晕沿玻壁缓慢攀升，散出温厚而隐锐的脂香';
    if (heat <= -1.0) return '釜中冷油凝出绸缎般的银霜油膜，寒意沉于脂底，微光蛰伏无声';
    return '釜内油相溶媒缓慢旋流，琥珀脂光将诸材秘性温润裹挟，气机绵密顺服';
  }
  if (heat >= 1.5) return '釜中溶液翻涌着细密炽泡，金红微芒沿着玻壁螺旋攀升，散出干烈而锐利的气息';
  if (heat <= -1.0) return '釜中清液凝出薄如蝉翼的镜面霜纹，寒雾贴着釜沿缓缓垂落，静谧无声';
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

function composeBlackboxAndRiddle(reaction, options) {
  const shell = getDisciplineShell(reaction && reaction.discipline && reaction.discipline.id);
  const allPlain = reaction && Array.isArray(reaction.entries) && reaction.entries.length > 0 &&
    reaction.entries.every((e) => e.item.profile.domain === 'plain');

  if (!reaction || !reaction.ready) {
    return {
      blackbox: {
        vesselStatusTitle: shell.vesselStatusTitle,
        vesselColorName: '素白静置',
        vesselHex: '#8d867a',
        thermalState: '静冷未燃',
        thermalLevel: 15,
        sensoryVisual: '器皿洁净待料，尚未引燃炉火。请择取主材与副材入槽。',
        balanceHint: '炉中空明，三原素尚未入席。',
        skyWhisper: '天幕静候开炉。',
        fragments: ['待料', '静炉']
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

  const avgHeat = reaction.polarity ? reaction.polarity.avgHeat : 0;
  const flags = reaction.flags || {};

  // Thermal pointer 0..100
  let thermalLevel = Math.round(aocClamp(50 + avgHeat * 14 + (flags.isThermalClash ? 18 : 0) + (flags.hasOverload ? 15 : 0), 8, 96));
  let thermalState = '温润可控';
  if (flags.isThermalClash || flags.hasOverload || flags.isCookingTaboo) {
    thermalState = '狂躁欲裂';
  } else if (avgHeat >= 1.8) {
    thermalState = '炽盛奔涌';
  } else if (avgHeat >= 0.6) {
    thermalState = '温煦升腾';
  } else if (avgHeat <= -1.6) {
    thermalState = '寒冽凝霜';
  } else if (avgHeat <= -0.5) {
    thermalState = '清冷沉静';
  }

  // Sensory balance hint (strictly no numbers!)
  let balanceHint = allPlain
    ? '凡尘胚料质朴稳重，无星曜偏性干涉，全凭匠艺本功成器。'
    : '器中气机平稳流转，静待合炼定型。';
  if (!allPlain) {
    if (reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) {
      balanceHint = '液面旋涡匀称，硫汞盐气机浑圆顺服，毫无滞涩之感。';
    } else if (flags.isDryStagnant) {
      balanceHint = '器底干涩焦鸣，烈性与凝滞相抗，似缺灵液牵引。';
    } else if (flags.isThermalClash) {
      balanceHint = '两股寒热烈性在暗中剧烈冲撞，亟需温和灵媒居中调停。';
    } else if (flags.isThermalSublimated) {
      balanceHint = '原本相克的极性在灵媒牵引下意外相容，气机隐隐拔升。';
    } else if (flags.hasOverload) {
      balanceHint = '同源星力堆叠过盛，器壁微微发颤，已有溢满反噬之兆。';
    } else if (flags.isInverted) {
      balanceHint = '催化剂激起幽微镜影，釜中原本的性味正悄悄向暗面折返。';
    }
  }

  // Sky whisper (no numbers!)
  let skyWhisper = '室内灯火安宁，星潮未见明显起伏。';
  const skyMods = reaction.skyModifiers || [];
  if (skyMods.length > 0) {
    const firstSky = skyMods[0];
    if (firstSky.delta > 0) {
      skyWhisper = '窗外天时星辉隐隐垂照釜面，炉中气机颇为顺服。';
    } else {
      skyWhisper = '外界天象气脉与炉火隐隐相拗，控火需格外留神。';
    }
  }

  const themes = collectAspectThemes(reaction);
  const fragments = themes.slice(0, 3);
  if (fragments.length < 2) {
    fragments.push(flags.isInverted ? '倒影' : '凝韵');
  }

  const phase1Visual = sanitizeNoStatNumbers(describeVesselVisual(reaction, options));
  const vectorCore = themes.slice(0, 3).join('、');
  const phase2Vector = sanitizeNoStatNumbers('气机向【' + vectorCore + '】缓缓收束');
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes));

  const fullText = sanitizeNoStatNumbers(
    '「' + phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor + '」'
  );

  return {
    blackbox: {
      vesselStatusTitle: shell.vesselStatusTitle,
      vesselColorName: allPlain ? '素朴原色' : palette.name,
      vesselHex: allPlain ? '#8e887f' : palette.hex,
      thermalState: allPlain ? '常火平缓' : thermalState,
      thermalLevel: allPlain ? 42 : thermalLevel,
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
const DEFAULT_CUSTOM_PROMPT_TEMPLATE =
  '{{征兆}}\n（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）';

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
  if (skyContext && skyContext.ready && skyContext.source === 'astaria-live') {
    const periodMap = { morning: '晨间', noon: '正午', dusk: '黄昏', night: '夜晚' };
    const pText = skyContext.time && periodMap[skyContext.time.period] ? periodMap[skyContext.time.period] : '';
    const skyNames = (reaction.skyModifiers || []).map((m) => m.name);
    if (skyNames.length > 0) {
      parts.push((pText ? pText : '') + skyNames.join('、'));
    } else if (pText) {
      parts.push(pText + '常规天时');
    }
  } else if (reaction.skyModifiers && reaction.skyModifiers.length > 0) {
    parts.push(reaction.skyModifiers.map((m) => m.name).join('、'));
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
    .replace(/\{\{\s*加值\s*\}\}/g, ctx.checkBonusText || '');
}

function buildReactionActionText(params) {
  const reaction = params && params.reaction;
  const composed = params && params.composed;
  const skyContext = params && params.skyContext;
  const targetName = String((params && params.targetName) || '').trim() ||
    (reaction && reaction.discipline ? '未命名' + reaction.discipline.name + '造物' : '未命名造物');

  if (!reaction || !reaction.ready) {
    return '';
  }

  const disc = reaction.discipline || CRAFT_DISCIPLINES.alchemy;
  const shell = getDisciplineShell(disc.id);
  const tierLabel = reaction.craftTier === 'semi' ? '半成品' : '成品';
  const qtyText = '×' + reaction.quantity;
  const blueprintNote = reaction.craftTier === 'final'
    ? (reaction.hasBlueprint ? '｜持图纸' : '｜无图纸单件')
    : '';

  const lines = [];
  lines.push('【发起生产制作】');
  lines.push(
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · ' + tierLabel +
    '（目标：' + targetName + ' ' + qtyText + '｜目标品质：' + reaction.effectiveQuality + blueprintNote + '）'
  );

  // Preprocess declarations (if any slot used the preprocess mortar/workbench)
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

  if (disc.id === 'alchemy' && params && (params.alchemySolvent === 'water' || params.alchemySolvent === 'oil')) {
    const solventLabel = params.alchemySolvent === 'oil'
      ? '油相（秘油 / 脂膏溶媒）'
      : '水相（澄露 / 精馏溶媒）';
    lines.push('- 炼金溶媒：' + solventLabel);
  }

  const summary = buildSkyAndOperatorSummary(reaction, skyContext);
  lines.push('- 天时与配伍：' + summary);

  lines.push(
    '- 原版基准DC：保持不变（' + reaction.effectiveQuality + '品质基准 DC ' + reaction.baseDc + '）'
  );
  lines.push(
    '- 神秘学调剂检定加值：' + formatCheckBonus(reaction.checkBonus) +
    '（直接加减至本次<生产制作协议>第二阶段 {制作检定} 的 d20 检定结果，原版品质基准 DC 保持不变）'
  );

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
        checkBonusText: formatCheckBonus(reaction.checkBonus)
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
  '一': 1, '二': 2, '三': 3, '四': 4, '五': 5, '六': 6,
  '1': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6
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
  const m = String(text).match(/材料\s*DC\s*修正\s*([+-]\s*\d+)/i);
  if (!m) return null;
  const normalized = m[1].replace(/\s+/g, '');
  return 'DC' + normalized;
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
        const dcTag = extractMaterialDcTag(readable);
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
    const tokens = rawInventory
      .split(/[、，,;；\r\n]+/)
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
  const tierRaw = unwrapMvuLeaf(hero.生命层级 || hero.层级 || hero.阶位 || statData.生命层级);
  if (typeof tierRaw === 'number' && Number.isFinite(tierRaw)) {
    lifeTier = Math.max(1, Math.min(6, Math.floor(tierRaw)));
  } else if (typeof tierRaw === 'string') {
    const m = tierRaw.match(/([一二三四五六1-6])/);
    if (m && CHINESE_TIER_MAP[m[1]]) {
      lifeTier = CHINESE_TIER_MAP[m[1]];
    }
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
      materialDcNote: raw.materialDcNote || null,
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
    filteredCount,
    plainCount,
    totalRawCount: extracted.items.length,
    sourceShape: extracted.sourceShape,
    actorStats: extractActorStats(statData)
  };
}

// ---- src/bridge/astariaProvider.js ----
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
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3.5v2.2M12 18.3v2.2M3.5 12h2.2M18.3 12h2.2M5.9 5.9l1.6 1.6M16.5 16.5l1.6 1.6M18.1 5.9l-1.6 1.6M7.5 16.5l-1.6 1.6"/>',
  solventWater: '<polygon points="4.5,6.2 19.5,6.2 12,18.8"/><line x1="8.2" y1="10.2" x2="15.8" y2="10.2" opacity=".75"/>',
  solventOil: '<polygon points="12,5.2 19.5,17.8 4.5,17.8"/><circle cx="12" cy="13.6" r="1.9" fill="currentColor" stroke="none"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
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
const ASTROLABE_CX = 130;
const ASTROLABE_CY = 130;

const LUMINARY_ORDER = [
  { id: 'sun', angle: 0 },
  { id: 'moon', angle: 51.43 },
  { id: 'mars', angle: 102.86 },
  { id: 'mercury', angle: 154.29 },
  { id: 'jupiter', angle: 205.71 },
  { id: 'venus', angle: 257.14 },
  { id: 'saturn', angle: 308.57 }
];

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
  if (f.isInverted) return 'inverted';
  if (f.isThermalClash || f.hasOverload || f.isCookingTaboo || f.isDryStagnant || reaction.checkBonus <= -2) {
    return 'clash';
  }
  if (reaction.canProduce && ((reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) || f.isThermalSublimated || reaction.checkBonus >= 2)) {
    return 'harmonic';
  }
  return 'charging';
}

function renderMiniLuminaryGlyph(id, x, y, active) {
  const op = active ? '0.96' : '0.26';
  const sw = active ? '1.15' : '0.85';
  const stroke = active ? 'var(--aoc-vessel-hue)' : 'currentColor';
  let inner = '';
  if (id === 'sun') {
    inner = '<circle cx="0" cy="0" r="3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><circle cx="0" cy="0" r="1.05" fill="' + stroke + '" stroke="none"/>';
  } else if (id === 'moon') {
    inner = '<path d="M1.4-3.4a3.5 3.5 0 1 0 0 6.8 2.8 2.8 0 0 1 0-6.8Z" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mars') {
    inner = '<circle cx="-0.9" cy="1" r="2.7" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M1-0.9L3.5-3.4M1.5-3.4h2v2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mercury') {
    inner = '<circle cx="0" cy="0" r="2.3" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M-2.2-3.5a2.4 2.4 0 0 0 4.4 0M0 2.3v2.5M-1.5 3.8h3" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'jupiter') {
    inner = '<path d="M-2.6-2.8c2.2 0 3.2 1.2 2.2 3L-2.4 1.6h5.2M1-3.3v7.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'venus') {
    inner = '<circle cx="0" cy="-1.2" r="2.5" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M0 1.3v3.3M-1.8 3.2h3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else {
    inner = '<path d="M-2.2-3.6v6.4M-3.5-1.8h2.6M-2.2 0.3c1.6-1.4 3.5-0.8 3.5 1.1 0 1.3-0.7 2.2-1.8 2.8" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  }
  const halo = active
    ? '<circle cx="0" cy="0" r="7.2" fill="var(--aoc-vessel-hue)" opacity="0.14" stroke="none"/>'
    : '';
  return '<g class="aoc-astro-glyph' + (active ? ' aoc-glyph-active' : '') + '" transform="translate(' + x + ' ' + y + ')" opacity="' + op + '">' + halo + inner + '</g>';
}

function buildDialTicks() {
  const parts = [];
  for (let i = 0; i < 72; i++) {
    const deg = i * 5;
    const isMajor = i % 6 === 0;
    const rOuter = 109;
    const rInner = isMajor ? 102 : 105.5;
    const p1 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rOuter, deg);
    const p2 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rInner, deg);
    parts.push(
      '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"' +
      ' stroke="currentColor" stroke-width="' + (isMajor ? '0.95' : '0.6') + '"' +
      ' opacity="' + (isMajor ? '0.42' : '0.2') + '"/>'
    );
  }
  return parts.join('');
}

const CACHED_DIAL_TICKS = buildDialTicks();

function buildDisciplineWatermark(disciplineId, alchemySolvent) {
  if (disciplineId === 'forging') {
    // Classic horn anvil (smooth tapered horn, waist, flared base) + cross-peen hammer
    // with its handle thrown outward to the right, face poised just above the anvil face
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M92 135Q100 131 110 131H158V137H146Q140 139 139 146V150Q141 157 150 160L152 166H108L110 160Q119 157 121 150V146Q120 141 116 139Q102 139 92 135Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" fill="none"/>' +
        '<path d="M122 146H138" stroke="currentColor" stroke-width="0.65" opacity="0.4"/>' +
        '<g transform="translate(118 121) rotate(-6)">' +
          '<path d="M-6 -9L-2.5 -13H2.5L6 -9V6L7.5 9H-7.5L-6 6Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" fill="none"/>' +
          '<path d="M-6 -9H6" stroke="currentColor" stroke-width="0.7" opacity="0.5"/>' +
          '<path d="M6 0H52" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' +
          '<path d="M34 0H52" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity="0.9"/>' +
        '</g>' +
      '</g>'
    );
  }
  if (disciplineId === 'cooking') {
    // Etched twin-ring copper cauldron + resting ladle + three rising aroma arcs
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M104 128h52v11c0 12-10 21-26 21s-26-9-26-21v-11Z" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
        '<ellipse cx="130" cy="128" rx="26" ry="5" stroke="currentColor" stroke-width="1.05" fill="none"/>' +
        '<circle cx="99.5" cy="135" r="3.6" stroke="currentColor" stroke-width="0.95" fill="none"/>' +
        '<circle cx="160.5" cy="135" r="3.6" stroke="currentColor" stroke-width="0.95" fill="none"/>' +
        '<path d="M142 128l15-21" stroke="currentColor" stroke-width="1.05" fill="none"/>' +
        '<circle cx="158" cy="105.5" r="1.5" fill="currentColor" stroke="none"/>' +
        '<path d="M118 120c-3-5 3-9 0-15M130 119c-3-6 3-11 0-17M142 121c-2.5-5 2.5-8 0-13" stroke="currentColor" stroke-width="0.85" opacity="0.72" fill="none"/>' +
      '</g>'
    );
  }
  if (disciplineId === 'tailoring') {
    // Classical pointed weaving shuttle + crossed silver needle & flowing thread arc
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M97 130c14-14 52-14 66 0-14 14-52 14-66 0Z" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
        '<path d="M114 130c7-5 25-5 32 0-7 5-25 5-32 0Z" stroke="currentColor" stroke-width="0.8" opacity="0.72" fill="none"/>' +
        '<path d="M122 126.5v7M130 125.5v9M138 126.5v7" stroke="currentColor" stroke-width="0.7" opacity="0.58" fill="none"/>' +
        '<path d="M112 153l36-46" stroke="currentColor" stroke-width="1.1" fill="none"/>' +
        '<ellipse cx="149.5" cy="105" rx="1.6" ry="3.2" transform="rotate(38 149.5 105)" stroke="currentColor" stroke-width="0.8" fill="none"/>' +
        '<path d="M149 107c11 6 14 20 2 32s-26 14-36 10" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2.5 2.5" opacity="0.62" fill="none"/>' +
      '</g>'
    );
  }
  // Alchemy: Etched alembic flask with Water (▽) or Oil (△) inner alchemical seal
  const solventInner = alchemySolvent === 'oil'
    ? '<polygon points="130,130.5 137,142.5 123,142.5" stroke="var(--aoc-vessel-hue)" stroke-width="1" fill="var(--aoc-vessel-hue)" fill-opacity="0.14"/>' +
      '<circle cx="130" cy="138.8" r="1.5" fill="var(--aoc-vessel-hue)" stroke="none"/>'
    : '<polygon points="123,132 137,132 130,144" stroke="var(--aoc-vessel-hue)" stroke-width="1" fill="var(--aoc-vessel-hue)" fill-opacity="0.12"/>' +
      '<line x1="126" y1="135.5" x2="134" y2="135.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.8" opacity="0.75"/>';
  return (
    '<g class="aoc-astro-watermark" opacity="0.64">' +
      '<path d="M124 103h12M126 103v12l-13 18a18.5 18.5 0 1 0 34 0l-13-18v-12" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<path d="M114.5 136c9-3 22-3 31 0" stroke="currentColor" stroke-width="0.75" opacity="0.45" fill="none"/>' +
      '<path d="M119 158h22" stroke="currentColor" stroke-width="0.8" opacity="0.55" fill="none"/>' +
      solventInner +
    '</g>'
  );
}

function buildChordWebLayer(entries, flags, visualState, allPlain) {
  if (!entries || entries.length === 0 || allPlain) {
    return '<g class="aoc-astro-chords" opacity="0.18"><circle cx="130" cy="130" r="68" stroke="currentColor" stroke-width="0.7" stroke-dasharray="2 6" fill="none"/></g>';
  }

  // Map each occupied slot entry to a deterministic point on the r=76 chord ring
  const usedAngles = {};
  const pts = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const stars = entry.item && entry.item.profile && Array.isArray(entry.item.profile.stars)
      ? entry.item.profile.stars
      : [];
    const lumId = stars[0] ? stars[0].luminary : null;
    const baseObj = LUMINARY_ORDER.find((l) => l.id === lumId);
    let deg = baseObj ? baseObj.angle : ((i * 90 + 45) % 360);
    const key = String(Math.round(deg));
    if (usedAngles[key]) {
      deg = (deg + 24 * usedAngles[key]) % 360;
    }
    usedAngles[key] = (usedAngles[key] || 0) + 1;
    pts.push(polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 75, deg));
  }

  const isClash = visualState === 'clash';
  const isDry = Boolean(flags && flags.isDryStagnant);
  const isSublimated = Boolean(flags && flags.isThermalSublimated);
  const dashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="7 4 2 4"' : '');
  const chordStroke = isClash ? 'var(--aoc-bad)' : 'var(--aoc-vessel-hue)';
  const parts = [];

  if (pts.length === 1) {
    parts.push(
      '<line x1="130" y1="130" x2="' + pts[0].x + '" y2="' + pts[0].y + '" stroke="' + chordStroke + '" stroke-width="0.95" opacity="0.72"' + dashAttr + '/>'
    );
  } else {
    // Perimeter polygon connecting active slot star points
    const polyPoints = pts.map((p) => p.x + ',' + p.y).join(' ');
    parts.push(
      '<polygon points="' + polyPoints + '" stroke="' + chordStroke + '" stroke-width="1" fill="' + chordStroke + '" fill-opacity="0.05" opacity="0.78"' + dashAttr + '/>'
    );
    // For 4 slots, add subtle internal cross-chords completing the astral seal
    if (pts.length >= 4) {
      parts.push(
        '<line x1="' + pts[0].x + '" y1="' + pts[0].y + '" x2="' + pts[2].x + '" y2="' + pts[2].y + '" stroke="' + chordStroke + '" stroke-width="0.75" opacity="0.45"' + dashAttr + '/>' +
        '<line x1="' + pts[1].x + '" y1="' + pts[1].y + '" x2="' + pts[3].x + '" y2="' + pts[3].y + '" stroke="' + chordStroke + '" stroke-width="0.75" opacity="0.45"' + dashAttr + '/>'
      );
    }
  }

  // Vertex pin dots
  for (let i = 0; i < pts.length; i++) {
    parts.push(
      '<circle cx="' + pts[i].x + '" cy="' + pts[i].y + '" r="2.6" fill="' + chordStroke + '" stroke="none" opacity="0.92"/>' +
      '<circle cx="' + pts[i].x + '" cy="' + pts[i].y + '" r="5.5" stroke="' + chordStroke + '" stroke-width="0.7" opacity="0.35" fill="none"/>'
    );
  }

  // Thermal Sublimation twin counter-rings (Silver + Gold harmony halo)
  if (isSublimated) {
    parts.push(
      '<circle class="aoc-astro-subl-ring-a" cx="130" cy="130" r="65" stroke="#d4a56a" stroke-width="0.9" stroke-dasharray="28 16" opacity="0.68" fill="none"/>' +
      '<circle class="aoc-astro-subl-ring-b" cx="130" cy="130" r="60" stroke="#9fb4c7" stroke-width="0.9" stroke-dasharray="20 18" opacity="0.62" fill="none"/>'
    );
  }

  // Clash eccentric offset ring (subtle disharmony)
  const offsetTransform = isClash ? ' transform="translate(2.5 -1.8)"' : '';
  return '<g class="aoc-astro-chords"' + offsetTransform + '>' + parts.join('') + '</g>';
}

function buildBarycenterLayer(reaction, visualState, allPlain) {
  if (allPlain) {
    return (
      '<g class="aoc-astro-barycenter">' +
        '<circle cx="130" cy="130" r="46" stroke="currentColor" stroke-width="0.75" opacity="0.24" fill="none"/>' +
        '<circle cx="130" cy="130" r="24" stroke="currentColor" stroke-width="0.65" opacity="0.2" fill="none"/>' +
      '</g>'
    );
  }

  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const ratios = tp && tp.ratios ? tp.ratios : null;
  const rawS = hasPrima && ratios && Number.isFinite(ratios.sulfur) ? ratios.sulfur : (hasPrima ? (tp.sulfur / tp.total) : 0.333);
  const rawM = hasPrima && ratios && Number.isFinite(ratios.mercury) ? ratios.mercury : (hasPrima ? (tp.mercury / tp.total) : 0.334);
  const rawL = hasPrima && ratios && Number.isFinite(ratios.salt) ? ratios.salt : (hasPrima ? (tp.salt / tp.total) : 0.333);
  const ratioSum = (rawS + rawM + rawL) || 1;
  const sPct = rawS / ratioSum;
  const mPct = rawM / ratioSum;
  const lPct = rawL / ratioSum;

  // Equilateral alchemical triangle vertices (radius 48 around 130,130)
  // Top = Sulfur, Bottom-Left = Mercury, Bottom-Right = Salt (NO text labels inside!)
  const vS = { x: 130, y: 82 };
  const vM = { x: 88.43, y: 154 };
  const vL = { x: 171.57, y: 154 };

  const bx = Number((vS.x * sPct + vM.x * mPct + vL.x * lPct).toFixed(2));
  const by = Number((vS.y * sPct + vM.y * mPct + vL.y * lPct).toFixed(2));

  const isInverted = visualState === 'inverted';
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const invertTransform = isInverted ? ' transform="translate(0 260) scale(1 -1)"' : '';

  const coreNode = isInverted
    ? (
      // Hollow eclipse ring when mirror-inverted
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="6.2" fill="#0d0c14" stroke="#b8c4d4" stroke-width="1.4"/>' +
      '<circle cx="' + bx + '" cy="' + by + '" r="10.5" fill="none" stroke="#9fb4c7" stroke-width="0.7" opacity="0.45"/>'
    )
    : (
      '<circle cx="' + bx + '" cy="' + by + '" r="' + (isGolden ? '11.5' : '8.5') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.18' : '0.08') + '" stroke="none"/>' +
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="' + (hasPrima ? '3.4' : '2.2') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.96' : '0.45') + '" stroke="none"/>'
    );

  return (
    '<g class="aoc-astro-barycenter"' + invertTransform + '>' +
      '<polygon points="' + vS.x + ',' + vS.y + ' ' + vM.x + ',' + vM.y + ' ' + vL.x + ',' + vL.y + '" stroke="currentColor" stroke-width="0.75" opacity="' + (hasPrima ? '0.32' : '0.16') + '" fill="none"/>' +
      '<circle cx="' + vS.x + '" cy="' + vS.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      '<circle cx="' + vM.x + '" cy="' + vM.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      '<circle cx="' + vL.x + '" cy="' + vL.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      // Center golden equilibrium target ring (subtle visual tell in blackbox mode)
      '<circle cx="130" cy="130" r="16" stroke="' + (isGolden ? '#d4a56a' : 'currentColor') + '" stroke-width="' + (isGolden ? '1.1' : '0.7') + '" stroke-dasharray="' + (isGolden ? 'none' : '2 4') + '" opacity="' + (isGolden ? '0.78' : '0.24') + '" fill="none"/>' +
      coreNode +
    '</g>'
  );
}

function renderDisciplineStageSvg(disciplineId, reaction, slots, options) {
  const disc = disciplineId || 'alchemy';
  const visualState = resolveStageVisualState(reaction);
  const entries = (reaction && Array.isArray(reaction.entries)) ? reaction.entries : [];
  const flags = (reaction && reaction.flags) ? reaction.flags : {};
  const alchemySolvent = (options && options.alchemySolvent === 'oil') ? 'oil' : 'water';
  const allPlain = entries.length > 0 && entries.every((e) => e.item && e.item.profile && e.item.profile.domain === 'plain');

  const hasP = Boolean(slots && slots.primary);
  const hasS = Boolean(slots && slots.secondary);
  const hasM = Boolean(slots && slots.medium);
  const hasC = Boolean(slots && slots.catalyst);

  // Determine dominant & secondary luminary hues for subsurface mist veil (L1)
  const domLums = (reaction && Array.isArray(reaction.dominantLuminaries)) ? reaction.dominantLuminaries : [];
  const activeLumSet = new Set();
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item && entries[i].item.profile && Array.isArray(entries[i].item.profile.stars)
      ? entries[i].item.profile.stars
      : [];
    for (let j = 0; j < stars.length; j++) {
      if (stars[j] && stars[j].luminary) activeLumSet.add(stars[j].luminary);
    }
  }

  let primaryHue = (domLums[0] && LUMINARY_COLOR_PALETTE[domLums[0].id]) ? LUMINARY_COLOR_PALETTE[domLums[0].id].hex : '#8e887f';
  let secondaryHue = (domLums[1] && LUMINARY_COLOR_PALETTE[domLums[1].id]) ? LUMINARY_COLOR_PALETTE[domLums[1].id].hex : '#5f8fa0';
  if (disc === 'alchemy' && alchemySolvent === 'oil' && !allPlain) {
    secondaryHue = '#c88c42';
    if (entries.length === 0) primaryHue = '#b9884a';
  }
  if (visualState === 'inverted') {
    primaryHue = '#9fb4c7';
    secondaryHue = '#5e6b7c';
  } else if (allPlain) {
    primaryHue = '#9a9387';
    secondaryHue = '#6d6962';
  }

  // Deterministic rotation angle for the astrolabe dial (aligns dominant luminary smoothly toward North)
  const primaryLumObj = domLums[0] ? LUMINARY_ORDER.find((l) => l.id === domLums[0].id) : null;
  const dialRotateDeg = (!allPlain && primaryLumObj) ? Number((-primaryLumObj.angle).toFixed(2)) : 0;

  // Mist centers drift apart on clash, intertwine on harmonic/sublimation
  const mistA = visualState === 'clash' ? { cx: 92, cy: 96, r: 66 } : { cx: 112, cy: 112, r: 74 };
  const mistB = visualState === 'clash' ? { cx: 168, cy: 164, r: 66 } : { cx: 150, cy: 148, r: 72 };
  const mistOpacity = entries.length === 0 ? '0.11' : (allPlain ? '0.13' : '0.26');

  // Four hairline conduits linking center astrolabe to surrounding satellite slots
  const tethers =
    '<g class="aoc-svg-tethers">' +
      '<line class="aoc-tether' + (hasP ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" x1="54" y1="54" x2="10" y2="10"/>' +
      '<line class="aoc-tether' + (hasS ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" x1="206" y1="54" x2="250" y2="10"/>' +
      '<line class="aoc-tether' + (hasM ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" x1="54" y1="206" x2="10" y2="250"/>' +
      '<line class="aoc-tether' + (hasC ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" x1="206" y1="206" x2="250" y2="250"/>' +
    '</g>';

  // L1: Subsurface Mist Veil
  const defs =
    '<defs>' +
      '<clipPath id="aoc-astrolabe-clip"><circle cx="130" cy="130" r="102"/></clipPath>' +
      '<radialGradient id="aoc-veil-grad-a" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="' + primaryHue + '" stop-opacity="0.9"/>' +
        '<stop offset="65%" stop-color="' + primaryHue + '" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="' + primaryHue + '" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="aoc-veil-grad-b" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="' + secondaryHue + '" stop-opacity="0.85"/>' +
        '<stop offset="65%" stop-color="' + secondaryHue + '" stop-opacity="0.2"/>' +
        '<stop offset="100%" stop-color="' + secondaryHue + '" stop-opacity="0"/>' +
      '</radialGradient>' +
    '</defs>';

  const layerMist =
    '<g class="aoc-astro-mist" clip-path="url(#aoc-astrolabe-clip)" opacity="' + mistOpacity + '">' +
      '<circle class="aoc-mist-orb-a" cx="' + mistA.cx + '" cy="' + mistA.cy + '" r="' + mistA.r + '" fill="url(#aoc-veil-grad-a)" stroke="none"/>' +
      '<circle class="aoc-mist-orb-b" cx="' + mistB.cx + '" cy="' + mistB.cy + '" r="' + mistB.r + '" fill="url(#aoc-veil-grad-b)" stroke="none"/>' +
    '</g>';

  // L2: Outer hairline bezels + rotating 7-luminary ecliptic dial
  const lumGlyphs = allPlain
    ? ''
    : LUMINARY_ORDER.map((lum) => {
        const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 91, lum.angle);
        return renderMiniLuminaryGlyph(lum.id, pt.x, pt.y, activeLumSet.has(lum.id));
      }).join('');

  const layerDial =
    '<g class="aoc-astro-bezel">' +
      '<circle cx="130" cy="130" r="111" stroke="currentColor" stroke-width="0.65" opacity="0.24" fill="none"/>' +
      '<circle cx="130" cy="130" r="102" stroke="currentColor" stroke-width="0.85" opacity="0.34" fill="none"/>' +
      '<circle cx="130" cy="130" r="81" stroke="currentColor" stroke-width="0.65" stroke-dasharray="1.5 5" opacity="0.26" fill="none"/>' +
      '<path d="M130 14v7M130 239v7M14 130h7M239 130h7" stroke="currentColor" stroke-width="1" opacity="0.48"/>' +
      CACHED_DIAL_TICKS +
    '</g>' +
    '<g class="aoc-astrolabe-dial" style="transform:rotate(' + dialRotateDeg + 'deg);">' +
      lumGlyphs +
    '</g>';

  // L3: Geometric Chord Web
  const layerChords = buildChordWebLayer(entries, flags, visualState, allPlain);

  // L4: Tri-Prima Barycenter Compass
  const layerBarycenter = buildBarycenterLayer(reaction, visualState, allPlain);

  // L5: Etched Discipline Micro-Watermark
  const layerWatermark = buildDisciplineWatermark(disc, alchemySolvent);

  return (
    '<svg class="aoc-stage-svg aoc-astrolabe-svg" viewBox="0 0 260 260" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      ' data-aoc-stage-discipline="' + disc + '" data-aoc-stage-state="' + visualState + '"' +
      ' data-aoc-solvent="' + (disc === 'alchemy' ? alchemySolvent : 'none') + '"' +
      ' data-aoc-slot-count="' + entries.length + '" aria-hidden="true">' +
      defs +
      tethers +
      layerMist +
      layerDial +
      layerChords +
      layerBarycenter +
      layerWatermark +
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
  --aoc-popover-bg: rgba(21, 19, 29, 0.95);
  --aoc-slot-bg: rgba(25, 23, 34, 0.70);
  --aoc-tube-bg: rgba(11, 10, 17, 0.54);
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
  --aoc-warn: #e2a057;
  --aoc-warn-soft: rgba(226, 160, 87, 0.16);
  --aoc-danger: #e26e67;
  --aoc-danger-soft: rgba(226, 110, 103, 0.18);
  --aoc-shadow-shell: 0 22px 56px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.04);
  --aoc-shadow-float: 0 12px 32px rgba(0, 0, 0, 0.56);
}

/* Optional secondary theme: Parchment Vellichor Glass */
.aoc-theme-parchment {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(54, 42, 28, 0.36), rgba(22, 16, 10, 0.62));
  --aoc-shell-bg: rgba(246, 239, 227, 0.90);
  --aoc-shell-fallback-bg: #f4ece0;
  --aoc-panel-bg: rgba(252, 248, 240, 0.72);
  --aoc-card-bg: rgba(255, 252, 246, 0.78);
  --aoc-card-hover-bg: rgba(255, 254, 250, 0.96);
  --aoc-popover-bg: rgba(251, 246, 237, 0.97);
  --aoc-slot-bg: rgba(244, 236, 222, 0.78);
  --aoc-tube-bg: rgba(108, 89, 64, 0.13);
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
  --aoc-warn: #944d15;
  --aoc-warn-soft: rgba(148, 77, 21, 0.14);
  --aoc-danger: #992d25;
  --aoc-danger-soft: rgba(153, 45, 37, 0.14);
  --aoc-shadow-shell: 0 18px 46px rgba(36, 26, 16, 0.30);
  --aoc-shadow-float: 0 10px 26px rgba(36, 26, 16, 0.22);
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
  0%, 100% { opacity: 0.36; transform: scale(0.96); }
  50%      { opacity: 0.68; transform: scale(1.04); }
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

/* Floating Launcher (Top-Portal) */
.aoc-launcher {
  position: fixed;
  z-index: 2147482920;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  cursor: pointer;
  user-select: none;
  touch-action: none;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.03em;
}

.aoc-launcher:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
  box-shadow: var(--aoc-shadow-float), var(--aoc-accent-glow);
}

.aoc-launcher:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-launcher-badge {
  font-size: 10px;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 999px;
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-weight: 600;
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
  width: min(1120px, calc(100vw - 32px));
  height: min(720px, calc(100vh - 32px));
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
    -webkit-backdrop-filter: blur(14px) saturate(125%);
    backdrop-filter: blur(14px) saturate(125%);
  }
  .aoc-shell {
    background: var(--aoc-shell-bg);
    -webkit-backdrop-filter: blur(16px) saturate(125%);
    backdrop-filter: blur(16px) saturate(125%);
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
.aoc-body,
.aoc-footer {
  position: relative;
  z-index: 1;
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
.aoc-header-center,
.aoc-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
}

.aoc-header-center {
  flex: 0 1 auto;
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
  border-color: rgba(110, 196, 144, 0.45);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-sky-select {
  height: 28px;
  max-width: 158px;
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
  border-color: rgba(110, 196, 144, 0.45);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-badge-warn {
  border-color: rgba(226, 160, 87, 0.45);
  color: var(--aoc-warn);
  background: var(--aoc-warn-soft);
}

.aoc-badge-danger {
  border-color: rgba(226, 110, 103, 0.48);
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

/* Main Desktop 3-Zone Workspace: Collapsible Inventory | Central Stage | Vertical TriPrima Rail */
.aoc-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 236px minmax(0, 1fr) 172px;
  overflow: hidden;
  transition: grid-template-columns 220ms ease;
}

.aoc-body.aoc-inv-collapsed {
  grid-template-columns: 42px minmax(0, 1fr) 172px;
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
  background: radial-gradient(circle, var(--aoc-prima-s-glow), rgba(20, 14, 12, 0.35));
  color: var(--aoc-prima-s);
}
.aoc-thumb[data-aoc-prima="mercury"] {
  border-color: rgba(110, 181, 192, 0.45);
  background: radial-gradient(circle, var(--aoc-prima-m-glow), rgba(12, 19, 22, 0.35));
  color: var(--aoc-prima-m);
}
.aoc-thumb[data-aoc-prima="salt"] {
  border-color: rgba(165, 153, 196, 0.45);
  background: radial-gradient(circle, var(--aoc-prima-l-glow), rgba(18, 16, 26, 0.35));
  color: var(--aoc-prima-l);
}
.aoc-thumb[data-aoc-prima="plain"] {
  border-color: rgba(142, 136, 127, 0.35);
  background: radial-gradient(circle, var(--aoc-prima-p-glow), rgba(20, 19, 18, 0.30));
  color: var(--aoc-prima-p);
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
  border-color: rgba(212, 165, 106, 0.42);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.aoc-mini-tag-bp {
  flex-shrink: 0;
  padding: 1px 3px;
  color: var(--aoc-good);
  border-color: rgba(110, 196, 144, 0.35);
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

/* Central Interactive Arena: Left Slots | Center Animated Vessel | Right Slots */
.aoc-arena {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: minmax(0, 1fr) 224px minmax(0, 1fr);
  align-items: center;
  gap: 10px;
}

.aoc-slot-col {
  display: flex;
  flex-direction: column;
  gap: 14px;
  min-width: 0;
}

.aoc-stage-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 6px;
}

.aoc-stage-wrap {
  position: relative;
  width: 232px;
  height: 232px;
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
  width: 148px;
  height: 148px;
  stroke-width: 1.55;
  filter: drop-shadow(0 0 24px var(--aoc-sigil-color, var(--aoc-vessel-hue)));
}

.aoc-sigil-phantom-main {
  animation: aocSigilPhantomMain 920ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.aoc-sigil-phantom-afterimage {
  animation: aocSigilPhantomAfterimage 920ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.aoc-stage-aura {
  position: absolute;
  inset: 18px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--aoc-vessel-glow) 0%, transparent 72%);
  filter: blur(22px);
  opacity: 0.72;
  pointer-events: none;
  z-index: 0;
  animation: aocAuraBreathe 8.5s ease-in-out infinite;
}

.aoc-stage-svg {
  position: relative;
  z-index: 1;
  width: 232px;
  height: 232px;
  color: var(--aoc-ink);
  overflow: visible;
}

.aoc-astrolabe-svg .aoc-astrolabe-dial,
.aoc-astrolabe-svg .aoc-astro-subl-ring-a,
.aoc-astrolabe-svg .aoc-astro-subl-ring-b,
.aoc-astrolabe-svg .aoc-astro-mist,
.aoc-astrolabe-svg .aoc-astro-chords {
  transform-origin: 130px 130px;
}

.aoc-astrolabe-svg .aoc-astrolabe-dial {
  transition: transform 680ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-mist-orb-a {
  animation: aocMistDriftA 11s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-mist-orb-b {
  animation: aocMistDriftB 13s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-a {
  animation: aocSpinSlow 38s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-b {
  animation: aocSpinReverse 32s linear infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-astro-chords {
  animation: aocChordTremor 2.4s ease-in-out infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-stage-aura {
  animation: aocAuraPulseFast 2.2s ease-in-out infinite;
}

.aoc-stage-svg .aoc-tether {
  stroke: var(--aoc-border-strong);
  stroke-width: 0.8;
  stroke-dasharray: 2 5;
  opacity: 0.24;
  transition: opacity 300ms ease, stroke 300ms ease;
}

.aoc-stage-svg .aoc-tether.aoc-tether-active {
  stroke: var(--aoc-vessel-hue);
  stroke-width: 1.15;
  stroke-dasharray: none;
  opacity: 0.68;
}

@keyframes aocMistDriftA {
  0% { transform: translate(-4px, -3px); }
  100% { transform: translate(6px, 5px); }
}

@keyframes aocMistDriftB {
  0% { transform: translate(5px, 4px); }
  100% { transform: translate(-6px, -4px); }
}

@keyframes aocChordTremor {
  0%, 100% { transform: translate(2.5px, -1.8px); opacity: 0.86; }
  50% { transform: translate(1.2px, -0.8px); opacity: 0.58; }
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
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.34), var(--aoc-rim-highlight);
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

#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-solvent-switch:not(.is-oil) .aoc-solvent-water {
  color: #1f5c6e;
}

#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-solvent-switch.is-oil .aoc-solvent-oil {
  color: #7c4c12;
}

/* Satellite Crystal Slots */
.aoc-slot {
  position: relative;
  border: 1px dashed var(--aoc-border-strong);
  border-radius: 10px;
  background: var(--aoc-slot-bg);
  box-shadow: var(--aoc-rim-highlight);
  padding: 8px 9px;
  /* Fixed card height: adding tags must never resize the column and recenter the astrolabe */
  height: 82px;
  min-height: 82px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 5px;
  cursor: pointer;
  transition: border-color 180ms ease, background 180ms ease, box-shadow 180ms ease;
}

.aoc-slot:hover,
.aoc-slot.aoc-slot-dragover {
  border-color: var(--aoc-accent);
  background: var(--aoc-card-hover-bg);
}

.aoc-slot.aoc-slot-target {
  border-style: solid;
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft), var(--aoc-accent-glow);
}

.aoc-slot.aoc-slot-filled {
  border-style: solid;
  border-color: var(--aoc-border-strong);
}

.aoc-slot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.aoc-slot-title {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-empty {
  display: flex;
  align-items: center;
  gap: 5px;
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  padding: 6px 0 2px;
}

.aoc-slot-filled-body {
  display: flex;
  align-items: center;
  gap: 8px;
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
  font-size: calc(12.5px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-sub {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
}

/* Compact Target Bar under Arena (strictly baseline-leveled against host select/input resets) */
.aoc-target-bar {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
  padding: 7px 9px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  flex-shrink: 0;
}

.aoc-target-bar > * {
  margin: 0 !important;
  align-self: center;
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
  align-items: center;
  flex: 1 1 140px;
  min-width: 110px;
  height: 30px;
}

.aoc-target-quality-wrap {
  display: inline-flex;
  align-items: center;
  width: 112px;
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
  box-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.34), var(--aoc-rim-highlight);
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
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.42);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease;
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
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.48), 0 0 6px rgba(255, 248, 226, 0.65);
}

.aoc-switch.is-on .aoc-switch-label,
.aoc-switch[aria-checked="true"] .aoc-switch-label {
  color: var(--aoc-accent);
  font-weight: 700;
}

.aoc-warnings-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
  /* Reserve the same alert band before/after filling slots so the centered stage never jumps */
  height: 58px;
  min-height: 58px;
  overflow-y: auto;
}

.aoc-alert {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  border: 1px solid rgba(226, 160, 87, 0.45);
  background: var(--aoc-warn-soft);
  color: var(--aoc-warn);
}

.aoc-alert-danger {
  border-color: rgba(226, 110, 103, 0.48);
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
  gap: 8px;
  align-items: end;
  padding: 4px 2px;
}

.aoc-gauge-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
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
  width: 24px;
  height: 158px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.42), var(--aoc-rim-highlight);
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

.aoc-gauge-label {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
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
  border-color: rgba(110, 196, 144, 0.42);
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
  background: rgba(18, 16, 28, 0.985);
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

#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-item-flyout {
  background: rgba(250, 244, 232, 0.985);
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
  border-color: rgba(212, 165, 106, 0.5);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-variant-numeric: tabular-nums;
}

.aoc-tag-chip.aoc-tag-role {
  border-color: rgba(110, 181, 192, 0.45);
  color: var(--aoc-prima-m);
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
  border: 1px solid rgba(110, 196, 144, 0.35);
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
  border: 1px solid rgba(226, 160, 87, 0.55);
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
  .aoc-item-flyout {
    animation: none !important;
  }
}

/* Mobile Narrow Viewport (<= 959px, verified at 390x844) */
@media (max-width: 959px) {
  .aoc-overlay {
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
    max-width: 100vw;
    max-height: 100vh;
    border-radius: 0;
    border: none;
    transform: none;
  }

  .aoc-header {
    padding: 6px 8px;
    gap: 5px;
    flex-wrap: wrap;
  }

  .aoc-disc-btn {
    height: 30px;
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

  .aoc-sky-pill {
    max-width: 155px;
    height: 28px;
    padding: 0 8px;
  }

  .aoc-sky-select {
    max-width: 138px;
  }

  .aoc-body,
  .aoc-body.aoc-inv-collapsed {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 114px;
    grid-template-rows: auto auto;
    overflow-y: auto;
    overflow-x: hidden;
    align-content: start;
  }

  /* Inventory becomes slide-up bottom sheet */
  .aoc-col-inventory {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: 70vh;
    z-index: 2147483265;
    border-right: none;
    border-top: 1px solid var(--aoc-border-strong);
    border-radius: 14px 14px 0 0;
    background: var(--aoc-popover-bg);
    box-shadow: var(--aoc-shadow-shell);
    display: none;
  }

  .aoc-col-inventory.aoc-drawer-open {
    display: flex;
  }

  .aoc-col-center {
    grid-column: 1 / 3;
    height: auto;
    min-height: auto;
    overflow: visible;
    padding: 8px 8px 6px;
    gap: 8px;
  }

  .aoc-stepper {
    padding: 5px 4px;
    gap: 3px;
  }

  .aoc-step-btn {
    padding: 4px 4px;
    gap: 4px;
    justify-content: center;
  }

  .aoc-step-sub {
    display: none;
  }

  .aoc-step-node {
    width: 19px;
    height: 19px;
  }

  /* Mobile Arena: Stage (top) + Compact 2x2 Slots below, natural flow with zero overlap */
  .aoc-arena {
    flex: 0 0 auto;
    height: auto;
    min-height: auto;
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1fr);
    align-items: start;
    gap: 6px;
  }

  .aoc-stage-tray {
    flex-shrink: 0;
    margin-top: 2px;
    gap: 6px;
  }

  .aoc-stage-center {
    grid-column: 1 / 3;
    order: -1;
    padding: 2px 0;
  }

  .aoc-stage-wrap,
  .aoc-stage-svg {
    width: 168px;
    height: 168px;
  }

  .aoc-slot-col {
    gap: 6px;
  }

  .aoc-slot {
    height: 68px;
    min-height: 68px;
    padding: 6px 7px;
  }

  .aoc-warnings-row {
    height: auto;
    min-height: 58px;
    max-height: 72px;
  }

  .aoc-col-preview {
    grid-column: 1 / 3;
    height: auto;
    min-height: auto;
    border-left: none;
    border-top: 1px solid var(--aoc-border);
    padding: 8px 10px;
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    overflow: visible;
  }

  .aoc-preview-head {
    align-items: flex-start;
    text-align: left;
    max-width: 120px;
  }

  .aoc-gauge-tube {
    width: 20px;
    height: 76px;
  }

  .aoc-gauges-rail {
    gap: 8px;
  }

  .aoc-sky-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 86px;
  }

  .aoc-settings-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 86px;
    max-height: calc(100vh - 100px);
  }

  .aoc-prep-popover {
    left: 8px;
    right: 8px;
    top: 44px;
  }

  .aoc-bp-popover {
    left: 8px;
    right: 8px;
    bottom: 62px;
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
  }

  .aoc-item-flyout.aoc-flyout-visible {
    animation: none;
  }

  .aoc-inspector-drawer {
    left: 8px;
    right: 8px;
    bottom: 58px;
    max-height: 62%;
  }

  .aoc-inspector-grid {
    grid-template-columns: 1fr;
  }

  .aoc-target-bar {
    padding: 6px 7px;
    gap: 5px;
  }

  .aoc-target-quality-wrap {
    width: 114px;
  }

  .aoc-footer {
    padding: 6px 8px;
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
    justify-content: space-between;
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

  if (!win || !doc || !doc.body) {
    return {
      updateTheme() {},
      updateModeBadge() {},
      destroy() {}
    };
  }

  // Clean up any stale launcher from previous script reload
  const stale = doc.getElementById(AOC_LAUNCHER_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  const btn = doc.createElement('button');
  btn.id = AOC_LAUNCHER_ID;
  btn.type = 'button';
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + (prefs.theme || 'obsidian');
  btn.setAttribute('aria-label', '打开阿斯塔利亚神秘学生产调剂台');
  btn.setAttribute('data-aoc-role', 'launcher');
  btn.innerHTML =
    renderAocIcon('launcher', 16) +
    '<span class="aoc-launcher-label">调剂台</span>' +
    '<span class="aoc-launcher-badge" data-aoc-role="launcher-badge">独立</span>';

  function applyClampedPosition(pos) {
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    const width = 128;
    const height = 40;
    const defaultX = Math.max(12, vw - width - 18);
    const defaultY = Math.max(12, vh - height - 88);
    const x = pos && Number.isFinite(pos.x) ? aocClamp(Math.round(pos.x), 8, Math.max(8, vw - width - 8)) : defaultX;
    const y = pos && Number.isFinite(pos.y) ? aocClamp(Math.round(pos.y), 8, Math.max(8, vh - height - 8)) : defaultY;
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
    return { x, y };
  }

  let currentPos = applyClampedPosition(prefs.launcherPos);

  // Pointer drag with click-vs-drag threshold
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;

  function onPointerDown(ev) {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    dragging = true;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = btn.getBoundingClientRect();
    origX = rect.left;
    origY = rect.top;
    try {
      btn.setPointerCapture(ev.pointerId);
    } catch (_) {}
  }

  function onPointerMove(ev) {
    if (!dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      moved = true;
    }
    if (moved) {
      currentPos = applyClampedPosition({ x: origX + dx, y: origY + dy });
    }
  }

  function onPointerUp(ev) {
    if (!dragging) return;
    dragging = false;
    try {
      btn.releasePointerCapture(ev.pointerId);
    } catch (_) {}
    if (moved) {
      saveAocPrefs({ launcherPos: currentPos }, win);
    }
  }

  function onClick(ev) {
    if (moved) {
      moved = false;
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    onToggle();
  }

  function onResize() {
    currentPos = applyClampedPosition(currentPos);
  }

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('pointermove', onPointerMove);
  btn.addEventListener('pointerup', onPointerUp);
  btn.addEventListener('click', onClick);
  win.addEventListener('resize', onResize);

  doc.body.appendChild(btn);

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
      btn.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
      btn.classList.add('aoc-theme-' + (themeName === 'parchment' ? 'parchment' : 'obsidian'));
    },
    updateModeBadge(mode) {
      const badge = btn.querySelector('[data-aoc-role="launcher-badge"]');
      if (badge) {
        badge.textContent = mode === 'astaria-live' ? '星联' : '独立';
      }
      tryRegisterHudApplet();
    },
    destroy() {
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointermove', onPointerMove);
      btn.removeEventListener('pointerup', onPointerUp);
      btn.removeEventListener('click', onClick);
      win.removeEventListener('resize', onResize);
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

function createCraftingWorkbench(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const provider = options && options.provider;
  const scriptWin = options && options.scriptWin ? options.scriptWin : win;
  const onThemeChange = (options && options.onThemeChange) || function () {};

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
    alchemySolvent: prefs.alchemySolvent === 'oil' ? 'oil' : 'water',
    customPromptEnabled: Boolean(prefs.customPromptEnabled),
    customPromptMode: prefs.customPromptMode === 'append' ? 'append' : 'replace',
    customPromptText: (typeof prefs.customPromptText === 'string' && prefs.customPromptText.trim())
      ? prefs.customPromptText
      : DEFAULT_CUSTOM_PROMPT_TEMPLATE,
    invCollapsed: false,
    craftTier: 'final',
    targetName: '',
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    searchQuery: '',
    invFilter: 'all',
    drawerOpen: false,
    pendingTargetSlot: null,
    skyPopoverOpen: false,
    settingsPopoverOpen: false,
    preprocessOpen: false,
    inspectorOpen: false,
    blueprintPopoverOpen: false,
    preprocessItem: null,
    preprocessMethodId: 'grind',
    preprocessQty: 1,
    slots: {
      primary: null,
      secondary: null,
      medium: null,
      catalyst: null
    },
    inventory: [],
    blueprints: [],
    filteredCount: 0,
    plainCount: 0,
    sourceShape: 'empty',
    actorStats: null,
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
    longPressStartY: 0
  };

  const overlay = doc.createElement('div');
  overlay.id = AOC_WORKBENCH_OVERLAY_ID;
  overlay.className = 'aoc-portal-root aoc-overlay aoc-theme-' + state.theme;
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
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{加值}}">{{加值}}</button>' +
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
            '<div class="aoc-inv-head">' +
              '<div class="aoc-inv-title-row">' +
                '<span class="aoc-section-label">' + renderAocIcon('drawer', 13) + ' 素材匣 <span class="aoc-muted aoc-tabular" data-aoc-role="inv-count"></span></span>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-desktop-only" data-aoc-action="toggle-inv-collapse" title="收折素材匣">' +
                  renderAocIcon('collapseLeft', 13) +
                '</button>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="close-drawer">' +
                  renderAocIcon('close', 13) + ' 收起' +
                '</button>' +
              '</div>' +
              '<input type="search" class="aoc-input" data-aoc-input="search" placeholder="搜真名 / 别名 / 星曜..." />' +
              '<div class="aoc-scope-switch" data-aoc-role="inv-scope"></div>' +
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
            '<button type="button" role="switch" aria-checked="false" aria-label="炼金溶媒基底：水相或油相" class="aoc-solvent-switch" data-aoc-action="toggle-solvent" data-aoc-input="alchemy-solvent">' +
              '<span class="aoc-solvent-thumb" aria-hidden="true"></span>' +
              '<span class="aoc-solvent-opt aoc-solvent-water">' + renderAocIcon('solventWater', 12) + ' 水相</span>' +
              '<span class="aoc-solvent-opt aoc-solvent-oil">' + renderAocIcon('solventOil', 12) + ' 油相</span>' +
            '</button>' +
          '</div>' +
          '<div class="aoc-target-bar" data-aoc-role="target-bar">' +
            '<div class="aoc-tier-pill" data-aoc-role="tier-toggle"></div>' +
            '<div class="aoc-target-name-wrap">' +
              '<input id="aoc-target-name" type="text" class="aoc-input" data-aoc-input="target-name" placeholder="例：镜霜隐息露" />' +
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
    '<aside class="aoc-item-flyout" data-aoc-role="item-flyout" role="region" aria-label="材料神秘学档案速览" aria-hidden="true"></aside>';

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
  const $stepper = overlay.querySelector('[data-aoc-role="stepper"]');
  const $preprocess = overlay.querySelector('[data-aoc-section="preprocess"]');
  const $bpPopover = overlay.querySelector('[data-aoc-section="bp-popover"]');
  const $bpPillSlot = overlay.querySelector('[data-aoc-role="bp-pill-slot"]');
  const $arena = overlay.querySelector('[data-aoc-role="arena"]');
  const $stageCaption = overlay.querySelector('[data-aoc-role="stage-caption"]');
  const $solventSwitch = overlay.querySelector('[data-aoc-input="alchemy-solvent"]');
  const $tierToggle = overlay.querySelector('[data-aoc-role="tier-toggle"]');
  const $warningsArea = overlay.querySelector('[data-aoc-role="warnings-area"]');
  const $preview = overlay.querySelector('[data-aoc-section="preview"]');
  const $inspector = overlay.querySelector('[data-aoc-section="inspector"]');
  const $footer = overlay.querySelector('[data-aoc-section="footer"]');
  const $flyout = overlay.querySelector('[data-aoc-role="item-flyout"]');

  const $searchInput = overlay.querySelector('[data-aoc-input="search"]');
  const $targetNameInput = overlay.querySelector('[data-aoc-input="target-name"]');
  const $targetQualitySelect = overlay.querySelector('[data-aoc-input="target-quality"]');
  const $targetQtyInput = overlay.querySelector('[data-aoc-input="target-qty"]');
  const $blueprintSwitch = overlay.querySelector('[data-aoc-input="blueprint"]');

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
    const statData = readHostStatData(win);
    const catalog = provider ? provider.listOccultCatalog() : null;
    const scanned = scanInventoryForCrafting(statData, catalog, {
      includePlainMaterials: state.invScope === 'all'
    });
    state.inventory = scanned.items;
    state.blueprints = Array.isArray(scanned.blueprints) ? scanned.blueprints : [];
    state.filteredCount = scanned.filteredCount;
    state.plainCount = scanned.plainCount || 0;
    state.sourceShape = scanned.sourceShape;
    state.actorStats = scanned.actorStats;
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
    const reaction = evaluateCraftingReaction({
      discipline: state.discipline,
      craftTier: state.craftTier,
      slots: state.slots,
      skyContext,
      targetQuality: state.targetQuality,
      quantity: state.quantity,
      hasBlueprint: state.hasBlueprint,
      actorStats: state.actorStats
    });
    const composed = composeBlackboxAndRiddle(reaction, {
      alchemySolvent: state.alchemySolvent
    });
    const actionText = reaction.ready
      ? buildReactionActionText({
          reaction,
          composed,
          skyContext,
          targetName: state.targetName,
          alchemySolvent: state.discipline === 'alchemy' ? state.alchemySolvent : null,
          customPromptEnabled: state.customPromptEnabled,
          customPromptMode: state.customPromptMode,
          customPromptText: state.customPromptText
        })
      : '';
    return { skyContext, reaction, composed, actionText };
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

  function renderHeader(skyContext, reaction) {
    const discKeys = ['alchemy', 'forging', 'cooking', 'tailoring'];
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
        manualPresetHtml +
      '</div>' +
      '<div class="aoc-header-right">' +
        actorPillHtml +
        '<div class="aoc-reveal-switch" role="group" aria-label="炉内预览视角">' +
          '<button type="button" class="aoc-reveal-opt' + (!isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="blackbox" title="默认纯黑箱感官模式">' +
            renderAocIcon('eyeClosed', 12) + ' 黑箱' +
          '</button>' +
          '<button type="button" class="aoc-reveal-opt' + (isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="open" title="切换明牌解析三原素与检定加值">' +
            renderAocIcon('eyeOpen', 12) + ' 明牌' +
          '</button>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-icon' + (state.customPromptEnabled && state.customPromptText.trim() ? ' aoc-btn-active' : '') + (state.updateStatus && state.updateStatus.ok && state.updateStatus.hasUpdate && state.updateStatus.sameLineSafe ? ' aoc-has-update-dot' : '') + '" data-aoc-action="toggle-settings-popover" aria-label="自定义提示词设置" title="自定义叙事提示词设置">' +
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

  function renderSkyPopover(skyContext) {
    $skyPopover.classList.toggle('aoc-visible', Boolean(state.skyPopoverOpen));
    if (!state.skyPopoverOpen) return;

    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    const periodMap = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
    const t = skyContext && skyContext.time;
    const timeText = t ? (t.month + '月' + t.day + '日 · ' + (periodMap[t.period] || t.period)) : '未接入星历时钟';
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
      '<div class="aoc-filter-row">' + starTags + '</div>';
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

  function isWindowFloatingDisabled() {
    return !win || !win.innerWidth || win.innerWidth <= 959;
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
          '<button type="button" class="aoc-micro-btn' + (prepOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (prepOk ? 'false' : 'true') + '" data-aoc-action="to-preprocess" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="送入前道基础加工">研</button>' +
          '<button type="button" class="aoc-micro-btn' + (pOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (pOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="primary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 A">主</button>' +
          '<button type="button" class="aoc-micro-btn' + (sOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (sOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="secondary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 B">副</button>' +
          '<button type="button" class="aoc-micro-btn' + (mOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (mOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="medium" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 C">中</button>' +
          '<button type="button" class="aoc-micro-btn' + (cOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (cOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="catalyst" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 D">催</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderStepper(reaction) {
    const shell = getDisciplineShell(state.discipline);
    const hasPreprocessed = reaction.entries.some((e) => e.item.preprocessMeta && e.item.preprocessMeta.applied);
    const hasPrimary = Boolean(state.slots.primary);
    const hasSecondary = Boolean(state.slots.secondary);
    const hasMedium = Boolean(state.slots.medium);
    const hasCatalyst = Boolean(state.slots.catalyst);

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
      bodyHtml = '<div class="aoc-muted">点击左侧素材格上的「研」字按钮投入原料，可先柔化转化再入主/副槽，或直接发起无检定基础加工。</div>';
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

  function renderSlotCard(slotDef) {
    const key = slotDef.key;
    const item = state.slots[key];
    const isTarget = state.pendingTargetSlot === key;
    const cls = 'aoc-slot' + (item ? ' aoc-slot-filled' : '') + (isTarget ? ' aoc-slot-target' : '');

    if (!item) {
      return '<div class="' + cls + '" data-aoc-slot="' + key + '" data-aoc-action="pick-slot">' +
        '<div class="aoc-slot-head">' +
          '<span class="aoc-slot-title">' + aocEscapeHtml(slotDef.title) + '</span>' +
          (slotDef.required ? '<span class="aoc-badge aoc-badge-accent">必填</span>' : '<span class="aoc-badge">选填</span>') +
        '</div>' +
        '<div class="aoc-slot-empty">' + renderAocIcon('plus', 13) + ' <span>' + aocEscapeHtml(slotDef.hint) + '</span></div>' +
      '</div>';
    }

    const prepBadge = item.preprocessMeta && item.preprocessMeta.applied
      ? '<span class="aoc-badge aoc-badge-good">前道</span>'
      : '';
    const slotMiniTags = renderInlineMiniTags(item, 1);

    return '<div class="' + cls + '" data-aoc-slot="' + key + '" data-aoc-action="pick-slot" data-aoc-slot-item="' + aocEscapeHtml(item.displayName) + '">' +
      '<div class="aoc-slot-head">' +
        '<span class="aoc-slot-title">' + aocEscapeHtml(slotDef.title) + '</span>' +
        '<span class="aoc-inv-top-right">' +
          '<button type="button" class="aoc-peek-btn" data-aoc-action="peek-slot" data-aoc-slot="' + key + '" aria-label="查看槽位材料详情">' + renderAocIcon('loupe', 11) + '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + key + '" aria-label="清空槽位" style="min-height:20px;padding:0 4px;">' + renderAocIcon('close', 11) + '</button>' +
        '</span>' +
      '</div>' +
      '<div class="aoc-slot-filled-body">' +
        renderMaterialThumb(item.profile, true) +
        '<div class="aoc-slot-meta">' +
          '<div class="aoc-slot-item-name">' + aocEscapeHtml(item.displayName) + '</div>' +
          '<div class="aoc-slot-sub">' +
            '<span class="aoc-badge aoc-tabular">' + aocEscapeHtml(item.quality) + ' ×' + (item.useQty || 1) + '</span>' +
            prepBadge +
            slotMiniTags +
          '</div>' +
        '</div>' +
      '</div>' +
    '</div>';
  }

  function renderBlueprintPopover() {
    const bps = Array.isArray(state.blueprints) ? state.blueprints : [];
    if (bps.length > 0) {
      $bpPillSlot.innerHTML =
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-bp-pill" data-aoc-action="toggle-bp-popover" title="查看背包已持有的生产图纸">' +
          renderAocIcon('scroll', 12) + ' 图纸库(' + bps.length + ')' +
        '</button>';
    } else {
      $bpPillSlot.innerHTML = '';
      state.blueprintPopoverOpen = false;
    }

    $bpPopover.classList.toggle('aoc-visible', Boolean(state.blueprintPopoverOpen && bps.length > 0));
    if (!state.blueprintPopoverOpen || bps.length === 0) return;

    const cardsHtml = bps.map((bp, idx) => {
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
    }).join('');

    $bpPopover.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('scroll', 14) + ' 背包已持有图纸（只读识别）</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      cardsHtml;
  }

  function renderArenaAndTargetBar(reaction, composed) {
    const shell = getDisciplineShell(state.discipline);
    const stageState = resolveStageVisualState(reaction);
    const bb = composed.blackbox;

    // Update dynamic vessel hue & glow CSS variables on shell
    $shell.style.setProperty('--aoc-vessel-hue', bb.vesselHex || '#6eb5c0');
    $shell.style.setProperty('--aoc-vessel-glow', hexToRgbaGlow(bb.vesselHex || '#6eb5c0', 0.28));

    $arena.innerHTML =
      '<div class="aoc-slot-col">' +
        renderSlotCard(shell.slots.primary) +
        renderSlotCard(shell.slots.medium) +
      '</div>' +
      '<div class="aoc-stage-center">' +
        '<div class="aoc-stage-wrap" data-aoc-stage-state="' + stageState + '">' +
          '<div class="aoc-stage-aura"></div>' +
          renderDisciplineStageSvg(state.discipline, reaction, state.slots, { alchemySolvent: state.alchemySolvent }) +
        '</div>' +
      '</div>' +
      '<div class="aoc-slot-col">' +
        renderSlotCard(shell.slots.secondary) +
        renderSlotCard(shell.slots.catalyst) +
      '</div>';

    if ($stageCaption) {
      $stageCaption.innerHTML =
        '<span class="aoc-vessel-dot"></span>' +
        '<span>' + aocEscapeHtml(shell.vesselStatusTitle + ' · ' + bb.vesselColorName) + '</span>' +
        '<span class="aoc-muted">' + aocEscapeHtml(bb.thermalState) + '</span>';
    }
    if ($solventSwitch) {
      const isAlchemy = state.discipline === 'alchemy';
      const isOil = state.alchemySolvent === 'oil';
      $solventSwitch.classList.toggle('aoc-hidden', !isAlchemy);
      $solventSwitch.classList.toggle('is-oil', isOil);
      $solventSwitch.setAttribute('aria-checked', isOil ? 'true' : 'false');
    }

    // Target bar controls
    $tierToggle.innerHTML =
      '<button type="button" class="' + (state.craftTier === 'semi' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="semi">半成品</button>' +
      '<button type="button" class="' + (state.craftTier === 'final' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="final">成品</button>';
    $targetNameInput.placeholder = shell.targetPlaceholder;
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

    const headHtml = isOpen
      ? '<div class="aoc-preview-head">' +
          '<span class="aoc-preview-title">' + renderAocIcon('eyeOpen', 13) + ' 明牌算子与检定加值解析</span>' +
          '<span class="aoc-badge' + (tp.inGoldenMercuryBand ? ' aoc-badge-good' : '') + '">' +
            (tp.inGoldenMercuryBand ? '黄金汞桥' : '三原素分布') +
          '</span>' +
        '</div>'
      : '<div class="aoc-preview-head">' +
          '<span class="aoc-preview-title">' + renderAocIcon('eyeClosed', 13) + ' 炉内黑箱感官视窗</span>' +
          '<span class="aoc-badge">盲测态</span>' +
        '</div>';

    const gaugesHtml =
      '<div class="aoc-gauges-rail">' +
        '<div class="aoc-gauge-col">' +
          '<span class="aoc-gauge-val">' + (isOpen ? sPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-s" style="height:' + sH + '%;"></div></div>' +
          '<span class="aoc-gauge-label">' + renderAocIcon('sulfur', 11) + (isOpen ? ' 硫 S' : ' 硫') + '</span>' +
        '</div>' +
        '<div class="aoc-gauge-col">' +
          '<span class="aoc-gauge-val">' + (isOpen ? mPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube">' +
            (isOpen ? '<div class="aoc-gauge-golden-band" title="25%-50% 黄金汞桥区间"></div>' : '') +
            '<div class="aoc-gauge-liquid aoc-liq-m" style="height:' + mH + '%;"></div>' +
          '</div>' +
          '<span class="aoc-gauge-label">' + renderAocIcon('mercuryPrima', 11) + (isOpen ? ' 汞 M' : ' 汞') + '</span>' +
        '</div>' +
        '<div class="aoc-gauge-col">' +
          '<span class="aoc-gauge-val">' + (isOpen ? lPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-l" style="height:' + lH + '%;"></div></div>' +
          '<span class="aoc-gauge-label">' + renderAocIcon('salt', 11) + (isOpen ? ' 盐 L' : ' 盐') + '</span>' +
        '</div>' +
      '</div>';

    let bottomHtml = '';
    if (!isOpen) {
      const fragsHtml = (bb.fragments || []).map((f) => '<span class="aoc-fragment">' + aocEscapeHtml(f) + '</span>').join('');
      bottomHtml =
        '<div class="aoc-thermo-wrap">' +
          '<div class="aoc-thermo-bar" title="炉温感应"><div class="aoc-thermo-fill" style="width:' + bb.thermalLevel + '%;"></div></div>' +
          '<div class="aoc-fragment-list">' + fragsHtml + '</div>' +
        '</div>';
    } else {
      const bonusSignText = reaction.checkBonus > 0
        ? '检定加成 ' + formatCheckBonus(reaction.checkBonus)
        : (reaction.checkBonus < 0 ? '检定减值 ' + formatCheckBonus(reaction.checkBonus) : '检定 ±0');
      bottomHtml =
        '<div class="aoc-open-bonus-card" data-aoc-role="open-bonus-banner">' +
          '<span class="aoc-bonus-big">' + aocEscapeHtml(bonusSignText) + '</span>' +
          '<span class="aoc-bonus-sub">原版基准 DC 保持不变 (' + reaction.baseDc + ')</span>' +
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
          '<span class="aoc-section-label">' + renderAocIcon('eyeClosed', 14) + ' 炉内感官细察（黑箱态）</span>' +
          '<div class="aoc-filter-row">' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="set-reveal" data-aoc-value="open">' + renderAocIcon('eyeOpen', 12) + ' 切换明牌查看算子</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-riddle-box">' +
          '<div>' + aocEscapeHtml(bb.sensoryVisual) + '</div>' +
          '<div class="aoc-muted" style="margin-top:4px;">' + aocEscapeHtml(bb.balanceHint + ' ' + bb.skyWhisper) + '</div>' +
        '</div>';
      return;
    }

    const opRowsHtml = reaction.allModifiers.length > 0
      ? reaction.allModifiers.map((op) => {
          const badgeCls = op.delta > 0 ? 'aoc-badge-good' : 'aoc-badge-danger';
          return '<div class="aoc-op-item">' +
            '<div class="aoc-op-top"><span>' + aocEscapeHtml(op.name) + '</span><span class="aoc-badge ' + badgeCls + '">' + aocEscapeHtml(formatCheckBonusLabel(op.delta)) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(op.detail) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="aoc-muted">当前未触发特殊神秘学配伍算子（检定 ±0）。</div>';

    $inspector.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('sliders', 14) + ' 明牌算子明细与行动文本预览</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      '<div class="aoc-inspector-grid">' +
        '<div class="aoc-op-list">' +
          opRowsHtml +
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

  function renderAll() {
    overlay.classList.toggle('aoc-open', Boolean(state.open));
    overlay.style.setProperty('--aoc-font-scale', String(state.fontScale));
    applyWindowRect();
    overlay.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
    overlay.classList.add('aoc-theme-' + state.theme);
    const { skyContext, reaction, composed, actionText } = computeCurrentReaction();
    renderHeader(skyContext, reaction);
    renderSkyPopover(skyContext);
    renderSettingsPopover();
    renderInventory();
    renderStepper(reaction);
    renderPreprocessPopover();
    renderArenaAndTargetBar(reaction, composed);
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
    if (!state.slots.primary) return 'primary';
    if (!state.slots.secondary) return 'secondary';
    if (!state.slots.medium) return 'medium';
    if (!state.slots.catalyst) return 'catalyst';
    return 'primary';
  }

  function assignItemToSlot(slotKey, itemEntry, assignOpts) {
    if (!itemEntry || ['primary', 'secondary', 'medium', 'catalyst'].indexOf(slotKey) < 0) return false;
    const check = canAllocateToSlot(state.inventory, state, slotKey, itemEntry, assignOpts);
    if (!check.ok) {
      state.statusMessage = check.reason || '该材料可用余量不足，已被其他槽位占用。';
      renderAll();
      return false;
    }
    if (assignOpts && assignOpts.releasePreprocess) {
      state.preprocessItem = null;
      state.preprocessOpen = false;
    }
    state.slots[slotKey] = {
      ...itemEntry,
      useQty: itemEntry.useQty || 1
    };
    if (slotKey === 'primary' && itemEntry.quality) {
      state.targetQuality = itemEntry.quality;
      $targetQualitySelect.value = state.targetQuality;
    }
    state.pendingTargetSlot = null;
    state.drawerOpen = false;
    state.pendingConfirm = null;
    state.statusMessage = '';
    hideItemFlyout(true);
    renderAll();
    triggerDropPulse(slotKey, itemEntry);
    return true;
  }

  async function dispatchActionText(actionText, mode, sourceLabel) {
    if (!actionText) return;
    hideItemFlyout(true);
    const res = await writeTextToChatInput(actionText, { mode: mode || 'auto', win });
    if (res.status === 'needs-confirm') {
      state.pendingConfirm = {
        actionText,
        existingPreview: res.existingPreview || '（已有内容）',
        sourceLabel: sourceLabel || '生产行动文本'
      };
      state.statusMessage = '检测到聊天输入框非空，请选择追加、替换或仅复制。';
      renderAll();
      return;
    }
    state.pendingConfirm = null;
    if (res.status === 'written') {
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
      const val = actionEl.getAttribute('data-aoc-value');
      const slotKey = actionEl.getAttribute('data-aoc-slot');
      const stackId = actionEl.getAttribute('data-aoc-stack');

      if (action === 'close') {
        close();
      } else if (action === 'close-popovers') {
        state.skyPopoverOpen = false;
        state.settingsPopoverOpen = false;
        state.blueprintPopoverOpen = false;
        if (state.preprocessOpen) {
          state.preprocessOpen = false;
          state.preprocessItem = null;
        }
        renderAll();
      } else if (action === 'toggle-sky-popover') {
        state.skyPopoverOpen = !state.skyPopoverOpen;
        state.settingsPopoverOpen = false;
        state.blueprintPopoverOpen = false;
        if (state.preprocessOpen) {
          state.preprocessOpen = false;
          state.preprocessItem = null;
        }
        renderAll();
      } else if (action === 'toggle-settings-popover') {
        state.settingsPopoverOpen = !state.settingsPopoverOpen;
        state.skyPopoverOpen = false;
        state.blueprintPopoverOpen = false;
        if (state.preprocessOpen) {
          state.preprocessOpen = false;
          state.preprocessItem = null;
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
      } else if (action === 'toggle-bp-popover') {
        state.blueprintPopoverOpen = !state.blueprintPopoverOpen;
        state.skyPopoverOpen = false;
        state.settingsPopoverOpen = false;
        renderAll();
      } else if (action === 'apply-blueprint') {
        const bpIdx = parseInt(val, 10);
        const bp = Number.isFinite(bpIdx) ? state.blueprints[bpIdx] : null;
        if (bp) {
          state.targetName = bp.targetProductName || bp.name;
          $targetNameInput.value = state.targetName;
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
        const item = state.slots[slotKey];
        const anchor = actionEl.closest('.aoc-slot') || actionEl;
        if (item) {
          const key = item.stackId || item.displayName;
          if (state.flyoutPinned && state.flyoutItemKey === key) {
            hideItemFlyout(true);
          } else {
            showItemFlyout(item, anchor, true);
          }
        }
      } else if (action === 'close-flyout') {
        ev.stopPropagation();
        hideItemFlyout(true);
      } else if (action === 'toggle-inspector') {
        state.inspectorOpen = !state.inspectorOpen;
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
        const methods = listPreprocessMethods(val);
        state.preprocessMethodId = methods[0].id;
        saveAocPrefs({ discipline: val }, win);
        renderAll();
      } else if (action === 'set-reveal') {
        state.revealMode = val === 'open' ? 'open' : 'blackbox';
        saveAocPrefs({ revealMode: state.revealMode }, win);
        renderAll();
        if (state.flyoutItemKey && $flyout.classList.contains('aoc-flyout-visible')) {
          const activeItem = findInventoryByStackId(state.flyoutItemKey) ||
            Object.values(state.slots).find((s) => s && (s.stackId === state.flyoutItemKey || s.displayName === state.flyoutItemKey));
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
        state.drawerOpen = true;
        renderInventory();
      } else if (action === 'close-drawer') {
        state.drawerOpen = false;
        state.pendingTargetSlot = null;
        renderInventory();
      } else if (action === 'click-step') {
        const stepIdx = parseInt(actionEl.getAttribute('data-aoc-step'), 10);
        if (stepIdx === 0) {
          state.preprocessOpen = !state.preprocessOpen;
          if (!state.preprocessOpen) {
            state.preprocessItem = null;
          }
          state.skyPopoverOpen = false;
          renderAll();
        } else {
          if (state.preprocessOpen) {
            state.preprocessOpen = false;
            state.preprocessItem = null;
          }
          let target = 'primary';
          if (stepIdx === 1) target = 'primary';
          else if (stepIdx === 2) target = !state.slots.secondary ? 'secondary' : 'medium';
          else if (stepIdx === 3) target = 'catalyst';
          state.pendingTargetSlot = target;
          if ((win.innerWidth || 1280) <= 959) {
            state.drawerOpen = true;
          }
          renderAll();
        }
      } else if (action === 'pick-slot' && slotKey) {
        state.pendingTargetSlot = slotKey;
        if ((win.innerWidth || 1280) <= 959) {
          state.drawerOpen = true;
        }
        renderAll();
      } else if (action === 'assign-slot') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        if (found) assignItemToSlot(slotKey, found);
      } else if (action === 'clear-slot' && slotKey) {
        ev.stopPropagation();
        state.slots[slotKey] = null;
        state.pendingConfirm = null;
        state.statusMessage = '';
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'clear-all-slots') {
        state.slots = { primary: null, secondary: null, medium: null, catalyst: null };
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
          state.preprocessQty = 1;
          state.drawerOpen = false;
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
      } else if (action === 'toggle-blueprint') {
        state.hasBlueprint = !state.hasBlueprint;
        renderAll();
      } else if (action === 'toggle-solvent') {
        state.alchemySolvent = state.alchemySolvent === 'oil' ? 'water' : 'oil';
        saveAocPrefs({ alchemySolvent: state.alchemySolvent }, win);
        renderAll();
      } else if (action === 'produce') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'auto', '生产制作文本');
      } else if (action === 'copy-action') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'copy', '生产制作文本');
      } else if (action === 'confirm-append' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'append', state.pendingConfirm.sourceLabel);
      } else if (action === 'confirm-replace' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'replace', state.pendingConfirm.sourceLabel);
      } else if (action === 'confirm-copy' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'copy', state.pendingConfirm.sourceLabel);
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
      const found = findInventoryByStackId(cardEl.getAttribute('data-aoc-stack'));
      if (found) {
        assignItemToSlot(pickAutoTargetSlot(), found);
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
    const filledSlot = target.closest('.aoc-slot-filled[data-aoc-slot]');
    if (filledSlot) {
      const slotKey = filledSlot.getAttribute('data-aoc-slot');
      const item = slotKey ? state.slots[slotKey] : null;
      return item ? { item, anchor: filledSlot } : null;
    }
    return null;
  }

  overlay.addEventListener('mouseover', (ev) => {
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.relatedTarget && resolved.anchor.contains(ev.relatedTarget)) return;
    scheduleHoverFlyout(resolved.item, resolved.anchor);
  });

  overlay.addEventListener('mouseout', (ev) => {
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
    if ($flyout.classList.contains('aoc-flyout-visible')) {
      hideItemFlyout(true);
      return;
    }
    if (state.skyPopoverOpen || state.settingsPopoverOpen || state.preprocessOpen || state.inspectorOpen || state.blueprintPopoverOpen) {
      state.skyPopoverOpen = false;
      state.settingsPopoverOpen = false;
      state.blueprintPopoverOpen = false;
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
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    hideItemFlyout(true);
    renderAll();
  }

  function close() {
    if (state.sealCloseTimer) {
      clearTimeout(state.sealCloseTimer);
      state.sealCloseTimer = null;
    }
    cancelLongPressTimer();
    hideItemFlyout(true);
    state.open = false;
    state.drawerOpen = false;
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    state.pendingConfirm = null;
    overlay.classList.remove('aoc-open');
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
        inventoryCount: state.inventory.length,
        blueprintsCount: state.blueprints.length,
        blueprints: state.blueprints,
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

function bootstrapAstariaOccultCrafting(customWin) {
  const topWin = resolveTopWindow(customWin);
  if (!topWin || !topWin.document) {
    return null;
  }

  // Cleanly tear down any previous instance to prevent duplicate launchers/listeners on reload
  if (topWin[AOC_GLOBAL_INSTANCE_KEY] && typeof topWin[AOC_GLOBAL_INSTANCE_KEY].destroy === 'function') {
    try {
      topWin[AOC_GLOBAL_INSTANCE_KEY].destroy();
    } catch (_) {}
  }

  const prefs = loadAocPrefs(topWin);
  injectAocStyles(topWin.document);

  const provider = createOccultWorldProvider(topWin, prefs.manualSkyPreset);
  let launcher = null;

  const workbench = createCraftingWorkbench({
    win: topWin,
    scriptWin: customWin || topWin,
    provider,
    onThemeChange(themeName) {
      if (launcher) launcher.updateTheme(themeName);
    }
  });

  launcher = createFloatingLauncher({
    win: topWin,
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
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (typeof unsubMode === 'function') {
      try { unsubMode(); } catch (_) {}
    }
    if (launcher) launcher.destroy();
    if (workbench) workbench.destroy();
    if (provider) provider.destroy();
    removeAocStyles(topWin.document);
    if (topWin[AOC_GLOBAL_INSTANCE_KEY] === api) {
      delete topWin[AOC_GLOBAL_INSTANCE_KEY];
    }
    if (topWin[AOC_GLOBAL_API_KEY] === api) {
      delete topWin[AOC_GLOBAL_API_KEY];
    }
  }

  const api = {
    version: AOC_VERSION,
    modId: AOC_MOD_ID,
    meta: AOC_BUILD_META,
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
  if (typeof window !== 'undefined' && window !== topWin) {
    try {
      window[AOC_GLOBAL_API_KEY] = api;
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
