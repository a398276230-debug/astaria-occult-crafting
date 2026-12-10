'use strict';

const { aocClamp, aocRound2 } = require('../versioning.js');
const {
  LUMINARIES,
  QUALITY_TIERS,
  CRAFT_DISCIPLINES,
  getStarInfo,
  getQualityInfo,
  getDisciplineShell
} = require('./occultLexicon.js');

const INVERSION_KEYWORD_RE = /反转|悖论|双相|剥离|颠倒|死寂|镜影|逆转/;
const TAILORING_KEYWORD_RE = /纤维|亚麻|皮|绒|羽|膜|织|隔绝|轻盈|柔润|庇护|流光|丝|壳/;

function collectSlotEntries(slots, disciplineId) {
  const ordered = [];
  const shell = getDisciplineShell(disciplineId || 'alchemy');
  const keys = ['primary', 'secondary', 'medium', 'catalyst'];
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i];
    const item = slots && slots[key];
    if (item && item.profile) {
      ordered.push({
        slotKey: key,
        slotLabel: shell.slots[key].actionPrefix,
        item
      });
    }
  }
  return ordered;
}

function downgradeQualityByOne(qualityId) {
  const idx = QUALITY_TIERS.findIndex((q) => q.id === qualityId);
  if (idx <= 0) return '普通';
  return QUALITY_TIERS[idx - 1].id;
}

function getHigherQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier >= infoB.tier ? infoA.id : infoB.id;
}

function getLowerQuality(qA, qB) {
  const infoA = getQualityInfo(qA);
  const infoB = getQualityInfo(qB);
  return infoA.tier <= infoB.tier ? infoA.id : infoB.id;
}

function computeDicePoolAdvice(actorStats, qualityTier) {
  if (!actorStats || !Number.isFinite(actorStats.lifeTier)) {
    return null;
  }
  const lifeTier = actorStats.lifeTier;
  if (lifeTier > qualityTier) {
    return {
      mode: 'advantage',
      label: '优势（2d20 取高）',
      autoSuccessHint: lifeTier - qualityTier > 2 ? '层级压制 >2，按原版协议可视为稳成' : null
    };
  }
  if (lifeTier < qualityTier) {
    return {
      mode: 'disadvantage',
      label: '劣势（2d20 取低）',
      autoSuccessHint: null
    };
  }
  return {
    mode: 'normal',
    label: '平级（1d20）',
    autoSuccessHint: null
  };
}

function evaluateCraftingReaction(input) {
  const disciplineId = (input && input.discipline && CRAFT_DISCIPLINES[input.discipline])
    ? input.discipline
    : 'alchemy';
  const discipline = CRAFT_DISCIPLINES[disciplineId];
  const craftTier = input && input.craftTier === 'semi' ? 'semi' : 'final';
  const slots = (input && input.slots) || {};
  const skyContext = (input && input.skyContext) || null;
  const quantity = Math.max(1, parseInt(input && input.quantity, 10) || 1);
  const hasBlueprint = Boolean(input && input.hasBlueprint);
  const actorStats = (input && input.actorStats) || null;

  const entries = collectSlotEntries(slots, disciplineId);
  const primary = slots.primary && slots.primary.profile ? slots.primary : null;
  const secondary = slots.secondary && slots.secondary.profile ? slots.secondary : null;
  const medium = slots.medium && slots.medium.profile ? slots.medium : null;
  const catalyst = slots.catalyst && slots.catalyst.profile ? slots.catalyst : null;

  // Determine requested target quality & check same-quality dual-material rule
  const primaryQ = primary ? (primary.quality || '普通') : '普通';
  const secondaryQ = secondary ? (secondary.quality || primaryQ) : null;
  const requestedQuality = (input && input.targetQuality) || primaryQ;

  // Count distinct material names matching requestedQuality across primary/secondary/medium
  const coreForQuality = [primary, secondary, medium].filter(Boolean);
  const matchingDistinctNames = new Set();
  for (let i = 0; i < coreForQuality.length; i++) {
    const q = coreForQuality[i].quality || '普通';
    if (q === requestedQuality) {
      matchingDistinctNames.add(coreForQuality[i].profile.name);
    }
  }
  const hasBothCoreSlots = Boolean(primary && secondary);
  const primarySecondarySameQuality = Boolean(primary && secondary && primaryQ === secondaryQ);
  const sameQualityMet = hasBlueprint
    ? true
    : (hasBothCoreSlots && (primarySecondarySameQuality || matchingDistinctNames.size >= 2));

  let effectiveQuality = requestedQuality;
  let downgradeWarning = null;
  if (!hasBothCoreSlots) {
    downgradeWarning = '半成品/成品需至少投入主材与副材各 1 份，否则无法完整触发配伍。';
  } else if (!sameQualityMet) {
    const lowerQ = getLowerQuality(primaryQ, secondaryQ);
    effectiveQuality = lowerQ !== requestedQuality ? lowerQ : downgradeQualityByOne(requestedQuality);
    downgradeWarning = '同品质投入物不足 2 种（主材[' + primaryQ + '] / 副材[' + secondaryQ + ']）：按原版协议产出品质将自动降级为[' + effectiveQuality + ']';
  }

  const effectiveQualityInfo = getQualityInfo(effectiveQuality);

  // Check [史诗]+ controlled material license requirement
  const controlledItems = entries
    .filter((e) => getQualityInfo(e.item.quality || '普通').controlled)
    .map((e) => (e.item.displayName || e.item.profile.name) + '(' + (e.item.quality || '史诗') + ')');
  const controlledLicenseWarning = (effectiveQualityInfo.controlled || controlledItems.length > 0)
    ? '涉及[史诗]+ 管制材料或目标品质（' + (controlledItems.join('、') || effectiveQuality) + '），按原版协议需确认协会/公会管制许可与徽记前置。'
    : null;

  // Check blueprint batch restriction for final products
  const effectiveQuantity = (craftTier === 'final' && !hasBlueprint) ? 1 : quantity;
  const blueprintWarning = (craftTier === 'final' && quantity > 1 && !hasBlueprint)
    ? '无对应图纸时成品强制单件制作（已按 1 件计算，勾选持有图纸后可批量）。'
    : null;

  // Aggregate TriPrima, Heat, Order, Stars, Luminaries
  let sumS = 0;
  let sumM = 0;
  let sumL = 0;
  let maxHeat = -Infinity;
  let minHeat = Infinity;
  let heatTotal = 0;
  let orderTotal = 0;
  let dryPenaltyReduction = 0;

  const starItemCount = new Map(); // starName -> Set of slotKeys containing that star
  const luminarySet = new Set();
  const slotLuminaries = [];
  const primarySecondaryStars = new Set();
  let hasPreprocessed = false;

  for (let i = 0; i < entries.length; i++) {
    const { slotKey, item } = entries[i];
    const p = item.profile;
    const isPlain = p.domain === 'plain';
    // Mathematical guardrail: plain materials contribute strictly zero TriPrima & polarity
    const tp = isPlain ? { sulfur: 0, mercury: 0, salt: 0 } : (p.triPrima || { sulfur: 0, mercury: 0, salt: 0 });
    const pol = isPlain ? { heat: 0, order: 0 } : (p.polarity || { heat: 0, order: 0 });

    sumS += tp.sulfur;
    sumM += tp.mercury;
    sumL += tp.salt;

    if (pol.heat > maxHeat) maxHeat = pol.heat;
    if (pol.heat < minHeat) minHeat = pol.heat;
    heatTotal += pol.heat;
    orderTotal += pol.order;

    if (item.preprocessMeta && item.preprocessMeta.applied) {
      hasPreprocessed = true;
      dryPenaltyReduction = Math.max(dryPenaltyReduction, item.preprocessMeta.dryPenaltyReduction || 0.15);
    }

    const stars = isPlain ? [] : (Array.isArray(p.stars) ? p.stars : []);
    const thisLums = new Set();
    for (let j = 0; j < stars.length; j++) {
      const st = stars[j];
      luminarySet.add(st.luminary);
      thisLums.add(st.luminary);
      if (!starItemCount.has(st.starName)) {
        starItemCount.set(st.starName, new Set());
      }
      starItemCount.get(st.starName).add(slotKey);
      if (slotKey === 'primary' || slotKey === 'secondary') {
        primarySecondaryStars.add(st.starName);
      }
    }
    slotLuminaries.push({ slotKey, luminaries: thisLums });
  }

  const count = entries.length;
  const occultEntryCount = entries.filter((e) => e.item.profile.domain !== 'plain').length;
  const hasOccultInput = occultEntryCount > 0;
  const totalTri = sumS + sumM + sumL;
  const mercuryRatio = totalTri > 0 ? aocRound2(sumM / totalTri) : 0;
  const sulfurRatio = totalTri > 0 ? aocRound2(sumS / totalTri) : 0;
  const saltRatio = totalTri > 0 ? aocRound2(sumL / totalTri) : 0;
  const avgHeat = count > 0 ? aocRound2(heatTotal / count) : 0;
  const avgOrder = count > 0 ? aocRound2(orderTotal / count) : 0;
  const heatSpan = count >= 2 ? aocRound2(maxHeat - minHeat) : 0;

  const operators = [];
  const skyModifiers = [];
  let isInverted = false;
  let isDryStagnant = false;
  let isThermalClash = false;
  let isThermalSublimated = false;
  let isCookingTaboo = false;
  let hasOverload = false;

  if (count > 0 && hasOccultInput) {
    // Operator 1: TriPrima Golden Bridge (+2) vs Dry Stagnation (-2)
    if (sumS >= 0.5 && sumM >= 0.5 && sumL >= 0.5 && mercuryRatio >= 0.25 && mercuryRatio <= 0.5) {
      operators.push({
        id: 'triprima-harmony',
        name: '三原素圆融',
        delta: 2,
        category: 'operator',
        detail: '硫(' + aocRound2(sumS) + ')·汞(' + aocRound2(sumM) + ')·盐(' + aocRound2(sumL) + ')俱全且汞桥占比 ' + Math.round(mercuryRatio * 100) + '% 落入黄金区间'
      });
    } else if (sumS >= 0.8 && sumL >= 0.8 && sumM < Math.max(0.05, 0.2 - dryPenaltyReduction * 0.2)) {
      isDryStagnant = true;
      operators.push({
        id: 'dry-stagnant',
        name: '干涸滞涩',
        delta: -2,
        category: 'operator',
        detail: '烈硫(' + aocRound2(sumS) + ')与死盐(' + aocRound2(sumL) + ')无足够灵汞(' + aocRound2(sumM) + ')牵引，炉底干涩'
      });
    }

    // Operator 2: Thermal Clash (-3) vs Mercury/Soft-Mercury Sublimation (+2)
    if (heatSpan >= 5) {
      const mediumStars = medium && medium.profile && Array.isArray(medium.profile.stars)
        ? medium.profile.stars
        : [];
      const hasNeutralizer = mediumStars.some(
        (st) => st.luminary === 'mercury' || st.luminary === 'jupiter' || st.luminary === 'venus'
      );
      if (hasNeutralizer) {
        isThermalSublimated = true;
        operators.push({
          id: 'thermal-sublimation',
          name: '调和升华',
          delta: 2,
          category: 'operator',
          detail: '寒热极差达 ' + heatSpan + '，经槽位 C 柔汞媒介(' + (medium.displayName || medium.profile.name) + ')桥接化克为生'
        });
      } else {
        isThermalClash = true;
        operators.push({
          id: 'thermal-clash',
          name: '寒热激突',
          delta: -3,
          category: 'operator',
          detail: '投入物寒热极差达 ' + heatSpan + ' 且缺少水曜/木曜/金曜中和媒介，炸炉风险剧增'
        });
      }
    }

    // Operator 3: Star Resonance (+1) vs Excessive Overload (-3)
    const sharedPairStars = [];
    starItemCount.forEach((slotSet, starName) => {
      if (slotSet.size === 2) {
        sharedPairStars.push(starName);
      }
    });

    const allMarsOnly = occultEntryCount >= 3 && luminarySet.size === 1 && luminarySet.has('mars');
    const allSaturnOnly = occultEntryCount >= 3 && luminarySet.size === 1 && luminarySet.has('saturn');
    if (allMarsOnly || allSaturnOnly) {
      hasOverload = true;
      const overloadLabel = allMarsOnly ? '全火曜' : '全土曜';
      operators.push({
        id: 'luminary-overload',
        name: '偏亢过载',
        delta: -3,
        category: 'operator',
        detail: count + ' 味投入物全部堆叠' + overloadLabel + '且无异曜牵制，反应失控过载'
      });
    } else if (sharedPairStars.length > 0) {
      operators.push({
        id: 'star-resonance',
        name: '同星叠奏',
        delta: 1,
        category: 'operator',
        detail: '2 味投入物共享【' + sharedPairStars[0] + '】星位，权能纯度凝聚'
      });
    }

    // Operator 4: Mirror Polarity Inversion via Slot D (Catalyst) (-2)
    if (catalyst && catalyst.profile) {
      const catStars = Array.isArray(catalyst.profile.stars) ? catalyst.profile.stars : [];
      const hasInversionStar = catStars.some((st) => {
        const info = getStarInfo(st.starName);
        return Boolean(info && info.inversionCapable);
      });
      const catText = (catalyst.profile.essenceHead || '') + ' ' +
        (catalyst.profile.aspectKeywords || []).join(' ') + ' ' +
        (catalyst.profile.occultRaw || '');
      const hasInversionWord = INVERSION_KEYWORD_RE.test(catText);
      if (hasInversionStar || hasInversionWord) {
        isInverted = true;
        operators.push({
          id: 'mirror-inversion',
          name: '镜像翻转',
          delta: -2,
          category: 'operator',
          detail: '引星催化[' + (catalyst.displayName || catalyst.profile.name) + ']引发极性反转，主副材权能向暗面/逆向折射'
        });
      }
    }

    // Operator 5: Four Discipline Affinities (+1; Cooking Taboo -4)
    if (disciplineId === 'alchemy') {
      if ((luminarySet.has('mercury') || luminarySet.has('moon')) && !isDryStagnant) {
        operators.push({
          id: 'discipline-alchemy',
          name: '炼金汞媒契合',
          delta: 1,
          category: 'discipline',
          detail: '水曜/月曜灵汞参与调剂且未干涸，契合炼金法度'
        });
      }
    } else if (disciplineId === 'forging') {
      if ((luminarySet.has('mars') || luminarySet.has('sun')) && luminarySet.has('saturn')) {
        operators.push({
          id: 'discipline-forging',
          name: '锻造火盐淬炼',
          delta: 1,
          category: 'discipline',
          detail: '火曜/日曜熔炼之硫与土曜淬火之盐齐备，契合锻造炉火'
        });
      }
    } else if (disciplineId === 'cooking') {
      const hasTabooStar = entries.some((e) =>
        (e.item.profile.stars || []).some((st) => {
          const info = getStarInfo(st.starName);
          return Boolean(info && info.tabooInCooking);
        })
      );
      if (hasTabooStar) {
        isCookingTaboo = true;
        operators.push({
          id: 'discipline-cooking-taboo',
          name: '禁忌入膳',
          delta: -4,
          category: 'discipline',
          detail: '误投渊瞳星/紫魄星腐毒死寂之材入菜，锅气反噬'
        });
      } else if (luminarySet.has('jupiter') || luminarySet.has('venus')) {
        operators.push({
          id: 'discipline-cooking',
          name: '烹饪生机芬芳',
          delta: 1,
          category: 'discipline',
          detail: '木曜生机或金曜芬芳作底，契合秘香汤锅调膳'
        });
      }
    } else if (disciplineId === 'tailoring') {
      const hasTailorTrait = luminarySet.has('venus') || luminarySet.has('moon') || luminarySet.has('jupiter') ||
        entries.some((e) => e.item.profile.domain !== 'plain' && TAILORING_KEYWORD_RE.test(
          (e.item.profile.category || '') + ' ' + (e.item.profile.occultRaw || '') + ' ' + (e.item.profile.name || '')
        ));
      if (hasTailorTrait) {
        operators.push({
          id: 'discipline-tailoring',
          name: '裁缝柔韧织魔',
          delta: 1,
          category: 'discipline',
          detail: '含柔韧流光或庇护织线定性，契合附魔织梭'
        });
      }
    }

    // Sky & Three Moons Ephemeris Modifiers (positive = favorable, negative = adverse)
    if (skyContext && skyContext.ready) {
      // 1) Celestial homology with activeSkyOccult & ephemeris.highlightedStars (max +2)
      const skyStars = [];
      if (Array.isArray(skyContext.activeSkyOccult)) {
        for (let i = 0; i < skyContext.activeSkyOccult.length; i++) {
          const act = skyContext.activeSkyOccult[i];
          if (act && Array.isArray(act.stars)) {
            for (let j = 0; j < act.stars.length; j++) {
              skyStars.push({ star: act.stars[j], sourceName: act.name });
            }
          }
        }
      }
      if (skyContext.ephemeris && Array.isArray(skyContext.ephemeris.highlightedStars)) {
        for (let i = 0; i < skyContext.ephemeris.highlightedStars.length; i++) {
          skyStars.push({ star: skyContext.ephemeris.highlightedStars[i], sourceName: '实时星历' });
        }
      }

      let bestHomology = null;
      for (let i = 0; i < skyStars.length; i++) {
        const candidate = skyStars[i];
        if (!candidate.star || !primarySecondaryStars.has(candidate.star.starName)) continue;
        const delta = candidate.star.tier === 'primary' ? 2 : 1;
        if (!bestHomology || delta > bestHomology.delta) {
          bestHomology = {
            starName: candidate.star.starName,
            tier: candidate.star.tier,
            sourceName: candidate.sourceName,
            delta
          };
        }
      }
      if (bestHomology) {
        skyModifiers.push({
          id: 'sky-homology',
          name: bestHomology.tier === 'primary' ? '天时主星同源' : '天时次星同源',
          delta: bestHomology.delta,
          category: 'sky',
          detail: bestHomology.sourceName + '与主副材共享【' + bestHomology.starName + '】星位共鸣'
        });
      }

      // 2) Three Moons Tide
      const threeMoons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      if (threeMoons) {
        if (threeMoons.redMoon && threeMoons.redMoon.tidalStrength >= 1) {
          if (luminarySet.has('mars') || (luminarySet.has('sun') && avgHeat >= 1)) {
            skyModifiers.push({
              id: 'tide-red-moon-boost',
              name: '赤月潮汐增幅',
              delta: 1,
              category: 'tide',
              detail: '赤月盈满（' + (threeMoons.redMoon.phaseText || '潮涨') + '）助燃火系熔炼与烈性调剂'
            });
          } else if (!luminarySet.has('mars') && !luminarySet.has('sun') && avgHeat <= -1.5) {
            skyModifiers.push({
              id: 'tide-red-moon-counter',
              name: '赤月逆潮',
              delta: -1,
              category: 'tide',
              detail: '赤月盈满之热潮牵制纯寒霜凝晶'
            });
          }
        }
        if (threeMoons.silverMoon && threeMoons.silverMoon.tidalStrength >= 1) {
          if (luminarySet.has('saturn') || avgHeat <= -1) {
            skyModifiers.push({
              id: 'tide-silver-moon-boost',
              name: '银月潮汐同源',
              delta: 1,
              category: 'tide',
              detail: '银月盈满（' + (threeMoons.silverMoon.phaseText || '潮涨') + '）助益凝晶、封存与冷淬'
            });
          }
        }
        if (threeMoons.cyanMoon && threeMoons.cyanMoon.tidalStrength >= 1) {
          const hasPlant = entries.some((e) => e.item.profile.domain === 'plant');
          if (luminarySet.has('jupiter') || hasPlant || disciplineId === 'cooking' || disciplineId === 'tailoring') {
            skyModifiers.push({
              id: 'tide-cyan-moon-boost',
              name: '青月潮汐滋养',
              delta: 1,
              category: 'tide',
              detail: '青月盈满（' + (threeMoons.cyanMoon.phaseText || '潮涨') + '）滋养草木魔药、料理与织魔'
            });
          }
        }
      }

      // 3) Extreme Weather Alchemical Counter-Hedge (only outside sanctuary)
      const gateMode = skyContext.location && skyContext.location.gateMode;
      if (gateMode !== 'sanctuary' && Array.isArray(skyContext.activeSkyOccult)) {
        const hasBlizzard = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'blizzard');
        const hasScorch = skyContext.activeSkyOccult.some((a) => a && a.extremeTag === 'scorch');
        if (hasBlizzard && avgHeat >= 1.8 && !luminarySet.has('saturn')) {
          skyModifiers.push({
            id: 'sky-counter-blizzard',
            name: '逆天象对冲（严寒压火）',
            delta: -2,
            category: 'sky',
            detail: '露天酷寒封山天象下强炼纯火曜/日曜造物，炉火受压'
          });
        } else if (hasScorch && avgHeat <= -1.5 && !luminarySet.has('mars') && !luminarySet.has('sun')) {
          skyModifiers.push({
            id: 'sky-counter-scorch',
            name: '逆天象对冲（酷暑融霜）',
            delta: -2,
            category: 'sky',
            detail: '露天酷暑炙烤天象下强凝寒霜造物，霜晶易散'
          });
        }
      }
    }
  }

  // Immutable Base DC + Check Bonus Guardrails:
  // checkBonus clamped to [-6, +5], and positive bonus capped at min(5, max(0, baseDc - max(4, ceil(baseDc * 0.5))))
  const allModifiers = [...operators, ...skyModifiers];
  const rawCheckBonus = allModifiers.reduce((acc, op) => acc + op.delta, 0);
  const rangeClampedBonus = aocClamp(rawCheckBonus, -6, 5);

  const baseDc = effectiveQualityInfo.baseDc;
  const maxPositiveBonus = Math.min(5, Math.max(0, baseDc - Math.max(4, Math.ceil(baseDc * 0.5))));
  const checkBonus = Math.min(rangeClampedBonus, maxPositiveBonus);
  const wasClamped = checkBonus !== rawCheckBonus;

  let clampNote = null;
  if (rawCheckBonus > 5 || rawCheckBonus < -6) {
    clampNote = '原始检定加值 ' + (rawCheckBonus > 0 ? '+' : '') + rawCheckBonus + ' 已触发 [-6, +5] 护栏裁剪';
  }
  if (rangeClampedBonus > maxPositiveBonus) {
    clampNote = '触发低阶基准保底上限：' + effectiveQuality + '品质基准 DC ' + baseDc + ' 保持不变，正向检定加值封顶 +' + maxPositiveBonus;
  }

  // Dominant luminaries sorted by appearance count
  const lumCounts = {};
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item.profile.stars || [];
    for (let j = 0; j < stars.length; j++) {
      const lid = stars[j].luminary;
      lumCounts[lid] = (lumCounts[lid] || 0) + (stars[j].tier === 'primary' ? 1.0 : 0.7);
    }
  }
  const dominantLuminaries = Object.keys(lumCounts)
    .sort((a, b) => lumCounts[b] - lumCounts[a])
    .map((id) => ({ id, name: LUMINARIES[id] ? LUMINARIES[id].name : id, weight: aocRound2(lumCounts[id]) }));

  return {
    ready: count > 0,
    canProduce: hasBothCoreSlots,
    discipline,
    craftTier,
    quantity: effectiveQuantity,
    requestedQuantity: quantity,
    hasBlueprint,
    entries,
    requestedQuality,
    effectiveQuality,
    baseDc,
    rawCheckBonus,
    checkBonus,
    maxPositiveBonus,
    wasClamped,
    clampNote,
    sameQualityMet,
    downgradeWarning,
    controlledLicenseWarning,
    blueprintWarning,
    hasPreprocessed,
    dicePoolAdvice: computeDicePoolAdvice(actorStats, effectiveQualityInfo.tier),
    triPrima: {
      sulfur: aocRound2(sumS),
      mercury: aocRound2(sumM),
      salt: aocRound2(sumL),
      total: aocRound2(totalTri),
      ratios: {
        sulfur: sulfurRatio,
        mercury: mercuryRatio,
        salt: saltRatio
      },
      inGoldenMercuryBand: sumS >= 0.5 && sumM >= 0.5 && sumL >= 0.5 && mercuryRatio >= 0.25 && mercuryRatio <= 0.5
    },
    polarity: {
      avgHeat,
      avgOrder,
      maxHeat: count > 0 ? aocRound2(maxHeat) : 0,
      minHeat: count > 0 ? aocRound2(minHeat) : 0,
      heatSpan
    },
    flags: {
      isInverted,
      isDryStagnant,
      isThermalClash,
      isThermalSublimated,
      isCookingTaboo,
      hasOverload
    },
    dominantLuminaries,
    operators,
    skyModifiers,
    allModifiers
  };
}

module.exports = {
  evaluateCraftingReaction,
  downgradeQualityByOne,
  getHigherQuality,
  getLowerQuality,
  computeDicePoolAdvice
};
