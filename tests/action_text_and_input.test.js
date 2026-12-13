'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { BUILTIN_OCCULT_CATALOG } = require('../src/core/occultLexicon.js');
const { applyPreprocessTransform } = require('../src/core/preprocessEngine.js');
const { evaluateCraftingReaction } = require('../src/core/reactionOperators.js');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer.js');
const {
  AUTO_TARGET_NAME_TOKEN,
  buildReactionActionText,
  buildPreprocessActionText,
  DEFAULT_CUSTOM_PROMPT_TEMPLATE
} = require('../src/core/actionTextBuilder.js');
const { recordCraftAttempt, findVerifiedSelfRecipe } = require('../src/core/grimoireEngine.js');
const { loadAocPrefs, saveAocPrefs } = require('../src/bridge/hostBridge.js');
const { createOccultWorldProvider, sanitizeCatalogImageUrl, readLiveCatalog } = require('../src/bridge/astariaProvider.js');
const { writeTextToChatInput } = require('../src/bridge/chatInputWriter.js');

function slotOf(name, quality) {
  const profile = BUILTIN_OCCULT_CATALOG.find((x) => x.name === name);
  return { displayName: profile.name, quality: quality || '优良', useQty: 1, profile };
}

test('Action text conforms to Template A & B, forbids fabricated <action_info> and forbids numeric stat buffs', () => {
  const prepLotus = applyPreprocessTransform(slotOf('望他莲', '优良'), 'distill', 'alchemy', 1);
  const sky = {
    ready: true,
    source: 'astaria-live',
    time: { month: 11, day: 15, period: 'night' },
    location: { regionName: '诺斯加德', gateMode: 'wild' },
    activeSkyOccult: [],
    ephemeris: {
      active: true,
      threeMoons: {
        silverMoon: { visible: true, phaseText: '银月满辉', tidalStrength: 2 }
      },
      highlightedStars: [{ starName: '银月', luminary: 'saturn', tier: 'secondary' }]
    }
  };

  const reaction = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    skyContext: sky,
    slots: {
      primary: slotOf('六角霜花', '优良'),
      secondary: prepLotus,
      medium: slotOf('山泉活水', '普通')
    }
  });
  const composed = composeBlackboxAndRiddle(reaction);
  const textA = buildReactionActionText({
    reaction,
    composed,
    skyContext: sky,
    targetName: '镜霜隐息露'
  });

  assert.match(textA, /^【发起生产制作】/);
  assert.match(textA, /炼金（智力） · 成品/);
  assert.match(textA, /前道处理：先将\[望他莲×1\]/);
  assert.match(textA, /原版品质基准DC：优良品质基准值 10（保持原值/);
  assert.match(textA, /神秘学配伍DC修正：DC (?:-?\d+|±0|\+\d+)/);
  assert.match(textA, /最终DC保底不低于 7；不足则按该保底结算/);
  assert.match(textA, /釜中征兆与成器叙事方向/);
  // Must NEVER fabricate <action_info> or concrete stat numbers
  assert.doesNotMatch(textA, /<action_info>/i);
  assert.doesNotMatch(composed.riddle.fullText, /[+-]\s*\d+\s*[%％点]/);
  assert.doesNotMatch(composed.riddle.fullText, /\b\d*d\d+\b/i);
  // Blackbox sensory text must NOT expose numeric checkBonus or DC deltas or lossScore
  const bbBlob = [
    composed.blackbox.sensoryVisual,
    composed.blackbox.balanceHint,
    composed.blackbox.skyWhisper,
    composed.blackbox.lossSensory,
    ...composed.blackbox.fragments
  ].join(' ');
  assert.doesNotMatch(bbBlob, /(?:DC|检定|损耗)\s*[+-]?\d+/i);
  assert.match(composed.blackbox.skyWhisper, /顺服/);

  // Template B: Pure basic preprocessing
  const textB = buildPreprocessActionText({
    discipline: 'alchemy',
    preprocessedItem: applyPreprocessTransform(slotOf('迷迭香', '普通'), 'grind', 'alchemy', 2)
  });
  assert.match(textB, /基础加工（无需图纸与检定）/);
  assert.match(textB, /迷迭香\(普通\)\]×2/);
  assert.match(textB, /迷迭香药粉/);
  assert.doesNotMatch(textB, /<action_info>/i);
});

test('Chat input writer protects non-empty draft and dispatches bubbling input + change events', async () => {
  const firedEvents = [];
  class FakeEvent {
    constructor(type, init) {
      this.type = type;
      this.bubbles = Boolean(init && init.bubbles);
    }
  }
  const fakeTextarea = {
    tagName: 'TEXTAREA',
    value: '玩家手写草稿：',
    focused: false,
    selStart: 0,
    selEnd: 0,
    dispatchEvent(ev) {
      firedEvents.push({ type: ev.type, bubbles: ev.bubbles });
      return true;
    },
    focus() {
      this.focused = true;
    },
    setSelectionRange(a, b) {
      this.selStart = a;
      this.selEnd = b;
    }
  };
  const fakeWin = {
    Event: FakeEvent,
    document: {
      querySelector(sel) {
        return sel === '#send_textarea' ? fakeTextarea : null;
      }
    }
  };
  fakeWin.top = fakeWin;

  // 1. auto mode on non-empty textarea MUST NOT overwrite
  const resGuard = await writeTextToChatInput('【发起生产制作】测试', { mode: 'auto', win: fakeWin });
  assert.equal(resGuard.ok, false);
  assert.equal(resGuard.status, 'needs-confirm');
  assert.equal(fakeTextarea.value, '玩家手写草稿：');
  assert.equal(firedEvents.length, 0);

  // 2. append mode preserves existing draft and fires bubbling input + change
  const resAppend = await writeTextToChatInput('【发起生产制作】测试', { mode: 'append', win: fakeWin });
  assert.equal(resAppend.ok, true);
  assert.equal(resAppend.status, 'written');
  assert.equal(resAppend.modeUsed, 'append');
  assert.match(fakeTextarea.value, /^玩家手写草稿：\n\n【发起生产制作】测试$/);
  assert.deepEqual(firedEvents, [
    { type: 'input', bubbles: true },
    { type: 'change', bubbles: true }
  ]);
  assert.equal(fakeTextarea.focused, true);

  // 3. replace mode replaces content and fires events again
  firedEvents.length = 0;
  const resReplace = await writeTextToChatInput('【新文本】', { mode: 'replace', win: fakeWin });
  assert.equal(resReplace.ok, true);
  assert.equal(fakeTextarea.value, '【新文本】');
  assert.deepEqual(firedEvents, [
    { type: 'input', bubbles: true },
    { type: 'change', bubbles: true }
  ]);
});

test('AstariaProvider works seamlessly in both live AstariaWeather mode and standalone fallback mode', () => {
  // Standalone fallback (no AstariaWeather global)
  const offlineWin = { document: {} };
  offlineWin.top = offlineWin;
  const offlineProv = createOccultWorldProvider(offlineWin, 'none');
  assert.equal(offlineProv.mode, 'standalone-fallback');
  assert.ok(offlineProv.listOccultCatalog().length >= 80);
  assert.equal(offlineProv.getSkyContext().source, 'standalone-fallback');
  offlineProv.setManualSkyPreset('silver-moon');
  assert.equal(offlineProv.getSkyContext().ephemeris.threeMoons.silverMoon.tidalStrength, 2);
  offlineProv.destroy();

  // Live AstariaWeather mode
  const liveWin = {
    document: {},
    AstariaWeather: {
      isReady: true,
      api: {
        store: {
          getSnapshot() {
            return {
              environment: {
                time: { month: 11, day: 15, periodId: 'night' },
                location: { raw: '霜语要塞', isOutdoor: true },
                weather: { label: '暴风雪' },
                axes: { celsius: -18 },
                ecology: { gateMode: 'wild' },
                celestial: {
                  silverMoon: { label: '银月满月', illum: 96 },
                  redMoon: { label: '残月', illum: 20 },
                  blueMoon: { label: '魔潮', illum: 92, manaTide: true }
                }
              },
              globalPhenomena: []
            };
          },
          subscribe() { return () => {}; }
        },
        environment: {
          getCurrentView() { return null; },
          getCurrentEphemeris() {
            return {
              active: true,
              items: [{ name: '白极星', detail: '土曜主星高悬' }]
            };
          }
        },
        domains: {
          getCatalog(id) {
            if (id === 'material') return { all: [] };
            if (id === 'weather') return { byName: {} };
            return null;
          }
        }
      }
    }
  };
  liveWin.top = liveWin;

  const liveProv = createOccultWorldProvider(liveWin);
  assert.equal(liveProv.mode, 'astaria-live');
  const sky = liveProv.getSkyContext();
  assert.equal(sky.source, 'astaria-live');
  assert.equal(sky.location.regionName, '霜语要塞');
  assert.equal(sky.ephemeris.threeMoons.silverMoon.tidalStrength, 2);
  assert.equal(sky.ephemeris.threeMoons.cyanMoon.tidalStrength, 2);
  assert.equal(sky.activeSkyOccult[0].extremeTag, 'blizzard');
  liveProv.destroy();
});

test('Four-discipline shells customize slot prefixes and action text headings while preserving MVU anchors', () => {
  const cases = [
    {
      disc: 'forging',
      expectPrefix: /器胚主材\[熔岩火岩\(优良\)\]×1 \+ 骨架副材\[黑铅与铅白\(优良\)\]×1/,
      expectHeading: /砧火征兆与成器叙事方向/
    },
    {
      disc: 'cooking',
      expectPrefix: /主食材\(主材\)\[熔岩火岩\(优良\)\]×1 \+ 配膳副材\[黑铅与铅白\(优良\)\]×1/,
      expectHeading: /锅气征兆与成肴叙事方向/
    },
    {
      disc: 'tailoring',
      expectPrefix: /主料\(主材\)\[熔岩火岩\(优良\)\]×1 \+ 里衬副材\[黑铅与铅白\(优良\)\]×1/,
      expectHeading: /梭影征兆与成衣叙事方向/
    }
  ];
  for (const tc of cases) {
    const reaction = evaluateCraftingReaction({
      discipline: tc.disc,
      craftTier: 'final',
      targetQuality: '优良',
      slots: {
        primary: slotOf('熔岩火岩', '优良'),
        secondary: slotOf('黑铅与铅白', '优良')
      }
    });
    const composed = composeBlackboxAndRiddle(reaction);
    const text = buildReactionActionText({ reaction, composed, targetName: '测试造物' });
    assert.match(text, tc.expectPrefix, tc.disc + ' slot prefix mismatch');
    assert.match(text, tc.expectHeading, tc.disc + ' heading mismatch');
  }
});

test('AstariaProvider merges creature/plant/material catalogs, sanitizes https?:// imageUrls, and inherits creature artwork', () => {
  assert.equal(sanitizeCatalogImageUrl('https://cdn.example.com/a.webp'), 'https://cdn.example.com/a.webp');
  assert.equal(sanitizeCatalogImageUrl('http://img.test/p.png'), 'http://img.test/p.png');
  assert.equal(sanitizeCatalogImageUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeCatalogImageUrl('data:image/svg+xml;base64,abc'), null);
  assert.equal(sanitizeCatalogImageUrl('relative/path.png'), null);

  const mockApi = {
    domains: {
      getCatalog(id) {
        if (id === 'material') {
          return {
            all: [
              { name: '六角霜花', imageUrl: 'https://cdn.example.com/frostflower.png', occultProperty: '凝晶 · 霜花与冬华（对应土曜次级·银月与月曜次级·月坠）' },
              { name: '熔岩火岩', imageUrl: 'javascript:evil()' }
            ]
          };
        }
        if (id === 'creature') {
          return {
            all: [
              { name: '深海蛇妖', imageUrl: 'https://cdn.example.com/serpent.webp' },
              { name: '望他莲', subkind: 'plant', imageUrl: 'https://cdn.example.com/lotus.webp', occultProperty: '遗忘 · 清冷与镜面（对应土曜次级·银月与月曜·双子星）' }
            ]
          };
        }
        return null;
      }
    }
  };

  const merged = readLiveCatalog(mockApi);
  const frost = merged.find((x) => x.name === '六角霜花');
  const lava = merged.find((x) => x.name === '熔岩火岩');
  const lotus = merged.find((x) => x.name === '望他莲');
  const scale = merged.find((x) => x.name === '蛇妖深海鳞');

  assert.equal(frost.imageUrl, 'https://cdn.example.com/frostflower.png');
  assert.equal(lava.imageUrl, null);
  assert.equal(lotus.imageUrl, 'https://cdn.example.com/lotus.webp');
  assert.equal(scale.imageUrl, 'https://cdn.example.com/serpent.webp');
});

test('Classic restrained riddle is default and optional customPrompt supports append/replace modes with placeholders', () => {
  const reaction = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    slots: {
      primary: slotOf('熔岩火岩', '优良'),
      secondary: slotOf('六角霜花', '优良'),
      medium: slotOf('山泉活水', '普通')
    }
  });
  const composed = composeBlackboxAndRiddle(reaction);

  // Default: restored classic restrained riddle (no verbose 4-phase outline)
  const defaultText = buildReactionActionText({ reaction, composed, targetName: '冰火调和露' });
  assert.match(defaultText, /「柔润灵媒化作桥梁托住冰火两极，釜中浮起半澄半炽的双色光环，静极而生威；气机向【.+】缓缓收束/);
  assert.doesNotMatch(defaultText, /秘仪演进脉络|感官与成器意象种子|自定义叙事提示/);

  const editableDefault = buildReactionActionText({
    reaction,
    composed,
    targetName: '冰火调和露',
    customPromptEnabled: true,
    customPromptMode: 'replace',
    customPromptText: DEFAULT_CUSTOM_PROMPT_TEMPLATE
  });
  assert.match(editableDefault, /「柔润灵媒化作桥梁托住冰火两极/);
  assert.match(editableDefault, /d20检定与<品质效果限定规则>/);

  // Append mode with placeholders (both {{加值}} legacy alias and {{DC修正}} map to DC -n)
  const appended = buildReactionActionText({
    reaction,
    composed,
    targetName: '冰火调和露',
    customPromptEnabled: true,
    customPromptMode: 'append',
    customPromptText: '侧重{{行业}}的静默留白感，目标《{{目标}}》（{{品质}}，{{加值}} / {{DC修正}}）'
  });
  assert.match(appended, /「柔润灵媒化作桥梁托住冰火两极/);
  assert.match(appended, /- 自定义叙事提示：侧重炼金的静默留白感，目标《冰火调和露》（优良，DC -\d+ \/ DC -\d+）/);

  // Replace mode with {{征兆}} placeholder
  const replaced = buildReactionActionText({
    reaction,
    composed,
    targetName: '冰火调和露',
    customPromptEnabled: true,
    customPromptMode: 'replace',
    customPromptText: '自定义极简签文：{{目标}}｜{{征兆}}'
  });
  assert.match(replaced, /自定义极简签文：冰火调和露｜「柔润灵媒化作桥梁托住冰火两极/);
  assert.doesNotMatch(replaced, /- 自定义叙事提示：/);

  // Alchemy solvent (water vs oil) reflected in action text & oil visual sensory
  const oilText = buildReactionActionText({
    reaction,
    composed: composeBlackboxAndRiddle(reaction, { alchemySolvent: 'oil' }),
    targetName: '赤金秘油',
    alchemySolvent: 'oil'
  });
  assert.match(oilText, /- 炼金溶媒：油相（秘油 \/ 脂膏溶媒）/);

  const waterText = buildReactionActionText({
    reaction,
    composed,
    targetName: '冰火澄露',
    alchemySolvent: 'water'
  });
  assert.match(waterText, /- 炼金溶媒：水相（澄露 \/ 精馏溶媒）/);
});

test('Auto-target-name toggle outputs {请按照所投材料自拟名字}, interpolates {{目标}}, persists prefs, and keeps grimoire clean', () => {
  assert.equal(AUTO_TARGET_NAME_TOKEN, '{请按照所投材料自拟名字}');

  const slots = {
    primary: slotOf('熔岩火岩', '优良'),
    secondary: slotOf('六角霜花', '优良'),
    medium: slotOf('山泉活水', '普通')
  };
  const reaction = evaluateCraftingReaction({
    discipline: 'alchemy',
    craftTier: 'final',
    targetQuality: '优良',
    hasVerifiedSelfRecipe: true,
    slots
  });
  const composed = composeBlackboxAndRiddle(reaction);

  // Even if targetName still holds an old manual draft or reaction had hasVerifiedSelfRecipe=true,
  // autoTargetName=true must output {请按照所投材料自拟名字} and never claim a verified recipe named 《{请按照所投材料自拟名字}》
  const text = buildReactionActionText({
    reaction,
    composed,
    targetName: '旧草稿名字',
    autoTargetName: true,
    customPromptEnabled: true,
    customPromptMode: 'append',
    customPromptText: '命名交接校验：{{目标}}'
  });
  assert.match(text, /（目标：{请按照所投材料自拟名字} ×1｜目标品质：优良｜无图纸单件）/);
  assert.doesNotMatch(text, /旧草稿名字/);
  assert.doesNotMatch(text, /《{请按照所投材料自拟名字}》/);
  assert.match(text, /- 自定义叙事提示：命名交接校验：{请按照所投材料自拟名字}/);

  // Grimoire: increments material proficiency counts normally, but refuses to archive or match {请按照所投材料自拟名字}
  let grim = recordCraftAttempt(null, {
    actorKey: '赛琳娜',
    discipline: 'alchemy',
    craftTier: 'final',
    targetName: '旧草稿名字',
    autoTargetName: true,
    targetQuality: '优良',
    slots
  });
  assert.equal(grim.recipes.length, 0, 'autoTargetName=true must not create a self-recipe entry');
  assert.ok(Object.keys(grim.materialCounts).length >= 3, 'material proficiency must still increment');

  grim = recordCraftAttempt(grim, {
    actorKey: '赛琳娜',
    discipline: 'alchemy',
    craftTier: 'final',
    targetName: '{请按照所投材料自拟名字}',
    autoTargetName: false,
    targetQuality: '优良',
    slots
  });
  assert.equal(grim.recipes.length, 0, 'literal {请按照所投材料自拟名字} token must never enter grimoire');

  // Seed a verified self-recipe with identical slot signature and verify findVerifiedSelfRecipe returns null when autoTargetName=true
  let namedGrim = recordCraftAttempt(grim, {
    actorKey: '赛琳娜',
    discipline: 'alchemy',
    craftTier: 'final',
    targetName: '霜火澄露',
    artisanTier: 3,
    slots
  });
  namedGrim = recordCraftAttempt(namedGrim, {
    actorKey: '赛琳娜',
    discipline: 'alchemy',
    craftTier: 'final',
    targetName: '霜火澄露',
    artisanTier: 3,
    slots
  });
  assert.equal(namedGrim.recipes[0].status, 'verified');
  assert.ok(findVerifiedSelfRecipe(namedGrim, { discipline: 'alchemy', slots, autoTargetName: false }));
  assert.equal(findVerifiedSelfRecipe(namedGrim, { discipline: 'alchemy', slots, autoTargetName: true }), null);

  // Prefs persistence round-trip
  const store = new Map();
  const fakeWin = {
    localStorage: {
      getItem: (k) => (store.has(k) ? store.get(k) : null),
      setItem: (k, v) => store.set(k, String(v))
    }
  };
  assert.equal(loadAocPrefs(fakeWin).autoTargetName, false);
  saveAocPrefs({ autoTargetName: true }, fakeWin);
  assert.equal(loadAocPrefs(fakeWin).autoTargetName, true);
});
