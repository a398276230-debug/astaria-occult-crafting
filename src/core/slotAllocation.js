'use strict';

const ALLOCATION_SLOT_KEYS = Object.freeze(['primary', 'secondary', 'medium', 'catalyst']);

const SLOT_KIND_LIMITS = Object.freeze({
  primary: 2,
  secondary: 3,
  medium: 2,
  catalyst: 2
});

const MAX_TOTAL_SLOT_KINDS = 8;

function normalizeSlotItems(rawSlot) {
  if (!rawSlot) return [];
  if (Array.isArray(rawSlot)) {
    return rawSlot.filter((item) => Boolean(item && typeof item === 'object'));
  }
  if (typeof rawSlot === 'object') {
    return [rawSlot];
  }
  return [];
}

function resolveEffectiveBatchQty(state) {
  const craftTier = (state && state.craftTier) || 'final';
  const rawQty = Math.max(1, parseInt((state && state.quantity) || 1, 10) || 1);
  const hasBlueprint = Boolean(state && (state.hasBlueprint || state.hasVerifiedSelfRecipe));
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

function resolveItemMergeKey(item) {
  if (!item) return null;
  const allocKey = resolveItemAllocationKey(item);
  const prepId = item.preprocessMeta && item.preprocessMeta.applied
    ? ('::prep:' + String(item.preprocessMeta.methodId || 'yes'))
    : '';
  return allocKey ? (allocKey + prepId) : null;
}

function countTotalSlotKinds(slots) {
  const s = slots || {};
  let total = 0;
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    total += normalizeSlotItems(s[ALLOCATION_SLOT_KEYS[i]]).length;
  }
  return total;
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

  // 1. Sum allocations across all items in all 4 reaction slots (supports both legacy single-item and v0.4 arrays)
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    const slotKey = ALLOCATION_SLOT_KEYS[i];
    const items = normalizeSlotItems(slots[slotKey]);
    for (let j = 0; j < items.length; j++) {
      const slotItem = items[j];
      const key = resolveItemAllocationKey(slotItem);
      if (!key) continue;
      const entry = ensureEntry(key, slotItem);
      const perUnit = Math.max(1, parseInt(slotItem.useQty || 1, 10) || 1);
      const used = perUnit * batchQty;
      entry.slotAllocatedCount += used;
      entry.allocatedCount += used;
      if (entry.occupiedBy.indexOf(slotKey) < 0) {
        entry.occupiedBy.push(slotKey);
      }
    }
  }

  // 2. Count active preprocess staging allocation
  if (state.preprocessItem) {
    const prepItem = state.preprocessItem;
    const key = resolveItemAllocationKey(prepItem);
    if (key) {
      const entry = ensureEntry(key, prepItem);
      const prepQty = Math.max(1, parseInt(state.preprocessQty || prepItem.useQty || 1, 10) || 1);
      entry.preprocessAllocatedCount += prepQty;
      entry.allocatedCount += prepQty;
      if (entry.occupiedBy.indexOf('preprocess') < 0) {
        entry.occupiedBy.push('preprocess');
      }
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
    effectiveBatchQty: batchQty,
    totalSlotKinds: countTotalSlotKinds(slots)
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
  const rawSlots = state.slots || {};
  const existingTargetSlot = rawSlots[targetSlotKey];
  const isLegacySingleSlot = Boolean(existingTargetSlot && !Array.isArray(existingTargetSlot));
  const mode = opts.mode || (isLegacySingleSlot ? 'replace' : 'add');

  const currentItems = normalizeSlotItems(existingTargetSlot);
  const candidateMergeKey = resolveItemMergeKey(candidateItem);
  const existingMergeIdx = currentItems.findIndex((it) => resolveItemMergeKey(it) === candidateMergeKey);

  // Enforce per-slot & global kind limits when adding a brand new entry in array mode
  if (mode === 'add' && existingMergeIdx < 0) {
    const slotLimit = SLOT_KIND_LIMITS[targetSlotKey] || 2;
    if (currentItems.length >= slotLimit) {
      return {
        ok: false,
        needed: 0,
        available: 0,
        totalCount: 0,
        reason: '本槽位已达最大种类上限（' + slotLimit + ' 种），请先移出或调减现有条目。'
      };
    }
    const totalKinds = countTotalSlotKinds(rawSlots);
    if (totalKinds >= MAX_TOTAL_SLOT_KINDS) {
      return {
        ok: false,
        needed: 0,
        available: 0,
        totalCount: 0,
        reason: '当前配方投入物已达最大种类上限（' + MAX_TOTAL_SLOT_KINDS + ' 种），避免气机驳杂相冲。'
      };
    }
  }

  const batchQty = resolveEffectiveBatchQty(state);
  const perUnit = Math.max(1, parseInt(opts.neededPerUnit || candidateItem.useQty || 1, 10) || 1);
  const needed = opts.neededQty != null ? Math.max(1, parseInt(opts.neededQty, 10) || 1) : perUnit * batchQty;

  const simulatedSlots = { ...rawSlots };
  if (mode === 'replace') {
    simulatedSlots[targetSlotKey] = [];
  }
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
    willMerge: mode === 'add' && existingMergeIdx >= 0,
    mergeIndex: existingMergeIdx,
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

const MAX_ITEMS_PER_SLOT = 3;

module.exports = {
  ALLOCATION_SLOT_KEYS,
  MAX_ITEMS_PER_SLOT,
  SLOT_KIND_LIMITS,
  MAX_TOTAL_SLOT_KINDS,
  normalizeSlotItems,
  resolveEffectiveBatchQty,
  resolveItemAllocationKey,
  resolveItemMergeKey,
  countTotalSlotKinds,
  computeSlotAllocations,
  canAllocateToSlot,
  canAllocateToPreprocess
};
