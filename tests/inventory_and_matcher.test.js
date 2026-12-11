'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { BUILTIN_OCCULT_CATALOG } = require('../src/core/occultLexicon.js');
const { cleanItemName, buildMatcherIndex, matchInventoryItem } = require('../src/core/itemMatcher.js');
const { flattenEffectField, extractRawInventoryItems, scanInventoryForCrafting } = require('../src/bridge/inventoryScanner.js');

test('Name cleaning strips quantities, bracketed quality, and quality prefixes accurately', () => {
  const a = cleanItemName('熔岩火岩（稀有）x2');
  assert.equal(a.baseName, '熔岩火岩');
  assert.equal(a.detectedQuality, '稀有');
  assert.equal(a.detectedQty, 2);

  const b = cleanItemName('[史诗]秘银×3');
  assert.equal(b.baseName, '秘银');
  assert.equal(b.detectedQuality, '史诗');
  assert.equal(b.detectedQty, 3);

  const c = cleanItemName('优良 迷迭香 4份');
  assert.equal(c.baseName, '迷迭香');
  assert.equal(c.detectedQuality, '优良');
  assert.equal(c.detectedQty, 4);
});

test('Track 1 matches canonical names, aliases, and derived preprocess forms', () => {
  const idx = buildMatcherIndex(BUILTIN_OCCULT_CATALOG);

  const aliasHit = matchInventoryItem({ rawName: '火岩' }, idx);
  assert.equal(aliasHit.matchSource, 'catalog');
  assert.equal(aliasHit.profile.name, '熔岩火岩');

  const plantAlias = matchInventoryItem({ rawName: '祝圣金麦' }, idx);
  assert.equal(plantAlias.profile.name, '丰收祝圣金麦');

  const dropAlias = matchInventoryItem({ rawName: '悲歌琥珀' }, idx);
  assert.equal(dropAlias.profile.name, '哭泣柳树脂');

  const derived = matchInventoryItem({ rawName: '迷迭香药粉', quality: '优良' }, idx);
  assert.equal(derived.matchSource, 'catalog');
  assert.equal(derived.profile.name, '迷迭香');
  assert.equal(derived.alreadyPreprocessed, true);
});

test('Track 2 parses wild blue-lamp drops from description and filters non-material clutter', () => {
  const idx = buildMatcherIndex(BUILTIN_OCCULT_CATALOG);

  const wild = matchInventoryItem({
    rawName: '霜语兽骨',
    quality: '稀有',
    type: '材料',
    description: '北境裂谷掉落。孤寂 · 封冻与骨鸣（对应土曜·白极星与土曜次级·银月）'
  }, idx);
  assert.ok(wild);
  assert.equal(wild.matchSource, 'blue-lamp');
  assert.equal(wild.profile.domain, 'wild');
  assert.equal(wild.profile.stars.length, 2);
  assert.equal(wild.profile.stars[0].starName, '白极星');
  assert.equal(wild.profile.stars[1].starName, '银月');

  // Equipment & clutter must be filtered out
  assert.equal(matchInventoryItem({ rawName: '制式铁剑', type: '武器', description: '普通长剑' }, idx), null);
  assert.equal(matchInventoryItem({ rawName: '王城通行证', type: '任务物品', description: '印有太阳徽章的纸片' }, idx), null);
  assert.equal(matchInventoryItem({ rawName: '发霉的面包', description: '不能吃了' }, idx), null);
});

test('Inventory scanner handles all 3 stat_data shapes (dict, array, string) and extracts actor stats read-only', () => {
  // Shape 1: Dictionary (mixed numbers and rich objects)
  const statDict = {
    主角: {
      姓名: '艾琳',
      生命层级: '第二层级',
      属性: { 力量: 11, 智力: 15, 精神: 13, 敏捷: 12 },
      背包: {
        '熔岩火岩': 3,
        '山泉水': 5,
        '制式铁剑': 1,
        '霜语兽骨': {
          数量: 2,
          品质: '稀有',
          类型: '材料',
          描述: '孤寂 · 封冻与骨鸣（对应土曜·白极星与土曜次级·银月）'
        }
      }
    }
  };
  const snapBefore = JSON.stringify(statDict);
  const resDict = scanInventoryForCrafting(statDict, BUILTIN_OCCULT_CATALOG);
  assert.equal(resDict.sourceShape, 'dict');
  assert.equal(resDict.items.length, 3);
  assert.equal(resDict.filteredCount, 1);
  assert.equal(resDict.actorStats.lifeTier, 2);
  assert.equal(resDict.actorStats.attributes.智力, 15);
  assert.equal(JSON.stringify(statDict), snapBefore);

  // Shape 2: Object array
  const statArr = {
    主角: {
      物品: [
        { 名称: '露蜜', 数量: 2, 品质: '优良', 分类: '炼金素材' },
        { 名称: '迷迭香', 数量: 4, 品质: '普通', 分类: '植物' },
        { 名称: '银币', 数量: 50, 类型: '货币' }
      ]
    }
  };
  const resArr = scanInventoryForCrafting(statArr, BUILTIN_OCCULT_CATALOG);
  assert.equal(resArr.sourceShape, 'array');
  assert.equal(resArr.items.length, 2);
  assert.equal(resArr.filteredCount, 1);

  // Shape 3: String list
  const statStr = {
    背包: '熔岩火岩x3、山泉活水×2、丰收祝圣金麦（优良）x4、旧地图x1'
  };
  const resStr = scanInventoryForCrafting(statStr, BUILTIN_OCCULT_CATALOG);
  assert.equal(resStr.sourceShape, 'string');
  assert.equal(resStr.items.length, 3);
  assert.equal(resStr.filteredCount, 1);
  assert.equal(resStr.items[2].displayName, '丰收祝圣金麦');
  assert.equal(resStr.items[2].quality, '优良');
  assert.equal(resStr.items[2].quantity, 4);
});

test('Track 3 opt-in includePlainMaterials recognizes ordinary craftables while still rejecting clutter', () => {
  const statMix = {
    主角: {
      背包: {
        '六角霜花': { 数量: 2, 品质: '优良', 类型: '元素材料' },
        '精铁锭': { 数量: 3, 品质: '普通', 类型: '矿石材料' },
        '粗麻布': 4,
        '旧地图': 1,
        '发霉的面包': 2,
        '旅行皮靴': { 数量: 1, 类型: '防具' }
      }
    }
  };
  // Default (opt-out) only matches occult catalog items
  const occultOnly = scanInventoryForCrafting(statMix, BUILTIN_OCCULT_CATALOG);
  assert.equal(occultOnly.items.length, 1);
  assert.equal(occultOnly.plainCount, 0);

  // Opt-in includes plain craftables (精铁锭 + 粗麻布) and still filters 旧地图 / 发霉的面包 / 旅行皮靴
  const withPlain = scanInventoryForCrafting(statMix, BUILTIN_OCCULT_CATALOG, { includePlainMaterials: true });
  assert.equal(withPlain.items.length, 3);
  assert.equal(withPlain.plainCount, 2);
  assert.equal(withPlain.filteredCount, 3);
  const iron = withPlain.items.find((x) => x.displayName === '精铁锭');
  assert.ok(iron);
  assert.equal(iron.matchSource, 'plain-material');
  assert.equal(iron.profile.domain, 'plain');
  assert.deepEqual(iron.profile.triPrima, { sulfur: 0, mercury: 0, salt: 0 });
});

test('MVU effect object parsing: 虹冠羽 sample extracts 效果["性质与神秘学定性"] cleanly without [object Object]', () => {
  const statData = {
    主角: {
      背包: {
        '虹冠羽': {
          品质: '传说',
          类型: '生物材料',
          数量: 1,
          标签: ['生物材料', '传说', '虹冠圣鸟'],
          效果: {
            性质与神秘学定性: '温润 · 圣火与复苏（对应日曜·太阳与木曜·苍冕星）',
            圣虹辉光: '随光线流转七彩的传说级尾羽，传说能引导圣火净化与生命复苏之兆',
            _隐藏: false,
            $meta: 'ignore-me'
          },
          描述: '虹冠圣鸟掠过虹桥时飘落的七色尾羽，触之温润如初阳，永不褪色',
          _隐藏: false
        }
      }
    }
  };
  const snapBefore = JSON.stringify(statData);

  // Verify raw extraction flattens non-occult keys cleanly without [object Object]
  const rawExtracted = extractRawInventoryItems(statData.主角.背包);
  assert.equal(rawExtracted.items.length, 1);
  assert.equal(rawExtracted.items[0].occult, '温润 · 圣火与复苏（对应日曜·太阳与木曜·苍冕星）');
  assert.equal(rawExtracted.items[0].effect, '圣虹辉光：随光线流转七彩的传说级尾羽，传说能引导圣火净化与生命复苏之兆');
  assert.doesNotMatch(rawExtracted.items[0].effect, /\[object Object\]|_隐藏|\$meta/);

  // Verify full scan hits Track 2 blue-lamp with exact stars [太阳, 苍冕星], essenceHead 温润, and TriPrima
  const scanned = scanInventoryForCrafting(statData, BUILTIN_OCCULT_CATALOG);
  assert.equal(scanned.items.length, 1);
  const feather = scanned.items[0];
  assert.equal(feather.displayName, '虹冠羽');
  assert.equal(feather.quality, '传说');
  assert.equal(feather.matchSource, 'blue-lamp');
  assert.equal(feather.profile.domain, 'wild');
  assert.equal(feather.profile.essenceHead, '温润');
  assert.deepEqual(
    feather.profile.stars.map((s) => s.starName),
    ['太阳', '苍冕星']
  );
  // 太阳 (sun, w=1.0: S=1.0, M=0.0, L=0.2) + 苍冕星 (jupiter secondary, w=0.7: S=0.07, M=0.42, L=0.42)
  assert.deepEqual(feather.profile.triPrima, {
    sulfur: 1.07,
    mercury: 0.42,
    salt: 0.62
  });
  assert.equal(JSON.stringify(statData), snapBefore);
});

test('Explicit occult priority prevents rhetorical star words in narrative effect/description from polluting stars', () => {
  const statData = {
    主角: {
      背包: {
        '虹冠羽': {
          品质: '传说',
          类型: '生物材料',
          数量: 1,
          效果: {
            性质与神秘学定性: '温润 · 圣火与复苏（对应日曜·太阳与木曜·苍冕星）',
            月影辞藻: '在银月与赤月交辉下亦不失光泽，仿佛白极星般恒久'
          },
          描述: '传说曾沐浴三轮明月与渊瞳星余晖的尾羽'
        },
        '静湖苔': {
          品质: '优良',
          类型: '植物材料',
          数量: 2,
          效果: {
            神秘学定性: '清冷 · 静谧与凝露（对应月曜·双子星）',
            日照异象: '晒到太阳时会散发微光，宛如青月流霞'
          },
          描述: '采自无太阳直射的幽谷水潭边'
        }
      }
    }
  };
  const res = scanInventoryForCrafting(statData, BUILTIN_OCCULT_CATALOG);
  assert.equal(res.items.length, 2);

  const feather = res.items.find((x) => x.displayName === '虹冠羽');
  assert.deepEqual(feather.profile.stars.map((s) => s.starName), ['太阳', '苍冕星']);

  const moss = res.items.find((x) => x.displayName === '静湖苔');
  assert.deepEqual(moss.profile.stars.map((s) => s.starName), ['双子星']);
  assert.equal(moss.profile.essenceHead, '清冷');
});

test('Supports short occult keys, top-level occult override, MVU tuple effect wrappers, array shape, and composite types', () => {
  // 1. Short key 效果["定性"] + MVU tuple wrapping whole 效果 and child values + composite type "消耗品/材料"
  const statDict = {
    主角: {
      背包: {
        '幽泉花露': {
          品质: '稀有',
          类型: '消耗品/材料',
          数量: [2, '瓶'],
          效果: [
            {
              定性: ['沉静 · 沁心与涤荡（对应水曜·时钟星）', '神秘学定性'],
              甘露效用: ['滴入沸汤可去焦燥', '叙事效果'],
              __hidden: true
            },
            '物品效果字典'
          ]
        },
        '霜羽草': {
          品质: '优良',
          类型: '植物材料',
          数量: 1,
          // Top-level explicit occult MUST override effect.性质与神秘学定性
          定性: '炽烈 · 阳炎与燃烬（对应火曜·炽炬星）',
          效果: {
            性质与神秘学定性: '冰寒 · 封冻（对应土曜·白极星）',
            余韵: '微温'
          }
        }
      }
    }
  };

  const dictRes = scanInventoryForCrafting(statDict, BUILTIN_OCCULT_CATALOG);
  assert.equal(dictRes.items.length, 2);

  const dew = dictRes.items.find((x) => x.displayName === '幽泉花露');
  assert.ok(dew);
  assert.equal(dew.quantity, 2);
  assert.deepEqual(dew.profile.stars.map((s) => s.starName), ['时钟星']);

  const grass = dictRes.items.find((x) => x.displayName === '霜羽草');
  assert.ok(grass);
  assert.deepEqual(grass.profile.stars.map((s) => s.starName), ['炽炬星']);
  assert.equal(grass.profile.essenceHead, '炽烈');

  // 2. Object array shape with nested 效果 object
  const statArr = {
    主角: {
      物品: [
        {
          名称: '虹冠羽',
          数量: 1,
          品质: '传说',
          类型: '生物材料',
          效果: {
            神秘学定性: '温润 · 圣火与复苏（对应日曜·太阳与木曜·苍冕星）',
            辉光: '流转七彩'
          }
        }
      ]
    }
  };
  const arrRes = scanInventoryForCrafting(statArr, BUILTIN_OCCULT_CATALOG);
  assert.equal(arrRes.items.length, 1);
  assert.deepEqual(arrRes.items[0].profile.stars.map((s) => s.starName), ['太阳', '苍冕星']);

  // 3. flattenEffectField never emits [object Object] on deeply nested or hidden keys
  const flat = flattenEffectField({
    性质与神秘学定性: '孤寂 · 寒霜（对应土曜·白极星）',
    嵌套明细: { 强度: '高', _内部: 'skip', 过深: { a: { b: 1 } } },
    _隐藏: false
  });
  assert.equal(flat.occult, '孤寂 · 寒霜（对应土曜·白极星）');
  assert.doesNotMatch(flat.text, /\[object Object\]|_隐藏|_内部/);
  assert.match(flat.text, /嵌套明细：强度：高/);
});

test('Track 1 catalog item preserves catalog metadata while honoring explicit different backpack occult without mutating catalog', () => {
  const idx = buildMatcherIndex(BUILTIN_OCCULT_CATALOG);
  const originalCatalogProfile = BUILTIN_OCCULT_CATALOG.find((x) => x.name === '六角霜花');
  const origStarNames = originalCatalogProfile.stars.map((s) => s.starName);

  const overridden = matchInventoryItem({
    rawName: '六角霜花',
    quality: '史诗',
    type: '元素材料',
    occult: '异变 · 炽阳逆凝（对应日曜·太阳）'
  }, idx);

  assert.ok(overridden);
  assert.equal(overridden.matchSource, 'catalog');
  assert.equal(overridden.occultOverridden, true);
  assert.equal(overridden.profile.id, originalCatalogProfile.id);
  assert.equal(overridden.profile.domain, originalCatalogProfile.domain);
  assert.deepEqual(overridden.profile.stars.map((s) => s.starName), ['太阳']);
  // Original catalog entry MUST remain unmutated
  assert.deepEqual(originalCatalogProfile.stars.map((s) => s.starName), origStarNames);
});

test('虹冠羽 without any occult star definition returns null in non-plain mode (no false positive) and general rule lines do not leak', () => {
  const statNoOccult = {
    主角: {
      背包: {
        '虹冠羽': {
          品质: '传说',
          类型: '生物材料',
          数量: 1,
          标签: ['生物材料', '传说', '虹冠圣鸟'],
          效果: {
            圣虹辉光: '随光线流转七彩的传说级尾羽，传说能引导圣火净化与生命复苏之兆'
          },
          描述: '虹冠圣鸟掠过虹桥时飘落的七色尾羽，触之温润如初阳，永不褪色',
          _隐藏: false
        }
      }
    }
  };
  const occultOnly = scanInventoryForCrafting(statNoOccult, BUILTIN_OCCULT_CATALOG);
  assert.equal(occultOnly.items.length, 0);
  assert.equal(occultOnly.filteredCount, 1);

  // Multiline general rule prefix mentioning a star must not leak into an unrelated item
  const idx = buildMatcherIndex(BUILTIN_OCCULT_CATALOG);
  const ruleLineOnly = matchInventoryItem({
    rawName: '普通鹅羽',
    type: '生物材料',
    description: '总则：若材料关联太阳或银月，须另行标注。\n质地轻软的白色鹅羽。'
  }, idx);
  assert.equal(ruleLineOnly, null);
});
