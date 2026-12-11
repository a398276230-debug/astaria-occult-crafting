'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { extractActorStats, extractMaterialDcTag, scanInventoryForCrafting } = require('../src/bridge/inventoryScanner');
const { BUILTIN_OCCULT_CATALOG, QUALITY_TIERS } = require('../src/core/occultLexicon');
const { evaluateCraftingReaction, TIER_SCALING_TABLE } = require('../src/core/reactionOperators');
const { buildReactionActionText } = require('../src/core/actionTextBuilder');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer');

const byName = new Map(BUILTIN_OCCULT_CATALOG.map((p) => [p.name, p]));
const item = (name, quality = '神话', parsedMaterialDc = 20, extra = {}) => ({
  displayName: name, profile: byName.get(name), quality, parsedMaterialDc, useQty: 1, ...extra
});
const brightSky = { ready: true, location: { gateMode: 'wild' }, weatherType: 'clear', time: { period: 'noon', hour: 12 } };
const stableSlots = {
  primary: item('乳香'), secondary: item('丰收祝圣金麦'), medium: item('山泉活水'), catalyst: item('磁石')
};
const hotSlots = {
  primary: item('熔岩火岩'), secondary: item('冰元素结晶'), medium: item('山泉活水'), catalyst: item('月辉石')
};
const run = (slots, options = {}) => evaluateCraftingReaction({ slots, skyContext: brightSky, ...options });
const buildActionTestReaction = (reaction, quality, mediumName) => ({
  ...reaction,
  effectiveQuality: quality,
  entries: reaction.entries.map((entry) => entry.slotKey === 'medium'
    ? { ...entry, slotLabel: '辅料中和', item: { ...entry.item, displayName: mediumName, quality } }
    : entry)
});

function verifyLedger(reaction) {
  const b = reaction.dcBreakdown;
  assert.equal(reaction.dcMod, b.ritualDcMod - b.abTameDc - b.auxCalibratedExemptDc + b.floorAdjustmentDc);
  assert.equal(reaction.checkBonus, -reaction.dcMod || 0);
  assert.equal(reaction.legacyCheckBonus, reaction.checkBonus);
  assert.ok(b.estimatedFinalDc >= reaction.finalDcFloor);
  assert.ok(b.conservativeFinalDc >= reaction.finalDcFloor);
  assert.ok(reaction.dcMod <= reaction.maxDcMod);
}

test('material DC scan across backpack shapes, literal zero, safe non-matches and life tier seven', () => {
  const statData = { 主角: { 生命层级: ['Lv.25 七层神祇', '生命层级'], 背包: {
    '熔岩火岩': { 效果: [{ 性质与神秘学定性: '炽炬星', 地火: '材料DC修正+4', _内部: 'DC修正+99' }, '说明'] },
    '冰元素结晶': { 描述: '冰晶自带DC修正: +18' },
    '山泉活水': { 效果: { 材料DC修正: ['＋０', '说明'] } },
    '水银(传说,DC+12)': 1,
    '乳香': { 描述: '一次检定需 DC 20；法术造成防御DC+8' },
    '秘银': { 效果: { 性质与神秘学定性: '对应三轮明月；DC修正+8' } }
  } } };
  const snapshot = structuredClone(statData);
  const scan = scanInventoryForCrafting(statData);
  assert.deepEqual(scan.items.map((v) => v.parsedMaterialDc), [4, 18, 0, 12, null, 8]);
  assert.deepEqual(scan.items.map((v) => v.materialDcNote), ['DC+4', 'DC+18', 'DC+0', 'DC+12', null, 'DC+8']);
  assert.equal(scan.actorStats.lifeTier, 7);
  assert.deepEqual(statData, snapshot);
  const text = scanInventoryForCrafting({ 背包: '乳香(神话, DC+20)×2、磁石（传说，DC＋１２），山泉活水' });
  assert.deepEqual(text.items.map((v) => [v.quality, v.parsedMaterialDc, v.quantity]), [['神话', 20, 2], ['传说', 12, 1], ['普通', null, 1]]);
  const arr = scanInventoryForCrafting({ 背包: ['乳香[神话,DC+20]', { 名称: '磁石', 备注: 'DC修正+8' }] });
  assert.deepEqual(arr.items.map((v) => v.parsedMaterialDc), [20, 8]);
  for (const tag of ['DC修正+12%', 'DC修正+12.5', 'DC修正+12 ~ +20', '材料DC修正+[12-20]', '触发DC+20检定', '材料DC修正+9007199254740992']) {
    assert.equal(extractMaterialDcTag(tag), null, tag);
  }
  for (const [value, tier] of [[7, 7], [25, 7], [0, 1], ['七层', 7], ['第7生命层级', 7], ['第十纪元·六层', 6], ['Lv.25', null]]) {
    assert.equal(extractActorStats({ 主角: { 生命层级: value } })?.lifeTier ?? null, tier, String(value));
  }
  assert.equal(run(stableSlots, { actorStats: scan.actorStats }).diceAdvice.mode, 'advantage');
  assert.equal(run(stableSlots, { actorStats: scan.actorStats }).diceAdvice.autoSuccessHint, null);
});

test('all six floors and caps, resistance cannot fund other slots or mutate base DC', () => {
  assert.deepEqual(TIER_SCALING_TABLE.map((t) => [t.ritualCap, t.backlashCap, t.finalDcFloor, t.tameABMax, t.anchor, t.masteryShift]), [
    [-2, 3, 4, 0, 0, -1], [-3, 5, 7, 0.25, 1, -1], [-5, 7, 12, 0.25, 3.5, -2],
    [-7, 10, 19, 0.28, 7, -3], [-10, 13, 32, 0.32, 12, -5], [-13, 16, 50, 0.35, 18, -6]
  ]);
  for (const quality of QUALITY_TIERS) {
    const spec = TIER_SCALING_TABLE[quality.tier - 1];
    for (const [aDc, bDc, cDc, dDc] of [[0, 0, 0, 0], [0, 0, 25, 25], [0, 0, null, null], [null, null, 2, 3], [20, 20, 25, 25]]) {
      const r = run({ primary: item('乳香', quality.id, aDc), secondary: item('丰收祝圣金麦', quality.id, bDc),
        medium: item('山泉活水', '神话', cDc), catalyst: item('磁石', '神话', dDc) });
      verifyLedger(r);
      assert.equal(r.baseDc, quality.baseDc);
      assert.equal(r.dcFloor, spec.finalDcFloor);
      assert.equal(r.maxDcMod, spec.backlashCap);
      assert.ok(r.dcBreakdown.ritualDcMod >= spec.ritualCap);
      if (aDc === 0 && bDc === 0) {
        assert.ok(r.dcMod + r.dcBreakdown.auxCalibratedExemptDc >= -Math.max(0, quality.baseDc - spec.finalDcFloor));
      }
    }
  }
  const floorBound = run({ primary: item('乳香', '神话', 8), secondary: item('丰收祝圣金麦', '神话', 7) });
  assert.ok(floorBound.dcBreakdown.estimatedFinalDc >= floorBound.finalDcFloor);
  const r = run({ primary: item('乳香', '神话', 8), secondary: item('丰收祝圣金麦', '神话', 7),
    medium: item('山泉活水', '神话', null), catalyst: item('磁石', '神话', null) });
  assert.equal(r.dcBreakdown.estimatedFinalDc, 50);
  assert.match(buildReactionActionText({ reaction: r }), /最终DC保底不低于 50/);
});

test('auxiliary eta applies to golden bridge, conflict removal and D-only sky draw without taxing A/B', () => {
  const bridge = (r) => r.operators.find((op) => op.id === 'phase-sublimation-bridge');
  for (const [quality, eta] of [['神话', 1], ['传说', 0.85], ['史诗', 0.55], ['稀有', 0.25], ['普通', 0.25]]) {
    const r = run({ ...hotSlots, medium: item('山泉活水', quality, 0) });
    assert.equal(r.dcBreakdown.materials.find((m) => m.slotKey === 'medium').eta, eta);
    assert.equal(bridge(r).delta, -2 * eta);
    assert.equal(r.operators.find((op) => op.id === 'triprima-harmony').delta, -2 * eta);
    if (eta === 0.25) assert.equal(r.operators.find((op) => op.id === 'phase-thermal-clash-residual').delta, 2.25);
    assert.equal(r.operators.find((op) => op.id === 'directed-quench-shatter').delta, 1);
    assert.equal(r.operators.find((op) => op.id === 'star-resonance').delta, -1);
  }
  const sky = { ready: true, location: { gateMode: 'wild' }, time: { period: 'dusk' },
    ephemeris: { highlightedStars: [{ starName: '时钟星', tier: 'primary' }] } };
  const drawn = run({ primary: stableSlots.primary, secondary: stableSlots.secondary, catalyst: item('山泉活水', '普通', 0) }, { skyContext: sky });
  assert.equal(drawn.skyModifiers.find((op) => op.id === 'catalyst-sky-draw').delta, -0.25);
  assert.equal(drawn.operators.find((op) => op.id === 'phase-fermentation').delta, -1);
  assert.equal(drawn.inscriptionAnchor, null);
});

test('fully tuned four-slot mythic recipe beats bare A/B after ALL explicit resistances', () => {
  const { primary, secondary } = stableSlots;
  const two = run({ primary, secondary });
  const four = run(stableSlots);
  assert.equal(two.dcBreakdown.estimatedFinalDc, 66);
  assert.equal(four.dcBreakdown.estimatedFinalDc, 57);
  assert.equal(four.dcBreakdown.ritualDcMod, -13);
  assert.equal(four.dcBreakdown.abTameDc, 14);
  assert.equal(four.dcBreakdown.auxCalibratedExemptDc, 36);
  assert.equal(four.dcBreakdown.auxExemptRate, 0.9);
  const { dcBreakdown: estimated } = run({ ...stableSlots, primary: item('乳香', '神话', null), secondary: item('丰收祝圣金麦', '神话', null) });
  assert.equal(estimated.abTameDc, 13);
  assert.deepEqual(estimated.materials.slice(0, 2).map((m) => [m.source, m.resistance, m.minimumResistance]), [['anchor', 18, 16], ['anchor', 18, 16]]);
});

test('uncalibrated auxiliaries affect only their own line; backlash suppresses tuning and cannot turn into a discount', () => {
  const unknownCommon = run({ ...stableSlots, medium: item('山泉活水', '普通', null) });
  const zeroCommon = run({ ...stableSlots, medium: item('山泉活水', '普通', 0) });
  assert.equal(unknownCommon.dcMod, zeroCommon.dcMod);
  assert.deepEqual(unknownCommon.dcBreakdown.auxUncalibratedSlots, []); // T1 has protocol DC+0; no exemption line is needed.

  const crossTierUnknown = run({ ...stableSlots, medium: item('山泉活水', '稀有', null) });
  assert.deepEqual(crossTierUnknown.dcBreakdown.auxUncalibratedSlots, [
    { slotKey: 'medium', slotIndex: 0, eta: 0.25, exemptPercent: 23, exemptRate: 0.23 }
  ]);
  const crossTierText = buildReactionActionText({ reaction: crossTierUnknown });
  assert.equal(crossTierText.split('[神秘学驯材与配伍]DC[').length, 2);
  assert.match(crossTierText, /全额计入材料原有 DC\+X.*再一次性减去 32.*星轨配伍 -7、主副材固有阻力驯化 -7、已标定辅媒自身免阻 -18.*最终DC保底不低于 50/);
  assert.match(crossTierText, /辅媒顺应免阻：辅料中和\[山泉活水\(稀有\)\]免计 23% 自身材料DC修正（仅将余下 77% 计入基础DC该材料项，未并入上方合并账单，仍须遵守最终DC保底）/);
  assert.doesNotMatch(crossTierText, /C 槽第|D 槽第|按阶差折算/);

  const neutral = buildReactionActionText({ reaction: run({ ...stableSlots, medium: item('山泉活水', '神话', null) }) });
  assert.match(neutral, /辅媒顺应免阻：辅料中和\[山泉活水\(神话\)\]免计 90% 自身材料DC修正（仅将余下 10% 计入基础DC该材料项，未并入上方合并账单，仍须遵守最终DC保底）/);

  // Mild non-severe conflict (0 < nonPolarScore with under-tier rare medium eta=0.25): auxExemptRate = 0.5 applies consistently
  const mildAdverseCal = run({ ...hotSlots, medium: item('山泉活水', '稀有', 4) });
  assert.equal(mildAdverseCal.dcBreakdown.tameABRate, 0);
  assert.equal(mildAdverseCal.dcBreakdown.auxExemptRate, 0.5);
  assert.equal(mildAdverseCal.dcBreakdown.auxCalibratedExemptDc, 1 + 10);
  const mildAdverseUncal = run({ ...hotSlots, medium: item('山泉活水', '稀有', null) });
  assert.deepEqual(mildAdverseUncal.dcBreakdown.auxUncalibratedSlots, [
    { slotKey: 'medium', slotIndex: 0, eta: 0.25, exemptPercent: 13, exemptRate: 0.13 }
  ]);
  assert.ok(mildAdverseUncal.dcBreakdown.backlashDc > 0);

  // Severe conflict (cooking taboo): auxExemptRate = 0, full backlash
  const taboo = run({ ...hotSlots, medium: item('山泉活水', '神话', null), catalyst: item('罪人盐') }, { discipline: 'cooking' });
  assert.equal(taboo.flags.isCookingTaboo, true);
  assert.equal(taboo.dcBreakdown.auxExemptRate, 0);
  assert.deepEqual(taboo.dcBreakdown.auxUncalibratedSlots, []);
  assert.match(buildReactionActionText({ reaction: taboo }), /一次性加上 16.*DC\[\+16\]/);
});

test('high-tier mastery, protection and law anchors are conditional and billed once', () => {
  const sunnyMythicSky = {
    ready: true, source: 'astaria-live', weatherType: 'clear',
    time: { month: 4, day: 12, period: 'noon', hour: 12 },
    location: { regionName: '北境', gateMode: 'wild' }, activeSkyOccult: [],
    ephemeris: { active: true, highlightedStars: [
      { starName: '太阳', luminary: 'sun', tier: 'primary' },
      { starName: '炽炬星', luminary: 'mars', tier: 'primary' }
    ], threeMoons: {} }
  };
  const polarFinal = run({ primary: item('日曜石'), secondary: item('熔岩火岩') },
    { craftTier: 'final', discipline: 'forging', skyContext: sunnyMythicSky });
  assert.equal(polarFinal.polarization.id, 'raging_cataclysm_sulfur');
  assert.equal(polarFinal.dcBreakdown.nonPolarScore, -2);
  assert.equal(polarFinal.dcBreakdown.backlashDc, 0);
  assert.ok(polarFinal.dcBreakdown.tameABRate > 0 && polarFinal.dcBreakdown.tameABRate <= TIER_SCALING_TABLE[5].tameABMax * 0.5);
  assert.ok(polarFinal.dcBreakdown.estimatedFinalDc >= 60 && polarFinal.dcBreakdown.estimatedFinalDc <= 70,
    'sunny mythic forging polarization should remain in specialist passable range; actual=' + polarFinal.dcBreakdown.estimatedFinalDc);
  const polar = run({ primary: item('日曜石'), secondary: item('熔岩火岩') },
    { craftTier: 'semi', discipline: 'forging', skyContext: sunnyMythicSky });
  assert.equal(polar.polarization.masteryShift, -6);
  assert.deepEqual(polar.masteryShifts, { polarization: -6, refinement: -4, critical: 0 });
  const polarizedText = buildReactionActionText({ reaction: polar });
  assert.match(polarizedText, /精益求精阈值修正：阈值额外降低 10（极端偏科 -6、半成品提纯 -4；合计只计一次，不改成功DC）/);
  assert.doesNotMatch(polarizedText, /精益求精需求额外 -2|稳态护炉契约/);
  for (const [quality, shift, reroll] of [['稀有', 0, null], ['史诗', -2, null], ['传说', -3, { rerolls: 1, trigger: 1 }], ['神话', -4, { rerolls: 1, trigger: 1 }]]) {
    const slots = Object.fromEntries(Object.entries(stableSlots).map(([slot, v]) => [slot, { ...v, quality }]));
    const final = run(slots);
    const semi = run(slots, { craftTier: 'semi' });
    assert.equal(final.volatility, 0);
    assert.equal(final.masteryShifts.refinement, 0);
    assert.equal(semi.masteryShifts.refinement, shift);
    assert.deepEqual(final.protection?.naturalOne ?? null, reroll);
    assert.equal(semi.protection?.naturalOne ?? null, null);
    assert.equal(final.protection?.normalFailureLossRate ?? null, shift ? 0.25 : null);
    assert.equal(final.inscriptionAnchor?.starName ?? null, shift ? '太阳' : null);
  }
  const full = run(stableSlots);
  const text = buildReactionActionText({ reaction: full, composed: composeBlackboxAndRiddle(full) });
  assert.match(text, /稳态护炉契约：.*常规失败投入物损耗降至 25%.*1 次星轨重骰/);
  const inscription = text.split('\n').find((line) => line.includes('微弱法则/铭文锚定'));
  assert.match(inscription, /太阳 · 祝圣恒光/);
  assert.doesNotMatch(inscription, /[0-9%]/);
  assert.equal(run(stableSlots, { skyContext: null }).inscriptionAnchor, null);
  assert.equal(run({ ...stableSlots, medium: item('山泉活水', '普通', 0) }).protection.naturalOne, null);
  assert.equal(run({ primary: item('露蜜'), secondary: item('迷迭香') }, { craftTier: 'semi' }).masteryShifts.refinement, 0);
  assert.equal(run({ primary: item('露蜜'), secondary: item('迷迭香'), catalyst: item('乳香') }, { craftTier: 'semi' }).masteryShifts.refinement, 0);
  const downgraded = run({ primary: item('日曜石', '神话'), secondary: item('露蜜', '普通') }, { craftTier: 'semi' });
  assert.equal(downgraded.effectiveQuality, '普通');
  assert.equal(downgraded.masteryShifts.refinement, 0);
  for (const name of ['丰收祝圣金麦', '荆棘冠', '灰百合']) {
    const anchored = run({ primary: item(name), secondary: item('日曜石'), medium: item('山泉活水') }, { skyContext: sunnyMythicSky });
    assert.equal(anchored.inscriptionAnchor?.starName, '太阳', name + ' primary star should anchor when secondary star appears first');
  }
  for (const name of ['海珀', '磁石']) {
    const watchAnchored = run({ primary: item(name), secondary: item('白垩'), medium: item('山泉活水') }, {
      skyContext: { ...sunnyMythicSky, time: { ...sunnyMythicSky.time, period: 'dusk', hour: 18 },
        activeSkyOccult: [{ source: 'phenology', name: '守望星相应', essenceHead: '守望',
          stars: [{ starName: '守望星', luminary: 'saturn', tier: 'primary' }] }],
        ephemeris: { ...sunnyMythicSky.ephemeris,
          highlightedStars: [{ starName: '守望星', luminary: 'saturn', tier: 'primary' }] } }
    });
    assert.equal(watchAnchored.inscriptionAnchor?.starName, '守望星', name + ' primary star should anchor under a matching visible sky');
  }
  const abyssSky = { ...sunnyMythicSky, time: { ...sunnyMythicSky.time, period: 'night', hour: 23 },
    ephemeris: { ...sunnyMythicSky.ephemeris, highlightedStars: [{ starName: '渊瞳星', luminary: 'saturn', tier: 'primary' }] } };
  const abyssAnchor = run({ primary: item('腐败诅咒黑麦'), secondary: item('暗影颠茄'), medium: item('温银天泪') }, { skyContext: abyssSky });
  assert.equal(abyssAnchor.inscriptionAnchor?.starName, '渊瞳星');
  const duskSnowSky = {
    ready: true, source: 'astaria-live', weatherType: 'snow',
    time: { month: 11, day: 18, period: 'dusk', hour: 18 },
    location: { regionName: '霜语要塞', gateMode: 'wild' }, activeSkyOccult: [],
    ephemeris: { active: true, highlightedStars: [{ starName: '守望星', luminary: 'saturn', tier: 'primary' }], threeMoons: {} }
  };
  for (const name of ['海珀', '磁石']) {
    const watchAnchored = run({ primary: item(name), secondary: item('白垩'), medium: item('山泉活水') }, { skyContext: duskSnowSky });
    assert.equal(watchAnchored.inscriptionAnchor?.starName, '守望星', name + ' should anchor 守望星 under dusk snow');
  }
  const nightFogSky = {
    ready: true, source: 'astaria-live', weatherType: 'fog',
    time: { month: 10, day: 8, period: 'night', hour: 23 },
    location: { regionName: '悲鸣沼泽', gateMode: 'wild' }, activeSkyOccult: [],
    ephemeris: { active: true, highlightedStars: [{ starName: '渊瞳星', luminary: 'saturn', tier: 'primary' }], threeMoons: {} }
  };
  const abyssAnchored = run({ primary: item('腐败诅咒黑麦'), secondary: item('暗影颠茄'), medium: item('温银天泪') }, { skyContext: nightFogSky });
  assert.equal(abyssAnchored.inscriptionAnchor?.starName, '渊瞳星');
  const negativeResistance = run({ primary: item('乳香', '神话', -12), secondary: item('丰收祝圣金麦', '神话', -4) });
  assert.deepEqual(negativeResistance.dcBreakdown.materials.slice(0, 2).map((m) => [m.resistance, m.minimumResistance]), [[0, 0], [0, 0]]);
  assert.equal(negativeResistance.dcBreakdown.estimatedFinalDc, 50);
  const { computeSilentLossProfile } = require('../src/core/reactionOperators');
  const loss = computeSilentLossProfile({ effectiveActorTier: 7, targetQualityTier: 6, entries: [] });
  assert.equal(loss.breakdown.deltaTier, -12);
});