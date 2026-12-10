'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { BUILTIN_OCCULT_CATALOG } = require('../src/core/occultLexicon.js');
const { cleanItemName, buildMatcherIndex, matchInventoryItem } = require('../src/core/itemMatcher.js');
const { scanInventoryForCrafting } = require('../src/bridge/inventoryScanner.js');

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
