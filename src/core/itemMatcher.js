'use strict';

const {
  BUILTIN_OCCULT_CATALOG,
  LUMINARIES,
  extractStarsFromText,
  parseOccultClause,
  inferPreprocessMeta
} = require('./occultLexicon.js');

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

module.exports = {
  QUALITY_NAMES_LIST,
  normalizeMatchKey,
  cleanItemName,
  isBlueprintRawItem,
  isDisqualifiedByTags,
  isDisqualifiedByType,
  isDisqualifiedByName,
  isPlainCraftableMaterial,
  buildPlainMaterialProfile,
  buildMatcherIndex,
  lookupCatalogByName,
  extractPreferredOccultClause,
  parseWildBlueLampProfile,
  matchInventoryItem
};
