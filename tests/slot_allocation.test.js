'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { BUILTIN_OCCULT_CATALOG, DISCIPLINE_WORKSHOP_SHELLS } = require('../src/core/occultLexicon.js');
const { applyPreprocessTransform } = require('../src/core/preprocessEngine.js');
const {
  computeSlotAllocations,
  canAllocateToSlot,
  canAllocateToPreprocess
} = require('../src/core/slotAllocation.js');
const { evaluateCraftingReaction } = require('../src/core/reactionOperators.js');
const { scanInventoryForCrafting } = require('../src/bridge/inventoryScanner.js');

function buildMockInventory() {
  const statData = {
    主角: {
      背包: {
        '秘银': { 数量: 1, 品质: '史诗', 类型: '矿物' },
        '六角霜花': { 数量: 2, 品质: '优良', 类型: '元素材料' },
        '望他莲': { 数量: 1, 品质: '优良', 类型: '魔法植物' }
      }
    }
  };
  const snapshotBefore = JSON.parse(JSON.stringify(statData));
  const scanned = scanInventoryForCrafting(statData, BUILTIN_OCCULT_CATALOG);
  return { statData, snapshotBefore, inventory: scanned.items };
}

test('Slot allocation: count=1 exhausts on primary, blocks cross-slot/preprocess reuse, and restores on replace/clear', () => {
  const { statData, snapshotBefore, inventory } = buildMockInventory();
  const mithril = inventory.find((x) => x.displayName === '秘银');
  const frost = inventory.find((x) => x.displayName === '六角霜花');
  assert.equal(mithril.quantity, 1);

  const emptyState = {
    craftTier: 'final',
    quantity: 1,
    hasBlueprint: false,
    preprocessItem: null,
    preprocessQty: 1,
    slots: { primary: null, secondary: null, medium: null, catalyst: null }
  };

  // Initially 1 remaining
  const initAlloc = computeSlotAllocations(inventory, emptyState);
  assert.equal(initAlloc.byStackId[mithril.stackId].remainingCount, 1);
  assert.equal(initAlloc.byStackId[mithril.stackId].isExhausted, false);

  // Put mithril into primary
  assert.equal(canAllocateToSlot(inventory, emptyState, 'primary', mithril).ok, true);
  const stateWithPrimary = {
    ...emptyState,
    slots: { ...emptyState.slots, primary: mithril }
  };

  const afterPrimary = computeSlotAllocations(inventory, stateWithPrimary);
  assert.equal(afterPrimary.byStackId[mithril.stackId].allocatedCount, 1);
  assert.equal(afterPrimary.byStackId[mithril.stackId].remainingCount, 0);
  assert.equal(afterPrimary.byStackId[mithril.stackId].isExhausted, true);

  // Cross-slot reuse into secondary / medium / catalyst / preprocess must all be blocked
  const blockSec = canAllocateToSlot(inventory, stateWithPrimary, 'secondary', mithril);
  assert.equal(blockSec.ok, false);
  assert.match(blockSec.reason, /可用余量不足/);
  assert.equal(canAllocateToSlot(inventory, stateWithPrimary, 'medium', mithril).ok, false);
  assert.equal(canAllocateToSlot(inventory, stateWithPrimary, 'catalyst', mithril).ok, false);
  assert.equal(canAllocateToPreprocess(inventory, stateWithPrimary, mithril, 1).ok, false);

  // Re-selecting the same material on the SAME slot (primary) is allowed (no double charge)
  assert.equal(canAllocateToSlot(inventory, stateWithPrimary, 'primary', mithril).ok, true);

  // Replacing primary with frost immediately frees mithril back to remaining=1
  const stateReplaced = {
    ...emptyState,
    slots: { ...emptyState.slots, primary: frost }
  };
  const afterReplace = computeSlotAllocations(inventory, stateReplaced);
  assert.equal(afterReplace.byStackId[mithril.stackId].remainingCount, 1);
  assert.equal(afterReplace.byStackId[mithril.stackId].isExhausted, false);
  assert.equal(afterReplace.byStackId[frost.stackId].remainingCount, 1);

  // Now mithril can legally enter secondary
  assert.equal(canAllocateToSlot(inventory, stateReplaced, 'secondary', mithril).ok, true);

  // Host stat_data remains 100% deep-equal untouched
  assert.deepEqual(statData, snapshotBefore);
});

test('Preprocess allocation links raw material consumption to staged & committed preprocessed products', () => {
  const { inventory } = buildMockInventory();
  const lotus = inventory.find((x) => x.displayName === '望他莲');
  assert.equal(lotus.quantity, 1);

  // Staging 1 lotus in preprocess consumes its sole unit
  const stateStaged = {
    craftTier: 'final',
    quantity: 1,
    hasBlueprint: false,
    preprocessItem: lotus,
    preprocessQty: 1,
    slots: { primary: null, secondary: null, medium: null, catalyst: null }
  };
  const stagedAlloc = computeSlotAllocations(inventory, stateStaged);
  assert.equal(stagedAlloc.byStackId[lotus.stackId].remainingCount, 0);
  assert.equal(stagedAlloc.byStackId[lotus.stackId].preprocessAllocatedCount, 1);

  // While staged in preprocess, raw lotus CANNOT also be put into secondary
  assert.equal(canAllocateToSlot(inventory, stateStaged, 'secondary', lotus).ok, false);

  // Committing preprocess to primary (with releasePreprocess: true) succeeds cleanly
  const distilledLotus = applyPreprocessTransform(lotus, 'distill', 'alchemy', 1);
  assert.equal(distilledLotus.stackId, lotus.stackId);
  assert.equal(
    canAllocateToSlot(inventory, stateStaged, 'primary', distilledLotus, { releasePreprocess: true }).ok,
    true
  );

  // After commit, primary holds distilledLotus -> raw lotus still has remaining=0 so cannot enter secondary
  const stateCommitted = {
    ...stateStaged,
    preprocessItem: null,
    slots: { ...stateStaged.slots, primary: distilledLotus }
  };
  const committedAlloc = computeSlotAllocations(inventory, stateCommitted);
  assert.equal(committedAlloc.byStackId[lotus.stackId].allocatedCount, 1);
  assert.equal(committedAlloc.byStackId[lotus.stackId].remainingCount, 0);
  assert.equal(canAllocateToSlot(inventory, stateCommitted, 'secondary', lotus).ok, false);

  // Clearing primary restores raw lotus back to remaining=1
  const stateCleared = {
    ...stateCommitted,
    slots: { primary: null, secondary: null, medium: null, catalyst: null }
  };
  assert.equal(computeSlotAllocations(inventory, stateCleared).byStackId[lotus.stackId].remainingCount, 1);
});

test('Batch multiplier accurately flags stock shortage when semi or blueprinted final quantity exceeds inventory', () => {
  const { inventory } = buildMockInventory();
  const frost = inventory.find((x) => x.displayName === '六角霜花'); // count = 2

  const batchState = {
    craftTier: 'semi',
    quantity: 3,
    hasBlueprint: false,
    preprocessItem: null,
    preprocessQty: 1,
    slots: { primary: frost, secondary: null, medium: null, catalyst: null }
  };
  const alloc = computeSlotAllocations(inventory, batchState);
  assert.equal(alloc.effectiveBatchQty, 3);
  assert.equal(alloc.hasShortage, true);
  assert.equal(alloc.byStackId[frost.stackId].allocatedCount, 3);
  assert.equal(alloc.byStackId[frost.stackId].remainingCount, 0);
  assert.equal(alloc.byStackId[frost.stackId].shortage, 1);

  // Without blueprint on final tier, effective batch qty clamps to 1 -> no shortage
  const noBpFinal = { ...batchState, craftTier: 'final', hasBlueprint: false };
  const allocNoBp = computeSlotAllocations(inventory, noBpFinal);
  assert.equal(allocNoBp.effectiveBatchQty, 1);
  assert.equal(allocNoBp.hasShortage, false);
  assert.equal(allocNoBp.byStackId[frost.stackId].remainingCount, 1);
});

test('Produce labels remain stable and the tier-scaled preview reports its actual modifier', () => {
  assert.equal(DISCIPLINE_WORKSHOP_SHELLS.alchemy.produceLabel, '炼制成器');
  assert.equal(DISCIPLINE_WORKSHOP_SHELLS.forging.produceLabel, '锻打造成器');
  assert.equal(DISCIPLINE_WORKSHOP_SHELLS.cooking.produceLabel, '烹调成馔');
  assert.equal(DISCIPLINE_WORKSHOP_SHELLS.tailoring.produceLabel, '织就成衣');

  const find = (n) => BUILTIN_OCCULT_CATALOG.find((x) => x.name === n);
  const res = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    skyContext: {
      ready: true,
      source: 'astaria-live',
      weatherType: 'clear',
      time: { month: 11, day: 15, period: 'night' },
      location: { regionName: '霜语要塞', gateMode: 'wild' },
      activeSkyOccult: [
        { source: 'phenology', name: '流星雨', essenceHead: '炽盛', stars: [{ starName: '炽炬星', luminary: 'mars', tier: 'primary' }], extremeTag: null }
      ],
      ephemeris: {
        active: true,
        threeMoons: {
          redMoon: { visible: true, phaseText: '赤月满辉', tidalStrength: 2 },
          silverMoon: { visible: true, phaseText: '银月满辉', tidalStrength: 2 },
          cyanMoon: { visible: true, phaseText: '青月满辉', tidalStrength: 2 }
        },
        highlightedStars: [{ starName: '炽炬星', luminary: 'mars', tier: 'primary' }]
      }
    },
    slots: {
      primary: { displayName: '熔岩火岩', quality: '稀有', useQty: 1, profile: find('熔岩火岩') },
      secondary: { displayName: '冰元素结晶', quality: '稀有', useQty: 1, profile: find('冰元素结晶') },
      medium: { displayName: '山泉活水', quality: '普通', useQty: 2, profile: find('山泉活水') },
      catalyst: { displayName: '月辉石', quality: '稀有', useQty: 1, profile: find('月辉石') }
    }
  });
  assert.equal(res.dcMod, -4);
  assert.equal(res.clampNote, null);
});
