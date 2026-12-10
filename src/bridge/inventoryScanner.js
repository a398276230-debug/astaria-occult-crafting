'use strict';

const {
  BUILTIN_OCCULT_CATALOG
} = require('../core/occultLexicon.js');
const {
  cleanItemName,
  buildMatcherIndex,
  matchInventoryItem
} = require('../core/itemMatcher.js');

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

function scanInventoryForCrafting(statData, catalog, options) {
  const rawInv = locateInventorySource(statData);
  const extracted = extractRawInventoryItems(rawInv);
  const index = buildMatcherIndex(catalog || BUILTIN_OCCULT_CATALOG);
  const matched = [];
  let filteredCount = 0;
  let plainCount = 0;

  for (let i = 0; i < extracted.items.length; i++) {
    const raw = extracted.items[i];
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
      description: raw.description || raw.effect || raw.occult || '',
      profile: hit.profile
    });
  }

  return {
    items: matched,
    filteredCount,
    plainCount,
    totalRawCount: extracted.items.length,
    sourceShape: extracted.sourceShape,
    actorStats: extractActorStats(statData)
  };
}

module.exports = {
  locateInventorySource,
  extractRawInventoryItems,
  extractActorStats,
  scanInventoryForCrafting
};
