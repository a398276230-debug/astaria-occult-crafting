'use strict';

const { CRAFT_DISCIPLINES, getDisciplineShell } = require('./occultLexicon.js');
const { sanitizeNoStatNumbers } = require('./riddleComposer.js');

const DEFAULT_CUSTOM_PROMPT_TEMPLATE =
  '{{征兆}}\n（仅作过程异象与检定成功/精益求精时的词条延伸方向，具体成败、损耗与数值区间严格服从d20检定与<品质效果限定规则>）';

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
  if (skyContext && skyContext.ready && skyContext.source === 'astaria-live') {
    const periodMap = { morning: '晨间', noon: '正午', dusk: '黄昏', night: '夜晚' };
    const pText = skyContext.time && periodMap[skyContext.time.period] ? periodMap[skyContext.time.period] : '';
    const skyNames = (reaction.skyModifiers || []).map((m) => m.name);
    if (skyNames.length > 0) {
      parts.push((pText ? pText : '') + skyNames.join('、'));
    } else if (pText) {
      parts.push(pText + '常规天时');
    }
  } else if (reaction.skyModifiers && reaction.skyModifiers.length > 0) {
    parts.push(reaction.skyModifiers.map((m) => m.name).join('、'));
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
    .replace(/\{\{\s*加值\s*\}\}/g, ctx.checkBonusText || '');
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
  const blueprintNote = reaction.craftTier === 'final'
    ? (reaction.hasBlueprint ? '｜持图纸' : '｜无图纸单件')
    : '';

  const lines = [];
  lines.push('【发起生产制作】');
  lines.push(
    '- 行业与类型：' + disc.name + '（' + disc.attribute + '） · ' + tierLabel +
    '（目标：' + targetName + ' ' + qtyText + '｜目标品质：' + reaction.effectiveQuality + blueprintNote + '）'
  );

  // Preprocess declarations (if any slot used the preprocess mortar/workbench)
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

  if (disc.id === 'alchemy' && params && (params.alchemySolvent === 'water' || params.alchemySolvent === 'oil')) {
    const solventLabel = params.alchemySolvent === 'oil'
      ? '油相（秘油 / 脂膏溶媒）'
      : '水相（澄露 / 精馏溶媒）';
    lines.push('- 炼金溶媒：' + solventLabel);
  }

  const summary = buildSkyAndOperatorSummary(reaction, skyContext);
  lines.push('- 天时与配伍：' + summary);

  lines.push(
    '- 原版基准DC：保持不变（' + reaction.effectiveQuality + '品质基准 DC ' + reaction.baseDc + '）'
  );
  lines.push(
    '- 神秘学调剂检定加值：' + formatCheckBonus(reaction.checkBonus) +
    '（直接加减至本次<生产制作协议>第二阶段 {制作检定} 的 d20 检定结果，原版品质基准 DC 保持不变）'
  );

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
        checkBonusText: formatCheckBonus(reaction.checkBonus)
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
  formatCheckBonus,
  formatCheckBonusLabel,
  buildSkyAndOperatorSummary,
  interpolateCustomPrompt,
  buildReactionActionText,
  buildPreprocessActionText
};
