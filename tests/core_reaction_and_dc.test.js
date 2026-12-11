'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  STAR_LEXICON,
  BUILTIN_OCCULT_CATALOG,
  getStarInfo,
  computeTriPrimaFromStars,
  resolveMaterialVisualEmblem
} = require('../src/core/occultLexicon.js');
const { buildPlainMaterialProfile } = require('../src/core/itemMatcher.js');
const { applyPreprocessTransform } = require('../src/core/preprocessEngine.js');
const { evaluateCraftingReaction } = require('../src/core/reactionOperators.js');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer.js');

function findProfile(name) {
  const p = BUILTIN_OCCULT_CATALOG.find((x) => x.name === name);
  assert.ok(p, 'Expected builtin catalog entry: ' + name);
  return p;
}

function makeSlot(name, quality) {
  const profile = findProfile(name);
  return {
    displayName: profile.name,
    quality: quality || '优良',
    useQty: 1,
    profile
  };
}

test('Lexicon contains all 26 named stars (11 primary + 15 secondary) and 80 core materials/plants', () => {
  assert.equal(STAR_LEXICON.length, 26);
  const primaries = STAR_LEXICON.filter((s) => s.tier === 'primary');
  const secondaries = STAR_LEXICON.filter((s) => s.tier === 'secondary');
  assert.equal(primaries.length, 11);
  assert.equal(secondaries.length, 15);

  const materials = BUILTIN_OCCULT_CATALOG.filter((x) => x.domain === 'material');
  const plants = BUILTIN_OCCULT_CATALOG.filter((x) => x.domain === 'plant');
  const drops = BUILTIN_OCCULT_CATALOG.filter((x) => x.domain === 'creature_drop');
  assert.equal(materials.length, 38);
  assert.equal(plants.length, 42);
  assert.equal(drops.length, 30);

  // Verify 离调星 unique secondary fingerprint & extra +0.3 salt
  const emberStar = getStarInfo('离调星');
  assert.equal(emberStar.weight, 0.7);
  assert.equal(emberStar.extraSalt, 0.3);
  const vec = computeTriPrimaFromStars([{ starName: '离调星', luminary: 'mars', tier: 'secondary' }]);
  assert.equal(vec.triPrima.sulfur, 0.79);
  assert.equal(vec.triPrima.salt, 0.3);
});

test('Preprocess engine transforms form immutably and softens heat / boosts mercury affinity', () => {
  const raw = makeSlot('迷迭香', '优良');
  const beforeHeat = raw.profile.polarity.heat;
  const beforeMercury = raw.profile.triPrima.mercury;
  const out = applyPreprocessTransform(raw, 'distill', 'alchemy', 2);

  assert.equal(out.displayName, '迷迭香提露');
  assert.equal(out.preprocessMeta.applied, true);
  assert.equal(out.preprocessMeta.quantity, 2);
  assert.ok(out.profile.triPrima.mercury > beforeMercury);
  assert.ok(Math.abs(out.profile.polarity.heat) <= Math.abs(beforeHeat));
  // Original untouched
  assert.equal(raw.displayName, '迷迭香');
  assert.equal(raw.profile.triPrima.mercury, beforeMercury);
});

test('Operator 1: TriPrima Golden Bridge / Sublimation (-2 DC) vs Dry Stagnation (+2 DC)', () => {
  // Golden Bridge + Sublimation: 日曜石 + 冰元素结晶 + [山泉活水, 秘银] (high mercury pair)
  const harmony = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    slots: {
      primary: makeSlot('日曜石', '稀有'),
      secondary: makeSlot('冰元素结晶', '稀有'),
      medium: [makeSlot('山泉活水', '普通'), makeSlot('水银', '稀有')]
    }
  });
  assert.ok(harmony.operators.some((op) => (op.id === 'triprima-harmony' || op.id === 'phase-sublimation-bridge') && op.unscaledDelta === -2 && op.delta === -1.1));
  assert.equal(harmony.triPrima.inGoldenMercuryBand, true);

  // Dry Stagnation: 熔岩火岩 + 黑铅与铅白
  const dry = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    slots: {
      primary: makeSlot('熔岩火岩', '稀有'),
      secondary: makeSlot('黑铅与铅白', '稀有')
    }
  });
  assert.ok(dry.operators.some((op) => op.id === 'dry-stagnant' && op.delta === 2));
  assert.equal(dry.flags.isDryStagnant, true);
});

test('Operator 2: Thermal Clash (+3 DC) converts to Thermal Sublimation (-2 DC) with Slot C mercury medium', () => {
  const clash = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    slots: {
      primary: makeSlot('熔岩火岩', '稀有'),
      secondary: makeSlot('冰元素结晶', '稀有')
    }
  });
  assert.ok(clash.operators.some((op) => (op.id === 'phase-thermal-clash' || op.id === 'thermal-clash') && op.delta === 3));
  assert.equal(clash.flags.isThermalClash, true);

  const sublimated = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    slots: {
      primary: makeSlot('熔岩火岩', '稀有'),
      secondary: makeSlot('冰元素结晶', '稀有'),
      medium: makeSlot('山泉活水', '普通')
    }
  });
  assert.ok(sublimated.operators.some((op) => op.id === 'phase-sublimation-bridge' && op.unscaledDelta === -2 && op.delta === -1.1));
  assert.equal(sublimated.flags.isThermalSublimated, true);
});

test('Operator 3: Star Resonance (-1 DC) vs All-Mars/All-Saturn Overload (+3 DC)', () => {
  // Star resonance: 六角霜花 + 银蕨 both share 银月 (distinct baseProfileId)
  const res = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: makeSlot('六角霜花', '优良'),
      secondary: makeSlot('银蕨', '优良')
    }
  });
  assert.ok(res.operators.some((op) => op.id === 'star-resonance' && op.delta === -1));

  // Overload: 3 pure Saturn items (斑点毒参 + 灰沼亚麻 + 罪人盐)
  const overload = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    slots: {
      primary: makeSlot('斑点毒参', '稀有'),
      secondary: makeSlot('灰沼亚麻', '稀有'),
      catalyst: makeSlot('罪人盐', '稀有')
    }
  });
  assert.ok(overload.operators.some((op) => op.id === 'luminary-overload' && op.delta === 3));
  assert.equal(overload.flags.hasOverload, true);
});

test('Operator 4 & 5: Mirror Inversion (+2 DC) and Four Discipline affinities (-1 DC) + Cooking Taboo (+4 DC)', () => {
  const inv = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: makeSlot('丰收祝圣金麦', '优良'),
      secondary: makeSlot('迷迭香', '优良'),
      catalyst: makeSlot('罪人盐', '优良')
    }
  });
  assert.ok(inv.operators.some((op) => op.id === 'mirror-inversion' && op.delta === 2));
  assert.equal(inv.flags.isInverted, true);
  const comp = composeBlackboxAndRiddle(inv);
  assert.match(comp.riddle.fullText, /虚妄饱腹|褪去赐福|擦拭近时杂念|逆转/);

  // Forging affinity: Mars/Sun + Saturn
  const forge = evaluateCraftingReaction({
    discipline: 'forging',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: makeSlot('熔岩火岩', '优良'),
      secondary: makeSlot('黑铅与铅白', '优良')
    }
  });
  assert.ok(forge.operators.some((op) => op.id === 'discipline-forging' && op.delta === -1));

  // Cooking taboo: 渊瞳/紫魄 in cooking
  const taboo = evaluateCraftingReaction({
    discipline: 'cooking',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: makeSlot('丰收祝圣金麦', '优良'),
      secondary: makeSlot('腐败诅咒黑麦', '优良')
    }
  });
  assert.ok(taboo.operators.some((op) => op.id === 'discipline-cooking-taboo' && op.delta === 4));
  assert.equal(taboo.flags.isCookingTaboo, true);

  // Tailoring affinity
  const tailor = evaluateCraftingReaction({
    discipline: 'tailoring',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: makeSlot('灰沼亚麻', '优良'),
      secondary: makeSlot('月辉石', '优良')
    }
  });
  assert.ok(tailor.operators.some((op) => op.id === 'discipline-tailoring' && op.delta === -1));
});

test('Sky Homology, Three Moons Tide, Extreme Weather Counter-Hedge, and immutable Base DC + tier-scaled dcMod guardrails', () => {
  const skyBoost = {
    ready: true,
    source: 'astaria-live',
    weatherType: 'clear',
    time: { month: 11, day: 15, period: 'night' },
    location: { regionName: '北境', gateMode: 'wild' },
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
  };

  // 普通(6): dcFloor=4 => max favorable reduction is -2 (cannot drop below 4)
  const commonClamped = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '普通',
    skyContext: skyBoost,
    slots: {
      primary: makeSlot('熔岩火岩', '普通'),
      secondary: makeSlot('冰元素结晶', '普通'),
      medium: { ...makeSlot('山泉活水', '普通'), useQty: 2 },
      catalyst: makeSlot('月辉石', '普通')
    }
  });
  assert.ok(commonClamped.rawDcMod <= -5);
  assert.equal(commonClamped.baseDc, 6);
  assert.equal(commonClamped.dcFloor, 4);
  assert.equal(commonClamped.dcMod, -2);
  assert.equal(commonClamped.wasClamped, true);

  // 优良(10): ritual cap -3, final floor 7; lower-tier medium attenuates favorable work.
  const goodClamped = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    skyContext: skyBoost,
    slots: {
      primary: makeSlot('熔岩火岩', '优良'),
      secondary: makeSlot('冰元素结晶', '优良'),
      medium: { ...makeSlot('山泉活水', '普通'), useQty: 2 },
      catalyst: makeSlot('月辉石', '优良')
    }
  });
  assert.equal(goodClamped.baseDc, 10);
  assert.equal(goodClamped.dcFloor, 7);
  assert.equal(goodClamped.dcMod, -3);

  // 稀有(16): final floor 12 and a lower-tier medium.
  const rareClamped = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    skyContext: skyBoost,
    slots: {
      primary: makeSlot('熔岩火岩', '稀有'),
      secondary: makeSlot('冰元素结晶', '稀有'),
      medium: { ...makeSlot('山泉活水', '普通'), useQty: 2 },
      catalyst: makeSlot('月辉石', '稀有')
    }
  });
  assert.equal(rareClamped.baseDc, 16);
  assert.equal(rareClamped.dcFloor, 12);
  assert.equal(rareClamped.dcMod, -4);

  // Heavy penalty stack clamps at epic +10 while baseDc=22 remains unchanged.
  const blizzardSky = {
    ready: true,
    source: 'astaria-live',
    weatherType: 'snow',
    time: { month: 12, day: 22, period: 'night' },
    location: { regionName: '诺斯加德荒原', gateMode: 'wild' },
    activeSkyOccult: [
      { source: 'weather', name: '暴风雪', essenceHead: '严寒', stars: [{ starName: '白极星', luminary: 'saturn', tier: 'primary' }], extremeTag: 'blizzard' }
    ],
    ephemeris: { active: true, threeMoons: {}, highlightedStars: [] }
  };

  const maxPenalty = evaluateCraftingReaction({
    discipline: 'cooking',
    craftTier: 'final',
    targetQuality: '史诗',
    skyContext: blizzardSky,
    slots: {
      primary: makeSlot('熔岩火岩', '史诗'),
      secondary: makeSlot('冰元素结晶', '史诗'),
      catalyst: makeSlot('罪人盐', '史诗')
    }
  });
  assert.ok(maxPenalty.rawDcMod > 10);
  assert.equal(maxPenalty.baseDc, 22);
  assert.equal(maxPenalty.dcMod, 10);
  assert.ok(maxPenalty.controlledLicenseWarning);
});

test('Same-quality dual-material downgrade check & blueprint batch restriction', () => {
  const mismatch = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '稀有',
    quantity: 3,
    hasBlueprint: false,
    slots: {
      primary: makeSlot('日曜石', '稀有'),
      secondary: makeSlot('山泉活水', '普通')
    }
  });
  assert.equal(mismatch.sameQualityMet, false);
  assert.equal(mismatch.effectiveQuality, '普通');
  assert.ok(mismatch.downgradeWarning);
  assert.equal(mismatch.quantity, 1);
  assert.ok(mismatch.blueprintWarning);
});

test('Plain materials strictly keep zero TriPrima (even after preprocess) and checkBonus === 0 across all 4 disciplines', () => {
  const ironProfile = buildPlainMaterialProfile('精铁锭', { type: '矿石材料' }, '优良');
  const woodProfile = buildPlainMaterialProfile('橡木原木', { type: '木材原料' }, '优良');
  assert.deepEqual(ironProfile.triPrima, { sulfur: 0, mercury: 0, salt: 0 });
  assert.deepEqual(ironProfile.polarity, { heat: 0, order: 0 });

  const plainPrimary = { displayName: '精铁锭', quality: '优良', useQty: 1, profile: ironProfile };
  const plainSecondary = { displayName: '橡木原木', quality: '优良', useQty: 1, profile: woodProfile };
  const prepWood = applyPreprocessTransform(plainSecondary, 'grind', 'alchemy', 1);
  assert.deepEqual(prepWood.profile.triPrima, { sulfur: 0, mercury: 0, salt: 0 });
  assert.deepEqual(prepWood.profile.polarity, { heat: 0, order: 0 });

  const fullTideSky = {
    ready: true,
    source: 'astaria-live',
    time: { month: 5, day: 15, period: 'night' },
    location: { regionName: '旷野', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        redMoon: { visible: true, phaseText: '赤月满辉', tidalStrength: 2 },
        silverMoon: { visible: true, phaseText: '银月满辉', tidalStrength: 2 },
        cyanMoon: { visible: true, phaseText: '青月满辉', tidalStrength: 2 }
      },
      highlightedStars: [{ starName: '太阳', luminary: 'sun', tier: 'primary' }]
    }
  };

  for (const disc of ['alchemy', 'forging', 'cooking', 'tailoring']) {
    const res = evaluateCraftingReaction({
      discipline: disc,
      craftTier: 'final',
      targetQuality: '优良',
      skyContext: fullTideSky,
      slots: { primary: plainPrimary, secondary: prepWood }
    });
    assert.equal(res.checkBonus, 0, 'Pure plain checkBonus must equal 0 in ' + disc);
    assert.equal(res.operators.length, 0, 'Pure plain must trigger 0 occult operators in ' + disc);
    assert.deepEqual(
      { sulfur: res.triPrima.sulfur, mercury: res.triPrima.mercury, salt: res.triPrima.salt },
      { sulfur: 0, mercury: 0, salt: 0 }
    );
  }

  // Mixing plain core with a true occult catalyst still participates in occult reaction
  const mixed = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: plainPrimary,
      secondary: plainSecondary,
      catalyst: makeSlot('罪人盐', '优良')
    }
  });
  assert.ok(mixed.operators.some((op) => op.id === 'mirror-inversion' && op.delta === 2));
  assert.ok(mixed.dcMod >= 2);

  // Visual provenance emblems
  assert.equal(resolveMaterialVisualEmblem(findProfile('熔岩火岩')).key, 'emblemSulfur');
  assert.equal(resolveMaterialVisualEmblem(findProfile('山泉活水')).key, 'emblemMercury');
  assert.equal(resolveMaterialVisualEmblem(findProfile('冰元素结晶')).key, 'emblemSalt');
  assert.equal(resolveMaterialVisualEmblem(ironProfile).key, 'emblemPlain');
});
