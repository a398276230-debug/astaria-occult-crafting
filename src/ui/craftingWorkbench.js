'use strict';

const { aocEscapeHtml } = require('../versioning.js');
const {
  LUMINARIES,
  QUALITY_TIERS,
  CRAFT_DISCIPLINES
} = require('../core/occultLexicon.js');
const {
  listPreprocessMethods,
  getPreprocessMethod,
  applyPreprocessTransform
} = require('../core/preprocessEngine.js');
const { evaluateCraftingReaction } = require('../core/reactionOperators.js');
const { composeBlackboxAndRiddle } = require('../core/riddleComposer.js');
const {
  formatCheckBonus,
  formatCheckBonusLabel,
  buildReactionActionText,
  buildPreprocessActionText
} = require('../core/actionTextBuilder.js');
const {
  resolveTopWindow,
  readHostStatData,
  loadAocPrefs,
  saveAocPrefs
} = require('../bridge/hostBridge.js');
const { scanInventoryForCrafting } = require('../bridge/inventoryScanner.js');
const { writeTextToChatInput } = require('../bridge/chatInputWriter.js');
const { renderAocIcon } = require('./icons.js');

const AOC_WORKBENCH_OVERLAY_ID = 'aoc-workbench-overlay';

const SLOT_DEFS = [
  { key: 'primary', label: '槽位 A · 主材（基底）', required: true, hint: '决定基底形态与品质基准' },
  { key: 'secondary', label: '槽位 B · 副材（配伍）', required: true, hint: '与主材同品质方可保品阶' },
  { key: 'medium', label: '槽位 C · 辅料中和（选填）', required: false, hint: '水/木/金曜柔汞可化解寒热冲突' },
  { key: 'catalyst', label: '槽位 D · 引星催化（选填）', required: false, hint: '渊瞳/双子/罪人盐可触发镜像翻转' }
];

function createCraftingWorkbench(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const provider = options && options.provider;
  const onThemeChange = (options && options.onThemeChange) || function () {};

  if (!win || !doc || !doc.body) {
    return {
      isOpen() { return false; },
      open() {},
      close() {},
      toggle() {},
      getState() { return null; },
      destroy() {}
    };
  }

  const stale = doc.getElementById(AOC_WORKBENCH_OVERLAY_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  if (provider && typeof provider.setManualSkyPreset === 'function' && prefs.manualSkyPreset) {
    provider.setManualSkyPreset(prefs.manualSkyPreset);
  }

  const state = {
    open: false,
    theme: prefs.theme || 'parchment',
    revealMode: prefs.revealMode === 'open' ? 'open' : 'blackbox',
    discipline: prefs.discipline || 'alchemy',
    craftTier: 'final',
    targetName: '',
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    searchQuery: '',
    invFilter: 'all',
    drawerOpen: false,
    pendingTargetSlot: null,
    preprocessOpen: true,
    preprocessItem: null,
    preprocessMethodId: 'grind',
    preprocessQty: 1,
    slots: {
      primary: null,
      secondary: null,
      medium: null,
      catalyst: null
    },
    inventory: [],
    filteredCount: 0,
    sourceShape: 'empty',
    actorStats: null,
    statusMessage: '已就绪 · 宿主变量 100% 只读',
    pendingConfirm: null // { actionText, existingPreview, sourceLabel }
  };

  const overlay = doc.createElement('div');
  overlay.id = AOC_WORKBENCH_OVERLAY_ID;
  overlay.className = 'aoc-portal-root aoc-overlay aoc-theme-' + state.theme;
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '阿斯塔利亚 · 神秘学生产调剂台');
  overlay.setAttribute('data-aoc-role', 'workbench-overlay');

  overlay.innerHTML =
    '<div class="aoc-shell" data-aoc-role="workbench">' +
      '<div class="aoc-header" data-aoc-section="header"></div>' +
      '<div class="aoc-subbar" data-aoc-section="subbar"></div>' +
      '<div class="aoc-body">' +
        '<aside class="aoc-col aoc-col-inventory" data-aoc-section="inventory">' +
          '<div class="aoc-inv-head">' +
            '<div class="aoc-inv-title-row">' +
              '<span class="aoc-section-label">' + renderAocIcon('drawer', 14) + ' 背包可调剂素材 <span class="aoc-muted" data-aoc-role="inv-count"></span></span>' +
              '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="close-drawer">' + renderAocIcon('close', 13) + ' 收起</button>' +
            '</div>' +
            '<input type="search" class="aoc-input" data-aoc-input="search" placeholder="搜索真名、别名或星曜..." />' +
            '<div class="aoc-filter-row" data-aoc-role="inv-filters"></div>' +
          '</div>' +
          '<div class="aoc-inv-list" data-aoc-role="inv-list"></div>' +
        '</aside>' +
        '<main class="aoc-col aoc-col-center" data-aoc-section="center">' +
          '<section class="aoc-card" data-aoc-section="preprocess"></section>' +
          '<section class="aoc-card" data-aoc-section="vessel-meta">' +
            '<div class="aoc-card-head">' +
              '<span class="aoc-section-label" data-aoc-role="vessel-heading"></span>' +
              '<div class="aoc-filter-row" data-aoc-role="tier-toggle"></div>' +
            '</div>' +
            '<div class="aoc-form-grid">' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-name">目标造物名称</label>' +
                '<input id="aoc-target-name" type="text" class="aoc-input" data-aoc-input="target-name" placeholder="例：镜霜隐息露 / 炽纹短刃" />' +
              '</div>' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-quality">目标品质</label>' +
                '<select id="aoc-target-quality" class="aoc-input" data-aoc-input="target-quality"></select>' +
              '</div>' +
              '<div class="aoc-field">' +
                '<label for="aoc-target-qty">数量</label>' +
                '<input id="aoc-target-qty" type="number" min="1" max="99" class="aoc-input" data-aoc-input="target-qty" value="1" />' +
              '</div>' +
            '</div>' +
            '<div class="aoc-card-head" data-aoc-role="blueprint-row"></div>' +
            '<div class="aoc-slots-grid" data-aoc-role="slots-grid"></div>' +
            '<div data-aoc-role="warnings-area"></div>' +
          '</section>' +
        '</main>' +
        '<section class="aoc-col aoc-col-preview" data-aoc-section="preview"></section>' +
      '</div>' +
      '<footer class="aoc-footer" data-aoc-section="footer"></footer>' +
    '</div>';

  doc.body.appendChild(overlay);

  const $header = overlay.querySelector('[data-aoc-section="header"]');
  const $subbar = overlay.querySelector('[data-aoc-section="subbar"]');
  const $invPanel = overlay.querySelector('[data-aoc-section="inventory"]');
  const $invCount = overlay.querySelector('[data-aoc-role="inv-count"]');
  const $invFilters = overlay.querySelector('[data-aoc-role="inv-filters"]');
  const $invList = overlay.querySelector('[data-aoc-role="inv-list"]');
  const $preprocess = overlay.querySelector('[data-aoc-section="preprocess"]');
  const $vesselHeading = overlay.querySelector('[data-aoc-role="vessel-heading"]');
  const $tierToggle = overlay.querySelector('[data-aoc-role="tier-toggle"]');
  const $blueprintRow = overlay.querySelector('[data-aoc-role="blueprint-row"]');
  const $slotsGrid = overlay.querySelector('[data-aoc-role="slots-grid"]');
  const $warningsArea = overlay.querySelector('[data-aoc-role="warnings-area"]');
  const $preview = overlay.querySelector('[data-aoc-section="preview"]');
  const $footer = overlay.querySelector('[data-aoc-section="footer"]');

  const $searchInput = overlay.querySelector('[data-aoc-input="search"]');
  const $targetNameInput = overlay.querySelector('[data-aoc-input="target-name"]');
  const $targetQualitySelect = overlay.querySelector('[data-aoc-input="target-quality"]');
  const $targetQtyInput = overlay.querySelector('[data-aoc-input="target-qty"]');

  // Populate quality select once
  $targetQualitySelect.innerHTML = QUALITY_TIERS.map(
    (q) => '<option value="' + q.id + '">' + q.id + ' (DC ' + q.baseDc + ')</option>'
  ).join('');
  $targetQualitySelect.value = state.targetQuality;

  function refreshInventoryFromHost() {
    const statData = readHostStatData(win);
    const catalog = provider ? provider.listOccultCatalog() : null;
    const scanned = scanInventoryForCrafting(statData, catalog);
    state.inventory = scanned.items;
    state.filteredCount = scanned.filteredCount;
    state.sourceShape = scanned.sourceShape;
    state.actorStats = scanned.actorStats;
  }

  function computeCurrentReaction() {
    const skyContext = provider ? provider.getSkyContext() : null;
    const reaction = evaluateCraftingReaction({
      discipline: state.discipline,
      craftTier: state.craftTier,
      slots: state.slots,
      skyContext,
      targetQuality: state.targetQuality,
      quantity: state.quantity,
      hasBlueprint: state.hasBlueprint,
      actorStats: state.actorStats
    });
    const composed = composeBlackboxAndRiddle(reaction);
    const actionText = reaction.ready
      ? buildReactionActionText({
          reaction,
          composed,
          skyContext,
          targetName: state.targetName
        })
      : '';
    return { skyContext, reaction, composed, actionText };
  }

  function renderHeader(skyContext) {
    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    let skySummary = '独立离线模式';
    if (isLive) {
      const periodLabels = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
      const t = skyContext.time;
      const tStr = t ? (t.month + '月' + t.day + '日·' + (periodLabels[t.period] || '')) : '';
      const locStr = skyContext.location && skyContext.location.regionName ? skyContext.location.regionName : '';
      const weatherStr = (skyContext.activeSkyOccult || []).map((a) => a.name).slice(0, 2).join('/');
      const moons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      const moonTags = [];
      if (moons && moons.redMoon && moons.redMoon.tidalStrength >= 1) moonTags.push('赤月潮');
      if (moons && moons.silverMoon && moons.silverMoon.tidalStrength >= 1) moonTags.push('银月潮');
      if (moons && moons.cyanMoon && moons.cyanMoon.tidalStrength >= 1) moonTags.push('青月潮');
      skySummary = ['星联在线', locStr, tStr, weatherStr, moonTags.join('·')].filter(Boolean).join(' · ');
    }

    const manualPresetHtml = !isLive && provider && typeof provider.listManualSkyPresets === 'function'
      ? '<select class="aoc-sky-select" data-aoc-input="manual-sky" aria-label="离线模拟天时">' +
        provider.listManualSkyPresets().map((p) => {
          const sel = p.id === provider.getManualSkyPreset() ? ' selected' : '';
          return '<option value="' + aocEscapeHtml(p.id) + '"' + sel + '>' + aocEscapeHtml(p.label) + '</option>';
        }).join('') +
        '</select>'
      : '';

    $header.innerHTML =
      '<div class="aoc-title-group">' +
        renderAocIcon('launcher', 18) +
        '<h2 class="aoc-title">阿斯塔利亚 · 神秘学调剂台</h2>' +
        '<span class="aoc-sky-pill' + (isLive ? ' aoc-live' : '') + '" data-aoc-role="sky-status">' +
          renderAocIcon(isLive ? 'moon' : 'mercury', 12) +
          '<span>' + aocEscapeHtml(skySummary) + '</span>' +
        '</span>' +
        manualPresetHtml +
      '</div>' +
      '<div class="aoc-header-actions">' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="open-drawer">' +
          renderAocIcon('drawer', 13) + ' 选材 (' + state.inventory.length + ')' +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="refresh-inv" title="只读重新扫描背包">' +
          renderAocIcon('refresh', 13) + ' 刷新背包' +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="toggle-theme" title="切换羊皮纸/曜石主题">' +
          renderAocIcon('theme', 13) + ' ' + (state.theme === 'obsidian' ? '羊皮纸' : '曜石') +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="close" aria-label="关闭调剂台">' +
          renderAocIcon('close', 14) +
        '</button>' +
      '</div>';
  }

  function renderSubbar(reaction) {
    const discKeys = ['alchemy', 'forging', 'cooking', 'tailoring'];
    const tabsHtml = discKeys.map((id) => {
      const d = CRAFT_DISCIPLINES[id];
      const activeCls = state.discipline === id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + activeCls + '" data-aoc-action="set-discipline" data-aoc-value="' + id + '">' +
        renderAocIcon(id, 13) + ' ' + d.name + '（' + d.attribute + '）</button>';
    }).join('');

    let actorHtml = '<span class="aoc-muted">只读模式 · 零写回</span>';
    if (state.actorStats) {
      const discAttr = reaction.discipline.attribute;
      const attrVal = state.actorStats.attributes ? state.actorStats.attributes[discAttr] : null;
      const parts = [];
      if (attrVal != null) parts.push(discAttr + ' ' + attrVal);
      if (state.actorStats.lifeTier != null) parts.push('生命层级 ' + state.actorStats.lifeTier);
      if (reaction.dicePoolAdvice) parts.push('参考骰池：' + reaction.dicePoolAdvice.label);
      if (parts.length > 0) {
        actorHtml = '<span>' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
    }

    const isOpenMode = state.revealMode === 'open';
    $subbar.innerHTML =
      '<div class="aoc-disc-tabs">' + tabsHtml + '</div>' +
      '<div class="aoc-actor-ref">' + actorHtml + '</div>' +
      '<div class="aoc-reveal-switch" role="group" aria-label="炉内预览视角">' +
        '<button type="button" class="aoc-reveal-opt' + (!isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="blackbox">' +
          renderAocIcon('eyeClosed', 13) + ' 黑箱感官' +
        '</button>' +
        '<button type="button" class="aoc-reveal-opt' + (isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="open">' +
          renderAocIcon('eyeOpen', 13) + ' 明牌解析' +
        '</button>' +
      '</div>';
  }

  function renderInventory() {
    $invPanel.classList.toggle('aoc-drawer-open', Boolean(state.drawerOpen));
    $invCount.textContent = '(' + state.inventory.length + '种' + (state.filteredCount > 0 ? ' · 已滤' + state.filteredCount + '杂物' : '') + ')';

    const filters = [
      { id: 'all', label: '全部' },
      { id: 'material', label: '材料' },
      { id: 'plant', label: '植物' },
      { id: 'blue-lamp', label: '蓝灯野生' }
    ];
    $invFilters.innerHTML = filters.map((f) => {
      const cls = state.invFilter === f.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-inv-filter" data-aoc-value="' + f.id + '">' + f.label + '</button>';
    }).join('');

    const q = state.searchQuery.trim().toLowerCase();
    const list = state.inventory.filter((item) => {
      if (state.invFilter === 'material' && item.profile.domain !== 'material') return false;
      if (state.invFilter === 'plant' && item.profile.domain !== 'plant') return false;
      if (state.invFilter === 'blue-lamp' && item.matchSource !== 'blue-lamp') return false;
      if (!q) return true;
      const haystack = [
        item.displayName,
        item.rawName,
        item.quality,
        item.profile.occultRaw,
        (item.profile.aliases || []).join(' '),
        (item.profile.stars || []).map((s) => s.starName + (LUMINARIES[s.luminary] ? LUMINARIES[s.luminary].name : '')).join(' ')
      ].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });

    if (list.length === 0) {
      $invList.innerHTML = '<div class="aoc-muted" style="padding:12px 4px;">未扫描到匹配的可调剂神秘学材料。若刚获得新掉落物，可点击右上角「刷新背包」。</div>';
      return;
    }

    $invList.innerHTML = list.map((item) => {
      const firstStar = item.profile.stars && item.profile.stars[0];
      const lumIcon = firstStar ? renderAocIcon(firstStar.luminary, 13) : renderAocIcon('spark', 13);
      const sourceBadge = item.matchSource === 'blue-lamp'
        ? '<span class="aoc-badge aoc-badge-accent">蓝灯自解</span>'
        : '<span class="aoc-badge">名录</span>';
      const starSummary = (item.profile.stars || []).map((s) => s.starName).join(' · ') || '未定星位';
      const targetQuickBtn = state.pendingTargetSlot
        ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="assign-slot" data-aoc-slot="' + state.pendingTargetSlot + '" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">填入当前槽位</button>'
        : '';

      return '<div class="aoc-inv-card" data-aoc-item="' + aocEscapeHtml(item.displayName) + '">' +
        '<div class="aoc-inv-card-top">' +
          '<span class="aoc-inv-name">' + lumIcon + ' <span>' + aocEscapeHtml(item.displayName) + '</span></span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(item.quality) + ' ×' + item.quantity + '</span>' +
        '</div>' +
        '<div class="aoc-inv-card-top">' +
          '<span class="aoc-muted">' + aocEscapeHtml(item.profile.essenceHead + ' · ' + starSummary) + '</span>' +
          sourceBadge +
        '</div>' +
        '<div class="aoc-inv-actions">' +
          targetQuickBtn +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="to-preprocess" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">前道</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="primary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">主材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="secondary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">副材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="medium" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">中和</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="assign-slot" data-aoc-slot="catalyst" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '">催化</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderPreprocessStation() {
    const methods = listPreprocessMethods(state.discipline);
    const activeMethod = getPreprocessMethod(state.discipline, state.preprocessMethodId);
    state.preprocessMethodId = activeMethod.id;

    const headHtml =
      '<div class="aoc-card-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('mortar', 15) + ' 前道基础加工仪式位（磨粉 / 提露 / 熔锭 / 备料 / 纺线）</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-preprocess">' +
          (state.preprocessOpen ? '折叠' : '展开') +
        '</button>' +
      '</div>';

    if (!state.preprocessOpen) {
      $preprocess.innerHTML = headHtml;
      return;
    }

    const methodBtns = methods.map((m) => {
      const cls = m.id === activeMethod.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-prep-method" data-aoc-value="' + m.id + '">' + aocEscapeHtml(m.label) + '</button>';
    }).join('');

    let bodyHtml = '';
    if (!state.preprocessItem) {
      bodyHtml = '<div class="aoc-muted">可选：点击左侧素材的「前道」按钮放入整株草药或原矿，经研磨/提露柔化躁性后再入反应釜，或直接一键发起无检定基础加工。</div>';
    } else {
      const previewItem = applyPreprocessTransform(state.preprocessItem, activeMethod.id, state.discipline, state.preprocessQty);
      bodyHtml =
        '<div class="aoc-inv-card-top">' +
          '<span><strong>' + aocEscapeHtml(state.preprocessItem.displayName) + '</strong> (' + aocEscapeHtml(state.preprocessItem.quality) + ') → <strong>' + aocEscapeHtml(previewItem.displayName) + '</strong></span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-preprocess">' + renderAocIcon('trash', 12) + ' 清空</button>' +
        '</div>' +
        '<div class="aoc-filter-row">' + methodBtns + '</div>' +
        '<div class="aoc-inv-actions">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="commit-preprocess" data-aoc-slot="primary">前道转化并入主材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="commit-preprocess" data-aoc-slot="secondary">前道转化并入副材</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="produce-preprocess-only">仅发起纯基础加工（填入输入框）</button>' +
        '</div>';
    }

    $preprocess.innerHTML = headHtml + bodyHtml;
  }

  function renderVessel(reaction) {
    $vesselHeading.innerHTML = renderAocIcon(state.discipline, 15) + ' 四槽反应釜 · ' + aocEscapeHtml(reaction.discipline.toolName);

    $tierToggle.innerHTML =
      '<button type="button" class="aoc-btn aoc-btn-sm' + (state.craftTier === 'semi' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="semi">半成品</button>' +
      '<button type="button" class="aoc-btn aoc-btn-sm' + (state.craftTier === 'final' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="final">成品</button>' +
      '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-all-slots">' + renderAocIcon('trash', 12) + ' 清空全槽</button>';

    $blueprintRow.innerHTML =
      '<label style="display:inline-flex;align-items:center;gap:6px;font-size:12px;cursor:pointer;">' +
        '<input type="checkbox" data-aoc-input="blueprint"' + (state.hasBlueprint ? ' checked' : '') + ' />' +
        '<span>持有对应制作图纸（允许成品批量与豁免非图纸降级）</span>' +
      '</label>' +
      '<span class="aoc-muted">原版基准 DC 保持不变：' + reaction.baseDc + '（' + reaction.effectiveQuality + '）</span>';

    $slotsGrid.innerHTML = SLOT_DEFS.map((def) => {
      const item = state.slots[def.key];
      if (!item) {
        return '<div class="aoc-slot" data-aoc-slot="' + def.key + '">' +
          '<div class="aoc-slot-head"><span class="aoc-slot-title">' + def.label + '</span>' +
            (def.required ? '<span class="aoc-badge aoc-badge-accent">必填</span>' : '<span class="aoc-badge">选填</span>') +
          '</div>' +
          '<div class="aoc-slot-empty" data-aoc-action="pick-slot" data-aoc-slot="' + def.key + '">点击择材或从左侧投入 · ' + def.hint + '</div>' +
        '</div>';
      }

      const firstStar = item.profile.stars && item.profile.stars[0];
      const prepBadge = item.preprocessMeta && item.preprocessMeta.applied
        ? '<span class="aoc-badge aoc-badge-good">已前道·' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>'
        : '';

      return '<div class="aoc-slot aoc-slot-filled" data-aoc-slot="' + def.key + '">' +
        '<div class="aoc-slot-head">' +
          '<span class="aoc-slot-title">' + def.label + '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + def.key + '" aria-label="清空槽位">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-slot-item-name">' +
          (firstStar ? renderAocIcon(firstStar.luminary, 14) : renderAocIcon('spark', 14)) +
          '<span>' + aocEscapeHtml(item.displayName) + '</span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(item.quality) + ' ×' + (item.useQty || 1) + '</span>' +
          prepBadge +
        '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(item.profile.occultRaw || item.profile.essenceHead) + '</div>' +
      '</div>';
    }).join('');

    const alerts = [];
    if (reaction.downgradeWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="same-quality">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.downgradeWarning) + '</span></div>');
    }
    if (reaction.controlledLicenseWarning) {
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="controlled">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.controlledLicenseWarning) + '</span></div>');
    }
    if (reaction.blueprintWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="blueprint">' + renderAocIcon('warning', 14) + '<span>' + aocEscapeHtml(reaction.blueprintWarning) + '</span></div>');
    }
    $warningsArea.innerHTML = alerts.join('');
  }

  function renderPreview(reaction, composed, actionText) {
    const isOpen = state.revealMode === 'open';
    const bb = composed.blackbox;

    // Common sensory vessel card (always shown; numbers only in open mode)
    const vesselCardHtml =
      '<div class="aoc-vessel-meter" data-aoc-preview-mode="' + state.revealMode + '">' +
        '<div class="aoc-vessel-swatch-row">' +
          '<span class="aoc-section-label">' +
            '<span class="aoc-vessel-dot" style="background:' + aocEscapeHtml(bb.vesselHex) + ';"></span>' +
            '釜象 · ' + aocEscapeHtml(bb.vesselColorName) +
          '</span>' +
          '<span class="aoc-badge">' + aocEscapeHtml(bb.thermalState) + '</span>' +
        '</div>' +
        '<div class="aoc-thermo-bar" title="炉温指针"><div class="aoc-thermo-fill" style="width:' + bb.thermalLevel + '%;"></div></div>' +
        '<div style="font-size:12px;">' + aocEscapeHtml(bb.sensoryVisual) + '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(bb.balanceHint) + '</div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(bb.skyWhisper) + '</div>' +
      '</div>';

    if (!isOpen) {
      // Pure Blackbox Mode: NO checkBonus numbers, NO S/M/L numbers, NO operator numeric deltas
      const fragsHtml = (bb.fragments || []).map((f) => '<span class="aoc-fragment">' + aocEscapeHtml(f) + '</span>').join('');
      $preview.innerHTML =
        '<div class="aoc-card-head">' +
          '<span class="aoc-section-label">' + renderAocIcon('eyeClosed', 15) + ' 炉内黑箱感官视窗</span>' +
          '<span class="aoc-badge">数值隐藏</span>' +
        '</div>' +
        vesselCardHtml +
        '<div class="aoc-card">' +
          '<span class="aoc-section-label">' + renderAocIcon('spark', 14) + ' 蒸气闪烁意象残片</span>' +
          '<div class="aoc-fragment-list">' + fragsHtml + '</div>' +
          '<div class="aoc-muted">当前处于默认黑箱模式：仅呈现物态感官与意象残片。点击【生产】时，确定性算出的检定加值与完整谜语将填入酒馆输入框供你审阅；也可随时切换顶部「明牌解析」查看全算子。</div>' +
        '</div>';
      return;
    }

    // Open Mode: Full TriPrima, Golden Mercury Band, Operators, Sky Modifiers, Clamped checkBonus, Full Riddle & Action Preview
    const tp = reaction.triPrima;
    const sPct = Math.round(tp.ratios.sulfur * 100);
    const mPct = Math.round(tp.ratios.mercury * 100);
    const lPct = Math.round(tp.ratios.salt * 100);

    const bonusSignText = reaction.checkBonus > 0
      ? '检定加成 ' + formatCheckBonus(reaction.checkBonus)
      : (reaction.checkBonus < 0 ? '检定减值 ' + formatCheckBonus(reaction.checkBonus) : '检定 ±0');
    const opRowsHtml = reaction.allModifiers.length > 0
      ? reaction.allModifiers.map((op) => {
          const badgeCls = op.delta > 0 ? 'aoc-badge-good' : 'aoc-badge-danger';
          const deltaLabel = formatCheckBonusLabel(op.delta);
          return '<div class="aoc-op-item">' +
            '<div class="aoc-op-top"><span>' + aocEscapeHtml(op.name) + '</span><span class="aoc-badge ' + badgeCls + '">' + deltaLabel + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(op.detail) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="aoc-muted">当前尚未触发特殊配伍算子（检定 ±0）。</div>';

    $preview.innerHTML =
      '<div class="aoc-card-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('eyeOpen', 15) + ' 明牌算子与检定加值解析</span>' +
        '<span class="aoc-badge aoc-badge-accent">完全透明</span>' +
      '</div>' +
      '<div class="aoc-dc-banner" data-aoc-role="open-bonus-banner">' +
        '<div>' +
          '<div class="aoc-muted">原版基准 DC 保持不变（' + aocEscapeHtml(reaction.effectiveQuality) + '基准 DC <strong>' + reaction.baseDc + '</strong>）</div>' +
          (reaction.clampNote ? '<div class="aoc-muted">' + aocEscapeHtml(reaction.clampNote) + '</div>' : '') +
        '</div>' +
        '<span class="aoc-dc-big">' + aocEscapeHtml(bonusSignText) + '</span>' +
      '</div>' +
      '<div class="aoc-card">' +
        '<div class="aoc-card-head">' +
          '<span class="aoc-section-label">三原素分布</span>' +
          '<span class="aoc-badge' + (tp.inGoldenMercuryBand ? ' aoc-badge-good' : '') + '">' +
            (tp.inGoldenMercuryBand ? '汞桥落入黄金区间' : '汞占比 ' + mPct + '% (目标 25%-50%)') +
          '</span>' +
        '</div>' +
        '<div class="aoc-triprima-row">' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('sulfur', 12) + ' 硫 S</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + sPct + '%;"></div></div><span>' + tp.sulfur + ' (' + sPct + '%)</span></div>' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('mercuryPrima', 12) + ' 汞 M</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + mPct + '%;"></div></div><span>' + tp.mercury + ' (' + mPct + '%)</span></div>' +
          '<div class="aoc-triprima-item"><span>' + renderAocIcon('salt', 12) + ' 盐 L</span><div class="aoc-bar-track"><div class="aoc-bar-fill" style="width:' + lPct + '%;"></div></div><span>' + tp.salt + ' (' + lPct + '%)</span></div>' +
        '</div>' +
        '<div class="aoc-muted">寒热极性 Heat：' + reaction.polarity.avgHeat + '（极差 ' + reaction.polarity.heatSpan + '） · 动静秩序 Order：' + reaction.polarity.avgOrder + '</div>' +
      '</div>' +
      '<div class="aoc-card">' +
        '<span class="aoc-section-label">触发算子与天时明细</span>' +
        '<div class="aoc-op-list">' + opRowsHtml + '</div>' +
      '</div>' +
      (composed.riddle && composed.riddle.fullText
        ? '<div class="aoc-card">' +
            '<span class="aoc-section-label">三段式空泛谜语叙事方向</span>' +
            '<div class="aoc-riddle-box">' + aocEscapeHtml(composed.riddle.fullText) + '</div>' +
          '</div>'
        : '') +
      (actionText
        ? '<div class="aoc-card">' +
            '<span class="aoc-section-label">即将填入输入框的行动文本预览</span>' +
            '<pre class="aoc-pre-preview">' + aocEscapeHtml(actionText) + '</pre>' +
          '</div>'
        : '');
  }

  function renderFooter(reaction) {
    let confirmHtml = '';
    if (state.pendingConfirm) {
      confirmHtml =
        '<div class="aoc-confirm-strip" data-aoc-role="overwrite-confirm">' +
          '<div class="aoc-confirm-text">' +
            '<strong>检测到聊天输入框内已有草稿：</strong>「' + aocEscapeHtml(state.pendingConfirm.existingPreview) + '」——请选择处理方式（绝不静默覆盖）：' +
          '</div>' +
          '<div class="aoc-confirm-btns">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="confirm-append">追加到末尾</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-replace">替换现有内容</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-copy">仅复制到剪贴板</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="confirm-cancel">取消</button>' +
          '</div>' +
        '</div>';
    }

    const canProduce = Boolean(reaction.canProduce);
    $footer.innerHTML =
      confirmHtml +
      '<div class="aoc-footer-main">' +
        '<span class="aoc-muted" data-aoc-role="status-msg">' + aocEscapeHtml(state.statusMessage) + '</span>' +
        '<div class="aoc-footer-actions">' +
          '<button type="button" class="aoc-btn" data-aoc-action="copy-action"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('copy', 14) + ' 仅复制' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-primary" data-aoc-action="produce"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('spark', 14) + ' 生产并填入输入框' +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function renderAll() {
    overlay.classList.toggle('aoc-open', Boolean(state.open));
    overlay.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
    overlay.classList.add('aoc-theme-' + state.theme);
    const { skyContext, reaction, composed, actionText } = computeCurrentReaction();
    renderHeader(skyContext);
    renderSubbar(reaction);
    renderInventory();
    renderPreprocessStation();
    renderVessel(reaction);
    renderPreview(reaction, composed, actionText);
    renderFooter(reaction);
  }

  function findInventoryByStackId(stackId) {
    return state.inventory.find((it) => it.stackId === stackId) || null;
  }

  function assignItemToSlot(slotKey, itemEntry) {
    if (!itemEntry || !SLOT_DEFS.some((s) => s.key === slotKey)) return;
    state.slots[slotKey] = {
      ...itemEntry,
      useQty: itemEntry.useQty || 1
    };
    if (slotKey === 'primary' && itemEntry.quality) {
      state.targetQuality = itemEntry.quality;
      $targetQualitySelect.value = state.targetQuality;
    }
    state.pendingTargetSlot = null;
    state.drawerOpen = false;
    state.pendingConfirm = null;
    state.statusMessage = '已将[' + itemEntry.displayName + ']置入' + (SLOT_DEFS.find((s) => s.key === slotKey).label);
    renderAll();
  }

  async function dispatchActionText(actionText, mode, sourceLabel) {
    if (!actionText) return;
    const res = await writeTextToChatInput(actionText, { mode: mode || 'auto', win });
    if (res.status === 'needs-confirm') {
      state.pendingConfirm = {
        actionText,
        existingPreview: res.existingPreview || '（已有内容）',
        sourceLabel: sourceLabel || '生产行动文本'
      };
      state.statusMessage = '输入框非空，请确认追加、替换或仅复制。';
      renderAll();
      return;
    }
    state.pendingConfirm = null;
    if (res.status === 'written') {
      state.statusMessage = '已将' + (sourceLabel || '生产行动文本') + '填入聊天输入框（' + (res.modeUsed === 'append' ? '已追加' : '已写入') + '）。';
      renderAll();
      // Keep UI state clean; close workbench after short tick or immediately if desired
      close();
      return;
    }
    if (res.status === 'copied' || res.status === 'copied-no-textarea') {
      state.statusMessage = res.status === 'copied-no-textarea'
        ? '未定位到聊天输入框，已自动复制到剪贴板。'
        : '已将行动文本复制到剪贴板。';
      renderAll();
      return;
    }
    state.statusMessage = '未能写入输入框，请手动在明牌模式复制文本。';
    renderAll();
  }

  // Event delegation on overlay
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      close();
      return;
    }
    const target = ev.target && ev.target.closest ? ev.target.closest('[data-aoc-action]') : null;
    if (!target) return;

    const action = target.getAttribute('data-aoc-action');
    const val = target.getAttribute('data-aoc-value');
    const slotKey = target.getAttribute('data-aoc-slot');
    const stackId = target.getAttribute('data-aoc-stack');

    if (action === 'close') {
      close();
    } else if (action === 'refresh-inv') {
      refreshInventoryFromHost();
      state.statusMessage = '已重新只读扫描背包（发现 ' + state.inventory.length + ' 种可调剂素材）。';
      renderAll();
    } else if (action === 'toggle-theme') {
      state.theme = state.theme === 'obsidian' ? 'parchment' : 'obsidian';
      saveAocPrefs({ theme: state.theme }, win);
      onThemeChange(state.theme);
      renderAll();
    } else if (action === 'set-discipline' && CRAFT_DISCIPLINES[val]) {
      state.discipline = val;
      const methods = listPreprocessMethods(val);
      state.preprocessMethodId = methods[0].id;
      saveAocPrefs({ discipline: val }, win);
      renderAll();
    } else if (action === 'set-reveal') {
      state.revealMode = val === 'open' ? 'open' : 'blackbox';
      saveAocPrefs({ revealMode: state.revealMode }, win);
      renderAll();
    } else if (action === 'set-inv-filter') {
      state.invFilter = val || 'all';
      renderInventory();
    } else if (action === 'open-drawer') {
      state.drawerOpen = true;
      renderInventory();
    } else if (action === 'close-drawer') {
      state.drawerOpen = false;
      state.pendingTargetSlot = null;
      renderInventory();
    } else if (action === 'pick-slot') {
      state.pendingTargetSlot = slotKey;
      state.drawerOpen = true;
      state.statusMessage = '请从背包素材中择取放入「' + slotKey + '」槽位。';
      renderAll();
    } else if (action === 'assign-slot') {
      const found = findInventoryByStackId(stackId);
      if (found) assignItemToSlot(slotKey, found);
    } else if (action === 'clear-slot' && slotKey) {
      state.slots[slotKey] = null;
      state.pendingConfirm = null;
      renderAll();
    } else if (action === 'clear-all-slots') {
      state.slots = { primary: null, secondary: null, medium: null, catalyst: null };
      state.pendingConfirm = null;
      state.statusMessage = '已清空反应釜四槽。';
      renderAll();
    } else if (action === 'to-preprocess') {
      const found = findInventoryByStackId(stackId);
      if (found) {
        state.preprocessItem = found;
        state.preprocessOpen = true;
        state.preprocessQty = 1;
        state.drawerOpen = false;
        state.statusMessage = '已将[' + found.displayName + ']置入前道基础加工仪式位。';
        renderAll();
      }
    } else if (action === 'toggle-preprocess') {
      state.preprocessOpen = !state.preprocessOpen;
      renderPreprocessStation();
    } else if (action === 'set-prep-method') {
      state.preprocessMethodId = val;
      renderPreprocessStation();
    } else if (action === 'clear-preprocess') {
      state.preprocessItem = null;
      renderPreprocessStation();
    } else if (action === 'commit-preprocess') {
      if (state.preprocessItem) {
        const transformed = applyPreprocessTransform(
          state.preprocessItem,
          state.preprocessMethodId,
          state.discipline,
          state.preprocessQty
        );
        if (transformed) {
          state.preprocessItem = null;
          assignItemToSlot(slotKey || 'primary', transformed);
        }
      }
    } else if (action === 'produce-preprocess-only') {
      if (state.preprocessItem) {
        const transformed = applyPreprocessTransform(
          state.preprocessItem,
          state.preprocessMethodId,
          state.discipline,
          state.preprocessQty
        );
        const text = buildPreprocessActionText({
          discipline: state.discipline,
          preprocessedItem: transformed
        });
        dispatchActionText(text, 'auto', '基础加工文本');
      }
    } else if (action === 'set-tier') {
      state.craftTier = val === 'semi' ? 'semi' : 'final';
      renderAll();
    } else if (action === 'produce') {
      const { actionText } = computeCurrentReaction();
      dispatchActionText(actionText, 'auto', '生产制作文本');
    } else if (action === 'copy-action') {
      const { actionText } = computeCurrentReaction();
      dispatchActionText(actionText, 'copy', '生产制作文本');
    } else if (action === 'confirm-append' && state.pendingConfirm) {
      dispatchActionText(state.pendingConfirm.actionText, 'append', state.pendingConfirm.sourceLabel);
    } else if (action === 'confirm-replace' && state.pendingConfirm) {
      dispatchActionText(state.pendingConfirm.actionText, 'replace', state.pendingConfirm.sourceLabel);
    } else if (action === 'confirm-copy' && state.pendingConfirm) {
      dispatchActionText(state.pendingConfirm.actionText, 'copy', state.pendingConfirm.sourceLabel);
    } else if (action === 'confirm-cancel') {
      state.pendingConfirm = null;
      state.statusMessage = '已取消写入，保留输入框原草稿。';
      renderAll();
    }
  });

  // Stable form input listeners (no focus loss on typing)
  $searchInput.addEventListener('input', () => {
    state.searchQuery = $searchInput.value;
    renderInventory();
  });

  $targetNameInput.addEventListener('input', () => {
    state.targetName = $targetNameInput.value;
    const { reaction, composed, actionText } = computeCurrentReaction();
    renderPreview(reaction, composed, actionText);
  });

  $targetQualitySelect.addEventListener('change', () => {
    state.targetQuality = $targetQualitySelect.value;
    renderAll();
  });

  $targetQtyInput.addEventListener('input', () => {
    const num = Math.max(1, Math.min(99, parseInt($targetQtyInput.value, 10) || 1));
    state.quantity = num;
    renderAll();
  });

  overlay.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const inputType = t.getAttribute('data-aoc-input');
    if (inputType === 'blueprint') {
      state.hasBlueprint = Boolean(t.checked);
      renderAll();
    } else if (inputType === 'manual-sky' && provider && typeof provider.setManualSkyPreset === 'function') {
      provider.setManualSkyPreset(t.value);
      saveAocPrefs({ manualSkyPreset: t.value }, win);
      renderAll();
    }
  });

  function onKeyDown(ev) {
    if (state.open && ev.key === 'Escape') {
      close();
    }
  }
  win.addEventListener('keydown', onKeyDown);

  const unsubProvider = provider && typeof provider.subscribe === 'function'
    ? provider.subscribe(() => {
        if (state.open) {
          refreshInventoryFromHost();
          renderAll();
        }
      })
    : null;

  function open() {
    refreshInventoryFromHost();
    state.open = true;
    state.pendingConfirm = null;
    renderAll();
  }

  function close() {
    state.open = false;
    state.drawerOpen = false;
    state.pendingConfirm = null;
    overlay.classList.remove('aoc-open');
  }

  function toggle() {
    if (state.open) close();
    else open();
  }

  return {
    element: overlay,
    isOpen() { return state.open; },
    open,
    close,
    toggle,
    refreshInventory() {
      refreshInventoryFromHost();
      if (state.open) renderAll();
    },
    getState() {
      const { skyContext, reaction, composed, actionText } = computeCurrentReaction();
      return {
        open: state.open,
        theme: state.theme,
        revealMode: state.revealMode,
        discipline: state.discipline,
        craftTier: state.craftTier,
        inventoryCount: state.inventory.length,
        filteredCount: state.filteredCount,
        sourceShape: state.sourceShape,
        skyContext,
        reaction,
        composed,
        actionText
      };
    },
    destroy() {
      win.removeEventListener('keydown', onKeyDown);
      if (typeof unsubProvider === 'function') {
        try { unsubProvider(); } catch (_) {}
      }
      if (overlay.parentNode) {
        overlay.parentNode.removeChild(overlay);
      }
    }
  };
}

module.exports = {
  AOC_WORKBENCH_OVERLAY_ID,
  createCraftingWorkbench
};
