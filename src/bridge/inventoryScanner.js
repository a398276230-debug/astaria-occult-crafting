'use strict';

const {
  BUILTIN_OCCULT_CATALOG
} = require('../core/occultLexicon.js');
const {
  cleanItemName,
  isBlueprintRawItem,
  buildMatcherIndex,
  matchInventoryItem
} = require('../core/itemMatcher.js');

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

module.exports = {
  extractMaterialDcTag,
  extractMvuTags,
  flattenEffectField,
  locateInventorySource,
  extractRawInventoryItems,
  extractActorStats,
  extractCraftCredentials,
  scanInventoryForCrafting
};
