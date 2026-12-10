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

module.exports = {
  QUALITY_NAMES_LIST,
  normalizeMatchKey,
  cleanItemName,
  isDisqualifiedByType,
  isDisqualifiedByName,
  buildMatcherIndex,
  lookupCatalogByName,
  parseWildBlueLampProfile,
  matchInventoryItem
};
