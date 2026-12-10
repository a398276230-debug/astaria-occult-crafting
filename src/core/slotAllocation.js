'use strict';

const ALLOCATION_SLOT_KEYS = Object.freeze(['primary', 'secondary', 'medium', 'catalyst']);

function resolveEffectiveBatchQty(state) {
  const craftTier = (state && state.craftTier) || 'final';
  const rawQty = Math.max(1, parseInt((state && state.quantity) || 1, 10) || 1);
  const hasBlueprint = Boolean(state && state.hasBlueprint);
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

  // 1. Count allocations from all 4 reaction slots (including preprocessed items derived from raw stackId)
  for (let i = 0; i < ALLOCATION_SLOT_KEYS.length; i++) {
    const slotKey = ALLOCATION_SLOT_KEYS[i];
    const slotItem = slots[slotKey];
    if (!slotItem) continue;
    const key = resolveItemAllocationKey(slotItem);
    if (!key) continue;
    const entry = ensureEntry(key, slotItem);
    const perUnit = Math.max(1, parseInt(slotItem.useQty || 1, 10) || 1);
    const used = perUnit * batchQty;
    entry.slotAllocatedCount += used;
    entry.allocatedCount += used;
    entry.occupiedBy.push(slotKey);
  }

  // 2. Count active preprocess staging allocation (prevents using the same raw unit in both preprocess and a reaction slot)
  if (state.preprocessItem) {
    const prepItem = state.preprocessItem;
    const key = resolveItemAllocationKey(prepItem);
    if (key) {
      const entry = ensureEntry(key, prepItem);
      const prepQty = Math.max(1, parseInt(state.preprocessQty || prepItem.useQty || 1, 10) || 1);
      entry.preprocessAllocatedCount += prepQty;
      entry.allocatedCount += prepQty;
      entry.occupiedBy.push('preprocess');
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
    effectiveBatchQty: batchQty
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
  const batchQty = resolveEffectiveBatchQty(state);
  const perUnit = Math.max(1, parseInt(opts.neededPerUnit || candidateItem.useQty || 1, 10) || 1);
  const needed = opts.neededQty != null ? Math.max(1, parseInt(opts.neededQty, 10) || 1) : perUnit * batchQty;

  // Simulate releasing the current target slot (and preprocess staging when committing from preprocess)
  const simulatedSlots = { ...(state.slots || {}) };
  simulatedSlots[targetSlotKey] = null;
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

  // Release whatever is currently staged in preprocess before evaluating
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

module.exports = {
  ALLOCATION_SLOT_KEYS,
  resolveEffectiveBatchQty,
  resolveItemAllocationKey,
  computeSlotAllocations,
  canAllocateToSlot,
  canAllocateToPreprocess
};
