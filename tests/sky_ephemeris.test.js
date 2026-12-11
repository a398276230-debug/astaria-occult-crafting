'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  YEAR_DAYS,
  MONTH_DAYS,
  SKY_BODY_TABLE,
  EXTRA_SATELLITES,
  detectEphemerisEntry,
  computeRealSky,
  findRealSkyBody
} = require('../src/core/skyEphemeris.js');
const { STAR_LEXICON } = require('../src/core/occultLexicon.js');

const ENTRY = Object.freeze({
  active: true,
  variant: 'vernacular',
  title: '[俗名][阿斯塔利亚实时星历]',
  benchmark: { timeText: '阿斯塔利亚历 12 年 4 月 12 日 07:30', siteText: '霜语要塞', skyText: '微雪清夜' },
  items: [
    { name: '银月', color: '雪白', detail: '满月', subLines: [] },
    { name: '炽炬星', color: '橙红', detail: '冲日附近', subLines: [] },
    { name: '苍帝星', color: '青蓝', detail: '方照', subLines: [] }
  ]
});

function sky(time, extra) {
  return computeRealSky(Object.assign({ ephemeris: ENTRY, time }, extra || {}));
}

// ---------------------------------------------------------------------------
// 激活门槛
// ---------------------------------------------------------------------------

test('未检测到星历条目时返回 null（装饰布局零回归）', () => {
  assert.equal(computeRealSky({ ephemeris: null, time: { month: 3, day: 1 } }), null);
  assert.equal(computeRealSky({ ephemeris: undefined, time: { month: 3, day: 1 } }), null);
  assert.equal(computeRealSky({ ephemeris: { active: false, items: [{ name: 'a' }, { name: 'b' }] }, time: {} }), null);
  assert.equal(computeRealSky({ ephemeris: { active: true, items: [{ name: 'only-one' }] }, time: {} }), null);
  assert.equal(computeRealSky({ ephemeris: { active: true }, time: {} }), null);
  assert.equal(computeRealSky({}), null);
  assert.equal(computeRealSky(null), null);
});

test('detectEphemerisEntry 与兄弟仓 DTO 形状一致', () => {
  assert.equal(detectEphemerisEntry(ENTRY), true);
  assert.equal(detectEphemerisEntry({ active: true, items: [] }), false);
  assert.equal(detectEphemerisEntry({ active: true, items: [{}, {}] }), true);
  assert.equal(detectEphemerisEntry({ items: [{}, {}] }), false);
  assert.equal(detectEphemerisEntry(null), false);
});

// ---------------------------------------------------------------------------
// 历法与太阳黄经
// ---------------------------------------------------------------------------

test('历法常量：一年 360 天、一月 30 天', () => {
  assert.equal(YEAR_DAYS, 360);
  assert.equal(MONTH_DAYS, 30);
});

test('太阳黄经：春分（3 月 1 日）= 0°，每天 +1°，夏至 = 90°', () => {
  const vernal = sky({ year: 1, month: 3, day: 1, hour: 0, minute: 0 });
  assert.equal(vernal.sun.lonDeg, 0);
  const summer = sky({ year: 1, month: 6, day: 1, hour: 0, minute: 0 });
  assert.equal(summer.sun.lonDeg, 90);
  const nextDay = sky({ year: 1, month: 3, day: 2, hour: 0, minute: 0 });
  assert.equal(nextDay.sun.lonDeg, 1);
  const wrap = sky({ year: 1, month: 2, day: 30, hour: 0, minute: 0 });
  assert.equal(wrap.sun.lonDeg, 359);
});

test('绝对日序跨年连续', () => {
  const a = sky({ year: 1, month: 12, day: 30, hour: 0, minute: 0 });
  const b = sky({ year: 2, month: 1, day: 1, hour: 0, minute: 0 });
  assert.equal(Math.round(b.dayIndex - a.dayIndex), 1);
  assert.equal(Math.round(b.dayIndex), 360);
});

// ---------------------------------------------------------------------------
// 朔望周期自洽（对照 [天穹概览] 原文）
// ---------------------------------------------------------------------------

test('朔望周期与设定原文逐条吻合', () => {
  // 内行星（轨道短于一年）取绝对值：S = |1/(1/E − 1/P)|
  const synodic = (p) => Math.abs(1 / (1 / YEAR_DAYS - 1 / p));

  // 苍帝星：每 15 个月冲日
  assert.equal(Math.round(synodic(1800)), 450);
  assert.equal(Math.round(450 / MONTH_DAYS), 15);

  // 炽炬星 / 守望星：每 13 个月冲日
  assert.equal(Math.round(synodic(4680)), 390);
  assert.equal(Math.round(390 / MONTH_DAYS), 13);

  // 时钟星：每 40 个月零 24 天冲日
  assert.equal(Math.round(synodic(510)), 1224);
  assert.equal(Math.floor(1224 / MONTH_DAYS), 40);
  assert.equal(1224 - 40 * MONTH_DAYS, 24);

  // 双子星：每 33 个月合日
  assert.equal(Math.round(synodic(264)), 990);
  assert.equal(Math.round(990 / MONTH_DAYS), 33);

  // 表内 synodicDays 字段必须与公式一致
  for (const body of SKY_BODY_TABLE) {
    if (body.kind === 'planet' && body.synodicDays && !body.slowHelio) {
      assert.equal(body.synodicDays, Math.round(synodic(body.orbitDays)), body.name + ' synodicDays 与轨道周期不自洽');
    }
  }
});

// ---------------------------------------------------------------------------
// 冲日 / 合日相位
// ---------------------------------------------------------------------------

test('外行星在相位 0 时与太阳相冲 180°，内行星在相位 0 时合日', () => {
  const atEpoch = sky({ year: 1, month: 1, day: 1, hour: 0, minute: 0 });
  const sunLon = atEpoch.sun.lonDeg;

  for (const name of ['苍帝星', '炽炬星', '守望星', '时钟星']) {
    const b = findRealSkyBody(atEpoch, name);
    assert.ok(b, name + ' 必须在模型中');
    assert.equal(Math.round(b.elongationDeg), 180, name + ' 相位 0 应为冲日');
  }

  const twin = findRealSkyBody(atEpoch, '双子星');
  assert.ok(twin.elongationDeg < 1, '双子星相位 0 应为合日（与太阳同向）');
  assert.equal(twin.visible, false, '合日不可见');
  assert.match(twin.visibilityNote, /合日/);
  assert.equal(sunLon, 300);
});

test('特洛伊天体稳定在母体 ±60°', () => {
  const m = sky({ year: 3, month: 7, day: 9, hour: 12, minute: 0 });
  const sun = m.sun.lonDeg;
  const dawn = findRealSkyBody(m, '破晓星');
  const dusk = findRealSkyBody(m, '暮光星');
  const norm = (d) => ((d % 360) + 360) % 360;
  assert.equal(Math.round(norm(dawn.lonDeg - sun)), 60);
  assert.equal(Math.round(norm(dusk.lonDeg - sun)), 300);

  const clock = findRealSkyBody(m, '时钟星');
  const fore = findRealSkyBody(m, '前刻星');
  const aft = findRealSkyBody(m, '后刻星');
  assert.equal(Math.round(norm(fore.lonDeg - clock.lonDeg)), 60);
  assert.equal(Math.round(norm(aft.lonDeg - clock.lonDeg)), 300);
});

test('固定天体（渊瞳星 / 长明星 / 离调星）不随时间移动', () => {
  const a = sky({ year: 1, month: 1, day: 1, hour: 0, minute: 0 });
  const b = sky({ year: 40, month: 9, day: 20, hour: 18, minute: 0 });
  for (const name of ['渊瞳星', '长明星', '离调星']) {
    assert.equal(findRealSkyBody(a, name).lonDeg, findRealSkyBody(b, name).lonDeg, name + ' 应几乎不动');
  }
});

test('离调星紧挨渊瞳星', () => {
  const m = sky({ year: 5, month: 5, day: 5, hour: 0, minute: 0 });
  const abyss = findRealSkyBody(m, '渊瞳星');
  const ember = findRealSkyBody(m, '离调星');
  const diff = Math.abs(ember.lonDeg - abyss.lonDeg);
  assert.ok(diff <= 12, '离调星应紧挨渊瞳星（差 ' + diff + '°）');
});

// ---------------------------------------------------------------------------
// 月相与潮汐
// ---------------------------------------------------------------------------

test('月相：满月 / 新月 / 弦月判定与潮汐强度', () => {
  let sawFull = false;
  let sawNew = false;
  let sawQuarter = false;

  // 扫一整个青月周期（27.7 天），必然经过满月 / 新月 / 弦月
  for (let d = 1; d <= 30; d++) {
    const m = sky({ year: 1, month: 6, day: d, hour: 0, minute: 0 });
    const cyan = m.moons.cyanMoon;
    if (cyan.phaseText === '满月') {
      sawFull = true;
      assert.equal(cyan.tidalStrength, 2);
      assert.ok(cyan.illum >= 92);
    }
    if (cyan.phaseText === '新月') {
      sawNew = true;
      assert.equal(cyan.tidalStrength, -1);
      assert.ok(cyan.illum <= 8);
    }
    if (cyan.phaseText === '上弦月' || cyan.phaseText === '下弦月') {
      sawQuarter = true;
      assert.equal(cyan.tidalStrength, 0);
    }
  }
  assert.ok(sawFull && sawNew && sawQuarter, '一个青月周期内应出现满月 / 新月 / 弦月');
});

test('银月「弓与翼」仅在新月 / 蛾眉 / 残月时出现', () => {
  let sawBow = false;
  let sawNoBow = false;
  for (let d = 1; d <= 30; d++) {
    const m = sky({ year: 1, month: 6, day: d, hour: 0, minute: 0 });
    const silver = m.moons.silverMoon;
    if (silver.illum < 25) {
      assert.equal(silver.bowAndWings, true);
      sawBow = true;
    } else {
      assert.equal(silver.bowAndWings, false);
      sawNoBow = true;
    }
  }
  assert.ok(sawBow && sawNoBow, '银月周期内应同时出现弓与翼与非弓与翼');
});

// ---------------------------------------------------------------------------
// 奇观
// ---------------------------------------------------------------------------

test('炽炬星 / 守望星 7 天周摆按 weekday 复现设定描述', () => {
  const masks = {};
  for (let wd = 0; wd <= 6; wd++) {
    const m = sky({ year: 1, month: 5, day: 10, hour: 0, minute: 0, weekday: wd });
    const names = m.phenomena.map((p) => p.name);
    masks[wd] = names.filter((n) => /炽炬|守望/.test(n)).join('|');
  }
  assert.match(masks[0], /炽炬遮掩守望星/);
  assert.match(masks[1], /炽炬星在守望星东方/);
  assert.match(masks[2], /炽炬星在守望星东方/);
  assert.match(masks[3], /守望星遮盖炽炬星/);
  assert.match(masks[4], /守望星遮盖炽炬星/);
  assert.match(masks[5], /炽炬星在守望星西方/);
  assert.match(masks[6], /炽炬星在守望星西方/);
});

test('星环亮度按二分二至切换，春分 / 秋分隐没', () => {
  assert.equal(sky({ year: 1, month: 3, day: 1, hour: 0, minute: 0 }).ring.brightness, 'vanish');
  assert.equal(sky({ year: 1, month: 9, day: 1, hour: 0, minute: 0 }).ring.brightness, 'vanish');
  assert.equal(sky({ year: 1, month: 5, day: 15, hour: 0, minute: 0 }).ring.brightness, 'bright');
  assert.equal(sky({ year: 1, month: 11, day: 15, hour: 0, minute: 0 }).ring.brightness, 'dim');
});

test('天帷星流星雨：主季 4.1–4.10，副季 9.15–10.15', () => {
  assert.equal(sky({ year: 1, month: 4, day: 3, hour: 0, minute: 0 }).meteorShower.season, 'main');
  assert.equal(sky({ year: 1, month: 4, day: 9, hour: 0, minute: 0 }).meteorShower.season, 'main');
  assert.equal(sky({ year: 1, month: 4, day: 11, hour: 0, minute: 0 }).meteorShower.active, false);
  assert.equal(sky({ year: 1, month: 9, day: 20, hour: 0, minute: 0 }).meteorShower.season, 'sub');
  assert.equal(sky({ year: 1, month: 10, day: 2, hour: 0, minute: 0 }).meteorShower.season, 'sub');
  assert.equal(sky({ year: 1, month: 10, day: 16, hour: 0, minute: 0 }).meteorShower.active, false);
  assert.equal(sky({ year: 1, month: 6, day: 1, hour: 0, minute: 0 }).meteorShower.active, false);
});

test('时钟星三奇观：冲日「时钟」/ 方照「摆钟」/ 合日「眨眼」', () => {
  const seen = new Set();
  for (let i = 0; i < 1224; i += 6) {
    const m = sky({ year: 1, month: 1, day: 1, hour: 0, minute: 0 });
    void m;
    break;
  }
  // 逐日扫描一整个朔望周期（1224 天 = 40 月零 24 天）
  for (let dayIndex = 0; dayIndex <= 1224; dayIndex += 3) {
    const year = Math.floor(dayIndex / YEAR_DAYS) + 1;
    const rem = dayIndex % YEAR_DAYS;
    const month = Math.floor(rem / MONTH_DAYS) + 1;
    const day = (rem % MONTH_DAYS) + 1;
    const m = sky({ year, month, day, hour: 0, minute: 0 });
    for (const p of m.phenomena) {
      if (p.id && p.id.startsWith('clock-')) seen.add(p.id);
    }
  }
  assert.ok(seen.has('clock-tell'), '应出现「时钟」奇观');
  assert.ok(seen.has('clock-pendulum'), '应出现「摆钟」奇观');
  assert.ok(seen.has('clock-blink'), '应出现「眨眼」奇观');
});

// ---------------------------------------------------------------------------
// 可见性规则
// ---------------------------------------------------------------------------

test('可见性：潜日星非日食不可见；破晓星仅黎明；暮光星仅黄昏', () => {
  const night = sky({ year: 1, month: 6, day: 12, hour: 23, minute: 0, period: 'night' });
  assert.equal(findRealSkyBody(night, '潜日星').visible, false);
  assert.equal(findRealSkyBody(night, '破晓星').visible, false);
  assert.equal(findRealSkyBody(night, '暮光星').visible, false);

  const morning = sky({ year: 1, month: 6, day: 12, hour: 7, minute: 0, period: 'morning' });
  assert.equal(findRealSkyBody(morning, '破晓星').visible, true);
  assert.equal(findRealSkyBody(morning, '暮光星').visible, false);

  const dusk = sky({ year: 1, month: 6, day: 12, hour: 18, minute: 0, period: 'dusk' });
  assert.equal(findRealSkyBody(dusk, '暮光星').visible, true);
  assert.equal(findRealSkyBody(dusk, '破晓星').visible, false);

  const eclipse = sky({ year: 1, month: 6, day: 12, hour: 12, minute: 0, period: 'noon' }, { eclipse: true });
  assert.equal(findRealSkyBody(eclipse, '潜日星').visible, true);
});

test('可见性：白极星 / 渊瞳星 / 炽炬星 / 苍帝星白昼亦可见', () => {
  const noon = sky({ year: 1, month: 6, day: 12, hour: 12, minute: 0, period: 'noon' });
  for (const name of ['白极星', '渊瞳星', '炽炬星', '苍帝星']) {
    assert.equal(findRealSkyBody(noon, name).visible, true, name + ' 白昼应可见');
  }
});

// ---------------------------------------------------------------------------
// 覆盖度与确定性
// ---------------------------------------------------------------------------

test('26 颗词典星全部有真实方位，且四颗缺失卫星只在 extraBodies', () => {
  const m = sky({ year: 2, month: 8, day: 8, hour: 20, minute: 0 });
  assert.equal(m.bodies.length, 26);

  for (const star of STAR_LEXICON) {
    const b = findRealSkyBody(m, star.starName);
    assert.ok(b, '词典星「' + star.starName + '」必须有真实方位');
    assert.equal(b.luminary, star.luminary, star.starName + ' 七曜必须与词典一致');
    assert.equal(b.tier, star.tier, star.starName + ' 层级必须与词典一致');
    assert.ok(b.lonDeg >= 0 && b.lonDeg < 360, star.starName + ' 黄经必须归一到 [0,360)');
    assert.equal(b.dialAzimuthDeg, b.lonDeg, star.starName + ' 星盘方位 = 黄经');
  }

  assert.equal(m.extraBodies.length, EXTRA_SATELLITES.length);
  for (const sat of EXTRA_SATELLITES) {
    const eb = m.extraBodies.find((x) => x.name === sat.name);
    assert.ok(eb, sat.name + ' 应在 extraBodies');
    assert.equal(findRealSkyBody(m, sat.name), null, sat.name + ' 不得进入 26 星主体');
  }
});

test('确定性：同一世界时间两次计算完全一致', () => {
  const time = { year: 7, month: 11, day: 3, hour: 21, minute: 45, period: 'night' };
  const a = sky(time);
  const b = sky(time);
  assert.equal(JSON.stringify(a), JSON.stringify(b));
});

test('时间推进必然改变模型（不是常量）', () => {
  const a = sky({ year: 1, month: 1, day: 1, hour: 0, minute: 0 });
  const b = sky({ year: 1, month: 1, day: 2, hour: 0, minute: 0 });
  assert.notEqual(JSON.stringify(a), JSON.stringify(b));
  assert.notEqual(a.sun.lonDeg, b.sun.lonDeg);
});

test('缺失时间字段时安全降级（不抛错）', () => {
  const m = computeRealSky({ ephemeris: ENTRY });
  assert.ok(m && m.ready === true);
  assert.equal(m.year, 1);
  assert.equal(m.month, 1);
  assert.equal(m.day, 1);
  const m2 = computeRealSky({ ephemeris: ENTRY, time: { month: 99, day: -5 } });
  assert.equal(m2.month, 12);
  assert.equal(m2.day, 1);
});
