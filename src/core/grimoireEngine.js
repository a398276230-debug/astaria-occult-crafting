'use strict';

const { aocDeepFreeze } = require('../versioning.js');
const { getQualityInfo } = require('./occultLexicon.js');
const { normalizeSlotItems } = require('./slotAllocation.js');

const ACTIVE_RECIPE_SLOTS_BY_TIER = aocDeepFreeze({
  0: 0,
  1: 1,
  2: 2,
  3: 4,
  4: 6,
  5: 9,
  6: 12
});

const PROFICIENCY_LEVELS = aocDeepFreeze([
  { level: 0, id: 'novice', label: '生疏', lossReduction: 0, minCount: 0 },
  { level: 1, id: 'familiar', label: '熟稔', lossReduction: 12, minCount: 3 },
  { level: 2, id: 'mastered', label: '通晓', lossReduction: 22, minCount: 8 }
]);

function normalizeActorKey(actorName) {
  const cleaned = String(actorName || '').trim().toLowerCase().replace(/\s+/g, '');
  return cleaned || 'anon';
}

function createEmptyActorGrimoire(actorKey) {
  return {
    actorKey: normalizeActorKey(actorKey),
    materialCounts: {},
    recipes: [],
    updatedAt: 0
  };
}

function getMaxActiveRecipesForTier(craftTier) {
  const t = Math.max(0, Math.min(6, Math.floor(Number(craftTier) || 0)));
  return ACTIVE_RECIPE_SLOTS_BY_TIER[t] || 0;
}

function resolveBaseProfileId(item) {
  if (!item) return '';
  if (item.baseProfileId) return String(item.baseProfileId);
  if (item.profile && item.profile.id) return String(item.profile.id);
  if (item.profile && item.profile.name) return String(item.profile.domain || 'material') + ':' + String(item.profile.name);
  return String(item.displayName || '');
}

function computeMaterialProficiency(itemOrBaseId, qualityName, actorGrimoire, effectiveCraftTier) {
  const baseId = typeof itemOrBaseId === 'string' ? itemOrBaseId : resolveBaseProfileId(itemOrBaseId);
  const qName = qualityName || (itemOrBaseId && itemOrBaseId.quality) || '普通';
  const matTier = getQualityInfo(qName).tier;
  const craftTier = Math.max(0, Math.min(6, Math.floor(Number(effectiveCraftTier) || 0)));
  const counts = (actorGrimoire && actorGrimoire.materialCounts) || {};
  const count = Math.max(0, parseInt(counts[baseId], 10) || 0);

  let level = 0;
  if (count >= 8) level = 2;
  else if (count >= 3) level = 1;

  // Innate artisan baseline: when artisan tier exceeds material tier by >= 2, start at Lv.1 (熟稔)
  const innateApplied = craftTier - matTier >= 2 && level < 1;
  if (innateApplied) level = 1;

  const meta = PROFICIENCY_LEVELS[level] || PROFICIENCY_LEVELS[0];
  return {
    baseId,
    count,
    level: meta.level,
    id: meta.id,
    label: meta.label,
    lossReduction: meta.lossReduction,
    innateApplied
  };
}

function buildCraftSignature(disciplineId, slots) {
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  const segs = [];
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots && slots[keys[i]]);
    if (items.length === 0) continue;
    const ids = items.map((it) => resolveBaseProfileId(it) + '@' + (it.quality || '普通')).sort();
    segs.push(keys[i] + ':' + ids.join(','));
  }
  return String(disciplineId || 'alchemy') + '|' + segs.join('|');
}

function resolveSelfRecipeMaxQuality(slots, requestedQuality) {
  const primaryItems = normalizeSlotItems(slots && slots.primary);
  const secondaryItems = normalizeSlotItems(slots && slots.secondary);
  const mediumItems = normalizeSlotItems(slots && slots.medium);
  if (primaryItems.length === 0) return '普通';

  const corePrimaryQuality = primaryItems[0].quality || '普通';
  const corePrimaryTier = getQualityInfo(corePrimaryQuality).tier;

  // Determine highest quality tier satisfied by at least 2 distinct materials across A/B/C
  const pool = [...primaryItems, ...secondaryItems, ...mediumItems];
  const order = ['普通', '优良', '稀有', '史诗', '传说', '神话'];
  let bestDualTier = 1;
  for (let t = corePrimaryTier; t >= 1; t--) {
    const distinctIds = new Set();
    for (let i = 0; i < pool.length; i++) {
      if (getQualityInfo(pool[i].quality || '普通').tier >= t) {
        distinctIds.add(resolveBaseProfileId(pool[i]));
      }
    }
    if (distinctIds.size >= 2) {
      bestDualTier = t;
      break;
    }
  }

  const reqTier = getQualityInfo(requestedQuality || corePrimaryQuality).tier;
  const finalTier = Math.max(1, Math.min(corePrimaryTier, bestDualTier, reqTier));
  return order[finalTier - 1] || '普通';
}

function serializeSlotSnapshot(slots) {
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots && slots[keys[i]]);
    out[keys[i]] = items.map((it) => ({
      baseProfileId: resolveBaseProfileId(it),
      name: (it.profile && it.profile.name) || it.displayName || '',
      displayName: it.displayName || (it.profile && it.profile.name) || '',
      quality: it.quality || '普通',
      useQty: Math.max(1, parseInt(it.useQty || 1, 10) || 1)
    }));
  }
  return out;
}

function countActiveRecipes(actorGrimoire, disciplineId) {
  const list = (actorGrimoire && Array.isArray(actorGrimoire.recipes)) ? actorGrimoire.recipes : [];
  let n = 0;
  for (let i = 0; i < list.length; i++) {
    const r = list[i];
    if (r.discipline === disciplineId && !r.archived && r.status === 'verified') {
      n++;
    }
  }
  return n;
}

function recordCraftAttempt(actorGrimoire, payload) {
  const base = actorGrimoire && typeof actorGrimoire === 'object'
    ? {
        actorKey: normalizeActorKey(actorGrimoire.actorKey),
        materialCounts: { ...(actorGrimoire.materialCounts || {}) },
        recipes: Array.isArray(actorGrimoire.recipes) ? actorGrimoire.recipes.map((r) => ({ ...r })) : [],
        updatedAt: Date.now()
      }
    : createEmptyActorGrimoire(payload && payload.actorKey);

  const disciplineId = (payload && payload.discipline) || 'alchemy';
  const slots = (payload && payload.slots) || {};
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];

  // 1. Increment material proficiency count once per distinct baseProfileId used in this production
  const touchedIds = new Set();
  for (let i = 0; i < keys.length; i++) {
    const items = normalizeSlotItems(slots[keys[i]]);
    for (let j = 0; j < items.length; j++) {
      const id = resolveBaseProfileId(items[j]);
      if (id && !touchedIds.has(id)) {
        touchedIds.add(id);
        base.materialCounts[id] = (parseInt(base.materialCounts[id], 10) || 0) + 1;
      }
    }
  }

  // 2. Archive/update self-researched recipe when user did not rely on a purchased blueprint and gave an explicit name
  const autoTargetName = Boolean(payload && payload.autoTargetName);
  const targetName = String((payload && payload.targetName) || '').trim();
  const isAutoNameToken = autoTargetName || targetName === '{请按照所投材料自拟名字}';
  const usedPurchasedBlueprint = Boolean(payload && payload.usedPurchasedBlueprint);
  const craftTier = (payload && payload.craftTier) || 'final';
  const artisanTier = Math.max(0, Math.min(6, Math.floor(Number(payload && payload.artisanTier) || 0)));

  if (!usedPurchasedBlueprint && !isAutoNameToken && craftTier === 'final' && targetName && normalizeSlotItems(slots.primary).length > 0) {
    const lockedQuality = resolveSelfRecipeMaxQuality(slots, payload && payload.targetQuality);
    const sig = buildCraftSignature(disciplineId, slots);
    const existingIdx = base.recipes.findIndex((r) =>
      r.discipline === disciplineId && (r.targetName === targetName || r.signature === sig)
    );
    const maxSlots = getMaxActiveRecipesForTier(artisanTier);

    if (existingIdx >= 0) {
      const rec = { ...base.recipes[existingIdx] };
      rec.attempts = (parseInt(rec.attempts, 10) || 0) + 1;
      rec.targetName = targetName;
      rec.quality = lockedQuality;
      rec.slotsSnapshot = serializeSlotSnapshot(slots);
      rec.signature = sig;
      rec.craftTechnique = (payload && payload.craftTechnique) || (disciplineId === 'alchemy' ? (payload.alchemySolvent || 'water') : null);
      rec.alchemySolvent = disciplineId === 'alchemy' ? (rec.craftTechnique || payload.alchemySolvent || 'water') : null;
      rec.updatedAt = Date.now();
      // Promote to verified after 2 successful/repeated attempts if artisan tier has active slot headroom
      if (rec.status !== 'verified' && rec.attempts >= 2) {
        rec.status = 'verified';
        rec.verifiedBy = rec.verifiedBy || 'repeat-trial';
        if (maxSlots <= 0 || countActiveRecipes(base, disciplineId) >= maxSlots) {
          rec.archived = true;
        }
      }
      base.recipes[existingIdx] = rec;
    } else {
      base.recipes.push({
        id: 'self:' + disciplineId + ':' + Date.now() + ':' + base.recipes.length,
        source: 'self',
        discipline: disciplineId,
        targetName,
        quality: lockedQuality,
        status: 'draft',
        archived: false,
        attempts: 1,
        verifiedBy: null,
        signature: sig,
        craftTechnique: (payload && payload.craftTechnique) || (disciplineId === 'alchemy' ? (payload.alchemySolvent || 'water') : null),
        alchemySolvent: disciplineId === 'alchemy' ? ((payload && payload.craftTechnique) || payload.alchemySolvent || 'water') : null,
        slotsSnapshot: serializeSlotSnapshot(slots),
        createdAt: Date.now(),
        updatedAt: Date.now()
      });
    }
  }

  return base;
}

function reconcileVerifiedRecipes(actorGrimoire, rawInventoryItems, artisanTierByDiscipline) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes) || actorGrimoire.recipes.length === 0) {
    return { grimoire: actorGrimoire, newlyVerified: [] };
  }
  const rawNames = new Set();
  if (Array.isArray(rawInventoryItems)) {
    for (let i = 0; i < rawInventoryItems.length; i++) {
      const r = rawInventoryItems[i];
      const n = String((r && (r.rawName || r.name || r.displayName)) || '').trim();
      if (n) {
        rawNames.add(n);
        // Also strip leading quality prefix like "【凝萃·】" or "凝萃·"
        const stripped = n
          .replace(/^【[^】]+】/, '')
          .replace(/^(?:凝萃|澄净|粗砺|残响|满刃|精锻|涩锋|裂纹|绝味|醇厚|焦边|走味|无瑕|密实|毛边|绽线)[·・]/, '')
          .trim();
        if (stripped) rawNames.add(stripped);
      }
    }
  }

  const next = {
    ...actorGrimoire,
    materialCounts: { ...(actorGrimoire.materialCounts || {}) },
    recipes: actorGrimoire.recipes.map((r) => ({ ...r }))
  };
  const newlyVerified = [];

  for (let i = 0; i < next.recipes.length; i++) {
    const rec = next.recipes[i];
    if (rec.status === 'verified') continue;
    const matched = rawNames.has(rec.targetName) || Array.from(rawNames).some((n) => n.indexOf(rec.targetName) >= 0);
    if (matched) {
      const tierMap = artisanTierByDiscipline || {};
      const artisanTier = tierMap[rec.discipline] != null ? tierMap[rec.discipline] : 1;
      const maxSlots = getMaxActiveRecipesForTier(artisanTier);
      const activeCount = countActiveRecipes(next, rec.discipline);
      rec.status = 'verified';
      rec.verifiedBy = 'inventory-scan';
      rec.archived = maxSlots <= 0 || activeCount >= maxSlots;
      rec.updatedAt = Date.now();
      newlyVerified.push(rec.targetName);
    }
  }

  return { grimoire: next, newlyVerified };
}

function toggleRecipeArchive(actorGrimoire, recipeId, artisanTier) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) {
    return { ok: false, grimoire: actorGrimoire, reason: '手札为空。' };
  }
  const next = {
    ...actorGrimoire,
    materialCounts: { ...(actorGrimoire.materialCounts || {}) },
    recipes: actorGrimoire.recipes.map((r) => ({ ...r }))
  };
  const target = next.recipes.find((r) => r.id === recipeId);
  if (!target) {
    return { ok: false, grimoire: actorGrimoire, reason: '未找到指定秘方。' };
  }
  if (!target.archived) {
    target.archived = true;
    return { ok: true, grimoire: next, reason: null };
  }
  const maxSlots = getMaxActiveRecipesForTier(artisanTier);
  const activeCount = countActiveRecipes(next, target.discipline);
  if (target.status === 'verified' && activeCount >= maxSlots) {
    return {
      ok: false,
      grimoire: actorGrimoire,
      reason: '当前生产阶位活跃自研名额已满（' + activeCount + '/' + maxSlots + ' 席），请先封存一条旧方。'
    };
  }
  target.archived = false;
  return { ok: true, grimoire: next, reason: null };
}

function computeRecipeSortKey(entry, context) {
  const ctx = context || {};
  const isSelfVerified = entry.source === 'self' && entry.status === 'verified' && !entry.archived;
  const isSelfDraft = entry.source === 'self' && (entry.status !== 'verified' || entry.archived);

  // Average slot proficiency (0..2)
  let avgProf = 0;
  const matIds = Array.isArray(entry.materialBaseIds) ? entry.materialBaseIds : [];
  if (matIds.length > 0 && ctx.actorGrimoire) {
    let sum = 0;
    for (let i = 0; i < matIds.length; i++) {
      sum += computeMaterialProficiency(matIds[i], entry.quality, ctx.actorGrimoire, ctx.artisanTier).level;
    }
    avgProf = sum / matIds.length;
  }

  // Stock availability check
  let stockReady = false;
  const availNames = ctx.availableMaterialNames || new Set();
  const availBaseIds = ctx.availableBaseIds || new Set();
  if (matIds.length > 0) {
    stockReady = matIds.every((id) => availBaseIds.has(id));
  } else if (Array.isArray(entry.mentionedMaterials) && entry.mentionedMaterials.length > 0) {
    stockReady = entry.mentionedMaterials.every((name) => availNames.has(name));
  }

  const qTier = getQualityInfo(entry.quality || '普通').tier;
  const score =
    (isSelfVerified ? 10000 : 0) +
    (isSelfDraft ? 5000 : 0) +
    Math.round(500 * avgProf) +
    (stockReady ? 50 : 0) +
    qTier;

  return {
    score,
    stockReady,
    avgProf
  };
}

function buildUnifiedGrimoireList(params) {
  const disciplineId = (params && params.discipline) || 'alchemy';
  const actorGrimoire = (params && params.actorGrimoire) || null;
  const blueprints = Array.isArray(params && params.blueprints) ? params.blueprints : [];
  const inventory = Array.isArray(params && params.inventory) ? params.inventory : [];
  const artisanTier = Number(params && params.artisanTier) || 0;

  const availableMaterialNames = new Set();
  const availableBaseIds = new Set();
  for (let i = 0; i < inventory.length; i++) {
    const it = inventory[i];
    if (!it || (parseInt(it.quantity, 10) || 0) <= 0) continue;
    if (it.profile && it.profile.name) availableMaterialNames.add(it.profile.name);
    if (it.displayName) availableMaterialNames.add(it.displayName);
    const bid = resolveBaseProfileId(it);
    if (bid) availableBaseIds.add(bid);
  }

  const unified = [];
  const selfRecipes = (actorGrimoire && Array.isArray(actorGrimoire.recipes)) ? actorGrimoire.recipes : [];
  for (let i = 0; i < selfRecipes.length; i++) {
    const r = selfRecipes[i];
    if (r.discipline && r.discipline !== disciplineId) continue;
    const matIds = [];
    const matNames = [];
    const snap = r.slotsSnapshot || {};
    const keys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let k = 0; k < keys.length; k++) {
      const arr = Array.isArray(snap[keys[k]]) ? snap[keys[k]] : [];
      for (let j = 0; j < arr.length; j++) {
        if (arr[j].baseProfileId) matIds.push(arr[j].baseProfileId);
        if (arr[j].name) matNames.push(arr[j].name);
      }
    }
    const item = {
      id: r.id,
      source: 'self',
      status: r.status || 'draft',
      archived: Boolean(r.archived),
      targetProductName: r.targetName,
      name: r.targetName,
      quality: r.quality || '普通',
      disciplineHint: r.discipline,
      attempts: r.attempts || 1,
      verifiedBy: r.verifiedBy || null,
      materialBaseIds: matIds,
      mentionedMaterials: matNames,
      slotsSnapshot: snap,
      craftTechnique: r.craftTechnique || r.alchemySolvent || null,
      alchemySolvent: r.alchemySolvent || (r.discipline === 'alchemy' ? (r.craftTechnique || null) : null),
      summary: r.status === 'verified'
        ? (r.archived ? '封存自研旧稿' : '已认证自研秘方（视同持图批量）')
        : '自研试炼草稿（入包同名成品或再试 1 次转正）'
    };
    const sortMeta = computeRecipeSortKey(item, {
      actorGrimoire,
      artisanTier,
      availableMaterialNames,
      availableBaseIds
    });
    unified.push({ ...item, ...sortMeta });
  }

  for (let i = 0; i < blueprints.length; i++) {
    const bp = blueprints[i];
    if (bp.disciplineHint && bp.disciplineHint !== disciplineId) continue;
    const item = {
      ...bp,
      source: 'blueprint',
      status: 'purchased',
      archived: false,
      materialBaseIds: []
    };
    const sortMeta = computeRecipeSortKey(item, {
      actorGrimoire,
      artisanTier,
      availableMaterialNames,
      availableBaseIds
    });
    unified.push({ ...item, ...sortMeta });
  }

  unified.sort((a, b) => b.score - a.score || String(a.targetProductName).localeCompare(String(b.targetProductName)));
  return unified;
}

function buildProficiencyNarrative(slotEntries, actorGrimoire, effectiveCraftTier, disciplineId) {
  if (!Array.isArray(slotEntries) || slotEntries.length === 0) return '';
  const disc = disciplineId || 'alchemy';
  const masteredNames = [];
  const familiarNames = [];
  const noviceNames = [];
  const seen = new Set();

  for (let i = 0; i < slotEntries.length; i++) {
    const item = slotEntries[i].item;
    if (!item || !item.profile) continue;
    const baseId = resolveBaseProfileId(item);
    if (seen.has(baseId)) continue;
    seen.add(baseId);
    const prof = computeMaterialProficiency(item, item.quality, actorGrimoire, effectiveCraftTier);
    const label = item.profile.name || item.displayName || '素材';
    if (prof.level >= 2) masteredNames.push(label);
    else if (prof.level === 1) familiarNames.push(label);
    else noviceNames.push(label);
  }

  const knownCount = masteredNames.length + familiarNames.length;
  const anchorName = masteredNames[0] || familiarNames[0] || '';
  const wildName = noviceNames[0] || '';

  if (disc === 'forging') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频察看炭色，仅凭砧面回音与铁胚微颤便在毫厘间落锤定骨。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭多年抡锤的肌肉记忆先以烂熟于胸的「' + anchorName + '」稳住胚骨，腾出全副气力驯服「' + wildName + '」的陌生矿性。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '铁钳微紧地反复翻检受热火色，小心试探着陌生胚料的延展与脆裂节点。';
    }
    return '抡锤起落沉稳利落，按部就班地将诸般熟料依次锻合咬紧。';
  }

  if (disc === 'cooking') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频掀盖试味，仅凭锅气翻涌与鼻端香韵转折便在毫厘间收汁起锅。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭掌勺老手的肌肉记忆先下早已熟稔的「' + anchorName + '」托住底味，腾出全副心神细腻提点「' + wildName + '」的陌生生鲜。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '勺柄微紧地频频抿汤辨香，谨慎拿捏着陌生食材的熟度与味觉转折。';
    }
    return '颠勺走火沉稳利落，按部就班地将诸味熟材依次落锅融鲜。';
  }

  if (disc === 'tailoring') {
    if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
      return '甚至无需频频比量尺规，仅凭指腹张力与银梭微振便在毫厘间顺纹走针。';
    }
    if (knownCount > 0 && noviceNames.length > 0) {
      return '凭长年拈针的肌肉记忆先以熟稔的「' + anchorName + '」立住衣骨绷力，腾出全部心神轻柔驯顺「' + wildName + '」的陌生丝性。';
    }
    if (noviceNames.length > 0 && knownCount === 0) {
      return '指尖略紧地反复轻捻布边与丝缕，谨慎试探着陌生面料的垂坠与受针节点。';
    }
    return '引线飞梭沉稳利落，按部就班地将诸色熟料依次合缝锁边。';
  }

  if (noviceNames.length === 0 && masteredNames.length > 0 && familiarNames.length === 0) {
    return '甚至无需频频窥视刻度，仅凭耳畔沸声与鼻端药气转折便在毫厘间掐准火候。';
  }
  if (knownCount > 0 && noviceNames.length > 0) {
    return '凭肌肉记忆利落投下早已烂熟于胸的「' + anchorName + '」稳住炉底气机，腾出全部心神细腻包裹并驯服「' + wildName + '」的陌生躁性。';
  }
  if (noviceNames.length > 0 && knownCount === 0) {
    return '指尖略显紧绷地以量匙反复核对投料分寸，谨慎试探着陌生素材的变色节点。';
  }
  return '手势沉稳利落，按部就班地将诸味熟料依次引导入阵。';
}

function getMaterialProficiency(actorGrimoire, itemOrName, effectiveCraftTier) {
  if (!actorGrimoire || !itemOrName) return { tier: 0, level: 0, label: '初识', count: 0 };
  if (typeof itemOrName === 'object') {
    const res = computeMaterialProficiency(itemOrName, itemOrName.quality, actorGrimoire, effectiveCraftTier);
    return { ...res, tier: res.level };
  }
  const counts = actorGrimoire.materialCounts || {};
  const nameKey = String(itemOrName).trim();
  let count = 0;
  const keys = Object.keys(counts);
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    if (k === nameKey || k.endsWith(':' + nameKey)) {
      count = Math.max(count, parseInt(counts[k], 10) || 0);
    }
  }
  const level = count >= 5 ? 2 : (count >= 2 ? 1 : 0);
  return {
    tier: level,
    level,
    label: (PROFICIENCY_LEVELS[level] && PROFICIENCY_LEVELS[level].label) || '初识',
    count
  };
}

function syncGrimoireWithBackpack(actorGrimoire, rawInventoryItems, artisanTierByDiscipline) {
  const res = reconcileVerifiedRecipes(actorGrimoire, rawInventoryItems, artisanTierByDiscipline);
  const promoted = (res.newlyVerified || []).map((name) => ({ targetName: name }));
  return {
    grimoire: res.grimoire,
    newlyVerified: res.newlyVerified || [],
    promotedRecipes: promoted
  };
}

function findVerifiedSelfRecipe(actorGrimoire, query) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) return null;
  if (query && query.autoTargetName) return null;
  const disc = (query && query.discipline) || 'alchemy';
  const targetName = String((query && query.targetName) || '').trim();
  if (targetName === '{请按照所投材料自拟名字}') return null;
  const sig = query && query.slots ? buildCraftSignature(disc, query.slots) : '';
  return actorGrimoire.recipes.find((r) =>
    r.status === 'verified' && !r.archived && r.discipline === disc &&
    ((targetName && r.targetName === targetName) || (sig && r.signature === sig))
  ) || null;
}

function deleteSelfRecipe(actorGrimoire, recipeId) {
  if (!actorGrimoire || !Array.isArray(actorGrimoire.recipes)) return actorGrimoire;
  return {
    ...actorGrimoire,
    recipes: actorGrimoire.recipes.filter((r) => r.id !== recipeId),
    updatedAt: Date.now()
  };
}

module.exports = {
  ACTIVE_RECIPE_SLOTS_BY_TIER,
  PROFICIENCY_LEVELS,
  normalizeActorKey,
  createEmptyActorGrimoire,
  getMaxActiveRecipesForTier,
  resolveBaseProfileId,
  computeMaterialProficiency,
  getMaterialProficiency,
  buildCraftSignature,
  resolveSelfRecipeMaxQuality,
  recordCraftAttempt,
  reconcileVerifiedRecipes,
  syncGrimoireWithBackpack,
  findVerifiedSelfRecipe,
  deleteSelfRecipe,
  toggleRecipeArchive,
  computeRecipeSortKey,
  buildUnifiedGrimoireList,
  buildProficiencyNarrative
};
