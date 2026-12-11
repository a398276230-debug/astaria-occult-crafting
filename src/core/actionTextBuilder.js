'use strict';

const { CRAFT_DISCIPLINES, getDisciplineShell, resolveCraftTechnique } = require('./occultLexicon.js');
const { sanitizeNoStatNumbers } = require('./riddleComposer.js');

const DEFAULT_CUSTOM_PROMPT_TEMPLATE =
  '{{征兆}}\n（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）';

function formatDcMod(dcMod) {
  const n = Number(dcMod) || 0;
  if (n < 0) return 'DC ' + n;
  if (n > 0) return 'DC +' + n;
  return 'DC ±0';
}

function formatDcModLabel(dcMod) {
  return formatDcMod(dcMod);
}

// Transitional aliases preserved for callers still referencing checkBonus wording
function formatCheckBonus(bonus) {
  const n = Number(bonus) || 0;
  if (n > 0) return '+' + n;
  if (n < 0) return String(n);
  return '±0';
}

function formatCheckBonusLabel(bonus) {
  const n = Number(bonus) || 0;
  if (n > 0) return '检定 +' + n;
  if (n < 0) return '检定 ' + n;
  return '检定 ±0';
}

function buildSkyAndOperatorSummary(reaction, skyContext) {
  const parts = [];
  if (reaction.skyMatrixLabel) {
    parts.push(reaction.skyMatrixLabel);
  } else if (skyContext && skyContext.ready && skyContext.source === 'astaria-live') {
    const periodMap = { morning: '晨间', noon: '正午', dusk: '黄昏', night: '夜晚' };
    const pText = skyContext.time && periodMap[skyContext.time.period] ? periodMap[skyContext.time.period] : '';
    if (pText) parts.push(pText + '常规天时');
  }

  const skyNames = (reaction.skyModifiers || []).map((m) => m.name);
  if (skyNames.length > 0) {
    parts.push(skyNames.join('、'));
  }

  const opNames = (reaction.operators || []).map((op) => op.name);
  if (opNames.length > 0) {
    parts.push(opNames.join(' · '));
  }

  return parts.length > 0 ? parts.join(' · ') : '常规平衡配伍';
}

function formatSlotMaterialItem(entry) {
  const item = entry.item;
  const name = item.displayName || item.profile.name;
  const quality = item.quality || '普通';
  const qty = Math.max(1, parseInt(item.useQty || 1, 10) || 1);
  return entry.slotLabel + '[' + name + '(' + quality + ')]×' + qty;
}

function interpolateCustomPrompt(template, ctx) {
  const raw = String(template || '').trim();
  if (!raw) return '';
  return raw
    .replace(/\{\{\s*行业\s*\}\}/g, ctx.disciplineName || '')
    .replace(/\{\{\s*目标\s*\}\}/g, ctx.targetName || '')
    .replace(/\{\{\s*品质\s*\}\}/g, ctx.quality || '')
    .replace(/\{\{\s*征兆\s*\}\}/g, ctx.riddleText || '')
    .replace(/\{\{\s*(?:DC修正|加值)\s*\}\}/g, ctx.dcModText || '');
}

function buildReactionActionText(params) {
  const reaction = params && params.reaction;
  const composed = params && params.composed;
  const skyContext = params && params.skyContext;
  const targetName = String((params && params.targetName) || '').trim() ||
    (reaction && reaction.discipline ? '未命名' + reaction.discipline.name + '造物' : '未命名造物');

  if (!reaction || !reaction.ready) {
    return '';
  }

  const disc = reaction.discipline || CRAFT_DISCIPLINES.alchemy;
  const shell = getDisciplineShell(disc.id);
  const tierLabel = reaction.craftTier === 'semi' ? '半成品' : '成品';
  const qtyText = '×' + reaction.quantity;
  let blueprintNote = '';
  if (reaction.craftTier === 'final') {
    if (reaction.hasVerifiedSelfRecipe) {
      blueprintNote = '｜依本人已验证' + (shell.selfRecipeLabel || '自研秘方') + '《' + targetName + '》批量投产';
    } else if (reaction.hasBlueprint) {
      blueprintNote = '｜持图纸';
    } else {
      blueprintNote = '｜无图纸单件';
    }
  }

  const lines = [];
  lines.push('【发起生产制作】');
  lines.push(
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · ' + tierLabel +
    '（目标：' + targetName + ' ' + qtyText + '｜目标品质：' + reaction.effectiveQuality + blueprintNote + '）'
  );

  // Preprocess declarations
  const preprocessSteps = [];
  for (let i = 0; i < reaction.entries.length; i++) {
    const meta = reaction.entries[i].item.preprocessMeta;
    if (meta && meta.applied) {
      preprocessSteps.push(meta.summaryText);
    }
  }
  if (preprocessSteps.length > 0) {
    lines.push('- 前道处理：' + preprocessSteps.join('；') + shell.preprocessJoinText);
  }

  const slotMaterialList = reaction.entries.map(formatSlotMaterialItem).join(' + ');
  lines.push('- 投入材料：' + slotMaterialList);

  const hasExplicitTechnique = Boolean(
    params && (
      params.craftTechnique ||
      (params.craftTechniques && params.craftTechniques[disc.id]) ||
      (disc.id === 'alchemy' && (params.alchemySolvent === 'water' || params.alchemySolvent === 'oil'))
    )
  );
  if (hasExplicitTechnique) {
    const tech = resolveCraftTechnique(disc.id, params.craftTechnique || params.craftTechniques, params.alchemySolvent);
    lines.push('- ' + tech.switchMeta.actionLineTitle + '：' + tech.actionText);
  }

  const summary = buildSkyAndOperatorSummary(reaction, skyContext);
  lines.push('- 天时与配伍：' + summary);

  // Immutable baseDC anchor + unambiguous -DC / +DC contract (Section 1.2)
  const dcFloor = reaction.dcFloor || Math.max(4, Math.ceil(reaction.baseDc * 0.5));
  lines.push(
    '- 原版品质基准DC：' + reaction.effectiveQuality + '品质基准值 ' + reaction.baseDc +
    '（保持原值，材料固有DC+X与角色技能/设施DC-X按原版协议照常计入）'
  );

  const dcMod = Number(reaction.dcMod) || 0;
  let dcModExplain = '中性无修正；计入全部修正后最终DC保底不低于 ' + dcFloor + ' [即 max(4, ceil(基准DC×0.5))]';
  if (dcMod < 0) {
    dcModExplain = '并入本次<生产制作协议>第二阶段 {制作检定} 的“基础DC”行，使最终DC净降低 ' + Math.abs(dcMod) +
      ' 点；计入全部修正后最终DC保底不低于 ' + dcFloor + ' [即 max(4, ceil(基准DC×0.5))]';
  } else if (dcMod > 0) {
    dcModExplain = '并入本次<生产制作协议>第二阶段 {制作检定} 的“基础DC”行，使最终DC净提高 ' + dcMod +
      ' 点（切勿作减法抵消）；计入全部修正后最终DC保底不低于 ' + dcFloor + ' [即 max(4, ceil(基准DC×0.5))]';
  }
  lines.push('- 神秘学配伍DC修正：' + formatDcMod(dcMod) + '（' + dcModExplain + '）');

  // Extreme Polarization Route (Section 3.2)
  if (reaction.polarization) {
    const pol = reaction.polarization;
    const masteryNote = pol.masteryShift < 0 ? '，精益求精线额外 ' + pol.masteryShift : '';
    lines.push(
      '- 极端偏科路线：【' + pol.name + '】（词条倾向：' + pol.flavor +
      '；若检定成功，建议数值锚定同品质 ' + pol.rangeAdvice + masteryNote + '）'
    );
  }

  // Volatility / Discipline-specific Risk Clause (Section 3.3)
  if (reaction.volatilityProfile && reaction.volatilityProfile.clause) {
    lines.push('- ' + (shell.riskClauseTitle || '炉压风险契约') + '：' + reaction.volatilityProfile.clause);
  }

  // Silent Loss -> Quality Prefix Anchor (Section 4.2, zero lossScore exposure)
  if (reaction.silentLoss && reaction.silentLoss.actionNote) {
    const prefixLabel = reaction.silentLoss.prefix ? ('冠名前缀建议「' + reaction.silentLoss.prefix + '」｜') : '标准正名｜';
    lines.push('- 成器品相锚定（仅检定成功时生效）：' + prefixLabel + reaction.silentLoss.actionNote);
    if (reaction.silentLoss.bonusGuidance) {
      lines.push('- 冠名前缀加成指导（空泛倾向，不写具体数值，适配任何成品类型）：' + reaction.silentLoss.bonusGuidance);
    }
  }

  // Proficiency narrative flavor (Section 5.1)
  if (reaction.proficiencyNarrative) {
    lines.push('- 手艺临场状态：' + reaction.proficiencyNarrative);
  }

  if (reaction.downgradeWarning) {
    lines.push('- 品质校验提示：' + reaction.downgradeWarning);
  }
  if (reaction.controlledLicenseWarning) {
    lines.push('- 管制许可提示：' + reaction.controlledLicenseWarning);
  }

  const riddleText = composed && composed.riddle && composed.riddle.fullText
    ? sanitizeNoStatNumbers(composed.riddle.fullText)
    : '「器中气机平稳流转，成器之韵静待揭晓。」';

  const customEnabled = Boolean(params && params.customPromptEnabled);
  const customMode = params && params.customPromptMode === 'replace' ? 'replace' : 'append';
  const customInterpolated = customEnabled
    ? interpolateCustomPrompt(params && params.customPromptText, {
        disciplineName: disc.name,
        targetName,
        quality: reaction.effectiveQuality,
        riddleText,
        dcModText: formatDcMod(dcMod)
      })
    : '';

  if (customEnabled && customInterpolated && customMode === 'replace') {
    lines.push('- ' + shell.riddleHeading + '：');
    const customLines = customInterpolated.split(/\r?\n/);
    for (let i = 0; i < customLines.length; i++) {
      lines.push('  ' + customLines[i]);
    }
  } else {
    lines.push(
      '- ' + shell.riddleHeading + '（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）：'
    );
    lines.push('  ' + riddleText);
    if (customEnabled && customInterpolated) {
      lines.push('- 自定义叙事提示：' + customInterpolated);
    }
  }

  return lines.join('\n');
}

function buildPreprocessActionText(params) {
  const disciplineId = (params && params.discipline) || 'alchemy';
  const disc = CRAFT_DISCIPLINES[disciplineId] || CRAFT_DISCIPLINES.alchemy;
  const preprocessed = params && params.preprocessedItem;
  if (!preprocessed || !preprocessed.preprocessMeta) {
    return '';
  }
  const meta = preprocessed.preprocessMeta;
  const lines = [
    '【发起生产制作】',
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · 基础加工（无需图纸与检定）',
    '- 加工内容：将背包中的原材料[' + meta.originalName + '(' + meta.quality + ')]×' + meta.quantity +
      ' 执行「' + meta.methodLabel + '」（' + meta.methodVerb + '），转化为基础' + disc.name + '材料[' + meta.outputName + ']',
    '- 说明：请按<生产制作协议>基础加工规则执行形态转换与{生产结算}。'
  ];
  return lines.join('\n');
}

module.exports = {
  DEFAULT_CUSTOM_PROMPT_TEMPLATE,
  formatDcMod,
  formatDcModLabel,
  formatCheckBonus,
  formatCheckBonusLabel,
  buildSkyAndOperatorSummary,
  interpolateCustomPrompt,
  buildReactionActionText,
  buildPreprocessActionText
};
