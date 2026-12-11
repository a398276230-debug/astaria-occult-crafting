'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  getStarInfo,
  computeTriPrimaFromStars,
  getDisciplineShell,
  resolveCraftTechnique
} = require('../src/core/occultLexicon.js');
const {
  evaluateCraftingReaction,
  computeSilentLossProfile,
  resolveVolatilityProfile,
  resolvePhaseMetaForDiscipline,
  VOLATILITY_PROFILES_BY_DISCIPLINE
} = require('../src/core/reactionOperators.js');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer.js');
const { buildReactionActionText } = require('../src/core/actionTextBuilder.js');

const DISCIPLINES = ['alchemy', 'forging', 'cooking', 'tailoring'];
const NON_ALCHEMY = ['forging', 'cooking', 'tailoring'];

// Alchemy-only vocabulary that must never leak into the other three crafts.
const ALCHEMY_ONLY_WORDS = ['釜', '炉压', '药性', '溶媒', '炼金', '坩埚', '汞桥', '药液'];

function starSlot(starName, baseId) {
  const st = getStarInfo(starName);
  const derived = computeTriPrimaFromStars([st]);
  return {
    stackId: 'stack:' + baseId,
    baseProfileId: 'star:' + baseId,
    displayName: starName + '结晶',
    quality: '优良',
    quantity: 5,
    useQty: 1,
    profile: {
      id: 'star:' + baseId,
      name: starName + '结晶',
      domain: 'material',
      category: '材料',
      stars: [{ starName: st.starName, luminary: st.luminary, tier: st.tier }],
      triPrima: derived.triPrima,
      field: derived.field,
      aliases: []
    }
  };
}

const SKY = {
  ready: true,
  source: 'standalone-fallback',
  time: { month: 11, day: 15, period: 'night' },
  location: { regionName: '诺斯加德', gateMode: 'wild' },
  activeSkyOccult: [],
  ephemeris: { active: true, threeMoons: {}, highlightedStars: [] }
};

function buildSample(disciplineId, techniqueId) {
  const slots = {
    primary: [starSlot('炽炬星', 'A1')],
    secondary: [starSlot('白极星', 'B1')],
    medium: [],
    catalyst: []
  };
  const reaction = evaluateCraftingReaction({
    discipline: disciplineId,
    craftTier: 'final',
    slots,
    skyContext: SKY,
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    actorStats: null,
    actorGrimoire: null
  });
  const composed = composeBlackboxAndRiddle(reaction, { craftTechnique: techniqueId });
  const actionText = buildReactionActionText({
    reaction,
    composed,
    skyContext: SKY,
    targetName: '测试器',
    craftTechnique: techniqueId
  });
  return { reaction, composed, actionText };
}

test('锻造 / 烹饪 / 裁缝的黑箱、签文与行动文本零炼金串台', () => {
  const samples = {};
  for (const id of DISCIPLINES) {
    samples[id] = buildSample(id, resolveCraftTechnique(id).id);
  }

  // Sanity: the alchemy baseline really does carry alchemy vocabulary (assertion is meaningful)
  const alchemyBlob = JSON.stringify(samples.alchemy);
  assert.ok(
    ALCHEMY_ONLY_WORDS.some((w) => alchemyBlob.includes(w)),
    '炼金基线应包含炼金专属词汇，否则本断言失去意义'
  );

  for (const id of NON_ALCHEMY) {
    const blob = JSON.stringify({
      blackbox: samples[id].composed.blackbox,
      riddle: samples[id].composed.riddle,
      actionText: samples[id].actionText,
      operators: samples[id].reaction.allModifiers
    });
    for (const word of ALCHEMY_ONLY_WORDS) {
      assert.equal(
        blob.includes(word),
        false,
        id + ' 输出中不得出现炼金专属词「' + word + '」'
      );
    }
  }
});

test('四行业波动率档位 / 相变命名 / 感官描述互不相同', () => {
  const volLabels = new Set();
  const phaseNames = new Set();
  const sensoryTexts = new Set();

  for (const id of DISCIPLINES) {
    const { reaction, composed } = buildSample(id, resolveCraftTechnique(id).id);
    const volLabel = reaction.volatilityProfile.label;
    const phaseName = reaction.mutationMeta.name;
    const sensory = composed.blackbox.sensoryVisual;

    volLabels.add(volLabel);
    phaseNames.add(phaseName);
    sensoryTexts.add(sensory);

    // 紧绷险炉 只属于炼金
    if (id !== 'alchemy') {
      assert.notEqual(volLabel, '紧绷险炉', id + ' 不得复用炼金的「紧绷险炉」');
      assert.notEqual(volLabel, '狂躁险炉', id + ' 不得复用炼金的「狂躁险炉」');
    }
  }

  assert.equal(volLabels.size, DISCIPLINES.length, '四行业波动率档位文案必须互不相同');
  assert.equal(phaseNames.size, DISCIPLINES.length, '四行业相变命名必须互不相同');
  assert.equal(sensoryTexts.size, DISCIPLINES.length, '四行业感官描述必须互不相同');
});

test('工艺二元轻开关：四行业各自的左右档语义、图标与行动文本行', () => {
  for (const id of DISCIPLINES) {
    const shell = getDisciplineShell(id);
    const sw = shell.techniqueSwitch;
    assert.ok(sw, id + ' 必须提供 techniqueSwitch');
    assert.equal(sw.left.id !== sw.right.id, true, id + ' 左右档 id 必须不同');
    assert.equal(sw.left.icon !== sw.right.icon, true, id + ' 左右档图标必须不同');

    const leftTech = resolveCraftTechnique(id);
    assert.equal(leftTech.id, sw.left.id, id + ' 默认应落在左档');
    const rightTech = resolveCraftTechnique(id, sw.right.id);
    assert.equal(rightTech.id, sw.right.id, id + ' 显式指定右档应生效');

    const leftText = buildSample(id, sw.left.id).actionText;
    const rightText = buildSample(id, sw.right.id).actionText;

    const expectedLeft = '- ' + sw.actionLineTitle + '：' + sw.left.actionText;
    const expectedRight = '- ' + sw.actionLineTitle + '：' + sw.right.actionText;
    assert.ok(leftText.includes(expectedLeft), id + ' 行动文本应写入左档工艺行：' + expectedLeft);
    assert.ok(rightText.includes(expectedRight), id + ' 行动文本应写入右档工艺行：' + expectedRight);
    assert.notEqual(leftText, rightText, id + ' 切换工艺档位必须改变行动文本');
  }
});

test('四行业壳层标签（研/熔/切/纺、槽位短名、图纸簿、黑箱标题）互不串台', () => {
  const prepLabels = new Set();
  const orbLabels = new Set();
  const pillLabels = new Set();
  const windowTitles = new Set();

  for (const id of DISCIPLINES) {
    const shell = getDisciplineShell(id);
    prepLabels.add(shell.prepMicroLabel);
    pillLabels.add(shell.grimoirePillLabel);
    windowTitles.add(shell.blackboxWindowTitle);
    for (const key of ['primary', 'secondary', 'medium', 'catalyst']) {
      orbLabels.add(shell.slots[key].orbLabel);
    }

    if (id !== 'alchemy') {
      const shellBlob = JSON.stringify({
        prep: shell.prepMicroLabel,
        pill: shell.grimoirePillLabel,
        self: shell.selfRecipeLabel,
        window: shell.blackboxWindowTitle,
        inspector: shell.inspectorBlackboxTitle,
        thermo: shell.thermoHintTitle,
        vol: shell.volHintTitle,
        band: shell.goldenBandTitle,
        tri: shell.triPrimaSub,
        orb: ['primary', 'secondary', 'medium', 'catalyst'].map((k) => shell.slots[k].orbLabel)
      });
      for (const word of ALCHEMY_ONLY_WORDS) {
        assert.equal(shellBlob.includes(word), false, id + ' 壳层标签不得出现炼金专属词「' + word + '」');
      }
    }
  }

  assert.equal(prepLabels.size, 4, '四行业前道微按钮字必须互不相同（研/熔/切/纺）');
  assert.equal(pillLabels.size, 4, '四行业图纸簿按钮文案必须互不相同');
  assert.equal(windowTitles.size, 4, '四行业黑箱视窗标题必须互不相同');
  assert.equal(orbLabels.size, 16, '四槽 × 四行业的收起态短标签必须全部互不相同');
});

test('5 档品相前缀与感官文案按行业差异化', () => {
  for (const tierSpec of [
    { name: 'S', craftLossDelta: -30 },
    { name: 'D', craftLossDelta: 50 }
  ]) {
    const prefixes = new Set();
    const sensories = new Set();

    for (const id of DISCIPLINES) {
      const profile = computeSilentLossProfile({
        disciplineId: id,
        targetQualityTier: 3,
        effectiveActorTier: 3,
        entries: [],
        actorGrimoire: null,
        skyLossDelta: 0,
        craftLossDelta: tierSpec.craftLossDelta
      });
      assert.equal(profile.tier, tierSpec.name, id + ' 应落在 ' + tierSpec.name + ' 档');
      prefixes.add(profile.prefix);
      sensories.add(profile.sensory);
      if (id !== 'alchemy') {
        for (const word of ALCHEMY_ONLY_WORDS) {
          assert.equal(profile.sensory.includes(word), false, id + ' 品相感官不得出现炼金专属词「' + word + '」');
        }
      }
    }

    assert.equal(prefixes.size, 4, tierSpec.name + ' 档四行业品相前缀必须互不相同');
    assert.equal(sensories.size, 4, tierSpec.name + ' 档四行业品相感官文案必须互不相同');
  }
});

test('波动率与相变字典：非炼金行业不得回落到炼金措辞', () => {
  for (const id of NON_ALCHEMY) {
    const dict = VOLATILITY_PROFILES_BY_DISCIPLINE[id];
    assert.ok(dict, id + ' 必须拥有独立波动率字典');
    assert.notEqual(dict.tense.label, VOLATILITY_PROFILES_BY_DISCIPLINE.alchemy.tense.label);
    assert.notEqual(dict.critical.label, VOLATILITY_PROFILES_BY_DISCIPLINE.alchemy.critical.label);

    for (const level of [0, 1, 2, 4]) {
      const prof = resolveVolatilityProfile(level, id);
      assert.notEqual(prof.label, resolveVolatilityProfile(level, 'alchemy').label, id + ' 波动率文案不得与炼金相同');
    }

    for (const kind of ['CONJUNCTION', 'SUBLIMATION', 'CALCINATION', 'DISSOLUTION', 'FERMENTATION', 'DISTILLATION', 'COAGULATION', 'PROJECTION', 'PLAIN']) {
      const meta = resolvePhaseMetaForDiscipline(kind, id);
      const alchemyMeta = resolvePhaseMetaForDiscipline(kind, 'alchemy');
      assert.notEqual(meta.name, alchemyMeta.name, id + ' 相变名 ' + kind + ' 不得与炼金相同');
      assert.notEqual(meta.motif, alchemyMeta.motif, id + ' 相变母题 ' + kind + ' 不得与炼金相同');
    }
  }
});

test('冠名前缀加成指导：空泛、零具体数值、四行业通用且随品相档位变化', () => {
  const BANNED_TOKENS = ['攻击力', '防御力', '生命', '法力', '伤害', '护甲', '暴击', '%', '％', '+', '点'];
  const guidanceLineHead = '- 冠名前缀加成指导（空泛倾向，不写具体数值，适配任何成品类型）：';

  const tierSpecs = [
    { name: 'S', craftLossDelta: -30, expectPrefix: true },
    { name: 'A', craftLossDelta: -10, expectPrefix: true },
    { name: 'B', craftLossDelta: 0, expectPrefix: false },
    { name: 'C', craftLossDelta: 20, expectPrefix: true },
    { name: 'D', craftLossDelta: 50, expectPrefix: true }
  ];

  const baseSample = buildSample('alchemy', resolveCraftTechnique('alchemy').id);

  for (const spec of tierSpecs) {
    const guidanceSet = new Set();

    for (const id of DISCIPLINES) {
      const profile = computeSilentLossProfile({
        disciplineId: id,
        targetQualityTier: 3,
        effectiveActorTier: 3,
        entries: [],
        actorGrimoire: null,
        skyLossDelta: 0,
        craftLossDelta: spec.craftLossDelta
      });
      assert.equal(profile.tier, spec.name, id + ' 应落在 ' + spec.name + ' 档');
      assert.equal(Boolean(profile.prefix), spec.expectPrefix, id + ' ' + spec.name + ' 档前缀有无不符');
      assert.equal(Boolean(profile.bonusGuidance), spec.expectPrefix, id + ' ' + spec.name + ' 档加成指导有无不符');
      guidanceSet.add(profile.bonusGuidance);

      if (profile.bonusGuidance) {
        for (const token of BANNED_TOKENS) {
          assert.equal(
            profile.bonusGuidance.includes(token),
            false,
            id + ' ' + spec.name + ' 档加成指导不得出现具体数值/属性词「' + token + '」'
          );
        }
        assert.equal(/\d/.test(profile.bonusGuidance), false, id + ' ' + spec.name + ' 档加成指导不得含阿拉伯数字');
      }

      // The guidance must actually reach the emitted action text
      const fakeReaction = Object.assign({}, baseSample.reaction, { silentLoss: profile });
      const text = buildReactionActionText({
        reaction: fakeReaction,
        composed: baseSample.composed,
        skyContext: SKY,
        targetName: '测试器',
        craftTechnique: resolveCraftTechnique(id).id
      });
      if (profile.bonusGuidance) {
        assert.ok(
          text.includes(guidanceLineHead + profile.bonusGuidance),
          id + ' ' + spec.name + ' 档行动文本应写入冠名前缀加成指导'
        );
      } else {
        assert.equal(text.includes(guidanceLineHead), false, id + ' ' + spec.name + ' 档无前缀时不应输出加成指导行');
      }
    }

    // Applicability: identical wording across all four crafts
    assert.equal(guidanceSet.size, 1, spec.name + ' 档加成指导必须在四行业间完全一致以保证通用性');
  }
});
