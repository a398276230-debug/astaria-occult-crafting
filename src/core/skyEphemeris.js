'use strict';

/**
 * 真实星象图内核（Real Sky Ephemeris）
 *
 * 权威设定（只读引用）：
 *   F:/hermescache/hermes-workspace/roming/combat/debug/阿斯塔利亚天穹概览与所在星系环境设定v5.280.23.3.json
 *   - [天穹概览] 观测叙事（颜色 / 亮度 / 奇观 / 周期）
 *   - [星体系统] 物理参数（质量 / 轨道半径 / 轨道周期 / 温度）
 *
 * 激活门槛：宿主世界书存在「阿斯塔利亚实时星历」条目且渲染成功
 * （兄弟仓 src/loreScanner.js:49-59 通过 AstariaWeather.api.environment.getCurrentEphemeris() 暴露）。
 * 未检测到条目时 computeRealSky() 返回 null，调用方 100% 回退既有装饰布局。
 *
 * 本模块为纯函数、零 DOM、确定性：同一世界时间输入必得同一输出。
 */

const { STAR_LEXICON } = require('./occultLexicon.js');

// ---------------------------------------------------------------------------
// 历法常量
// ---------------------------------------------------------------------------

/** 阿斯塔公转一周 = 360 天（[星体系统] Ae orbit 360d）。 */
const YEAR_DAYS = 360;
/** 12 月 × 30 天。 */
const MONTH_DAYS = 30;
/** 春分日（3 月 1 日）距年首的日序 —— 本模块约定，设定未给具体日期。 */
const VERNAL_EQUINOX_DAY_OF_YEAR = 60;

// ---------------------------------------------------------------------------
// 天体参数表（逐条取自 [星体系统] / [天穹概览]）
// ---------------------------------------------------------------------------

/**
 * kind:
 *   'sun'     观测者所绕恒星
 *   'fixed'   设定写明「几乎不动」的远距天体
 *   'planet'  绕太阳公转的行星（按朔望周期推冲日 / 合日相位）
 *   'trojan'  与母体共轨的特洛伊天体（母体黄经 ± 60°）
 *   'moon'    绕阿斯塔的卫星
 *   'sat'     绕某行星 / 卫星运转的附属天体（受限摆动）
 *   'binary'  互绕双星（周摆）
 *   'comet'   彗星
 *   'ring'    星环（非点状）
 *   'aggregate' 词典聚合体（三轮明月）
 */
const SKY_BODY_TABLE = Object.freeze([
  { name: '太阳', kind: 'sun', magnitudeRank: 0, color: '暖白' },
  { name: '渊瞳星', kind: 'fixed', fixedLonDeg: 200, magnitudeRank: 2, color: '苍白', note: '几乎完全静止' },
  { name: '长明星', kind: 'fixed', fixedLonDeg: 320, magnitudeRank: 8, color: '橙红', note: '几乎不动，十万年绕渊瞳星一圈' },
  { name: '离调星', kind: 'fixed', fixedLonDeg: 210, magnitudeRank: 12, color: '暗血红', note: '几乎不动，紧挨渊瞳星' },
  { name: '潜日星', kind: 'sunCompanion', orbitHours: 25, magnitudeRank: 3, color: '与太阳同色', note: '非日食不可见' },
  { name: '双子星', kind: 'planet', orbitDays: 264, synodicDays: 990, conjunction: true, magnitudeRank: 5, color: '白金', note: '每 33 个月合日' },
  { name: '银侍星', kind: 'sat', parent: '双子星', orbitDays: 8, ampDeg: 2, magnitudeRank: 9, color: '银白' },
  { name: '破晓星', kind: 'trojan', parent: '太阳', leadDeg: 60, magnitudeRank: 6, color: '青蓝', note: '日出前 4 小时可见' },
  { name: '暮光星', kind: 'trojan', parent: '太阳', leadDeg: -60, magnitudeRank: 6, color: '青蓝', note: '日落后 4 小时可见' },
  { name: '赤月', kind: 'moon', orbitDays: 1.16, baseLonDeg: 0, magnitudeRank: 1, color: '琥珀', note: '月相周期 7/6 天' },
  { name: '银月', kind: 'moon', orbitDays: 2.33, baseLonDeg: 120, magnitudeRank: 1, color: '雪白', note: '月相周期 7/3 天' },
  { name: '青月', kind: 'moon', orbitDays: 27.7, baseLonDeg: 240, magnitudeRank: 1, color: '青绿', note: '月相周期 30 天' },
  { name: '月坠', kind: 'sat', parent: '青月', orbitDays: 1.12, ampDeg: 2, magnitudeRank: 13, color: '银白' },
  { name: '三轮明月', kind: 'aggregate', members: ['赤月', '银月', '青月'], magnitudeRank: 1, color: '三月光混合' },
  { name: '天帷星', kind: 'comet', orbitDays: 411.4, baseLonDeg: 45, inclinationDeg: 28, magnitudeRank: 13, color: '白金彗发 / 金橙彗尾', note: '每 8 年回归' },
  { name: '时钟星', kind: 'planet', orbitDays: 510, synodicDays: 1224, magnitudeRank: 13, color: '蓝白', note: '每 40 个月零 24 天冲日' },
  { name: '钟摆星', kind: 'sat', parent: '时钟星', orbitDays: 30, ampDeg: 4, monthlyEastWest: true, magnitudeRank: 13, color: '青白', note: '月初月末在东，月中在西' },
  { name: '前刻星', kind: 'trojan', parent: '时钟星', leadDeg: 60, magnitudeRank: 13, color: '蓝白', note: '始终在时钟星前方' },
  { name: '后刻星', kind: 'trojan', parent: '时钟星', leadDeg: -60, magnitudeRank: 13, color: '蓝白', note: '始终在时钟星后方' },
  { name: '苍帝星', kind: 'planet', orbitDays: 1800, synodicDays: 450, magnitudeRank: 4, color: '青蓝', note: '每 15 个月冲日' },
  { name: '苍冕星', kind: 'sat', parent: '苍帝星', orbitDays: 90, ampDeg: 3, magnitudeRank: 10, color: '蓝白' },
  { name: '炽炬星', kind: 'binary', orbitDays: 4680, synodicDays: 390, partner: '守望星', magnitudeRank: 3, color: '橙红', note: '每 13 个月冲日' },
  { name: '守望星', kind: 'binary', orbitDays: 4680, synodicDays: 390, partner: '炽炬星', magnitudeRank: 7, color: '深蓝', note: '每 13 个月冲日' },
  { name: '紫魄星', kind: 'planet', orbitDays: 10800, baseLonDeg: 150, slowHelio: true, magnitudeRank: 8, color: '深紫褐', note: '30 年绕天穹一圈' },
  { name: '白极星', kind: 'planet', orbitDays: 36000, baseLonDeg: 20, slowHelio: true, magnitudeRank: 1, color: '黄白', note: '100 年绕天穹一圈' },
  { name: '老银色星环', kind: 'ring', fixedLonDeg: 0, magnitudeRank: 13, color: '老银' }
]);

/** 词典缺失、但设定明确存在的 4 颗卫星：仅计算与附属点渲染，不并入 STAR_LEXICON。 */
const EXTRA_SATELLITES = Object.freeze([
  { name: '晓侍星', parent: '破晓星', orbitDays: 15, ampDeg: 1.5, color: '银白' },
  { name: '暮侍星', parent: '暮光星', orbitDays: 15, ampDeg: 1.5, color: '银白' },
  { name: '前丝星', parent: '前刻星', orbitDays: 10, ampDeg: 1.5, color: '银白' },
  { name: '后丝星', parent: '后刻星', orbitDays: 10, ampDeg: 1.5, color: '银白' }
]);

/** 炽炬星 / 守望星 7 天「周摆」：0 = 周日。偏移为相对守望星的黄经差（正 = 东）。 */
const BINARY_WEEK_SWING = Object.freeze([
  { offsetDeg: 0, mask: '炽炬遮掩守望星' },
  { offsetDeg: 2.0, mask: null },
  { offsetDeg: 2.6, mask: null },
  { offsetDeg: 0, mask: '守望星遮盖炽炬星' },
  { offsetDeg: 0, mask: '守望星遮盖炽炬星' },
  { offsetDeg: -2.0, mask: null },
  { offsetDeg: -2.6, mask: null }
]);

const BODY_BY_NAME = (function () {
  const map = {};
  for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
    map[SKY_BODY_TABLE[i].name] = SKY_BODY_TABLE[i];
  }
  return Object.freeze(map);
})();

// ---------------------------------------------------------------------------
// 工具函数
// ---------------------------------------------------------------------------

function normalizeDeg(deg) {
  const v = Number(deg);
  if (!Number.isFinite(v)) return 0;
  return ((v % 360) + 360) % 360;
}

function shortestDeltaDeg(a, b) {
  // a - b 归一到 (-180, 180]
  let d = normalizeDeg(a) - normalizeDeg(b);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
}

function angularDistanceDeg(a, b) {
  return Math.abs(shortestDeltaDeg(a, b));
}

function round2(n) {
  return Math.round(Number(n) * 100) / 100;
}

function clampYear(raw) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(9999, n);
}

function clampInt(raw, min, max, fallback) {
  const n = parseInt(raw, 10);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function resolvePeriod(input) {
  const p = String((input && input.period) || '').trim();
  if (p === 'morning' || p === 'noon' || p === 'dusk' || p === 'night') return p;
  const hour = Number(input && input.hour);
  if (Number.isFinite(hour)) {
    if (hour >= 5 && hour < 10) return 'morning';
    if (hour >= 10 && hour < 16) return 'noon';
    if (hour >= 16 && hour < 20) return 'dusk';
    return 'night';
  }
  return 'noon';
}

function isNight(period) {
  return period === 'night';
}

function isDaylight(period) {
  return period === 'noon' || period === 'morning';
}

// ---------------------------------------------------------------------------
// 条目检测（唯一激活门槛）
// ---------------------------------------------------------------------------

/**
 * 判定宿主是否存在并成功渲染「阿斯塔利亚实时星历」条目。
 * 与兄弟仓 loreScanner 的 DTO 形状一致：{ active, items: [...] }，items 至少 2 条。
 */
function detectEphemerisEntry(ephemeris) {
  if (!ephemeris || typeof ephemeris !== 'object') return false;
  if (ephemeris.active !== true) return false;
  if (!Array.isArray(ephemeris.items)) return false;
  return ephemeris.items.length >= 2;
}

// ---------------------------------------------------------------------------
// 方位解算
// ---------------------------------------------------------------------------

const PERIOD_DEFAULT_HOUR = Object.freeze({ morning: 7, noon: 12, dusk: 18, night: 23 });

function resolveDayIndex(input) {
  const year = clampYear(input && input.year);
  const month = clampInt(input && input.month, 1, 12, 1);
  const day = clampInt(input && input.day, 1, MONTH_DAYS, 1);
  const rawHour = input ? input.hour : undefined;
  const rawMinute = input ? input.minute : undefined;
  // 缺小时时按时段取代表时刻（晨 7 / 午 12 / 暮 18 / 夜 23），避免 Number(null) === 0 的隐式午夜
  const period = resolvePeriod(input);
  const hour = (rawHour != null && Number.isFinite(Number(rawHour)))
    ? Number(rawHour)
    : (PERIOD_DEFAULT_HOUR[period] != null ? PERIOD_DEFAULT_HOUR[period] : 12);
  const minute = (rawMinute != null && Number.isFinite(Number(rawMinute))) ? Number(rawMinute) : 0;
  const frac = Math.max(0, Math.min(1, (hour + minute / 60) / 24));
  return {
    year,
    month,
    day,
    hour,
    minute,
    dayOfYear: (month - 1) * MONTH_DAYS + (day - 1),
    dayIndex: (year - 1) * YEAR_DAYS + (month - 1) * MONTH_DAYS + (day - 1) + frac
  };
}

function resolveSunLonDeg(dayIndex) {
  // 春分日 = 0°，每天 +1°（一年 360 天）
  return normalizeDeg(dayIndex - VERNAL_EQUINOX_DAY_OF_YEAR);
}

function resolveWeekday(input, dayIndex) {
  const w = Number(input && input.weekday);
  if (Number.isFinite(w) && w >= 0 && w <= 6) return Math.floor(w);
  return ((Math.floor(dayIndex) % 7) + 7) % 7;
}

function resolveSynodicFraction(dayIndex, synodicDays) {
  const f = (dayIndex / synodicDays) % 1;
  return f < 0 ? f + 1 : f;
}

function resolveBodyLonDeg(body, ctx) {
  const dayIndex = ctx.dayIndex;
  switch (body.kind) {
    case 'sun':
      return ctx.sunLonDeg;
    case 'fixed':
      return normalizeDeg(body.fixedLonDeg);
    case 'sunCompanion':
      // 极近轨道（0.0199 AU / 25h），仅在太阳附近做微小摆动
      return normalizeDeg(ctx.sunLonDeg + 1.6 * Math.sin((2 * Math.PI * dayIndex * 24) / body.orbitHours));
    case 'planet': {
      if (body.slowHelio) {
        return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
      }
      const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
      // 合日型（内行星）：相位 0 时与太阳同向；冲日型（外行星）：相位 0 时与太阳相冲
      return normalizeDeg(ctx.sunLonDeg + (body.conjunction ? 0 : 180) + 360 * frac);
    }
    case 'binary': {
      const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
      const bary = normalizeDeg(ctx.sunLonDeg + 180 + 360 * frac);
      if (body.name === '炽炬星') {
        return normalizeDeg(bary + BINARY_WEEK_SWING[ctx.weekday].offsetDeg);
      }
      return bary;
    }
    case 'trojan': {
      const parentLon = ctx.lonByName[body.parent];
      if (!Number.isFinite(parentLon)) return normalizeDeg(ctx.sunLonDeg + body.leadDeg);
      return normalizeDeg(parentLon + body.leadDeg);
    }
    case 'moon':
      return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
    case 'sat': {
      const parentLon = ctx.lonByName[body.parent];
      const base = Number.isFinite(parentLon) ? parentLon : ctx.sunLonDeg;
      if (body.monthlyEastWest) {
        // 月初月末在东（+），月中在西（−）
        const dayOfMonth = ctx.dayOfMonth;
        return normalizeDeg(base + body.ampDeg * Math.cos((2 * Math.PI * dayOfMonth) / MONTH_DAYS));
      }
      return normalizeDeg(base + body.ampDeg * Math.sin((2 * Math.PI * dayIndex) / body.orbitDays));
    }
    case 'comet':
      return normalizeDeg(body.baseLonDeg + (360 * dayIndex) / body.orbitDays);
    case 'ring':
      return normalizeDeg(body.fixedLonDeg);
    case 'aggregate': {
      let sx = 0;
      let sy = 0;
      let n = 0;
      for (let i = 0; i < body.members.length; i++) {
        const lon = ctx.lonByName[body.members[i]];
        if (!Number.isFinite(lon)) continue;
        sx += Math.cos((lon * Math.PI) / 180);
        sy += Math.sin((lon * Math.PI) / 180);
        n++;
      }
      if (n === 0) return 0;
      return normalizeDeg((Math.atan2(sy / n, sx / n) * 180) / Math.PI);
    }
    default:
      return 0;
  }
}

function resolveVisibility(body, ctx) {
  const elongation = angularDistanceDeg(ctx.lonByName[body.name], ctx.sunLonDeg);
  const period = ctx.period;

  if (body.kind === 'sun') {
    return { visible: !isNight(period), note: isNight(period) ? '地平线下' : '白昼当空' };
  }
  if (body.kind === 'ring') {
    return { visible: true, note: '环带' };
  }
  if (body.name === '潜日星') {
    return {
      visible: Boolean(ctx.eclipse),
      note: ctx.eclipse ? '日食中显露' : '非日食不可见'
    };
  }
  if (body.name === '双子星') {
    if (elongation < 12) return { visible: false, note: '合日，不可见' };
    return { visible: true, note: '夜空中可见' };
  }
  if (body.name === '破晓星') {
    return { visible: period === 'morning', note: period === 'morning' ? '日出前 4 小时可见' : '仅黎明可见' };
  }
  if (body.name === '暮光星') {
    return { visible: period === 'dusk', note: period === 'dusk' ? '日落后 4 小时可见' : '仅黄昏可见' };
  }
  if (body.name === '白极星' || body.name === '渊瞳星' || body.name === '炽炬星' || body.name === '苍帝星') {
    return { visible: true, note: '白昼亦可见' };
  }
  if (body.name === '时钟星') {
    const dayVisible = elongation >= 90;
    return { visible: true, note: dayVisible ? '方照至冲日，白昼可见' : '仅夜间可见' };
  }
  if (body.name === '前刻星' || body.name === '后刻星') {
    const dayVisible = elongation >= 150;
    return { visible: true, note: dayVisible ? '冲日前后，白昼可见' : '仅夜间可见' };
  }
  if (body.kind === 'moon' || body.kind === 'aggregate') {
    return { visible: true, note: '月亮' };
  }
  if (body.kind === 'comet') {
    return { visible: true, note: ctx.cometNote || '彗星' };
  }
  return { visible: isNight(period) || period === 'dusk' || period === 'morning', note: isNight(period) ? '夜空中可见' : '昼间隐没' };
}

function resolveMoonPhase(name, lonDeg, ctx) {
  const delta = shortestDeltaDeg(lonDeg, ctx.sunLonDeg);
  const illum = (1 - Math.cos((delta * Math.PI) / 180)) / 2;
  const waxing = delta >= 0;
  let phaseText;
  if (illum < 0.08) phaseText = '新月';
  else if (illum < 0.42) phaseText = waxing ? '蛾眉月' : '残月';
  else if (illum <= 0.58) phaseText = waxing ? '上弦月' : '下弦月';
  else if (illum < 0.92) phaseText = waxing ? '盈凸月' : '亏凸月';
  else phaseText = '满月';

  let tidalStrength = 0;
  if (illum >= 0.88) tidalStrength = 2;
  else if (illum >= 0.68) tidalStrength = 1;
  else if (illum <= 0.12) tidalStrength = -1;

  return {
    lonDeg: round2(lonDeg),
    illum: round2(illum * 100),
    phaseText,
    tidalStrength,
    visible: true
  };
}

function resolveRingBrightness(dayOfYear) {
  const vernal = VERNAL_EQUINOX_DAY_OF_YEAR; // 60
  const autumnal = vernal + 180; // 240
  const dV = Math.min(Math.abs(dayOfYear - vernal), 360 - Math.abs(dayOfYear - vernal));
  const dA = Math.min(Math.abs(dayOfYear - autumnal), 360 - Math.abs(dayOfYear - autumnal));
  if (dV <= 1 || dA <= 1) {
    return { brightness: 'vanish', note: '太阳光自环侧掠射，星环完全「消失」' };
  }
  if (dayOfYear > vernal && dayOfYear < autumnal) {
    return { brightness: 'bright', note: '环反射太阳光，星环较亮' };
  }
  return { brightness: 'dim', note: '环透过太阳光，星环较暗' };
}

function resolveMeteorShower(month, day) {
  if (month === 4 && day >= 1 && day <= 10) {
    const peak = (day >= 2 && day <= 4) || (day >= 8 && day <= 9);
    return {
      active: true,
      season: 'main',
      note: peak ? '天帷星流星雨主季主峰' : '天帷星流星雨主季'
    };
  }
  if ((month === 9 && day >= 15) || (month === 10 && day <= 15)) {
    const peak = (month === 9 && day >= 28) || (month === 10 && day <= 7);
    return {
      active: true,
      season: 'sub',
      note: peak ? '天帷星流星雨副季峰期' : '天帷星流星雨副季'
    };
  }
  return { active: false, season: null, note: '' };
}

function resolveCometState(dayIndex) {
  const cycle = 8 * YEAR_DAYS; // 2880 天
  const yearInCycle = Math.floor((((dayIndex % cycle) + cycle) % cycle) / YEAR_DAYS);
  const returning = yearInCycle === 0 || yearInCycle === 1;
  return {
    returning,
    note: returning ? '天帷星回归期' : '天帷星远日段'
  };
}

function resolveTwinSwap(dayIndex) {
  const swapCycle = 113 * YEAR_DAYS + MONTH_DAYS; // 113 年零 1 月
  const pos = (((dayIndex % swapCycle) + swapCycle) % swapCycle);
  const near = pos <= MONTH_DAYS || pos >= swapCycle - MONTH_DAYS;
  return {
    near,
    note: near ? '双子星「换位」临近：追者变为被追者' : ''
  };
}

function resolveClockPhenomenon(dayIndex, ctx) {
  const body = BODY_BY_NAME['时钟星'];
  const frac = resolveSynodicFraction(dayIndex - ctx.epochDayIndex, body.synodicDays);
  // 相位 0 = 冲日，0.25 / 0.75 = 方照，0.5 = 合日
  const distTo = (target) => Math.min(Math.abs(frac - target), 1 - Math.abs(frac - target));
  const dOpp = distTo(0);
  const dQuad = Math.min(distTo(0.25), distTo(0.75));
  const dConj = distTo(0.5);
  if (dOpp <= 0.06) return { id: 'clock-tell', name: '时钟星「时钟」', detail: '两颗时钟星以扁椭圆轨迹运转，连线方向可指示时间' };
  if (dQuad <= 0.06) return { id: 'clock-pendulum', name: '时钟星「摆钟」', detail: '两颗时钟星沿直线离合，正午与子夜合而为一' };
  if (dConj <= 0.06) return { id: 'clock-blink', name: '时钟星「眨眼」', detail: '合日附近，正午与子夜亮度减半' };
  return null;
}

// ---------------------------------------------------------------------------
// 主入口
// ---------------------------------------------------------------------------

/**
 * @param {object} input
 *   - ephemeris: 兄弟仓 getCurrentEphemeris() 的 DTO（激活门槛）
 *   - time: { year?, month, day, hour?, minute?, weekday?, period? }
 *   - eclipse?: boolean（日食中）
 * @returns {object|null} 真实星象模型；未检测到条目时返回 null
 */
function computeRealSky(input) {
  const src = input && typeof input === 'object' ? input : {};
  if (!detectEphemerisEntry(src.ephemeris)) return null;

  const timeSrc = src.time && typeof src.time === 'object' ? src.time : {};
  const cal = resolveDayIndex(timeSrc);
  const ctx = {
    dayIndex: cal.dayIndex,
    dayOfYear: cal.dayOfYear,
    dayOfMonth: cal.day - 1,
    epochDayIndex: 0,
    weekday: resolveWeekday(timeSrc, cal.dayIndex),
    period: resolvePeriod(timeSrc),
    eclipse: Boolean(src.eclipse),
    sunLonDeg: 0,
    lonByName: {}
  };
  ctx.sunLonDeg = resolveSunLonDeg(cal.dayIndex);

  const comet = resolveCometState(cal.dayIndex);
  ctx.cometNote = comet.note;

  // 两轮解算：先算母体，再算卫星 / 特洛伊 / 聚合体
  for (let pass = 0; pass < 3; pass++) {
    for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
      const body = SKY_BODY_TABLE[i];
      ctx.lonByName[body.name] = resolveBodyLonDeg(body, ctx);
    }
  }

  const lexiconByName = {};
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    lexiconByName[STAR_LEXICON[i].starName] = STAR_LEXICON[i];
  }

  const bodies = [];
  for (let i = 0; i < SKY_BODY_TABLE.length; i++) {
    const body = SKY_BODY_TABLE[i];
    const lex = lexiconByName[body.name] || null;
    const lonDeg = ctx.lonByName[body.name];
    const vis = resolveVisibility(body, ctx);
    bodies.push({
      starName: body.name,
      luminary: lex ? lex.luminary : null,
      tier: lex ? lex.tier : null,
      inLexicon: Boolean(lex),
      kind: body.kind,
      parentName: body.parent || null,
      lonDeg: round2(lonDeg),
      dialAzimuthDeg: round2(lonDeg),
      elongationDeg: round2(angularDistanceDeg(lonDeg, ctx.sunLonDeg)),
      magnitudeRank: body.magnitudeRank,
      color: body.color || '',
      visible: vis.visible,
      visibilityNote: vis.note,
      note: body.note || ''
    });
  }

  const extraBodies = [];
  for (let i = 0; i < EXTRA_SATELLITES.length; i++) {
    const sat = EXTRA_SATELLITES[i];
    const parentLon = ctx.lonByName[sat.parent];
    const base = Number.isFinite(parentLon) ? parentLon : ctx.sunLonDeg;
    const lonDeg = normalizeDeg(base + sat.ampDeg * Math.sin((2 * Math.PI * cal.dayIndex) / sat.orbitDays));
    extraBodies.push({
      name: sat.name,
      parentName: sat.parent,
      lonDeg: round2(lonDeg),
      dialAzimuthDeg: round2(lonDeg),
      color: sat.color,
      visible: true
    });
  }

  const moons = {
    redMoon: resolveMoonPhase('赤月', ctx.lonByName['赤月'], ctx),
    silverMoon: resolveMoonPhase('银月', ctx.lonByName['银月'], ctx),
    cyanMoon: resolveMoonPhase('青月', ctx.lonByName['青月'], ctx)
  };
  // 银月「弓与翼」：新月 / 蛾眉 / 残月时南北两端绽放蓝白扇形辉光
  moons.silverMoon.bowAndWings = moons.silverMoon.illum < 25;

  const ring = resolveRingBrightness(cal.dayOfYear);
  const meteorShower = resolveMeteorShower(cal.month, cal.day);

  const phenomena = [];
  const swing = BINARY_WEEK_SWING[ctx.weekday];
  if (swing.mask) {
    phenomena.push({ id: 'binary-mask', name: swing.mask, detail: '炽炬星与守望星 7 天周摆' });
  } else if (ctx.weekday === 1 || ctx.weekday === 2) {
    phenomena.push({ id: 'binary-east', name: '炽炬星在守望星东方', detail: '7 天周摆' });
  } else if (ctx.weekday === 5 || ctx.weekday === 6) {
    phenomena.push({ id: 'binary-west', name: '炽炬星在守望星西方', detail: '7 天周摆' });
  }

  const clockPhen = resolveClockPhenomenon(cal.dayIndex, ctx);
  if (clockPhen) phenomena.push(clockPhen);

  const swap = resolveTwinSwap(cal.dayIndex);
  if (swap.near) phenomena.push({ id: 'twin-swap', name: '双子星换位', detail: swap.note });

  if (comet.returning) {
    phenomena.push({ id: 'comet-return', name: '天帷星回归', detail: '8 年回归周期，彗尾横贯天穹' });
  }
  if (meteorShower.active) {
    phenomena.push({ id: 'meteor-shower', name: '天帷星流星雨', detail: meteorShower.note });
  }
  if (moons.silverMoon.bowAndWings) {
    phenomena.push({ id: 'bow-and-wings', name: '银月「弓与翼」', detail: '银月大半为黑时，南北两端绽放蓝白扇形辉光' });
  }
  if (ring.brightness === 'vanish') {
    phenomena.push({ id: 'ring-vanish', name: '星环隐没', detail: ring.note });
  }

  return {
    ready: true,
    mode: 'real',
    entryDetected: true,
    year: cal.year,
    month: cal.month,
    day: cal.day,
    hour: round2(cal.hour + cal.minute / 60),
    weekday: ctx.weekday,
    period: ctx.period,
    dayOfYear: cal.dayOfYear,
    dayIndex: round2(cal.dayIndex),
    sun: {
      lonDeg: round2(ctx.sunLonDeg),
      dialAzimuthDeg: round2(ctx.sunLonDeg)
    },
    bodies,
    extraBodies,
    moons,
    ring,
    meteorShower,
    comet,
    phenomena
  };
}

/** 便捷：按星名取真实方位（无模型时返回 null）。 */
function findRealSkyBody(skyModel, starName) {
  if (!skyModel || !Array.isArray(skyModel.bodies)) return null;
  for (let i = 0; i < skyModel.bodies.length; i++) {
    if (skyModel.bodies[i].starName === starName) return skyModel.bodies[i];
  }
  return null;
}

module.exports = {
  YEAR_DAYS,
  MONTH_DAYS,
  VERNAL_EQUINOX_DAY_OF_YEAR,
  SKY_BODY_TABLE,
  EXTRA_SATELLITES,
  BINARY_WEEK_SWING,
  detectEphemerisEntry,
  computeRealSky,
  findRealSkyBody
};
