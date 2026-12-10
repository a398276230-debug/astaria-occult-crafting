'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const { BUILTIN_OCCULT_CATALOG } = require('../src/core/occultLexicon.js');
const { applyPreprocessTransform } = require('../src/core/preprocessEngine.js');
const { evaluateCraftingReaction } = require('../src/core/reactionOperators.js');
const { composeBlackboxAndRiddle } = require('../src/core/riddleComposer.js');
const { buildReactionActionText, buildPreprocessActionText } = require('../src/core/actionTextBuilder.js');
const { createOccultWorldProvider } = require('../src/bridge/astariaProvider.js');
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
  assert.match(textA, /原版基准DC：保持不变（优良品质基准 DC 10）/);
  assert.match(textA, /神秘学调剂检定加值：\+\d+/);
  assert.doesNotMatch(textA, /修正后等效|神秘学调剂DC修正|DC\s*-\d+/);
  assert.match(textA, /釜中征兆与成器叙事方向/);
  // Must NEVER fabricate <action_info> or concrete stat numbers
  assert.doesNotMatch(textA, /<action_info>/i);
  assert.doesNotMatch(composed.riddle.fullText, /[+-]\s*\d+\s*[%％点]/);
  assert.doesNotMatch(composed.riddle.fullText, /\b\d*d\d+\b/i);
  // Blackbox sensory text must NOT expose numeric checkBonus or DC deltas
  const bbBlob = [
    composed.blackbox.sensoryVisual,
    composed.blackbox.balanceHint,
    composed.blackbox.skyWhisper,
    ...composed.blackbox.fragments
  ].join(' ');
  assert.doesNotMatch(bbBlob, /(?:DC|检定)\s*[+-]?\d+/i);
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
