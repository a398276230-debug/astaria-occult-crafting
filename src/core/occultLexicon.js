'use strict';

const { aocRound2, aocDeepFreeze } = require('../versioning.js');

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

module.exports = {
  LUMINARIES,
  LUMINARY_BY_CN,
  STAR_LEXICON,
  QUALITY_TIERS,
  QUALITY_TIER_MAP,
  CRAFT_DISCIPLINES,
  DISCIPLINE_WORKSHOP_SHELLS,
  BUILTIN_OCCULT_CATALOG,
  getStarInfo,
  getQualityInfo,
  getDisciplineShell,
  resolveCraftTechnique,
  resolveMaterialVisualEmblem,
  parseGradeTiers,
  extractStarsFromText,
  computeTriPrimaFromStars,
  parseOccultClause,
  inferPreprocessMeta,
  buildCatalogProfile
};
