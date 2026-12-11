'use strict';

const { aocRound2, aocDeepFreeze } = require('../versioning.js');

const PREPROCESS_METHODS = aocDeepFreeze({
  alchemy: [
    {
      id: 'grind',
      label: '研磨成粉',
      verb: '研磨提纯为药粉',
      suffix: '药粉',
      triDelta: { sulfur: 0.0, mercury: 0.15, salt: 0.05 },
      heatSoften: 0.25,
      orderDelta: 0.2,
      dryReduction: 0.15
    },
    {
      id: 'distill',
      label: '冷浸提露',
      verb: '冷浸提露萃取',
      suffix: '提露',
      triDelta: { sulfur: -0.05, mercury: 0.25, salt: 0.0 },
      heatSoften: 0.35,
      orderDelta: 0.25,
      dryReduction: 0.2
    },
    {
      id: 'calcine',
      label: '煅烧取灰',
      verb: '文火煅烧取灰',
      suffix: '精灰',
      triDelta: { sulfur: 0.12, mercury: 0.0, salt: 0.18 },
      heatSoften: 0.1,
      orderDelta: 0.35,
      dryReduction: 0.05
    }
  ],
  forging: [
    {
      id: 'smelt',
      label: '熔炼粗锭',
      verb: '熔炼除杂为粗锭',
      suffix: '粗锭',
      triDelta: { sulfur: 0.12, mercury: 0.08, salt: 0.12 },
      heatSoften: 0.2,
      orderDelta: 0.3,
      dryReduction: 0.12
    },
    {
      id: 'crush',
      label: '粉碎矿砂',
      verb: '锤击粉碎为矿砂',
      suffix: '碎砂',
      triDelta: { sulfur: 0.05, mercury: 0.15, salt: 0.08 },
      heatSoften: 0.25,
      orderDelta: 0.2,
      dryReduction: 0.15
    }
  ],
  cooking: [
    {
      id: 'extract',
      label: '切配出汁',
      verb: '精细切配出汁',
      suffix: '鲜汁',
      triDelta: { sulfur: 0.0, mercury: 0.2, salt: 0.05 },
      heatSoften: 0.3,
      orderDelta: 0.2,
      dryReduction: 0.18
    },
    {
      id: 'simmer',
      label: '慢熬高汤',
      verb: '文火慢熬成底汤',
      suffix: '底汤',
      triDelta: { sulfur: 0.05, mercury: 0.22, salt: 0.1 },
      heatSoften: 0.35,
      orderDelta: 0.3,
      dryReduction: 0.2
    }
  ],
  tailoring: [
    {
      id: 'tan',
      label: '刮皮熟制',
      verb: '刮脂鞣制为熟料',
      suffix: '熟料',
      triDelta: { sulfur: 0.0, mercury: 0.12, salt: 0.15 },
      heatSoften: 0.25,
      orderDelta: 0.3,
      dryReduction: 0.12
    },
    {
      id: 'spin',
      label: '纺线抽丝',
      verb: '梳洗纺线抽丝',
      suffix: '精纺线',
      triDelta: { sulfur: 0.0, mercury: 0.2, salt: 0.08 },
      heatSoften: 0.3,
      orderDelta: 0.25,
      dryReduction: 0.18
    }
  ]
});

function listPreprocessMethods(disciplineId) {
  return PREPROCESS_METHODS[disciplineId] || PREPROCESS_METHODS.alchemy;
}

function getPreprocessMethod(disciplineId, methodId) {
  const list = listPreprocessMethods(disciplineId);
  if (methodId) {
    const found = list.find((m) => m.id === methodId);
    if (found) return found;
  }
  return list[0];
}

function buildPreprocessedOutputName(baseName, method) {
  const cleanBase = String(baseName || '').trim();
  if (!cleanBase) return '基础加工材料';
  if (cleanBase.endsWith(method.suffix)) return cleanBase;
  return cleanBase + method.suffix;
}

function applyPreprocessTransform(itemEntry, methodId, disciplineId, quantity) {
  if (!itemEntry || !itemEntry.profile) {
    return null;
  }
  const method = getPreprocessMethod(disciplineId || 'alchemy', methodId);
  const qty = Math.max(1, parseInt(quantity || itemEntry.useQty || 1, 10) || 1);
  const origProfile = itemEntry.profile;
  const origName = itemEntry.displayName || origProfile.name;
  const outputName = buildPreprocessedOutputName(origProfile.name, method);

  const isPlain = origProfile.domain === 'plain';
  const origS = origProfile.triPrima ? origProfile.triPrima.sulfur : 0;
  const origM = origProfile.triPrima ? origProfile.triPrima.mercury : 0;
  const origL = origProfile.triPrima ? origProfile.triPrima.salt : 0;

  // Mathematical guardrail: plain craftable materials never acquire occult TriPrima via preprocessing
  const nextS = isPlain ? 0 : aocRound2(Math.max(0, origS + method.triDelta.sulfur));
  const nextM = isPlain ? 0 : aocRound2(Math.max(0, origM + method.triDelta.mercury));
  const nextL = isPlain ? 0 : aocRound2(Math.max(0, origL + method.triDelta.salt));

  // Soften extreme temp & flux toward calmer state
  const origField = origProfile.field || {
    temp: origProfile.polarity ? origProfile.polarity.heat : 0,
    flux: origProfile.polarity ? -origProfile.polarity.order : 0
  };
  let nextTemp = isPlain ? 0 : origField.temp;
  if (!isPlain && Math.abs(origField.temp) > 0.2) {
    const sign = origField.temp > 0 ? 1 : -1;
    nextTemp = sign * Math.max(0, Math.abs(origField.temp) - method.heatSoften);
  }
  const nextFlux = isPlain ? 0 : aocRound2(origField.flux - method.orderDelta);
  const roundedTemp = aocRound2(nextTemp);

  const transformedProfile = {
    ...origProfile,
    triPrima: {
      sulfur: nextS,
      mercury: nextM,
      salt: nextL
    },
    field: {
      temp: roundedTemp || 0,
      flux: nextFlux || 0
    },
    polarity: {
      heat: roundedTemp || 0,
      order: aocRound2(-nextFlux) || 0
    }
  };

  return {
    ...itemEntry,
    displayName: outputName,
    sourceRawName: origName,
    useQty: qty,
    profile: transformedProfile,
    preprocessMeta: {
      applied: true,
      disciplineId: disciplineId || 'alchemy',
      methodId: method.id,
      methodLabel: method.label,
      methodVerb: method.verb,
      originalName: origName,
      outputName,
      quality: itemEntry.quality || '普通',
      quantity: qty,
      dryPenaltyReduction: method.dryReduction,
      summaryText: '先将[' + origName + '×' + qty + ']置于前道位执行基础加工（' + method.label + '，化为' + outputName + '）'
    }
  };
}

module.exports = {
  PREPROCESS_METHODS,
  listPreprocessMethods,
  getPreprocessMethod,
  buildPreprocessedOutputName,
  applyPreprocessTransform
};
