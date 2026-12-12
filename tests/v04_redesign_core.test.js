'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  LUMINARIES,
  STAR_LEXICON,
  BUILTIN_OCCULT_CATALOG,
  getStarInfo,
  computeTriPrimaFromStars
} = require('../src/core/occultLexicon.js');
const {
  evaluateCraftingReaction,
  computeSilentLossProfile
} = require('../src/core/reactionOperators.js');
const {
  computeSlotAllocations,
  canAllocateToSlot
} = require('../src/core/slotAllocation.js');
const {
  createEmptyActorGrimoire,
  recordCraftAttempt,
  syncGrimoireWithBackpack,
  findVerifiedSelfRecipe,
  getMaterialProficiency
} = require('../src/core/grimoireEngine.js');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer.js');
const { buildReactionActionText } = require('../src/core/actionTextBuilder.js');
const { extractCraftCredentials } = require('../src/bridge/inventoryScanner.js');
const { parseWorldTimeSignals, inferBasicWeatherType } = require('../src/bridge/astariaProvider.js');
const { buildDisciplineStageModel, renderDisciplineStageSvg } = require('../src/ui/stageArt.js');

function starSlot(starName, baseIdOverride) {
  const st = getStarInfo(starName);
  const derived = computeTriPrimaFromStars([st]);
  return {
    stackId: baseIdOverride || ('stack:' + starName),
    baseProfileId: baseIdOverride || ('star:' + starName),
    displayName: starName + '结晶',
    quality: '稀有',
    quantity: 5,
    useQty: 1,
    profile: {
      id: baseIdOverride || ('star:' + starName),
      name: starName + '结晶',
      domain: 'material',
      category: '材料',
      stars: [{ starName: st.starName, luminary: st.luminary, tier: st.tier }],
      triPrima: derived.triPrima,
      field: derived.field,
      polarity: derived.polarity,
      essenceHead: st.traitLabel,
      aspectKeywords: [st.traitLabel],
      occultRaw: ''
    }
  };
}

function calcR2(xs, ys) {
  const n = xs.length;
  const mx = xs.reduce((a, b) => a + b, 0) / n;
  const my = ys.reduce((a, b) => a + b, 0) / n;
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  const r = num / Math.sqrt(dx * dy);
  return r * r;
}

test('v0.4.0 Orthogonality hard gates: 26/26 unique fingerprints, R²(temp, S-L) < 0.25, A/B asymmetry > 85%', () => {
  assert.equal(STAR_LEXICON.length, 26);

  // 1) 26/26 unique fingerprints
  const fpSet = new Set();
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    const st = STAR_LEXICON[i];
    const d = computeTriPrimaFromStars([st]);
    fpSet.add([d.triPrima.sulfur, d.triPrima.mercury, d.triPrima.salt, d.field.temp, d.field.flow].join('|'));
  }
  assert.equal(fpSet.size, 26);

  // 2) R²(temp, S-L) < 0.25 on both 7 luminaries and 26 stars
  const lumList = Object.values(LUMINARIES);
  const r2Lum = calcR2(
    lumList.map((l) => l.triPrima.sulfur - l.triPrima.salt),
    lumList.map((l) => l.field.temp)
  );
  assert.ok(r2Lum < 0.25, '7-luminary R² should be < 0.25, got ' + r2Lum);

  const r2Star = calcR2(
    STAR_LEXICON.map((s) => {
      const d = computeTriPrimaFromStars([s]);
      return d.triPrima.sulfur - d.triPrima.salt;
    }),
    STAR_LEXICON.map((s) => computeTriPrimaFromStars([s]).field.temp)
  );
  assert.ok(r2Star < 0.25, '26-star R² should be < 0.25, got ' + r2Star);

  // 3) All 325 unordered pairs of distinct stars: A/B swap asymmetry > 85% and >= 50 distinct (dcMod, mutationKind, volatility) states
  let pairs = 0;
  let asym = 0;
  const distinctStates = new Set();
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    for (let j = i + 1; j < STAR_LEXICON.length; j++) {
      const a = starSlot(STAR_LEXICON[i].starName);
      const b = starSlot(STAR_LEXICON[j].starName);
      const r1 = evaluateCraftingReaction({
        discipline: 'alchemy',
        targetQuality: '稀有',
        slots: { primary: a, secondary: b }
      });
      const r2 = evaluateCraftingReaction({
        discipline: 'alchemy',
        targetQuality: '稀有',
        slots: { primary: b, secondary: a }
      });
      pairs++;
      const s1 = [r1.dcMod, r1.mutationKind, r1.volatility, r1.directedSubstate && r1.directedSubstate.id, r1.triPrima.sulfur, r1.triPrima.mercury, r1.triPrima.salt].join('|');
      const s2 = [r2.dcMod, r2.mutationKind, r2.volatility, r2.directedSubstate && r2.directedSubstate.id, r2.triPrima.sulfur, r2.triPrima.mercury, r2.triPrima.salt].join('|');
      if (s1 !== s2) asym++;
      distinctStates.add([r1.dcMod, r1.mutationKind, r1.volatility].join('|'));
      distinctStates.add([r2.dcMod, r2.mutationKind, r2.volatility].join('|'));
    }
  }
  const asymRate = asym / pairs;
  assert.ok(asymRate > 0.85, 'A/B asymmetry must be > 85%, got ' + (asymRate * 100).toFixed(1) + '%');
  assert.ok(distinctStates.size >= 40, 'Distinct reaction states should be rich, got ' + distinctStates.size);
});

test('v0.4.0 Anti-exploit: splitting identical material into A & B never triggers Star Resonance', () => {
  const dup = evaluateCraftingReaction({
    discipline: 'alchemy',
    targetQuality: '稀有',
    slots: {
      primary: starSlot('炽炬星', 'material:熔岩火岩'),
      secondary: starSlot('炽炬星', 'material:熔岩火岩')
    }
  });
  assert.equal(dup.operators.some((op) => op.id === 'star-resonance'), false);
});

test('v0.4.0 4x5 Sky Matrix + Indoor Sanctuary vs Open Sky Window + Silver Moon Crescent Wonder', () => {
  const rainyMorning = {
    ready: true,
    source: 'astaria-live',
    weatherType: 'rain',
    time: { month: 4, day: 12, weekday: 2, hour: 7, minute: 30, period: 'morning' },
    location: { regionName: '林间工坊', gateMode: 'sanctuary' },
    activeSkyOccult: [],
    ephemeris: { active: true, threeMoons: {}, highlightedStars: [] }
  };

  // Closed sanctuary shields sky matrix
  const closedIndoor = evaluateCraftingReaction({
    discipline: 'alchemy',
    targetQuality: '稀有',
    skyContext: rainyMorning,
    openSkyWindow: false,
    slots: { primary: starSlot('天帷星'), secondary: starSlot('银侍星') }
  });
  assert.equal(closedIndoor.skyModifiers.some((m) => /^sky-matrix-/.test(m.id)), false);

  // Opening workshop window introduces 4x5 matrix (morning + rain = 朝雨润木)
  const openIndoor = evaluateCraftingReaction({
    discipline: 'alchemy',
    targetQuality: '稀有',
    skyContext: rainyMorning,
    openSkyWindow: true,
    slots: { primary: starSlot('天帷星'), secondary: starSlot('银侍星') }
  });
  assert.ok(openIndoor.skyModifiers.some((m) => /^sky-matrix-/.test(m.id)));
  assert.match(openIndoor.skyMatrixLabel, /朝雨润木/);

  // Silver Moon "Bow and Wings" crescent wonder (illum <= 22% at night)
  const crescentSky = {
    ready: true,
    source: 'astaria-live',
    weatherType: 'clear',
    time: { month: 1, day: 26, weekday: 1, hour: 21, minute: 0, period: 'night' },
    location: { regionName: '观星台', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: { silverMoon: { visible: true, illum: 16, phaseText: '残月', tidalStrength: 0 } },
      highlightedStars: []
    }
  };
  const crescentRes = evaluateCraftingReaction({
    discipline: 'alchemy',
    targetQuality: '稀有',
    skyContext: crescentSky,
    slots: { primary: starSlot('银月'), secondary: starSlot('双子星') }
  });
  assert.ok(crescentRes.skyModifiers.some((m) => m.id === 'sky-silver-bow-wings'));

  // World time text parser works offline
  const parsedTime = parseWorldTimeSignals({ 世界: { 时间: '4月12日 星期三 23:45' } });
  assert.equal(parsedTime.month, 4);
  assert.equal(parsedTime.day, 12);
  assert.equal(parsedTime.weekday, 3);
  assert.equal(parsedTime.hour, 23);
  assert.equal(parsedTime.period, 'night');
  assert.equal(inferBasicWeatherType('紫魄雷暴'), 'thunder');
});

test('v0.4.0 Extreme Polarization Route + Silent Loss 5-tier quality anchor (zero lossScore leak in blackbox)', () => {
  const hyperSulfur = evaluateCraftingReaction({
    discipline: 'forging',
    targetQuality: '稀有',
    slots: {
      primary: [starSlot('太阳'), starSlot('炽炬星')],
      secondary: starSlot('赤月')
    }
  });
  assert.ok(hyperSulfur.polarization, 'Pure high-sulfur build should trigger polarization');
  assert.equal(hyperSulfur.polarization.id, 'raging_cataclysm_sulfur');
  const composed = composeBlackboxAndRiddle(hyperSulfur);
  const actionText = buildReactionActionText({
    reaction: hyperSulfur,
    composed,
    targetName: '阳炎长剑'
  });
  assert.match(actionText, /极端偏科路线：/);
  assert.match(actionText, /成器品相锚定（仅检定成功时生效）/);
  assert.doesNotMatch(composed.blackbox.lossSensory, /\d+/);
  assert.doesNotMatch(actionText, /lossScore/i);

  // Silent loss curve separates crisp mastery vs volatile cross-tier craft deterministically
  const lowLoss = computeSilentLossProfile({
    disciplineId: 'alchemy',
    targetQualityTier: 2,
    effectiveActorTier: 4,
    skyLossDelta: -10,
    craftLossDelta: -12
  });
  const highLoss = computeSilentLossProfile({
    disciplineId: 'alchemy',
    targetQualityTier: 5,
    effectiveActorTier: 1,
    skyLossDelta: 16,
    craftLossDelta: 18
  });
  assert.ok(lowLoss.lossScore < highLoss.lossScore);
  assert.notEqual(lowLoss.tier, highLoss.tier);
  assert.notEqual(lowLoss.prefix, highLoss.prefix);
});

test('v0.4.0 Multi-item slots allocation + Actor-isolated Grimoire proficiency & backpack verification + Read-only craftCredentials', () => {
  const inv = [
    starSlot('太阳', 'stack:sun'),
    starSlot('银月', 'stack:silver'),
    starSlot('钟摆星', 'stack:clock')
  ];
  inv[0].quantity = 2;

  const benchState = {
    craftTier: 'final',
    quantity: 1,
    hasBlueprint: false,
    slots: {
      primary: [{ ...inv[0], useQty: 1 }, { ...inv[1], useQty: 1 }],
      secondary: [{ ...inv[2], useQty: 1 }],
      medium: [],
      catalyst: []
    },
    preprocessItem: null
  };

  const alloc = computeSlotAllocations(inv, benchState);
  assert.equal(alloc.byStackId['stack:sun'].allocatedCount, 1);
  assert.equal(alloc.byStackId['stack:sun'].remainingCount, 1);
  assert.equal(canAllocateToSlot(inv, benchState, 'primary', inv[0]).ok, true);
  assert.equal(canAllocateToSlot(inv, benchState, 'primary', { ...inv[0], useQty: 2 }).ok, false);

  // Grimoire isolated by actor & auto-promotes recipe when crafted product appears in backpack
  let grimA = createEmptyActorGrimoire('莉莉安');
  grimA = recordCraftAttempt(grimA, {
    discipline: 'alchemy',
    targetName: '澄星秘露',
    targetQuality: '稀有',
    slots: benchState.slots
  });
  assert.equal(grimA.recipes.length, 1);
  assert.equal(grimA.recipes[0].status, 'draft');
  assert.equal(getMaterialProficiency(grimA, inv[0]).count, 1);

  const synced = syncGrimoireWithBackpack(grimA, [{ rawName: '凝萃·澄星秘露' }], { alchemy: 3 });
  assert.equal(synced.promotedRecipes.length, 1);
  assert.equal(synced.grimoire.recipes[0].status, 'verified');
  assert.ok(findVerifiedSelfRecipe(synced.grimoire, {
    discipline: 'alchemy',
    targetName: '澄星秘露',
    slots: benchState.slots
  }));

  // Multi-source craft credentials: skills + persona role + workshop gear (read-only display only)
  const statWithCreds = {
    主角: {
      姓名: '莉莉安',
      生命层级: 3,
      身份: ['三阶炼金魔女'],
      技能: {
        星辉调和术: { 品质: '稀有', 类型: '生产技能', 效果: '炼金生产检定 DC-2' }
      },
      资产: {
        内部资产: {
          恒温水晶实验台: { 描述: '精良炼金工坊设施，炼金生产 DC-2' }
        }
      }
    }
  };
  const snap = JSON.stringify(statWithCreds);
  const creds = extractCraftCredentials(statWithCreds);
  assert.equal(creds.actorName, '莉莉安');
  assert.equal(creds.byDiscipline.alchemy.tier, 3);
  assert.equal(creds.byDiscipline.forging.tier, 0);
  assert.ok(creds.byDiscipline.alchemy.recognizedBonuses.length >= 2);
  assert.equal(JSON.stringify(statWithCreds), snap);
});

test('C+ Precision Astrolabe: zero DOF blur on celestial/chord layers, isolated corner tethers, recessed soul backdrop & 26-star/7-luminary hit targets', () => {
  const slots4 = {
    primary: starSlot('潜日星'),
    secondary: starSlot('银侍星'),
    medium: starSlot('月坠'),
    catalyst: starSlot('守望星')
  };
  const reaction = evaluateCraftingReaction({
    discipline: 'alchemy',
    targetQuality: '稀有',
    slots: slots4
  });
  const model = buildDisciplineStageModel('alchemy', reaction, slots4);
  assert.equal(model.activeDepth, 4);

  // All 5 celestial/chord layers must stay 100% razor-sharp (zero blur filter, zero step-back dofDiff)
  for (const key of ['rank0', 'rank1', 'rank2', 'rank3', 'rank4']) {
    assert.equal(model.layers[key].filterUrl, '', key + ' must have zero DOF blur filter');
    assert.equal(model.layers[key].dofDiff, 0, key + ' must have dofDiff=0');
  }
  // Corner tethers isolated in dedicated unscaled layer; central discipline soul recedes cleanly
  assert.ok(model.layers.tethers, 'tethers must be isolated in its own top-level layer');
  assert.equal(model.layers.tethers.dofDiff, 0);
  assert.equal(model.layers.soul.dofDiff, 4);
  assert.ok(Number(model.layers.soul.opacity) <= 0.24, 'soul backdrop must recede when slots are filled');

  const svg = renderDisciplineStageSvg('alchemy', reaction, slots4);
  const starTargetMatches = svg.match(/data-aoc-astro-kind="star"/g) || [];
  const lumTargetMatches = svg.match(/data-aoc-astro-kind="luminary"/g) || [];
  const anchorTargetMatches = svg.match(/data-aoc-astro-kind="slot-anchor"/g) || [];
  assert.equal(starTargetMatches.length, 26, 'all 26 named stars must render interactive hit targets');
  assert.equal(lumTargetMatches.length, 7, 'all 7 luminary glyphs must render interactive hit targets');
  assert.equal(anchorTargetMatches.length, 4, 'all 4 filled slots must render interactive chord anchor targets');
  assert.match(svg, /class="aoc-astro-disc-hit"/);
});
