// @name 阿斯塔利亚 · 神秘学生产调剂台
// @version v0.1.0
// @description 独立跨 Mod 可插拔纯前端神秘学生产调剂台（100% 只读 stat_data，点生产直填酒馆输入框）
(() => {
  'use strict';
// ---- src/versioning.js ----
const AOC_VERSION = '0.1.0';
const AOC_MOD_ID = 'astaria-occult-crafting';
const AOC_SCRIPT_NAME = '阿斯塔利亚 · 神秘学生产调剂台';
const AOC_STORAGE_KEY = 'aoc_prefs_v1';
const AOC_SCRIPT_UUID = 'c9d4e7a1-5b82-4f39-9c10-6a2b8e4d7f31';

const AOC_BUILD_META = Object.freeze({
  version: AOC_VERSION,
  modId: AOC_MOD_ID,
  scriptName: AOC_SCRIPT_NAME,
  storageKey: AOC_STORAGE_KEY,
  specVersion: 'v0.2'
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
        if (token === '钟摆' && !parenMatch && seg[idx + token.length] === '草') {
          continue;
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

function parseOccultClause(occultRaw) {
  const text = String(occultRaw || '').trim();
  let essenceHead = '';
  let aspectKeywords = [];

  const mainClause = text.replace(/[（(][^）)]*[）)]/g, '').trim();
  const dotParts = mainClause.split(/[·・•]/).map((p) => p.trim()).filter(Boolean);
  if (dotParts.length >= 2) {
    essenceHead = dotParts[0];
    aspectKeywords = dotParts
      .slice(1)
      .join('与')
      .split(/[与和、，,\/]+/)
      .map((k) => k.trim())
      .filter((k) => k.length > 0 && k.length <= 12);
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
    triPrima: parsed.triPrima,
    polarity: parsed.polarity
  };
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
  '钥匙', '信物', '任务物品', '任务道具', '证件', '许可', '图纸', '配方书', '卷轴成品',
  '药水', '药剂成品', '料理成品', '餐食成品', '时装', '消耗品成品'
];

const DISQUALIFIED_NAME_SUFFIXES = [
  '铁剑', '长剑', '短剑', '长弓', '战斧', '匕首', '法杖', '盾牌', '胸甲', '头盔', '战靴',
  '金币', '银币', '铜币', '通行证', '许可证', '介绍信', '门钥匙', '密室钥匙', '药水', '汤药'
];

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

function isDisqualifiedByName(baseName) {
  if (!baseName) return true;
  for (let i = 0; i < DISQUALIFIED_NAME_SUFFIXES.length; i++) {
    if (baseName.endsWith(DISQUALIFIED_NAME_SUFFIXES[i])) {
      return true;
    }
  }
  return false;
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

function parseWildBlueLampProfile(baseName, descriptionText, categoryText, qualityText) {
  const desc = String(descriptionText || '').trim();
  if (!desc) return null;

  // Check for explicit star or luminary signatures in blue-lamp descriptions
  const stars = extractStarsFromText(desc);
  if (stars.length === 0) {
    return null;
  }

  // Extract occult clause if formatted with "·" or "性质与神秘学定性："
  let clauseText = desc;
  const labeled = desc.match(/(?:性质与神秘学定性|神秘学定性|定性)[：:]\s*([^\n。；;]+)/);
  if (labeled) {
    clauseText = labeled[1].trim();
  } else {
    const dotSentence = desc.match(/([\u4e00-\u9fa5]{1,8}\s*[·・•]\s*[^\n。；;]+)/);
    if (dotSentence) {
      clauseText = dotSentence[1].trim();
    }
  }

  const parsed = parseOccultClause(clauseText);
  const finalStars = parsed.stars.length > 0 ? parsed.stars : stars;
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
    triPrima: parsed.triPrima,
    polarity: parsed.polarity
  };
}

function matchInventoryItem(rawItem, matcherIndex) {
  if (!rawItem || !rawItem.rawName) return null;
  const cleaned = cleanItemName(rawItem.rawName);
  if (!cleaned.baseName) return null;

  // Hard filter explicitly disqualified types (weapons/armor/currency/keys)
  if (isDisqualifiedByType(rawItem.type || rawItem.category)) {
    return null;
  }

  const index = matcherIndex || buildMatcherIndex(BUILTIN_OCCULT_CATALOG);
  const catalogHit = lookupCatalogByName(cleaned.baseName, index);

  if (catalogHit) {
    const profile = catalogHit.profile;
    const quality = rawItem.quality || cleaned.detectedQuality || (profile.gradeTiers && profile.gradeTiers[0]) || '普通';
    return {
      profile,
      matchSource: 'catalog',
      matchKind: catalogHit.matchKind,
      baseName: cleaned.baseName,
      quality,
      alreadyPreprocessed: catalogHit.matchKind === 'derived-form'
    };
  }

  // Filter non-material gear/currency names before wild parsing
  if (isDisqualifiedByName(cleaned.baseName)) {
    return null;
  }

  // Track 2: Blue-lamp description self-parser
  const descriptionBundle = [
    rawItem.occult,
    rawItem.description,
    rawItem.effect,
    rawItem.note
  ].filter(Boolean).join(' ');

  const wildProfile = parseWildBlueLampProfile(
    cleaned.baseName,
    descriptionBundle,
    rawItem.category || rawItem.type,
    rawItem.quality || cleaned.detectedQuality
  );

  if (wildProfile) {
    const quality = rawItem.quality || cleaned.detectedQuality || '优良';
    return {
      profile: wildProfile,
      matchSource: 'blue-lamp',
      matchKind: 'description-parsed',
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

  const origS = origProfile.triPrima ? origProfile.triPrima.sulfur : 0;
  const origM = origProfile.triPrima ? origProfile.triPrima.mercury : 0;
  const origL = origProfile.triPrima ? origProfile.triPrima.salt : 0;

  const nextS = aocRound2(Math.max(0, origS + method.triDelta.sulfur));
  const nextM = aocRound2(Math.max(0, origM + method.triDelta.mercury));
  const nextL = aocRound2(Math.max(0, origL + method.triDelta.salt));

  // Soften extreme heat/cold toward neutral 0
  const origHeat = origProfile.polarity ? origProfile.polarity.heat : 0;
  const origOrder = origProfile.polarity ? origProfile.polarity.order : 0;
  let nextHeat = origHeat;
  if (Math.abs(origHeat) > 0.2) {
    const sign = origHeat > 0 ? 1 : -1;
    nextHeat = sign * Math.max(0, Math.abs(origHeat) - method.heatSoften);
  }
  const nextOrder = aocRound2(origOrder + method.orderDelta);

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

// ---- src/core/reactionOperators.js ----
const INVERSION_KEYWORD_RE = /反转|悖论|双相|剥离|颠倒|死寂|镜影|逆转/;
const TAILORING_KEYWORD_RE = /纤维|亚麻|皮|绒|羽|膜|织|隔绝|轻盈|柔润|庇护|流光|丝|壳/;

function collectSlotEntries(slots) {
  const ordered = [];
  const defs = [
    { key: 'primary', label: '主材' },
    { key: 'secondary', label: '副材' },
    { key: 'medium', label: '辅料中和' },
    { key: 'catalyst', label: '引星催化' }
  ];
  for (let i = 0; i < defs.length; i++) {
    const item = slots && slots[defs[i].key];
    if (item && item.profile) {
      ordered.push({
        slotKey: defs[i].key,
        slotLabel: defs[i].label,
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

  const entries = collectSlotEntries(slots);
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
    const tp = p.triPrima || { sulfur: 0, mercury: 0, salt: 0 };
    const pol = p.polarity || { heat: 0, order: 0 };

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

    const stars = Array.isArray(p.stars) ? p.stars : [];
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

  if (count > 0) {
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

    const allMarsOnly = count >= 3 && luminarySet.size === 1 && luminarySet.has('mars');
    const allSaturnOnly = count >= 3 && luminarySet.size === 1 && luminarySet.has('saturn');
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
        entries.some((e) => TAILORING_KEYWORD_RE.test(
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
    clampNote = '原始检定加值 ' + (rawCheckBonus > 0 ? '+' : '') + rawCheckBonus + ' 已触发 [-6, +5] 护栏裁剪';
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

function describeVesselVisual(reaction) {
  const discId = reaction.discipline ? reaction.discipline.id : 'alchemy';
  const flags = reaction.flags || {};
  const heat = reaction.polarity ? reaction.polarity.avgHeat : 0;

  if (flags.isCookingTaboo) {
    return '锅中汤汁泛起诡异的墨紫冷泡，蒸气带着刺鼻苦涩与寒意，宛如禁忌阴影在汤面翻卷';
  }
  if (flags.isThermalClash) {
    return '釜内冷焰与霜雾剧烈冲撞，壁面发出细密的脆响与爆裂火星，气机躁烈难驯';
  }
  if (flags.isThermalSublimated) {
    return '柔润灵液化作桥梁托住冰火两极，釜中浮起半澄半炽的双色光环，静极而生威';
  }
  if (flags.hasOverload) {
    return '过载的同源星力在器皿深处呼啸堆叠，炉壁嗡鸣震颤，光晕刺目欲溢';
  }
  if (flags.isInverted) {
    return '釜面浮起一层暗银镜膜，原本升腾的光色悄然倒卷沉入器底，映出与常理相反的幽微倒影';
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

function composeBlackboxAndRiddle(reaction) {
  if (!reaction || !reaction.ready) {
    return {
      blackbox: {
        vesselColorName: '素白静置',
        vesselHex: '#8d867a',
        thermalState: '静冷未燃',
        thermalLevel: 15,
        sensoryVisual: '器皿洁净待料，尚未引燃炉火。请先自左侧背包择取主材与副材入釜。',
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
  let balanceHint = '器中气机平稳流转，静待合炼定型。';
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

  const phase1Visual = sanitizeNoStatNumbers(describeVesselVisual(reaction));
  const vectorCore = themes.slice(0, 3).join('、');
  const phase2Vector = sanitizeNoStatNumbers('气机向【' + vectorCore + '】缓缓收束');
  const phase3Metaphor = sanitizeNoStatNumbers(describeMetaphorTail(reaction, themes));

  const fullText = sanitizeNoStatNumbers(
    '「' + phase1Visual + '；' + phase2Vector + '，' + phase3Metaphor + '」'
  );

  return {
    blackbox: {
      vesselColorName: palette.name,
      vesselHex: palette.hex,
      thermalState,
      thermalLevel,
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
    lines.push('- 前道处理：' + preprocessSteps.join('；') + '，再入釜配伍');
  }

  const slotMaterialList = reaction.entries.map(formatSlotMaterialItem).join(' + ');
  lines.push('- 投入材料：' + slotMaterialList);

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
    : '「釜中气机平稳流转，成器之韵静待开炉揭晓。」';

  lines.push(
    '- 釜中征兆与成器叙事方向（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）：'
  );
  lines.push('  ' + riddleText);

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
  theme: 'parchment',
  discipline: 'alchemy',
  fontScale: 1,
  launcherPos: null,
  manualSkyPreset: 'none'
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
      theme: parsed.theme === 'obsidian' ? 'obsidian' : 'parchment',
      discipline: ['alchemy', 'forging', 'cooking', 'tailoring'].indexOf(parsed.discipline) >= 0
        ? parsed.discipline
        : 'alchemy',
      fontScale: Number.isFinite(parsed.fontScale)
        ? Math.min(1.3, Math.max(0.9, parsed.fontScale))
        : 1,
      launcherPos: parsed.launcherPos &&
        Number.isFinite(parsed.launcherPos.x) &&
        Number.isFinite(parsed.launcherPos.y)
        ? { x: Math.round(parsed.launcherPos.x), y: Math.round(parsed.launcherPos.y) }
        : null,
      manualSkyPreset: typeof parsed.manualSkyPreset === 'string' ? parsed.manualSkyPreset : 'none'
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

function unwrapMvuLeaf(node) {
  if (Array.isArray(node) && node.length >= 1 && typeof node[0] !== 'object') {
    return node[0];
  }
  return node;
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
      const name = unwrapMvuLeaf(entry.名称 || entry.物品名 || entry.名字 || entry.name || entry.title);
      if (!name) continue;
      const qtyRaw = unwrapMvuLeaf(entry.数量 != null ? entry.数量 : (entry.count != null ? entry.count : entry.qty));
      const qty = parsePositiveInt(qtyRaw, 1);
      if (qty <= 0) continue;

      items.push({
        rawName: String(name),
        quantity: qty,
        quality: unwrapMvuLeaf(entry.品质 || entry.品阶 || entry.quality || entry.grade) || null,
        type: unwrapMvuLeaf(entry.类型 || entry.type) || null,
        category: unwrapMvuLeaf(entry.分类 || entry.category) || null,
        description: String(unwrapMvuLeaf(entry.描述 || entry.简介 || entry.说明 || entry.description) || ''),
        effect: String(unwrapMvuLeaf(entry.效果 || entry.特性 || entry.用途 || entry.effect) || ''),
        occult: String(unwrapMvuLeaf(entry.定性 || entry.神秘学定性 || entry.性质与神秘学定性 || entry.occult) || ''),
        note: String(unwrapMvuLeaf(entry.备注 || entry.note) || '')
      });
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
      const val = rawInventory[key];
      if (val == null || val === false) continue;

      if (typeof val === 'number' || typeof val === 'string') {
        const qty = parsePositiveInt(val, 1);
        if (qty <= 0) continue;
        const cleaned = cleanItemName(key);
        items.push({
          rawName: key,
          quantity: qty,
          quality: cleaned.detectedQuality || null,
          type: null,
          category: null,
          description: typeof val === 'string' && !/^\d+$/.test(val.trim()) ? val : '',
          effect: '',
          occult: '',
          note: ''
        });
        continue;
      }

      if (Array.isArray(val) && val.length >= 1 && (typeof val[0] === 'number' || typeof val[0] === 'string')) {
        const qty = parsePositiveInt(val[0], 1);
        if (qty <= 0) continue;
        items.push({
          rawName: key,
          quantity: qty,
          quality: null,
          type: null,
          category: null,
          description: typeof val[1] === 'string' ? val[1] : '',
          effect: '',
          occult: '',
          note: ''
        });
        continue;
      }

      if (typeof val === 'object') {
        const qtyRaw = unwrapMvuLeaf(val.数量 != null ? val.数量 : (val.count != null ? val.count : val.qty));
        const qty = parsePositiveInt(qtyRaw, 1);
        if (qty <= 0) continue;
        const explicitName = unwrapMvuLeaf(val.名称 || val.name);
        items.push({
          rawName: explicitName ? String(explicitName) : key,
          quantity: qty,
          quality: unwrapMvuLeaf(val.品质 || val.品阶 || val.quality || val.grade) || null,
          type: unwrapMvuLeaf(val.类型 || val.type) || null,
          category: unwrapMvuLeaf(val.分类 || val.category) || null,
          description: String(unwrapMvuLeaf(val.描述 || val.简介 || val.说明 || val.description) || ''),
          effect: String(unwrapMvuLeaf(val.效果 || val.特性 || val.用途 || val.effect) || ''),
          occult: String(unwrapMvuLeaf(val.定性 || val.神秘学定性 || val.性质与神秘学定性 || val.occult) || ''),
          note: String(unwrapMvuLeaf(val.备注 || val.note) || '')
        });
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

function scanInventoryForCrafting(statData, catalog) {
  const rawInv = locateInventorySource(statData);
  const extracted = extractRawInventoryItems(rawInv);
  const index = buildMatcherIndex(catalog || BUILTIN_OCCULT_CATALOG);
  const matched = [];
  let filteredCount = 0;

  for (let i = 0; i < extracted.items.length; i++) {
    const raw = extracted.items[i];
    const hit = matchInventoryItem(raw, index);
    if (!hit) {
      filteredCount++;
      continue;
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
      description: raw.description || raw.effect || raw.occult || '',
      profile: hit.profile
    });
  }

  return {
    items: matched,
    filteredCount,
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

  // Four Crafting Disciplines
  alchemy: '<path d="M9.5 3.5h5M10.5 3.5v5.2L5.6 17.4A2 2 0 0 0 7.3 20.5h9.4a2 2 0 0 0 1.7-3.1l-4.9-8.7V3.5"/><path d="M7.5 14.5h9"/>',
  forging: '<path d="M3.5 9.5h17v2.5c0 1.8-1.6 3-3.5 3H15l1.5 4.5H7.5L9 15H7c-2 0-3.5-1.2-3.5-3V9.5Z"/><path d="M6.5 9.5V7h11v2.5"/>',
  cooking: '<path d="M4.5 10.5h15v5.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4v-5.5Z"/><path d="M2.5 11.5h2M19.5 11.5h2M8.5 7.5c0-1.2.8-2 .8-3M12 7.5c0-1.2.8-2 .8-3M15.5 7.5c0-1.2.8-2 .8-3"/>',
  tailoring: '<path d="M4 12c2.5-4.2 5.3-6 8-6s5.5 1.8 8 6c-2.5 4.2-5.3 6-8 6s-5.5-1.8-8-6Z"/><circle cx="12" cy="12" r="2"/><path d="M9 12h-2M17 12h-2"/>',

  // Workbench Controls
  mortar: '<path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8 19h8M14 11.5l4.2-6.2a1.2 1.2 0 0 1 2 1.3l-3.4 4.9"/>',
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
  launcher: '<path d="M12 3L19.5 7.5v9L12 21l-7.5-4.5v-9L12 3Z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6"/>'
});

function renderAocIcon(name, size, extraClass) {
  const px = Number.isFinite(size) ? size : 16;
  const cls = extraClass ? 'aoc-icon ' + extraClass : 'aoc-icon';
  const body = AOC_SVG_PATHS[name] || AOC_SVG_PATHS.spark;
  return '<svg class="' + cls + '" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}

// ---- src/ui/styles.js ----
const AOC_STYLE_ELEMENT_ID = 'aoc-occult-crafting-styles';

const AOC_WORKBENCH_CSS = `
:root {
  --aoc-font-scale: 1;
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
  line-height: 1.48;
}

/* Parchment theme (default alchemical manuscript) */
.aoc-theme-parchment {
  --aoc-bg: #f3ece0;
  --aoc-surface: #fbf7ef;
  --aoc-surface-alt: #ede3d2;
  --aoc-surface-elev: #fffdf8;
  --aoc-border: #cbbba0;
  --aoc-border-strong: #9f8969;
  --aoc-ink: #271e16;
  --aoc-ink-muted: #665748;
  --aoc-accent: #7f4c24;
  --aoc-accent-contrast: #fffaf2;
  --aoc-accent-soft: rgba(127, 76, 36, 0.12);
  --aoc-good: #2d6641;
  --aoc-good-soft: rgba(45, 102, 65, 0.12);
  --aoc-warn: #8f4a16;
  --aoc-warn-soft: rgba(143, 74, 22, 0.13);
  --aoc-danger: #922c24;
  --aoc-danger-soft: rgba(146, 44, 36, 0.12);
  --aoc-shadow: 0 12px 34px rgba(39, 30, 22, 0.28);
  --aoc-backdrop: rgba(24, 18, 12, 0.52);
}

/* Obsidian theme (dark stargazing desk) */
.aoc-theme-obsidian {
  --aoc-bg: #17161b;
  --aoc-surface: #201e26;
  --aoc-surface-alt: #2a2732;
  --aoc-surface-elev: #26232e;
  --aoc-border: #3d3848;
  --aoc-border-strong: #675e78;
  --aoc-ink: #ece6da;
  --aoc-ink-muted: #a99fb3;
  --aoc-accent: #d3a663;
  --aoc-accent-contrast: #191512;
  --aoc-accent-soft: rgba(211, 166, 99, 0.16);
  --aoc-good: #6cc28a;
  --aoc-good-soft: rgba(108, 194, 138, 0.14);
  --aoc-warn: #e09c52;
  --aoc-warn-soft: rgba(224, 156, 82, 0.16);
  --aoc-danger: #e06d66;
  --aoc-danger-soft: rgba(224, 109, 102, 0.16);
  --aoc-shadow: 0 14px 40px rgba(0, 0, 0, 0.56);
  --aoc-backdrop: rgba(8, 7, 11, 0.66);
}

.aoc-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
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
  background: var(--aoc-surface);
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow);
  cursor: pointer;
  user-select: none;
  touch-action: none;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.02em;
}

.aoc-launcher:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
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
  width: min(1180px, calc(100vw - 32px));
  height: min(748px, calc(100vh - 32px));
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--aoc-bg);
  color: var(--aoc-ink);
  border: 1px solid var(--aoc-border-strong);
  border-radius: 12px;
  box-shadow: var(--aoc-shadow);
  overflow: hidden;
}

/* Header & Sky Bar */
.aoc-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 16px;
  background: var(--aoc-surface);
  border-bottom: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

.aoc-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-width: 0;
  max-width: 100%;
}

.aoc-title {
  margin: 0;
  font-size: calc(15px * var(--aoc-font-scale, 1));
  font-weight: 700;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.aoc-sky-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-sky-pill.aoc-live {
  border-color: var(--aoc-good);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-sky-select {
  height: 28px;
  max-width: 100%;
  min-width: 0;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  color: var(--aoc-ink);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-family: inherit;
}

.aoc-header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

/* Sub-toolbar: Disciplines + Actor Ref + Reveal Switch */
.aoc-subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 16px;
  background: var(--aoc-surface-alt);
  border-bottom: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

.aoc-disc-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-btn:hover:not(:disabled) {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.aoc-btn-active {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-btn-active:hover:not(:disabled) {
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-primary {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  min-height: 34px;
  padding: 6px 14px;
  font-size: calc(13px * var(--aoc-font-scale, 1));
}

.aoc-btn-primary:hover:not(:disabled) {
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-ghost {
  background: transparent;
  border-color: var(--aoc-border);
}

.aoc-btn-sm {
  min-height: 24px;
  padding: 2px 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-reveal-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--aoc-border-strong);
  border-radius: 999px;
  background: var(--aoc-surface);
  padding: 2px;
  gap: 2px;
}

.aoc-reveal-opt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
}

.aoc-reveal-opt.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-actor-ref {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Main 3-column Body (Desktop) */
.aoc-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr) 338px;
  overflow: hidden;
}

.aoc-col {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.aoc-col-inventory {
  border-right: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
}

.aoc-col-center {
  overflow-y: auto;
  padding: 12px 14px;
  gap: 12px;
}

.aoc-col-preview {
  border-left: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  overflow-y: auto;
  padding: 12px 14px;
  gap: 10px;
}

/* Inventory Drawer */
.aoc-inv-head {
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--aoc-border);
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-inv-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-section-label {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.aoc-muted {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
}

.aoc-input:focus {
  outline: 1px solid var(--aoc-accent);
  border-color: var(--aoc-accent);
}

.aoc-filter-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.aoc-inv-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.aoc-inv-card {
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-inv-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-inv-name {
  font-weight: 700;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.aoc-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  color: var(--aoc-ink-muted);
  white-space: nowrap;
}

.aoc-badge-accent {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-badge-good {
  border-color: var(--aoc-good);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-badge-warn {
  border-color: var(--aoc-warn);
  color: var(--aoc-warn);
  background: var(--aoc-warn-soft);
}

.aoc-badge-danger {
  border-color: var(--aoc-danger);
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

.aoc-inv-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

/* Cards inside Center & Preview */
.aoc-card {
  border: 1px solid var(--aoc-border);
  border-radius: 9px;
  background: var(--aoc-surface);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.8fr) minmax(0, 0.7fr);
  gap: 8px;
  align-items: end;
}

.aoc-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.aoc-field label {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  font-weight: 600;
}

/* 4-Slot Reaction Vessel */
.aoc-slots-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.aoc-slot {
  border: 1px dashed var(--aoc-border-strong);
  border-radius: 8px;
  background: var(--aoc-surface-elev);
  padding: 8px 10px;
  min-height: 86px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
}

.aoc-slot.aoc-slot-filled {
  border-style: solid;
  border-color: var(--aoc-accent);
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
  color: var(--aoc-ink-muted);
}

.aoc-slot-empty {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  cursor: pointer;
}

.aoc-slot-item-name {
  font-weight: 700;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

/* Alerts */
.aoc-alert {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.45;
  border: 1px solid var(--aoc-warn);
  background: var(--aoc-warn-soft);
  color: var(--aoc-warn);
}

.aoc-alert-danger {
  border-color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
  color: var(--aoc-danger);
}

/* Blackbox & Open Preview Panel */
.aoc-vessel-meter {
  border: 1px solid var(--aoc-border);
  border-radius: 8px;
  background: var(--aoc-surface-elev);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-vessel-swatch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-vessel-dot {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  flex-shrink: 0;
}

.aoc-thermo-bar {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--aoc-surface-alt);
  border: 1px solid var(--aoc-border);
  overflow: hidden;
}

.aoc-thermo-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--aoc-accent);
}

.aoc-fragment-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.aoc-fragment {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-surface-alt);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.06em;
}

.aoc-triprima-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-triprima-item {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) 74px;
  align-items: center;
  gap: 6px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-bar-track {
  height: 7px;
  border-radius: 999px;
  background: var(--aoc-surface-alt);
  overflow: hidden;
}

.aoc-bar-fill {
  height: 100%;
  background: var(--aoc-accent);
}

.aoc-dc-banner {
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-accent);
  background: var(--aoc-accent-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-dc-big {
  font-size: calc(16px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-accent);
}

.aoc-op-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-op-item {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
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
  padding: 9px 10px;
  border-radius: 7px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-surface-elev);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.55;
}

.aoc-pre-preview {
  margin: 0;
  padding: 8px 9px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.48;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 180px;
  overflow-y: auto;
}

/* Footer Action Bar & Non-empty Confirm Strip */
.aoc-footer {
  border-top: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  padding: 9px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.aoc-footer-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.aoc-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-confirm-strip {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-warn);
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

/* Mobile Narrow Viewport (<= 959px, tested at 390x844) */
@media (max-width: 959px) {
  .aoc-overlay {
    padding: 0;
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
    padding: 8px 10px;
    gap: 6px;
  }

  .aoc-subbar {
    padding: 6px 10px;
    gap: 6px;
  }

  .aoc-body {
    display: block;
    overflow-y: auto;
    overflow-x: hidden;
    position: relative;
  }

  .aoc-col-center,
  .aoc-col-preview {
    overflow: visible;
    border-left: none;
    padding: 10px;
  }

  .aoc-col-preview {
    border-top: 1px solid var(--aoc-border);
  }

  .aoc-col-inventory {
    position: fixed;
    inset: 48px 0 0 0;
    z-index: 2147483260;
    border-right: none;
    border-top: 1px solid var(--aoc-border-strong);
    display: none;
    background: var(--aoc-surface);
  }

  .aoc-col-inventory.aoc-drawer-open {
    display: flex;
  }

  .aoc-mobile-only {
    display: inline-flex;
  }

  .aoc-form-grid {
    grid-template-columns: 1fr 1fr;
  }

  .aoc-slots-grid {
    grid-template-columns: 1fr;
  }

  .aoc-footer {
    padding: 8px 10px;
  }

  .aoc-footer-main {
    gap: 6px;
  }

  .aoc-footer-actions {
    width: 100%;
    justify-content: flex-end;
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
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + (prefs.theme || 'parchment');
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
      btn.classList.add('aoc-theme-' + (themeName === 'obsidian' ? 'obsidian' : 'parchment'));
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

const SLOT_DEFS = [
  { key: 'primary', label: '槽位 A · 主材（基底）', required: true, hint: '决定基底形态与品质基准' },
  { key: 'secondary', label: '槽位 B · 副材（配伍）', required: true, hint: '与主材同品质方可保品阶' },
  { key: 'medium', label: '槽位 C · 辅料中和（选填）', required: false, hint: '水/木/金曜柔汞可化解寒热冲突' },
  { key: 'catalyst', label: '槽位 D · 引星催化（选填）', required: false, hint: '渊瞳/双子/罪人盐可触发镜像翻转' }
];

function createCraftingWorkbench(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const provider = options && options.provider;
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
    theme: prefs.theme || 'parchment',
    revealMode: prefs.revealMode === 'open' ? 'open' : 'blackbox',
    discipline: prefs.discipline || 'alchemy',
    craftTier: 'final',
    targetName: '',
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    searchQuery: '',
    invFilter: 'all',
    drawerOpen: false,
    pendingTargetSlot: null,
    preprocessOpen: true,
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
    filteredCount: 0,
    sourceShape: 'empty',
    actorStats: null,
    statusMessage: '已就绪 · 宿主变量 100% 只读',
    pendingConfirm: null // { actionText, existingPreview, sourceLabel }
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
      '<div class="aoc-header" data-aoc-section="header"></div>' +
      '<div class="aoc-subbar" data-aoc-section="subbar"></div>' +
      '<div class="aoc-body">' +
        '<aside class="aoc-col aoc-col-inventory" data-aoc-section="inventory">' +
          '<div class="aoc-inv-head">' +
            '<div class="aoc-inv-title-row">' +
              '<span class="aoc-section-label">' + renderAocIcon('drawer', 14) + ' 背包可调剂素材 <span class="aoc-muted" data-aoc-role="inv-count"></span></span>' +
              '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="close-drawer">' + renderAocIcon('close', 13) + ' 收起</button>' +
            '</div>' +
            '<input type="search" class="aoc-input" data-aoc-input="search" placeholder="搜索真名、别名或星曜..." />' +
            '<div class="aoc-filter-row" data-aoc-role="inv-filters"></div>' +
          '</div>' +
          '<div class="aoc-inv-list" data-aoc-role="inv-list"></div>' +
        '</aside>' +
        '<main class="aoc-col aoc-col-center" data-aoc-section="center">' +
          '<section class="aoc-card" data-aoc-section="preprocess"></section>' +
          '<section class="aoc-card" data-aoc-section="vessel-meta">' +
            '<div class="aoc-card-head">' +
              '<span class="aoc-section-label" data-aoc-role="vessel-heading"></span>' +
              '<div class="aoc-filter-row" data-aoc-role="tier-toggle"></div>' +
            '</div>' +
            '<div class="aoc-form-grid">' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-name">目标造物名称</label>' +
                '<input id="aoc-target-name" type="text" class="aoc-input" data-aoc-input="target-name" placeholder="例：镜霜隐息露 / 炽纹短刃" />' +
              '</div>' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-quality">目标品质</label>' +
                '<select id="aoc-target-quality" class="aoc-input" data-aoc-input="target-quality"></select>' +
              '</div>' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-qty">数量</label>' +
                '<input id="aoc-target-qty" type="number" min="1" max="99" class="aoc-input" data-aoc-input="target-qty" value="1" />' +
              '</div>' +
            '</div>' +
            '<div class="aoc-card-head" data-aoc-role="blueprint-row"></div>' +
            '<div class="aoc-slots-grid" data-aoc-role="slots-grid"></div>' +
            '<div data-aoc-role="warnings-area"></div>' +
          '</section>' +
        '</main>' +
        '<section class="aoc-col aoc-col-preview" data-aoc-section="preview"></section>' +
      '</div>' +
      '<footer class="aoc-footer" data-aoc-section="footer"></footer>' +
    '</div>';

  doc.body.appendChild(overlay);

  const $header = overlay.querySelector('[data-aoc-section="header"]');
  const $subbar = overlay.querySelector('[data-aoc-section="subbar"]');
  const $invPanel = overlay.querySelector('[data-aoc-section="inventory"]');
  const $invCount = overlay.querySelector('[data-aoc-role="inv-count"]');
  const $invFilters = overlay.querySelector('[data-aoc-role="inv-filters"]');
  const $invList = overlay.querySelector('[data-aoc-role="inv-list"]');
  const $preprocess = overlay.querySelector('[data-aoc-section="preprocess"]');
  const $vesselHeading = overlay.querySelector('[data-aoc-role="vessel-heading"]');
  const $tierToggle = overlay.querySelector('[data-aoc-role="tier-toggle"]');
  const $blueprintRow = overlay.querySelector('[data-aoc-role="blueprint-row"]');
  const $slotsGrid = overlay.querySelector('[data-aoc-role="slots-grid"]');
  const $warningsArea = overlay.querySelector('[data-aoc-role="warnings-area"]');
  const $preview = overlay.querySelector('[data-aoc-section="preview"]');
  const $footer = overlay.querySelector('[data-aoc-section="footer"]');

  const $searchInput = overlay.querySelector('[data-aoc-input="search"]');
  const $targetNameInput = overlay.querySelector('[data-aoc-input="target-name"]');
  const $targetQualitySelect = overlay.querySelector('[data-aoc-input="target-quality"]');
  const $targetQtyInput = overlay.querySelector('[data-aoc-input="target-qty"]');

  // Populate quality select once
  $targetQualitySelect.innerHTML = QUALITY_TIERS.map(
    (q) => '<option value="' + q.id + '">' + q.id + ' (DC ' + q.baseDc + ')</option>'
  ).join('');
  $targetQualitySelect.value = state.targetQuality;

  function refreshInventoryFromHost() {
    const statData = readHostStatData(win);
    const catalog = provider ? provider.listOccultCatalog() : null;
    const scanned = scanInventoryForCrafting(statData, catalog);
    state.inventory = scanned.items;
    state.filteredCount = scanned.filteredCount;
    state.sourceShape = scanned.sourceShape;
    state.actorStats = scanned.actorStats;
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
    const composed = composeBlackboxAndRiddle(reaction);
    const actionText = reaction.ready
      ? buildReactionActionText({
          reaction,
          composed,
          skyContext,
          targetName: state.targetName
        })
      : '';
    return { skyContext, reaction, composed, actionText };
  }

  function renderHeader(skyContext) {
    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    let skySummary = '独立离线模式';
    if (isLive) {
      const periodLabels = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
      const t = skyContext.time;
      const tStr = t ? (t.month + '月' + t.day + '日·' + (periodLabels[t.period] || '')) : '';
      const locStr = skyContext.location && skyContext.location.regionName ? skyContext.location.regionName : '';
      const weatherStr = (skyContext.activeSkyOccult || []).map((a) => a.name).slice(0, 2).join('/');
      const moons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      const moonTags = [];
      if (moons && moons.redMoon && moons.redMoon.tidalStrength >= 1) moonTags.push('赤月潮');
      if (moons && moons.silverMoon && moons.silverMoon.tidalStrength >= 1) moonTags.push('银月潮');
      if (moons && moons.cyanMoon && moons.cyanMoon.tidalStrength >= 1) moonTags.push('青月潮');
      skySummary = ['星联在线', locStr, tStr, weatherStr, moonTags.join('·')].filter(Boolean).join(' · ');
    }

    const manualPresetHtml = !isLive && provider && typeof provider.listManualSkyPresets === 'function'
      ? '<select class="aoc-sky-select" data-aoc-input="manual-sky" aria-label="离线模拟天时">' +
        provider.listManualSkyPresets().map((p) => {
          const sel = p.id === provider.getManualSkyPreset() ? ' selected' : '';
          return '<option value="' + aocEscapeHtml(p.id) + '"' + sel + '>' + aocEscapeHtml(p.label) + '</option>';
        }).join('') +
        '</select>'
      : '';

    $header.innerHTML =
      '<div class="aoc-title-group">' +
        renderAocIcon('launcher', 18) +
        '<h2 class="aoc-title">阿斯塔利亚 · 神秘学调剂台</h2>' +
        '<span class="aoc-sky-pill' + (isLive ? ' aoc-live' : '') + '" data-aoc-role="sky-status">' +
          renderAocIcon(isLive ? 'moon' : 'mercury', 12) +
          '<span>' + aocEscapeHtml(skySummary) + '</span>' +
        '</span>' +
        manualPresetHtml +
      '</div>' +
      '<div class="aoc-header-actions">' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="open-drawer">' +
          renderAocIcon('drawer', 13) + ' 选材 (' + state.inventory.length + ')' +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="refresh-inv" title="只读重新扫描背包">' +
          renderAocIcon('refresh', 13) + ' 刷新背包' +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="toggle-theme" title="切换羊皮纸/曜石主题">' +
          renderAocIcon('theme', 13) + ' ' + (state.theme === 'obsidian' ? '羊皮纸' : '曜石') +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="close" aria-label="关闭调剂台">' +
          renderAocIcon('close', 14) +
        '</button>' +
      '</div>';
  }

  function renderSubbar(reaction) {
    const discKeys = ['alchemy', 'forging', 'cooking', 'tailoring'];
    const tabsHtml = discKeys.map((id) => {
      const d = CRAFT_DISCIPLINES[id];
      const activeCls = state.discipline === id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + activeCls + '" data-aoc-action="set-discipline" data-aoc-value="' + id + '">' +
        renderAocIcon(id, 13) + ' ' + d.name + '（' + d.attribute + '）</button>';
    }).join('');

    let actorHtml = '<span class="aoc-muted">只读模式 · 零写回</span>';
    if (state.actorStats) {
      const discAttr = reaction.discipline.attribute;
      const attrVal = state.actorStats.attributes ? state.actorStats.attributes[discAttr] : null;
      const parts = [];
      if (attrVal != null) parts.push(discAttr + ' ' + attrVal);
      if (state.actorStats.lifeTier != null) parts.push('生命层级 ' + state.actorStats.lifeTier);
      if (reaction.dicePoolAdvice) parts.push('参考骰池：' + reaction.dicePoolAdvice.label);
      if (parts.length > 0) {
        actorHtml = '<span>' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
    }

    const isOpenMode = state.revealMode === 'open';
    $subbar.innerHTML =
      '<div class="aoc-disc-tabs">' + tabsHtml + '</div>' +
      '<div class="aoc-actor-ref">' + actorHtml + '</div>' +
      '<div class="aoc-reveal-switch" role="group" aria-label="炉内预览视角">' +
        '<button type="button" class="aoc-reveal-opt' + (!isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="blackbox">' +
          renderAocIcon('eyeClosed', 13) + ' 黑箱感官' +
        '</button>' +
        '<button type="button" class="aoc-reveal-opt' + (isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="open">' +
          renderAocIcon('eyeOpen', 13) + ' 明牌解析' +
        '</button>' +
      '</div>';
  }

  function renderInventory() {
    $invPanel.classList.toggle('aoc-drawer-open', Boolean(state.drawerOpen));
    $invCount.textContent = '(' + state.inventory.length + '种' + (state.filteredCount > 0 ? ' · 已滤' + state.filteredCount + '杂物' : '') + ')';

    const filters = [
      { id: 'all', label: '全部' },
      { id: 'material', label: '材料' },
      { id: 'plant', label: '植物' },
      { id: 'blue-lamp', label: '蓝灯野生' }
    ];
    $invFilters.innerHTML = filters.map((f) => {
      const cls = state.invFilter === f.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-inv-filter" data-aoc-value="' + f.id + '">' + f.label + '</button>';
    }).join('');

    const q = state.searchQuery.trim().toLowerCase();
    const list = state.inventory.filter((item) => {
      if (state.invFilter === 'material' && item.profile.domain !== 'material') return false;
      if (state.invFilter === 'plant' && item.profile.domain !== 'plant') return false;
      if (state.invFilter === 'blue-lamp' && item.matchSource !== 'blue-lamp') return false;
      if (!q) return true;
      const haystack = [
        item.displayName,
        item.rawName,
        item.quality,
        item.profile.occultRaw,
        (item.profile.aliases || []).join(' '),
        (item.profile.stars || []).map((s) => s.starName + (LUMINARIES[s.luminary] ? LUMINARIES[s.luminary].name : '')).join(' ')
      ].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });

    if (list.length === 0) {
      $invList.innerHTML = '<div class="aoc-muted" style="padding:12px 4px;">未扫描到匹配的可调剂神秘学材料。若刚获得新掉落物，可点击右上角「刷新背包」。</div>';
      return;
    }

    $invList.innerHTML = list.map((item) => {
      const firstStar = item.profile.stars && item.profile.stars[0];
      const lumIcon = firstStar ? renderAocIcon(firstStar.luminary, 13) : renderAocIcon('spark', 13);
      const sourceBadge = item.matchSource === 'blue-lamp'
        ? '<span class="aoc-badge aoc-badge-accent">蓝灯自解</span>'
        : '<span class="aoc-badge">名录</span>';
      const starSummary = (item.profile.stars || []).map((s) => s.starName).join(' · ') || '未定星位';
      const targetQuickBtn = state.pendingTargetSlot
        ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="assign-slot" data-aoc-slot="' + state.pendingTargetSlot + '" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">填入当前槽位</button>'
        : '';

      return '<div class="aoc-inv-card" data-aoc-item="' + aocEscapeHtml(item.displayName) + '">' +
        '<div class="aoc-inv-card-top">' +
          '<span class="aoc-inv-name">' + lumIcon + ' <span>' + aocEscapeHtml(item.displayName) + '</span></span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(item.quality) + ' ×' + item.quantity + '</span>' +
        '</div>' +
        '<div class="aoc-inv-card-top">' +
          '<span class="aoc-muted">' + aocEscapeHtml(item.profile.essenceHead + ' · ' + starSummary) + '</span>' +
          sourceBadge +
        '</div>' +
        '<div class="aoc-inv-actions">' +
          targetQuickBtn +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="to-preprocess" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">前道</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="primary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">主材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="secondary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">副材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="medium" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">中和</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="catalyst" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">催化</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderPreprocessStation() {
    const methods = listPreprocessMethods(state.discipline);
    const activeMethod = getPreprocessMethod(state.discipline, state.preprocessMethodId);
    state.preprocessMethodId = activeMethod.id;

    const headHtml =
      '<div class="aoc-card-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('mortar', 15) + ' 前道基础加工仪式位（磨粉 / 提露 / 熔锭 / 备料 / 纺线）</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-preprocess">' +
          (state.preprocessOpen ? '折叠' : '展开') +
        '</button>' +
      '</div>';

    if (!state.preprocessOpen) {
      $preprocess.innerHTML = headHtml;
      return;
    }

    const methodBtns = methods.map((m) => {
      const cls = m.id === activeMethod.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-prep-method" data-aoc-value="' + m.id + '">' + aocEscapeHtml(m.label) + '</button>';
    }).join('');

    let bodyHtml = '';
    if (!state.preprocessItem) {
      bodyHtml = '<div class="aoc-muted">可选：点击左侧素材的「前道」按钮放入整株草药或原矿，经研磨/提露柔化躁性后再入反应釜，或直接一键发起无检定基础加工。</div>';
    } else {
      const previewItem = applyPreprocessTransform(state.preprocessItem, activeMethod.id, state.discipline, state.preprocessQty);
      bodyHtml =
        '<div class="aoc-inv-card-top">' +
          '<span><strong>' + aocEscapeHtml(state.preprocessItem.displayName) + '</strong> (' + aocEscapeHtml(state.preprocessItem.quality) + ') → <strong>' + aocEscapeHtml(previewItem.displayName) + '</strong></span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-preprocess">' + renderAocIcon('trash', 12) + ' 清空</button>' +
        '</div>' +
        '<div class="aoc-filter-row">' + methodBtns + '</div>' +
        '<div class="aoc-inv-actions">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="commit-preprocess" data-aoc-slot="primary">前道转化并入主材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="commit-preprocess" data-aoc-slot="secondary">前道转化并入副材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="produce-preprocess-only">仅发起纯基础加工（填入输入框）</button>' +
        '</div>';
    }

    $preprocess.innerHTML = headHtml + bodyHtml;
  }

  function renderVessel(reaction) {
    $vesselHeading.innerHTML = renderAocIcon(state.discipline, 15) + ' 四槽反应釜 · ' + aocEscapeHtml(reaction.discipline.toolName);

    $tierToggle.innerHTML =
      '<button type="button" class="aoc-btn aoc-btn-sm' + (state.craftTier === 'semi' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="semi">半成品</button>' +
      '<button type="button" class="aoc-btn aoc-btn-sm' + (state.craftTier === 'final' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="final">成品</button>' +
      '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-all-slots">' + renderAocIcon('trash', 12) + ' 清空全槽</button>';

    $blueprintRow.innerHTML =
      '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
        '<input type="checkbox" data-aoc-input="blueprint"' + (state.hasBlueprint ? ' checked' : '') + ' />' +
        '<span>持有对应制作图纸（允许成品批量与豁免非图纸降级）</span>' +
      '</label>' +
      '<span class="aoc-muted">原版基准 DC 保持不变：' + reaction.baseDc + '（' + reaction.effectiveQuality + '）</span>';

    $slotsGrid.innerHTML = SLOT_DEFS.map((def) => {
      const item = state.slots[def.key];
      if (!item) {
        return '<div class="aoc-slot" data-aoc-slot="' + def.key + '">' +
          '<div class="aoc-slot-head"><span class="aoc-slot-title">' + def.label + '</span>' +
            (def.required ? '<span class="aoc-badge aoc-badge-accent">必填</span>' : '<span class="aoc-badge">选填</span>') +
          '</div>' +
          '<div class="aoc-slot-empty" data-aoc-action="pick-slot" data-aoc-slot="' + def.key + '">点击择材或从左侧投入 · ' + def.hint + '</div>' +
        '</div>';
      }

      const firstStar = item.profile.stars && item.profile.stars[0];
      const prepBadge = item.preprocessMeta && item.preprocessMeta.applied
        ? '<span class="aoc-badge aoc-badge-good">已前道·' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>'
        : '';

      return '<div class="aoc-slot aoc-slot-filled" data-aoc-slot="' + def.key + '">' +
        '<div class="aoc-slot-head">' +
          '<span class="aoc-slot-title">' + def.label + '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + def.key + '" aria-label="清空槽位">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-slot-item-name">' +
          (firstStar ? renderAocIcon(firstStar.luminary, 14) : renderAocIcon('spark', 14)) +
          '<span>' + aocEscapeHtml(item.displayName) + '</span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(item.quality) + ' ×' + (item.useQty || 1) + '</span>' +
          prepBadge +
        '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(item.profile.occultRaw || item.profile.essenceHead) + '</div>' +
      '</div>';
    }).join('');

    const alerts = [];
    if (reaction.downgradeWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="same-quality">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.downgradeWarning) + '</span></div>');
    }
    if (reaction.controlledLicenseWarning) {
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="controlled">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.controlledLicenseWarning) + '</span></div>');
    }
    if (reaction.blueprintWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="blueprint">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.blueprintWarning) + '</span></div>');
    }
    $warningsArea.innerHTML = alerts.join('');
  }

  function renderPreview(reaction, composed, actionText) {
    const isOpen = state.revealMode === 'open';
    const bb = composed.blackbox;

    // Common sensory vessel card (always shown; numbers only in open mode)
    const vesselCardHtml =
      '<div class="aoc-vessel-meter" data-aoc-preview-mode="' + state.revealMode + '">' +
        '<div class="aoc-vessel-swatch-row">' +
          '<span class="aoc-section-label">' +
            '<span class="aoc-vessel-dot" style="background:' + aocEscapeHtml(bb.vesselHex) + ';"></span>' +
            '釜象 · ' + aocEscapeHtml(bb.vesselColorName) +
          '</span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(bb.thermalState) + '</span>' +
        '</div>' +
        '<div class="aoc-thermo-bar" title="炉温指针"><div class="aoc-thermo-fill" style="width:' + bb.thermalLevel + '%;"></div></div>' +
        '<div style="font-size:12px;">' + aocEscapeHtml(bb.sensoryVisual) + '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(bb.balanceHint) + '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(bb.skyWhisper) + '</div>' +
      '</div>';

    if (!isOpen) {
      // Pure Blackbox Mode: NO checkBonus numbers, NO S/M/L numbers, NO operator numeric deltas
      const fragsHtml = (bb.fragments || []).map((f) => '<span class="aoc-fragment">' + aocEscapeHtml(f) + '</span>').join('');
      $preview.innerHTML =
        '<div class="aoc-card-head">' +
          '<span class="aoc-section-label">' + renderAocIcon('eyeClosed', 15) + ' 炉内黑箱感官视窗</span>' +
          '<span class="aoc-badge">数值隐藏</span>' +
        '</div>' +
        vesselCardHtml +
        '<div class="aoc-card">' +
          '<span class="aoc-section-label">' + renderAocIcon('spark', 14) + ' 蒸气闪烁意象残片</span>' +
          '<div class="aoc-fragment-list">' + fragsHtml + '</div>' +
          '<div class="aoc-muted">当前处于默认黑箱模式：仅呈现物态感官与意象残片。点击【生产】时，确定性算出的检定加值与完整谜语将填入酒馆输入框供你审阅；也可随时切换顶部「明牌解析」查看全算子。</div>' +
        '</div>';
      return;
    }

    // Open Mode: Full TriPrima, Golden Mercury Band, Operators, Sky Modifiers, Clamped checkBonus, Full Riddle & Action Preview
    const tp = reaction.triPrima;
    const sPct = Math.round(tp.ratios.sulfur * 100);
    const mPct = Math.round(tp.ratios.mercury * 100);
    const lPct = Math.round(tp.ratios.salt * 100);

    const bonusSignText = reaction.checkBonus > 0
      ? '检定加成 ' + formatCheckBonus(reaction.checkBonus)
      : (reaction.checkBonus < 0 ? '检定减值 ' + formatCheckBonus(reaction.checkBonus) : '检定 ±0');
    const opRowsHtml = reaction.allModifiers.length > 0
      ? reaction.allModifiers.map((op) => {
          const badgeCls = op.delta > 0 ? 'aoc-badge-good' : 'aoc-badge-danger';
          const deltaLabel = formatCheckBonusLabel(op.delta);
          return '<div class="aoc-op-item">' +
            '<div class="aoc-op-top"><span>' + aocEscapeHtml(op.name) + '</span><span class="aoc-badge ' + badgeCls + '">' + deltaLabel + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(op.detail) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="aoc-muted">当前尚未触发特殊配伍算子（检定 ±0）。</div>';

    $preview.innerHTML =
      '<div class="aoc-card-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('eyeOpen', 15) + ' 明牌算子与检定加值解析</span>' +
        '<span class="aoc-badge aoc-badge-accent">完全透明</span>' +
      '</div>' +
      '<div class="aoc-dc-banner" data-aoc-role="open-bonus-banner">' +
        '<div>' +
          '<div class="aoc-muted">原版基准 DC 保持不变（' + aocEscapeHtml(reaction.effectiveQuality) + '基准 DC <strong>' + reaction.baseDc + '</strong>）</div>' +
          (reaction.clampNote ? '<div class="aoc-muted">' + aocEscapeHtml(reaction.clampNote) + '</div>' : '') +
        '</div>' +
        '<span class="aoc-dc-big">' + aocEscapeHtml(bonusSignText) + '</span>' +
      '</div>' +
      '<div class="aoc-card">' +
        '<div class="aoc-card-head">' +
          '<span class="aoc-section-label">三原素分布</span>' +
          '<span class="aoc-badge' + (tp.inGoldenMercuryBand ? ' aoc-badge-good' : '') + '">' +
            (tp.inGoldenMercuryBand ? '汞桥落入黄金区间' : '汞占比 ' + mPct + '% (目标 25%-50%)') +
          '</span>' +
        '</div>' +
        '<div class="aoc-triprima-row">' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('sulfur', 12) + ' 硫 S</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + sPct + '%;"></div></div><span>' + tp.sulfur + ' (' + sPct + '%)</span></div>' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('mercuryPrima', 12) + ' 汞 M</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + mPct + '%;"></div></div><span>' + tp.mercury + ' (' + mPct + '%)</span></div>' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('salt', 12) + ' 盐 L</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + lPct + '%;"></div></div><span>' + tp.salt + ' (' + lPct + '%)</span></div>' +
        '</div>' +
        '<div class="aoc-muted">寒热极性 Heat：' + reaction.polarity.avgHeat + '（极差 ' + reaction.polarity.heatSpan + '） · 动静秩序 Order：' + reaction.polarity.avgOrder + '</div>' +
      '</div>' +
      '<div class="aoc-card">' +
        '<span class="aoc-section-label">触发算子与天时明细</span>' +
        '<div class="aoc-op-list">' + opRowsHtml + '</div>' +
      '</div>' +
      (composed.riddle && composed.riddle.fullText
        ? '<div class="aoc-card">' +
            '<span class="aoc-section-label">三段式空泛谜语叙事方向</span>' +
            '<div class="aoc-riddle-box">' + aocEscapeHtml(composed.riddle.fullText) + '</div>' +
          '</div>'
        : '') +
      (actionText
        ? '<div class="aoc-card">' +
            '<span class="aoc-section-label">即将填入输入框的行动文本预览</span>' +
            '<pre class="aoc-pre-preview">' + aocEscapeHtml(actionText) + '</pre>' +
          '</div>'
        : '');
  }

  function renderFooter(reaction) {
    let confirmHtml = '';
    if (state.pendingConfirm) {
      confirmHtml =
        '<div class="aoc-confirm-strip" data-aoc-role="overwrite-confirm">' +
          '<div class="aoc-confirm-text">' +
            '<strong>检测到聊天输入框内已有草稿：</strong>「' + aocEscapeHtml(state.pendingConfirm.existingPreview) + '」——请选择处理方式（绝不静默覆盖）：' +
          '</div>' +
          '<div class="aoc-confirm-btns">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="confirm-append">追加到末尾</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-replace">替换现有内容</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-copy">仅复制到剪贴板</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="confirm-cancel">取消</button>' +
          '</div>' +
        '</div>';
    }

    const canProduce = Boolean(reaction.canProduce);
    $footer.innerHTML =
      confirmHtml +
      '<div class="aoc-footer-main">' +
        '<span class="aoc-muted" data-aoc-role="status-msg">' + aocEscapeHtml(state.statusMessage) + '</span>' +
        '<div class="aoc-footer-actions">' +
          '<button type="button" class="aoc-btn" data-aoc-action="copy-action"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('copy', 14) + ' 仅复制' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-primary" data-aoc-action="produce"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('spark', 14) + ' 生产并填入输入框' +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function renderAll() {
    overlay.classList.toggle('aoc-open', Boolean(state.open));
    overlay.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
    overlay.classList.add('aoc-theme-' + state.theme);
    const { skyContext, reaction, composed, actionText } = computeCurrentReaction();
    renderHeader(skyContext);
    renderSubbar(reaction);
    renderInventory();
    renderPreprocessStation();
    renderVessel(reaction);
    renderPreview(reaction, composed, actionText);
    renderFooter(reaction);
  }

  function findInventoryByStackId(stackId) {
    return state.inventory.find((it) => it.stackId === stackId) || null;
  }

  function assignItemToSlot(slotKey, itemEntry) {
    if (!itemEntry || !SLOT_DEFS.some((s) => s.key === slotKey)) return;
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
    state.statusMessage = '已将[' + itemEntry.displayName + ']置入' + (SLOT_DEFS.find((s) => s.key === slotKey).label);
    renderAll();
  }

  async function dispatchActionText(actionText, mode, sourceLabel) {
    if (!actionText) return;
    const res = await writeTextToChatInput(actionText, { mode: mode || 'auto', win });
    if (res.status === 'needs-confirm') {
      state.pendingConfirm = {
        actionText,
        existingPreview: res.existingPreview || '（已有内容）',
        sourceLabel: sourceLabel || '生产行动文本'
      };
      state.statusMessage = '输入框非空，请确认追加、替换或仅复制。';
      renderAll();
      return;
    }
    state.pendingConfirm = null;
    if (res.status === 'written') {
      state.statusMessage = '已将' + (sourceLabel || '生产行动文本') + '填入聊天输入框（' + (res.modeUsed === 'append' ? '已追加' : '已写入') + '）。';
      renderAll();
      // Keep UI state clean; close workbench after short tick or immediately if desired
      close();
      return;
    }
    if (res.status === 'copied' || res.status === 'copied-no-textarea') {
      state.statusMessage = res.status === 'copied-no-textarea'
        ? '未定位到聊天输入框，已自动复制到剪贴板。'
        : '已将行动文本复制到剪贴板。';
      renderAll();
      return;
    }
    state.statusMessage = '未能写入输入框，请手动在明牌模式复制文本。';
    renderAll();
  }

  // Event delegation on overlay
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      close();
      return;
    }
    const target = ev.target && ev.target.closest ? ev.target.closest('[data-aoc-action]') : null;
    if (!target) return;

    const action = target.getAttribute('data-aoc-action');
    const val = target.getAttribute('data-aoc-value');
    const slotKey = target.getAttribute('data-aoc-slot');
    const stackId = target.getAttribute('data-aoc-stack');

    if (action === 'close') {
      close();
    } else if (action === 'refresh-inv') {
      refreshInventoryFromHost();
      state.statusMessage = '已重新只读扫描背包（发现 ' + state.inventory.length + ' 种可调剂素材）。';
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
    } else if (action === 'pick-slot') {
      state.pendingTargetSlot = slotKey;
      state.drawerOpen = true;
      state.statusMessage = '请从背包素材中择取放入「' + slotKey + '」槽位。';
      renderAll();
    } else if (action === 'assign-slot') {
      const found = findInventoryByStackId(stackId);
      if (found) assignItemToSlot(slotKey, found);
    } else if (action === 'clear-slot' && slotKey) {
      state.slots[slotKey] = null;
      state.pendingConfirm = null;
      renderAll();
    } else if (action === 'clear-all-slots') {
      state.slots = { primary: null, secondary: null, medium: null, catalyst: null };
      state.pendingConfirm = null;
      state.statusMessage = '已清空反应釜四槽。';
      renderAll();
    } else if (action === 'to-preprocess') {
      const found = findInventoryByStackId(stackId);
      if (found) {
        state.preprocessItem = found;
        state.preprocessOpen = true;
        state.preprocessQty = 1;
        state.drawerOpen = false;
        state.statusMessage = '已将[' + found.displayName + ']置入前道基础加工仪式位。';
        renderAll();
      }
    } else if (action === 'toggle-preprocess') {
      state.preprocessOpen = !state.preprocessOpen;
      renderPreprocessStation();
    } else if (action === 'set-prep-method') {
      state.preprocessMethodId = val;
      renderPreprocessStation();
    } else if (action === 'clear-preprocess') {
      state.preprocessItem = null;
      renderPreprocessStation();
    } else if (action === 'commit-preprocess') {
      if (state.preprocessItem) {
        const transformed = applyPreprocessTransform(
          state.preprocessItem,
          state.preprocessMethodId,
          state.discipline,
          state.preprocessQty
        );
        if (transformed) {
          state.preprocessItem = null;
          assignItemToSlot(slotKey || 'primary', transformed);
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
        dispatchActionText(text, 'auto', '基础加工文本');
      }
    } else if (action === 'set-tier') {
      state.craftTier = val === 'semi' ? 'semi' : 'final';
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
      state.statusMessage = '已取消写入，保留输入框原草稿。';
      renderAll();
    }
  });

  // Stable form input listeners (no focus loss on typing)
  $searchInput.addEventListener('input', () => {
    state.searchQuery = $searchInput.value;
    renderInventory();
  });

  $targetNameInput.addEventListener('input', () => {
    state.targetName = $targetNameInput.value;
    const { reaction, composed, actionText } = computeCurrentReaction();
    renderPreview(reaction, composed, actionText);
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

  overlay.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const inputType = t.getAttribute('data-aoc-input');
    if (inputType === 'blueprint') {
      state.hasBlueprint = Boolean(t.checked);
      renderAll();
    } else if (inputType === 'manual-sky' && provider && typeof provider.setManualSkyPreset === 'function') {
      provider.setManualSkyPreset(t.value);
      saveAocPrefs({ manualSkyPreset: t.value }, win);
      renderAll();
    }
  });

  function onKeyDown(ev) {
    if (state.open && ev.key === 'Escape') {
      close();
    }
  }
  win.addEventListener('keydown', onKeyDown);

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
    renderAll();
  }

  function close() {
    state.open = false;
    state.drawerOpen = false;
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
        craftTier: state.craftTier,
        inventoryCount: state.inventory.length,
        filteredCount: state.filteredCount,
        sourceShape: state.sourceShape,
        skyContext,
        reaction,
        composed,
        actionText
      };
    },
    destroy() {
      win.removeEventListener('keydown', onKeyDown);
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
