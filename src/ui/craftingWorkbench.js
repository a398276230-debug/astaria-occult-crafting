'use strict';

const { aocEscapeHtml, AOC_VERSION, AOC_BUILD_META } = require('../versioning.js');
const {
  LUMINARIES,
  STAR_LEXICON,
  QUALITY_TIERS,
  CRAFT_DISCIPLINES,
  getStarInfo,
  getDisciplineShell,
  resolveCraftTechnique,
  resolveMaterialVisualEmblem
} = require('../core/occultLexicon.js');
const {
  listPreprocessMethods,
  getPreprocessMethod,
  applyPreprocessTransform
} = require('../core/preprocessEngine.js');
const {
  MAX_ITEMS_PER_SLOT,
  normalizeSlotItems,
  computeSlotAllocations,
  canAllocateToSlot,
  canAllocateToPreprocess
} = require('../core/slotAllocation.js');
const {
  normalizeActorKey,
  getMaterialProficiency,
  syncGrimoireWithBackpack,
  recordCraftAttempt,
  findVerifiedSelfRecipe,
  deleteSelfRecipe
} = require('../core/grimoireEngine.js');
const { evaluateCraftingReaction } = require('../core/reactionOperators.js');
const { EXTRA_SATELLITES, computeRealSky, findRealSkyBody } = require('../core/skyEphemeris.js');
const { composeBlackboxAndRiddle, LUMINARY_COLOR_PALETTE } = require('../core/riddleComposer.js');
const {
  AUTO_TARGET_NAME_TOKEN,
  DEFAULT_CUSTOM_PROMPT_TEMPLATE,
  formatDcMod,
  formatDcModLabel,
  buildReactionActionText,
  buildPreprocessActionText
} = require('../core/actionTextBuilder.js');
const {
  resolveTopWindow,
  readHostStatData,
  loadAocPrefs,
  saveAocPrefs,
  loadActorGrimoire,
  saveActorGrimoire
} = require('../bridge/hostBridge.js');
const { scanInventoryForCrafting } = require('../bridge/inventoryScanner.js');
const { writeTextToChatInput } = require('../bridge/chatInputWriter.js');
const {
  checkAocUpdates,
  downloadAocUpdate,
  hotUpdateAocInSession
} = require('../bridge/updateService.js');
const { renderAocIcon } = require('./icons.js');
const { resolveStageVisualState, buildDisciplineStageModel, renderDisciplineStageSvg } = require('./stageArt.js');

const AOC_WORKBENCH_OVERLAY_ID = 'aoc-workbench-overlay';

const PARCHMENT_HUE_MAP = Object.freeze({
  '#d49a3a': '#9c6318',
  '#c84b31': '#a83820',
  '#b97a63': '#8c4f3a',
  '#9fb4c7': '#49657d',
  '#5f9ea0': '#246b70',
  '#5e9668': '#2e6e3c',
  '#7a6c8e': '#594870',
  '#6eb5c0': '#1f707e'
});

function resolveThemeAwareHue(hex, themeName) {
  const norm = String(hex || '').trim().toLowerCase();
  if (!norm) return '';
  if (themeName === 'parchment' && PARCHMENT_HUE_MAP[norm]) {
    return PARCHMENT_HUE_MAP[norm];
  }
  return hex;
}

function hexToRgbaGlow(hex, alpha) {
  const clean = String(hex || '').replace('#', '');
  if (!/^[0-9a-fA-F]{6}$/.test(clean)) {
    return 'rgba(110, 181, 192, ' + alpha + ')';
  }
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return 'rgba(' + r + ', ' + g + ', ' + b + ', ' + alpha + ')';
}

function renderMaterialThumb(profile, small) {
  const emblem = resolveMaterialVisualEmblem(profile);
  const sizeCls = small ? ' aoc-thumb-sm' : '';
  const iconSize = small ? 16 : 21;
  const imgUrl = profile && profile.imageUrl ? String(profile.imageUrl) : '';
  const imgHtml = imgUrl
    ? '<img class="aoc-thumb-img" src="' + aocEscapeHtml(imgUrl) + '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />'
    : '';
  return '<span class="aoc-thumb' + sizeCls + '" data-aoc-prima="' + emblem.prima + '">' +
    '<span class="aoc-thumb-emblem">' + renderAocIcon(emblem.key, iconSize) + '</span>' +
    imgHtml +
  '</span>';
}

const TECHNIQUE_DISCIPLINE_KEYS = ['alchemy', 'forging', 'cooking', 'tailoring'];

function normalizeCraftTechniquesMap(raw, legacySolvent) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const hasExplicit = Object.keys(src).length > 0;
  const out = {};
  for (let i = 0; i < TECHNIQUE_DISCIPLINE_KEYS.length; i++) {
    const id = TECHNIQUE_DISCIPLINE_KEYS[i];
    const shell = getDisciplineShell(id);
    const sw = shell && shell.techniqueSwitch;
    if (!sw) continue;
    const v = src[id];
    out[id] = v === sw.right.id ? sw.right.id : sw.left.id;
  }
  if (!hasExplicit && legacySolvent === 'oil' && out.alchemy === 'water') {
    out.alchemy = 'oil';
  }
  return out;
}

function createCraftingWorkbench(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const provider = options && options.provider;
  const scriptWin = options && options.scriptWin ? options.scriptWin : win;
  const onThemeChange = (options && options.onThemeChange) || function () {};
  const onDisciplineChange = (options && options.onDisciplineChange) || function () {};
  const onOpenStateChange = (options && options.onOpenStateChange) || function () {};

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
    disposed: false,
    theme: prefs.theme === 'parchment' ? 'parchment' : 'obsidian',
    revealMode: prefs.revealMode === 'open' ? 'open' : 'blackbox',
    discipline: prefs.discipline || 'alchemy',
    invScope: prefs.invScope === 'occult' ? 'occult' : 'all',
    fontScale: Number.isFinite(prefs.fontScale) ? Math.min(1.3, Math.max(0.9, prefs.fontScale)) : 1,
    updateChannel: ['stable', 'dev', 'custom'].includes(prefs.updateChannel) ? prefs.updateChannel : 'stable',
    updateRepo: typeof prefs.updateRepo === 'string' ? prefs.updateRepo : '',
    updateManifestUrl: typeof prefs.updateManifestUrl === 'string' ? prefs.updateManifestUrl : '',
    windowRect: prefs.windowRect && Number.isFinite(prefs.windowRect.w) ? { ...prefs.windowRect } : null,
    windowInteract: null,
    windowSuppressClick: false,
    updateStatus: null,
    updateBusy: false,
    updateError: '',
    craftTechniques: normalizeCraftTechniquesMap(prefs.craftTechniques, prefs.alchemySolvent),
    alchemySolvent: prefs.alchemySolvent === 'oil' ? 'oil' : 'water',
    openSkyWindow: Boolean(prefs.openSkyWindow),
    customPromptEnabled: Boolean(prefs.customPromptEnabled),
    customPromptMode: prefs.customPromptMode === 'append' ? 'append' : 'replace',
    customPromptText: (typeof prefs.customPromptText === 'string' && prefs.customPromptText.trim())
      ? prefs.customPromptText
      : DEFAULT_CUSTOM_PROMPT_TEMPLATE,
    autoTargetName: Boolean(prefs.autoTargetName),
    invCollapsed: false,
    craftTier: 'final',
    targetName: '',
    targetQuality: '优良',
    quantity: 1,
    hasBlueprint: false,
    searchQuery: '',
    invFilter: 'all',
    drawerOpen: false,
    previewDrawerOpen: false,
    pendingTargetSlot: null,
    expandedSlot: null,
    lastRenderedExpandedSlot: null,
    lastMobileViewport: null,
    skyPopoverOpen: false,
    settingsPopoverOpen: false,
    preprocessOpen: false,
    inspectorOpen: false,
    blueprintPopoverOpen: false,
    grimoireTab: 'blueprints',
    preprocessItem: null,
    preprocessMethodId: 'grind',
    preprocessQty: 1,
    slots: {
      primary: [],
      secondary: [],
      medium: [],
      catalyst: []
    },
    inventory: [],
    blueprints: [],
    rawItems: [],
    filteredCount: 0,
    plainCount: 0,
    sourceShape: 'empty',
    actorStats: null,
    craftCredentials: null,
    actorGrimoire: null,
    statusMessage: '',
    pendingConfirm: null,
    dropPulseTimer: null,
    sealCloseTimer: null,
    flyoutItemKey: null,
    flyoutPinned: false,
    flyoutOpenTimer: null,
    flyoutCloseTimer: null,
    longPressTimer: null,
    longPressHandled: false,
    longPressStartX: 0,
    longPressStartY: 0,
    lastSkyModel: null,
    astroFocusKey: null,
    astroTipPinned: false,
    astroTipTargetEl: null,
    astroTipSettleTimer: null
  };

  const overlay = doc.createElement('div');
  overlay.id = AOC_WORKBENCH_OVERLAY_ID;
  overlay.className = 'aoc-portal-root aoc-overlay aoc-theme-' + state.theme;
  overlay.setAttribute('data-aoc-theme', state.theme);
  overlay.setAttribute('role', 'dialog');
  overlay.setAttribute('aria-modal', 'true');
  overlay.setAttribute('aria-label', '阿斯塔利亚 · 神秘学生产调剂台');
  overlay.setAttribute('data-aoc-role', 'workbench-overlay');

  overlay.innerHTML =
    '<div class="aoc-shell" data-aoc-role="workbench">' +
      '<div class="aoc-ambient-layer"><div class="aoc-ambient-orb"></div></div>' +
      '<div class="aoc-resize-handle" data-aoc-role="resize-handle" aria-hidden="true">' + renderAocIcon('resizeGrip', 14) + '</div>' +
      '<header class="aoc-header" data-aoc-section="header"></header>' +
      '<div class="aoc-popover aoc-sky-popover" data-aoc-section="sky-popover"></div>' +
      '<div class="aoc-popover aoc-settings-popover" data-aoc-section="settings-popover">' +
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' + renderAocIcon('settings', 14) + ' 叙事与显示设置</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-settings-row aoc-display-row">' +
          '<span class="aoc-settings-label">界面字号</span>' +
          '<div class="aoc-scale-stepper" role="group" aria-label="界面字号缩放">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-icon" data-aoc-action="adjust-font-scale" data-aoc-value="-1" aria-label="缩小界面字号">−</button>' +
            '<output class="aoc-scale-value aoc-tabular" data-aoc-role="font-scale-value">100%</output>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-icon" data-aoc-action="adjust-font-scale" data-aoc-value="1" aria-label="放大界面字号">+</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-font-scale">重置</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<div class="aoc-settings-row aoc-display-row">' +
          '<span class="aoc-settings-label">窗口位置与大小</span>' +
          '<div class="aoc-scale-stepper">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-window-rect">重置窗口</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-hint">拖动顶部标题栏可移动窗口，拖动右下角斜纹可缩放；仅桌面端生效，位置与尺寸仅存本机。</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<div class="aoc-settings-row">' +
          '<button type="button" role="switch" aria-checked="false" aria-label="启用自定义叙事提示词" class="aoc-switch" data-aoc-action="toggle-custom-prompt" data-aoc-input="custom-prompt-enabled">' +
            '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
            '<span class="aoc-switch-label">启用自定义提示词</span>' +
          '</button>' +
          '<div class="aoc-tier-pill" role="group" aria-label="自定义提示词生效方式">' +
            '<button type="button" data-aoc-action="set-custom-prompt-mode" data-aoc-value="replace">替换默认</button>' +
            '<button type="button" data-aoc-action="set-custom-prompt-mode" data-aoc-value="append">追加在后</button>' +
          '</div>' +
        '</div>' +
        '<textarea class="aoc-prompt-textarea" data-aoc-input="custom-prompt" placeholder="编辑行动文本中的成器叙事方向提示词..."></textarea>' +
        '<div class="aoc-settings-row">' +
          '<div class="aoc-prompt-vars">' +
            '<span class="aoc-muted">占位符:</span>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{行业}}">{{行业}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{目标}}">{{目标}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{品质}}">{{品质}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{征兆}}">{{征兆}}</button>' +
            '<button type="button" class="aoc-var-chip" data-aoc-action="insert-prompt-var" data-aoc-value="{{DC修正}}">{{DC修正}}</button>' +
          '</div>' +
          '<div class="aoc-settings-actions">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="reset-custom-prompt">恢复默认</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-custom-prompt">清空</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-settings-divider"></div>' +
        '<section class="aoc-version-card" aria-label="版本与热更新">' +
          '<div class="aoc-version-head">' +
            '<div>' +
              '<span class="aoc-version-kicker">ASTARIA OCCULT ATELIER</span>' +
              '<div class="aoc-version-number"><span>v</span>' + aocEscapeHtml(AOC_VERSION) + '</div>' +
              '<span class="aoc-version-meta">本地脚本 · 规范 ' + aocEscapeHtml(AOC_BUILD_META.specVersion) + '</span>' +
            '</div>' +
            '<span class="aoc-version-badge" data-aoc-role="update-badge">当前版本</span>' +
          '</div>' +
          '<div class="aoc-tier-pill aoc-channel-pill" role="group" aria-label="热更新渠道">' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="stable">正式版</button>' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="dev">开发版</button>' +
            '<button type="button" data-aoc-action="set-update-channel" data-aoc-value="custom">自定义</button>' +
          '</div>' +
          '<input class="aoc-update-input" data-aoc-input="update-repo" type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="GitHub 仓库：owner/repo" aria-label="热更新 GitHub 仓库" />' +
          '<input class="aoc-update-input" data-aoc-input="update-manifest" type="url" inputmode="url" autocomplete="off" spellcheck="false" placeholder="自定义清单 URL（JSON：version / url / notes）" aria-label="自定义更新清单地址" hidden />' +
          '<div class="aoc-update-status" data-aoc-role="update-status" role="status" aria-live="polite">填写发布仓库后即可检查更新；未配置时不会发起网络请求。</div>' +
          '<div class="aoc-settings-row aoc-update-actions">' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="check-updates">检查更新</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-primary" data-aoc-action="apply-update" disabled>本次会话热更新</button>' +
          '</div>' +
          '<p class="aoc-update-note">热更新前会校验版本与入口并保留回滚；离线内嵌包刷新后恢复，如需永久固定请重新导入新版 JSON。</p>' +
        '</section>' +
      '</div>' +
      '<div class="aoc-body" data-aoc-role="body-grid">' +
        '<aside class="aoc-col aoc-col-inventory" data-aoc-section="inventory">' +
          '<div class="aoc-inv-collapsed-rail">' +
            '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="toggle-inv-collapse" title="展开素材匣">' +
              renderAocIcon('expandRight', 15) +
            '</button>' +
            '<span class="aoc-muted" style="writing-mode:vertical-rl;letter-spacing:2px;">素材匣</span>' +
          '</div>' +
          '<div class="aoc-inv-expanded">' +
            '<div class="aoc-mobile-slot-dock aoc-mobile-only" data-aoc-role="mobile-slot-dock"></div>' +
            '<div class="aoc-inv-head">' +
              '<div class="aoc-inv-title-row">' +
                '<span class="aoc-section-label">' + renderAocIcon('drawer', 13) + ' 素材匣 <span class="aoc-muted aoc-tabular" data-aoc-role="inv-count"></span></span>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-desktop-only" data-aoc-action="toggle-inv-collapse" title="收折素材匣">' +
                  renderAocIcon('collapseLeft', 13) +
                '</button>' +
              '</div>' +
              '<div class="aoc-inv-search-row">' +
                '<input type="search" class="aoc-input" data-aoc-input="search" placeholder="搜真名 / 别名 / 星曜..." />' +
                '<div class="aoc-scope-switch" data-aoc-role="inv-scope"></div>' +
              '</div>' +
              '<div class="aoc-filter-row" data-aoc-role="inv-filters"></div>' +
            '</div>' +
            '<div class="aoc-inv-grid" data-aoc-role="inv-list"></div>' +
          '</div>' +
        '</aside>' +
        '<main class="aoc-col aoc-col-center" data-aoc-section="center">' +
          '<div class="aoc-stepper" data-aoc-role="stepper"></div>' +
          '<div class="aoc-popover aoc-prep-popover" data-aoc-section="preprocess"></div>' +
          '<div class="aoc-arena" data-aoc-role="arena"></div>' +
          '<div class="aoc-stage-tray" data-aoc-role="stage-tray">' +
            '<div class="aoc-stage-caption" data-aoc-role="stage-caption"></div>' +
            '<button type="button" role="switch" aria-checked="false" aria-label="工艺二元开关" class="aoc-solvent-switch" data-aoc-role="technique-switch" data-aoc-action="toggle-technique">' +
              '<span class="aoc-solvent-thumb" aria-hidden="true"></span>' +
            '</button>' +
          '</div>' +
          '<div class="aoc-target-bar" data-aoc-role="target-bar">' +
            '<div class="aoc-tier-pill" data-aoc-role="tier-toggle"></div>' +
            '<div class="aoc-target-name-wrap" data-aoc-role="target-name-wrap">' +
              '<input id="aoc-target-name" type="text" class="aoc-input" data-aoc-input="target-name" placeholder="例：镜霜隐息露" />' +
              '<button type="button" role="switch" aria-checked="false" aria-label="把名字交给正文生成" class="aoc-switch aoc-autoname-toggle" data-aoc-action="toggle-auto-name" data-aoc-input="auto-target-name" title="开启后将造物名字交给正文按所投材料自拟">' +
                '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
                '<span class="aoc-switch-label">自拟</span>' +
              '</button>' +
            '</div>' +
            '<div class="aoc-target-quality-wrap">' +
              '<select id="aoc-target-quality" class="aoc-input" data-aoc-input="target-quality" aria-label="目标品质"></select>' +
            '</div>' +
            '<div class="aoc-target-qty-wrap">' +
              '<input id="aoc-target-qty" type="number" min="1" max="99" class="aoc-input aoc-tabular" data-aoc-input="target-qty" value="1" aria-label="数量" />' +
            '</div>' +
            '<button type="button" role="switch" aria-checked="false" aria-label="持图纸批量制作" class="aoc-switch aoc-blueprint-toggle" data-aoc-action="toggle-blueprint" data-aoc-input="blueprint" title="开启后允许成品批量制作（需持有图纸）">' +
              '<span class="aoc-switch-track"><span class="aoc-switch-thumb"></span></span>' +
              '<span class="aoc-switch-label">图纸</span>' +
            '</button>' +
            '<span data-aoc-role="bp-pill-slot"></span>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-all-slots" title="清空全槽">' +
              renderAocIcon('trash', 13) +
            '</button>' +
          '</div>' +
          '<div class="aoc-popover aoc-bp-popover" data-aoc-section="bp-popover"></div>' +
          '<div class="aoc-warnings-row" data-aoc-role="warnings-area"></div>' +
        '</main>' +
        '<section class="aoc-col aoc-col-preview" data-aoc-section="preview"></section>' +
      '</div>' +
      '<div class="aoc-inspector-drawer" data-aoc-section="inspector"></div>' +
      '<footer class="aoc-footer" data-aoc-section="footer"></footer>' +
    '</div>' +
    '<aside class="aoc-item-flyout" data-aoc-role="item-flyout" role="region" aria-label="材料神秘学档案速览" aria-hidden="true"></aside>' +
    '<div class="aoc-astro-tip" data-aoc-role="astro-tip" role="tooltip" aria-hidden="true"></div>';

  doc.body.appendChild(overlay);

  const $shell = overlay.querySelector('[data-aoc-role="workbench"]');
  const $resizeHandle = overlay.querySelector('[data-aoc-role="resize-handle"]');
  const $header = overlay.querySelector('[data-aoc-section="header"]');
  const $skyPopover = overlay.querySelector('[data-aoc-section="sky-popover"]');
  const $settingsPopover = overlay.querySelector('[data-aoc-section="settings-popover"]');
  const $customPromptSwitch = overlay.querySelector('[data-aoc-input="custom-prompt-enabled"]');
  const $customPromptTextarea = overlay.querySelector('[data-aoc-input="custom-prompt"]');
  const $fontScaleValue = overlay.querySelector('[data-aoc-role="font-scale-value"]');
  const $updateRepoInput = overlay.querySelector('[data-aoc-input="update-repo"]');
  const $updateManifestInput = overlay.querySelector('[data-aoc-input="update-manifest"]');
  const $updateBadge = overlay.querySelector('[data-aoc-role="update-badge"]');
  const $updateStatus = overlay.querySelector('[data-aoc-role="update-status"]');
  const $applyUpdateButton = overlay.querySelector('[data-aoc-action="apply-update"]');
  const $bodyGrid = overlay.querySelector('[data-aoc-role="body-grid"]');
  const $invPanel = overlay.querySelector('[data-aoc-section="inventory"]');
  const $invCount = overlay.querySelector('[data-aoc-role="inv-count"]');
  const $invScope = overlay.querySelector('[data-aoc-role="inv-scope"]');
  const $invFilters = overlay.querySelector('[data-aoc-role="inv-filters"]');
  const $invList = overlay.querySelector('[data-aoc-role="inv-list"]');
  const $mobileSlotDock = overlay.querySelector('[data-aoc-role="mobile-slot-dock"]');
  const $stepper = overlay.querySelector('[data-aoc-role="stepper"]');
  const $preprocess = overlay.querySelector('[data-aoc-section="preprocess"]');
  const $bpPopover = overlay.querySelector('[data-aoc-section="bp-popover"]');
  const $bpPillSlot = overlay.querySelector('[data-aoc-role="bp-pill-slot"]');
  const $arena = overlay.querySelector('[data-aoc-role="arena"]');
  const $stageCaption = overlay.querySelector('[data-aoc-role="stage-caption"]');
  const $solventSwitch = overlay.querySelector('[data-aoc-role="technique-switch"]');

  function getCurrentTechnique() {
    return resolveCraftTechnique(state.discipline, state.craftTechniques, state.alchemySolvent);
  }

  function isTechniqueRight(tech) {
    const sw = getDisciplineShell(state.discipline).techniqueSwitch;
    return Boolean(sw && tech && tech.id === sw.right.id);
  }
  const $tierToggle = overlay.querySelector('[data-aoc-role="tier-toggle"]');
  const $warningsArea = overlay.querySelector('[data-aoc-role="warnings-area"]');
  const $preview = overlay.querySelector('[data-aoc-section="preview"]');
  const $inspector = overlay.querySelector('[data-aoc-section="inspector"]');
  const $footer = overlay.querySelector('[data-aoc-section="footer"]');
  const $flyout = overlay.querySelector('[data-aoc-role="item-flyout"]');
  const $astroTip = overlay.querySelector('[data-aoc-role="astro-tip"]');
  const AST_LAYER_KEYS = ['mist', 'tethers', 'soul', 'rank0', 'rank1', 'rank2', 'rank3', 'rank4'];

  const $searchInput = overlay.querySelector('[data-aoc-input="search"]');
  const $targetNameWrap = overlay.querySelector('[data-aoc-role="target-name-wrap"]');
  const $targetNameInput = overlay.querySelector('[data-aoc-input="target-name"]');
  const $autoNameSwitch = overlay.querySelector('[data-aoc-input="auto-target-name"]');
  const $targetQualitySelect = overlay.querySelector('[data-aoc-input="target-quality"]');
  const $targetQtyInput = overlay.querySelector('[data-aoc-input="target-qty"]');
  const $blueprintSwitch = overlay.querySelector('[data-aoc-input="blueprint"]');

  function syncTargetNameControls(shell, forceRestoreValue) {
    const autoOn = Boolean(state.autoTargetName);
    if ($targetNameWrap) {
      $targetNameWrap.classList.toggle('is-auto-name', autoOn);
    }
    if ($autoNameSwitch) {
      $autoNameSwitch.setAttribute('aria-checked', autoOn ? 'true' : 'false');
      $autoNameSwitch.classList.toggle('is-on', autoOn);
    }
    if ($targetNameInput) {
      $targetNameInput.placeholder = (shell && shell.targetPlaceholder) || '例：镜霜隐息露';
      $targetNameInput.readOnly = autoOn;
      $targetNameInput.classList.toggle('aoc-input-auto-name', autoOn);
      if (autoOn) {
        if ($targetNameInput.value !== AUTO_TARGET_NAME_TOKEN) {
          $targetNameInput.value = AUTO_TARGET_NAME_TOKEN;
        }
        $targetNameInput.setAttribute('title', '已开启交由正文自拟名字；关闭右侧「自拟」开关可恢复手填');
      } else {
        $targetNameInput.removeAttribute('title');
        if (forceRestoreValue || $targetNameInput.value === AUTO_TARGET_NAME_TOKEN) {
          $targetNameInput.value = state.targetName || '';
        }
      }
    }
  }

  $targetQualitySelect.innerHTML = QUALITY_TIERS.map(
    (q) => '<option value="' + q.id + '">' + q.id + ' DC' + q.baseDc + '</option>'
  ).join('');
  $targetQualitySelect.value = state.targetQuality;

  // Capture-phase delegated image load/error fallback (zero inline onerror, zero console noise)
  function onThumbImgLoad(ev) {
    const t = ev.target;
    if (t && t.classList && t.classList.contains('aoc-thumb-img')) {
      t.classList.add('aoc-img-ready');
      t.classList.remove('aoc-img-broken');
    }
  }
  function onThumbImgError(ev) {
    const t = ev.target;
    if (t && t.classList && t.classList.contains('aoc-thumb-img')) {
      t.classList.add('aoc-img-broken');
      t.classList.remove('aoc-img-ready');
    }
  }
  overlay.addEventListener('load', onThumbImgLoad, true);
  overlay.addEventListener('error', onThumbImgError, true);

  function refreshInventoryFromHost() {
    if (provider && typeof provider.refreshCelestialLorebook === 'function') {
      provider.refreshCelestialLorebook(true);
    }
    const statData = readHostStatData(win);
    const catalog = provider ? provider.listOccultCatalog() : null;
    const scanned = scanInventoryForCrafting(statData, catalog, {
      includePlainMaterials: state.invScope === 'all'
    });
    state.inventory = scanned.items;
    state.blueprints = Array.isArray(scanned.blueprints) ? scanned.blueprints : [];
    state.rawItems = Array.isArray(scanned.rawItems) ? scanned.rawItems : [];
    state.filteredCount = scanned.filteredCount;
    state.plainCount = scanned.plainCount || 0;
    state.sourceShape = scanned.sourceShape;
    state.actorStats = scanned.actorStats;
    state.craftCredentials = scanned.craftCredentials || null;

    const actorName = (scanned.craftCredentials && scanned.craftCredentials.actorName) ||
      (scanned.actorStats && scanned.actorStats.name) || '主角';
    const loaded = loadActorGrimoire(actorName, win);
    const synced = syncGrimoireWithBackpack(loaded, state.rawItems);
    state.actorGrimoire = synced.grimoire;
    if (synced.promotedRecipes && synced.promotedRecipes.length > 0) {
      saveActorGrimoire(actorName, synced.grimoire, win);
      state.statusMessage = '自研秘方已验证转正：' + synced.promotedRecipes.map((r) => '《' + r.targetName + '》').join('、');
    }
  }

  function clearFlyoutTimers() {
    if (state.flyoutOpenTimer) {
      clearTimeout(state.flyoutOpenTimer);
      state.flyoutOpenTimer = null;
    }
    if (state.flyoutCloseTimer) {
      clearTimeout(state.flyoutCloseTimer);
      state.flyoutCloseTimer = null;
    }
  }

  function hideItemFlyout(force) {
    clearFlyoutTimers();
    if (!force && state.flyoutPinned) return;
    state.flyoutItemKey = null;
    state.flyoutPinned = false;
    $flyout.classList.remove('aoc-flyout-visible', 'aoc-flyout-pinned');
    $flyout.setAttribute('aria-hidden', 'true');
  }

  function renderItemFlyoutMarkup(item) {
    if (!item || !item.profile) return '';
    const profile = item.profile;
    const allocations = computeSlotAllocations(state.inventory, state);
    const baseStackId = (item.preprocessMeta && item.preprocessMeta.sourceStackId) || item.stackId;
    const alloc = (baseStackId && allocations.byStackId[baseStackId]) || {
      totalCount: item.quantity || item.useQty || 1,
      remainingCount: item.quantity != null ? item.quantity : (item.useQty || 1)
    };
    const stars = Array.isArray(profile.stars) ? profile.stars : [];
    const primaryStar = stars[0];
    const primaryLum = primaryStar && LUMINARIES[primaryStar.luminary] ? LUMINARIES[primaryStar.luminary] : null;
    const starHeaderText = profile.domain === 'plain'
      ? '凡尘原料 · 未具星曜定性'
      : (primaryLum
        ? primaryLum.name + ' · ' + stars.map((s) => s.starName).join(' / ')
        : (profile.category || '神秘学素材'));
    const starIconKey = primaryLum ? primaryLum.id : 'emblemPlain';

    // MVU tags + material DC badge
    const mvuTags = Array.isArray(item.tags) ? item.tags : [];
    const tagChips = [];
    for (let i = 0; i < mvuTags.length; i++) {
      const t = mvuTags[i];
      const isRoleTag = /主材|副材|辅料|催化|炼金|锻造|烹饪|裁缝/.test(t);
      tagChips.push(
        '<span class="aoc-tag-chip' + (isRoleTag ? ' aoc-tag-role' : '') + '">' +
          renderAocIcon('tag', 10) + ' ' + aocEscapeHtml(t) +
        '</span>'
      );
    }
    if (item.materialDcNote) {
      tagChips.push(
        '<span class="aoc-tag-chip aoc-tag-dc" title="原版材料固有DC修正（正文检定时自动计入原版基础DC）">原版材料 ' +
          aocEscapeHtml(item.materialDcNote) +
        '</span>'
      );
    }
    if (item.preprocessMeta && item.preprocessMeta.applied) {
      tagChips.push('<span class="aoc-tag-chip aoc-tag-role">已前道：' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>');
    }

    // Occult clause (blackbox hides numeric triPrima; open mode reveals S/M/L & Heat)
    const kwText = Array.isArray(profile.aspectKeywords) && profile.aspectKeywords.length > 0
      ? profile.aspectKeywords.join('、')
      : '';
    const isOpenMode = state.revealMode === 'open';
    const tp = profile.triPrima || { sulfur: 0, mercury: 0, salt: 0 };
    const pol = profile.polarity || { heat: 0, order: 0 };
    const heatSign = pol.heat > 0 ? '+' + pol.heat : String(pol.heat || 0);
    const metricsLine = isOpenMode && profile.domain !== 'plain'
      ? '<div class="aoc-flyout-prima-metrics aoc-tabular">S ' + tp.sulfur.toFixed(2) + ' · M ' + tp.mercury.toFixed(2) + ' · L ' + tp.salt.toFixed(2) + ' ｜ 寒热 ' + heatSign + '</div>'
      : '';

    // Structured effects
    const effectEntries = Array.isArray(item.effectEntries) ? item.effectEntries : [];
    let effectsHtml = '';
    if (effectEntries.length > 0) {
      effectsHtml = '<div class="aoc-flyout-effects" data-aoc-role="flyout-effects">' +
        effectEntries.map((ef) =>
          '<div class="aoc-flyout-effect-item">' +
            '<span class="aoc-flyout-effect-key">' + aocEscapeHtml(ef.key) + '：</span>' +
            '<span>' + aocEscapeHtml(ef.value) + '</span>' +
          '</div>'
        ).join('') +
      '</div>';
    } else if (item.effectText) {
      effectsHtml = '<div class="aoc-flyout-effects" data-aoc-role="flyout-effects">' +
        '<div class="aoc-flyout-effect-item">' + aocEscapeHtml(item.effectText) + '</div>' +
      '</div>';
    }

    const descText = item.rawDescription || item.description || '';
    const descHtml = descText
      ? '<p class="aoc-flyout-desc">' + aocEscapeHtml(descText) + '</p>'
      : '';

    const relBps = Array.isArray(item.relatedBlueprints) ? item.relatedBlueprints : [];
    const bpHintHtml = relBps.length > 0
      ? '<div class="aoc-flyout-bp-hint">' +
          renderAocIcon('scroll', 12) +
          '<span>配方记载于：' + aocEscapeHtml(relBps.map((n) => '《' + n + '》').join('、')) + '</span>' +
        '</div>'
      : '';

    return '<div class="aoc-flyout-head">' +
        renderMaterialThumb(profile, true) +
        '<div class="aoc-flyout-title-wrap">' +
          '<div class="aoc-flyout-name-row">' +
            '<span class="aoc-flyout-name">' + aocEscapeHtml(item.displayName || profile.name) + '</span>' +
            '<span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(item.quality || '普通') + '</span>' +
            '<span class="aoc-badge aoc-tabular">余 ' + alloc.remainingCount + '/' + alloc.totalCount + '</span>' +
          '</div>' +
          '<div class="aoc-flyout-stars">' +
            renderAocIcon(starIconKey, 12) +
            '<span>' + aocEscapeHtml(starHeaderText) + '</span>' +
          '</div>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-flyout-close" data-aoc-action="close-flyout" aria-label="关闭材料速览">' +
          renderAocIcon('close', 12) +
        '</button>' +
      '</div>' +
      (tagChips.length > 0 ? '<div class="aoc-flyout-tags" data-aoc-role="flyout-tags">' + tagChips.join('') + '</div>' : '') +
      '<div class="aoc-flyout-occult">' +
        '<div class="aoc-flyout-occult-line"><span class="aoc-flyout-occult-head">' + aocEscapeHtml(profile.essenceHead || '定性') + '</span>' +
          (kwText ? ' · ' + aocEscapeHtml(kwText) : '') +
        '</div>' +
        metricsLine +
      '</div>' +
      effectsHtml +
      descHtml +
      bpHintHtml;
  }

  function positionItemFlyout(anchorEl) {
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    if (vw <= 959 || !anchorEl || typeof anchorEl.getBoundingClientRect !== 'function') {
      $flyout.style.left = '';
      $flyout.style.top = '';
      return;
    }
    const rect = anchorEl.getBoundingClientRect();
    const fw = Math.round($flyout.offsetWidth || 304);
    const fh = Math.round(Math.min($flyout.offsetHeight || 240, vh - 24));
    let left = Math.round(rect.right + 10);
    if (left + fw > vw - 12) {
      left = Math.round(rect.left - fw - 10);
    }
    left = Math.round(Math.max(12, Math.min(left, vw - fw - 12)));
    const top = Math.round(Math.max(12, Math.min(rect.top, vh - fh - 12)));
    $flyout.style.left = left + 'px';
    $flyout.style.top = top + 'px';
  }

  function showItemFlyout(item, anchorEl, pinned) {
    if (!item || !item.profile) return;
    clearFlyoutTimers();
    state.flyoutItemKey = item.stackId || item.displayName;
    state.flyoutPinned = Boolean(pinned);
    $flyout.innerHTML = renderItemFlyoutMarkup(item);
    $flyout.classList.add('aoc-flyout-visible');
    $flyout.classList.toggle('aoc-flyout-pinned', Boolean(pinned));
    $flyout.setAttribute('aria-hidden', 'false');
    positionItemFlyout(anchorEl);
  }

  function scheduleHoverFlyout(item, anchorEl) {
    if (!item || (win.innerWidth || 1280) <= 959) return;
    if (state.flyoutPinned) return;
    clearFlyoutTimers();
    // Instant seamless swap when flyout is already visible; gentle 130ms intent delay on initial entry
    if ($flyout.classList.contains('aoc-flyout-visible')) {
      showItemFlyout(item, anchorEl, false);
      return;
    }
    state.flyoutOpenTimer = setTimeout(() => {
      state.flyoutOpenTimer = null;
      if (state.open && !state.flyoutPinned) {
        showItemFlyout(item, anchorEl, false);
      }
    }, 130);
  }

  function scheduleHideHoverFlyout() {
    if (state.flyoutPinned) return;
    if (state.flyoutOpenTimer) {
      clearTimeout(state.flyoutOpenTimer);
      state.flyoutOpenTimer = null;
    }
    if (state.flyoutCloseTimer) clearTimeout(state.flyoutCloseTimer);
    state.flyoutCloseTimer = setTimeout(() => {
      state.flyoutCloseTimer = null;
      if (!state.flyoutPinned) {
        hideItemFlyout(false);
      }
    }, 90);
  }

  function computeCurrentReaction() {
    const skyContext = provider ? provider.getSkyContext() : null;
    // 真实星象：仅当宿主存在并渲染了「阿斯塔利亚实时星历」条目时才激活，否则 null（装饰布局）
    const skyModel = computeRealSky({
      ephemeris: skyContext && skyContext.ephemeris,
      time: skyContext && skyContext.time
    });
    const verifiedRecipe = findVerifiedSelfRecipe(state.actorGrimoire, {
      discipline: state.discipline,
      targetName: state.targetName,
      autoTargetName: state.autoTargetName,
      slots: state.slots
    });
    const reaction = evaluateCraftingReaction({
      discipline: state.discipline,
      craftTier: state.craftTier,
      slots: state.slots,
      skyContext,
      openSkyWindow: state.openSkyWindow,
      targetQuality: state.targetQuality,
      quantity: state.quantity,
      hasBlueprint: state.hasBlueprint,
      hasVerifiedSelfRecipe: Boolean(verifiedRecipe),
      actorStats: state.actorStats,
      actorGrimoire: state.actorGrimoire
    });
    const technique = getCurrentTechnique();
    const composed = composeBlackboxAndRiddle(reaction, {
      alchemySolvent: technique.id,
      craftTechnique: technique,
      craftTechniques: state.craftTechniques
    });
    const actionText = reaction.ready
      ? buildReactionActionText({
          reaction,
          composed,
          skyContext,
          targetName: state.targetName,
          autoTargetName: state.autoTargetName,
          verifiedRecipeName: verifiedRecipe && verifiedRecipe.targetName,
          alchemySolvent: technique.id,
          craftTechnique: technique,
          craftTechniques: state.craftTechniques,
          customPromptEnabled: state.customPromptEnabled,
          customPromptMode: state.customPromptMode,
          customPromptText: state.customPromptText
        })
      : '';
    return { skyContext, skyModel, reaction, composed, actionText, verifiedRecipe };
  }

  function triggerDropPulse(slotKey, itemEntry) {
    const wrap = overlay.querySelector('.aoc-stage-wrap');
    if (!wrap) return;

    // Spawn Sekiro-inspired centered big veiled luminary phantom (100% out-of-flow, zero layout jitter)
    const stars = itemEntry && itemEntry.profile && Array.isArray(itemEntry.profile.stars) ? itemEntry.profile.stars : [];
    const lumId = stars[0] && LUMINARIES[stars[0].luminary] ? stars[0].luminary : null;
    if (!lumId) return;

    const palette = LUMINARY_COLOR_PALETTE[lumId];
    const sigilColor = palette ? palette.hex : '#d4a56a';

    const stale = wrap.querySelector('.aoc-sigil-phantom');
    if (stale && stale.parentNode) stale.parentNode.removeChild(stale);

    const phantom = doc.createElement('div');
    phantom.className = 'aoc-sigil-phantom';
    phantom.setAttribute('aria-hidden', 'true');
    phantom.style.setProperty('--aoc-sigil-color', sigilColor);
    const glyphSvg = renderAocIcon(lumId, 148);
    phantom.innerHTML =
      '<span class="aoc-sigil-phantom-layer aoc-sigil-phantom-afterimage">' + glyphSvg + '</span>' +
      '<span class="aoc-sigil-phantom-layer aoc-sigil-phantom-main">' + glyphSvg + '</span>';
    wrap.appendChild(phantom);

    if (state.dropPulseTimer) clearTimeout(state.dropPulseTimer);
    state.dropPulseTimer = setTimeout(() => {
      if (phantom.parentNode) phantom.parentNode.removeChild(phantom);
      state.dropPulseTimer = null;
    }, 960);
  }

  function renderInlineMiniTags(item, maxTags) {
    const hasDcBadge = Boolean(item.materialDcNote && item.materialDcNote !== 'DC+0' && item.materialDcNote !== 'DC-0');
    const limit = maxTags != null ? maxTags : (hasDcBadge ? 1 : 2);
    const chips = [];
    const qualityName = String(item.quality || '').trim();
    const rawTags = Array.isArray(item.tags) ? item.tags : [];
    let added = 0;
    for (let i = 0; i < rawTags.length && added < limit; i++) {
      const t = String(rawTags[i] || '').trim();
      if (!t || t === qualityName) continue;
      chips.push('<span class="aoc-mini-tag">' + aocEscapeHtml(t) + '</span>');
      added++;
    }
    if (added === 0 && item.profile) {
      const stars = Array.isArray(item.profile.stars) ? item.profile.stars : [];
      const lum = stars[0] && LUMINARIES[stars[0].luminary] ? LUMINARIES[stars[0].luminary].name : '';
      const fallbackTag = lum
        ? lum + (item.profile.essenceHead ? '·' + item.profile.essenceHead : '')
        : (item.profile.domain === 'plain' ? '常规原料' : (item.profile.essenceHead || ''));
      if (fallbackTag) {
        chips.push('<span class="aoc-mini-tag">' + aocEscapeHtml(fallbackTag) + '</span>');
      }
    }
    if (hasDcBadge) {
      chips.push('<span class="aoc-mini-tag aoc-mini-tag-dc">' + aocEscapeHtml(item.materialDcNote) + '</span>');
    }
    if (Array.isArray(item.relatedBlueprints) && item.relatedBlueprints.length > 0) {
      chips.push('<span class="aoc-mini-tag aoc-mini-tag-bp" aria-label="关联背包图纸">' + renderAocIcon('scroll', 10) + '</span>');
    }
    return chips.join('');
  }

  function renderHeader(skyContext, reaction, skyModel) {
    const discKeys = ['alchemy', 'forging', 'cooking', 'tailoring'];
    const headerShell = getDisciplineShell(state.discipline);
    const discButtonsHtml = discKeys.map((id) => {
      const d = CRAFT_DISCIPLINES[id];
      const activeCls = state.discipline === id ? ' aoc-active' : '';
      return '<button type="button" class="aoc-disc-btn' + activeCls + '" data-aoc-action="set-discipline" data-aoc-value="' + id + '" title="' + aocEscapeHtml(d.name + ' · ' + d.attribute + '检定') + '">' +
        renderAocIcon(id, 15) +
        '<span class="aoc-disc-label">' + d.name + '</span>' +
      '</button>';
    }).join('');

    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    let skyCapsuleText = '独立离线模式';
    if (isLive) {
      const moons = skyContext.ephemeris && skyContext.ephemeris.threeMoons;
      const moonTags = [];
      if (moons && moons.redMoon && moons.redMoon.tidalStrength >= 1) moonTags.push('赤月潮');
      if (moons && moons.silverMoon && moons.silverMoon.tidalStrength >= 1) moonTags.push('银月潮');
      if (moons && moons.cyanMoon && moons.cyanMoon.tidalStrength >= 1) moonTags.push('青月潮');
      const weatherStr = (skyContext.activeSkyOccult || []).map((a) => a.name).slice(0, 1).join('');
      skyCapsuleText = ['星联在线', moonTags.join('·') || weatherStr || '星历同步'].filter(Boolean).join(' · ');
    }

    const manualPresetHtml = !isLive && provider && typeof provider.listManualSkyPresets === 'function'
      ? '<select class="aoc-sky-select" data-aoc-input="manual-sky" aria-label="离线模拟天时">' +
        provider.listManualSkyPresets().map((p) => {
          const sel = p.id === provider.getManualSkyPreset() ? ' selected' : '';
          return '<option value="' + aocEscapeHtml(p.id) + '"' + sel + '>' + aocEscapeHtml(p.label) + '</option>';
        }).join('') +
        '</select>'
      : '';

    let actorPillHtml = '';
    if (state.actorStats) {
      const discAttr = reaction.discipline.attribute;
      const attrVal = state.actorStats.attributes ? state.actorStats.attributes[discAttr] : null;
      const advice = reaction.dicePoolAdvice ? reaction.dicePoolAdvice.label.replace(/骰池.*$/, '') : '';
      const parts = [];
      if (attrVal != null) parts.push(discAttr + ' ' + attrVal);
      if (advice) parts.push(advice);
      if (parts.length > 0) {
        actorPillHtml = '<span class="aoc-actor-pill aoc-tabular" title="只读参考角色属性">' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
    }

    let credPillHtml = '';
    const discCred = state.craftCredentials && state.craftCredentials.byDiscipline
      ? state.craftCredentials.byDiscipline[state.discipline]
      : null;
    if (discCred && (discCred.tier > 0 || (discCred.recognizedBonuses && discCred.recognizedBonuses.length > 0))) {
      const bonusCount = (discCred.recognizedBonuses || []).length;
      const labelText = discCred.tierLabel + (bonusCount > 0 ? ' · 增益×' + bonusCount : '');
      const fullTitle = '只读识别角色生产资历（不重复计入神秘学DC修正）：' +
        [discCred.tierLabel, ...(discCred.sources || []), ...(discCred.recognizedBonuses || []).map((b) => b.label + ' ' + b.note)].join(' / ');
      credPillHtml = '<span class="aoc-cred-pill aoc-tabular" data-aoc-role="cred-pill" title="' + aocEscapeHtml(fullTitle) + '">' + aocEscapeHtml(labelText) + '</span>';
    }

    const skyWinBtnHtml =
      '<button type="button" class="aoc-sky-window-btn' + (state.openSkyWindow ? ' is-open' : '') + '" data-aoc-action="toggle-sky-window" aria-pressed="' + (state.openSkyWindow ? 'true' : 'false') + '" title="室内工坊默认屏蔽天象；点击推开天窗引入室外星潮与气象矩阵">' +
        renderAocIcon('windowOpen', 12) +
        '<span class="aoc-desktop-text">' + (state.openSkyWindow ? '已开窗' : '引天象') + '</span>' +
      '</button>';

    const isOpenMode = state.revealMode === 'open';
    $header.innerHTML =
      '<div class="aoc-header-left">' +
        '<div class="aoc-disc-bar" role="tablist" aria-label="四大生产行业">' + discButtonsHtml + '</div>' +
      '</div>' +
      '<div class="aoc-header-center">' +
        '<button type="button" class="aoc-sky-pill' + (isLive ? ' aoc-live' : '') + '" data-aoc-role="sky-status" data-aoc-action="toggle-sky-popover" title="点击查看天幕星历明细">' +
          renderAocIcon(isLive ? 'moon' : 'mercury', 13) +
          '<span>' + aocEscapeHtml(skyCapsuleText) + '</span>' +
          renderAocIcon('chevronDown', 12) +
        '</button>' +
        skyWinBtnHtml +
        manualPresetHtml +
        (skyModel
          ? '<span class="aoc-badge aoc-badge-good aoc-real-sky-badge" data-aoc-role="real-sky-badge" aria-label="已接入阿斯塔利亚天穹设定：星盘按真实天穹方位排布">真实星象</span>'
          : '') +
      '</div>' +
      '<div class="aoc-header-right">' +
        credPillHtml +
        actorPillHtml +
        '<div class="aoc-reveal-switch" role="group" aria-label="' + aocEscapeHtml(headerShell.vesselStatusTitle) + '预览视角">' +
          '<button type="button" class="aoc-reveal-opt' + (!isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="blackbox" title="默认纯黑箱感官模式">' +
            renderAocIcon('eyeClosed', 12) + ' 黑箱' +
          '</button>' +
          '<button type="button" class="aoc-reveal-opt' + (isOpenMode ? ' aoc-active' : '') + '" data-aoc-action="set-reveal" data-aoc-value="open" title="切换明牌解析三原素与DC修正">' +
            renderAocIcon('eyeOpen', 12) + ' 明牌' +
          '</button>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-icon' + (state.customPromptEnabled && state.customPromptText.trim() ? ' aoc-btn-active' : '') + (state.updateStatus && state.updateStatus.ok && state.updateStatus.hasUpdate && state.updateStatus.sameLineSafe ? ' aoc-has-update-dot' : '') + '" data-aoc-action="toggle-settings-popover" aria-label="界面、提示词与更新设置" title="界面、提示词与更新设置">' +
          renderAocIcon('settings', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="refresh-inv" title="只读刷新背包">' +
          renderAocIcon('refresh', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="toggle-theme" title="切换暗雾曜石 / 秘卷暖雾主题">' +
          renderAocIcon('theme', 14) +
        '</button>' +
        '<button type="button" class="aoc-btn aoc-btn-icon" data-aoc-action="close" aria-label="关闭调剂台">' +
          renderAocIcon('close', 14) +
        '</button>' +
      '</div>';
  }

  function renderSkyPopover(skyContext, skyModel) {
    $skyPopover.classList.toggle('aoc-visible', Boolean(state.skyPopoverOpen));
    if (!state.skyPopoverOpen) return;

    const isLive = Boolean(skyContext && skyContext.source === 'astaria-live');
    const periodMap = { morning: '晨', noon: '午', dusk: '暮', night: '夜' };
    const t = skyContext && skyContext.time;
    const pad2 = (n) => (Number(n) < 10 ? '0' + Number(n) : String(Number(n)));
    const hmText = (t && t.hour != null && Number.isFinite(Number(t.hour)))
      ? (' ' + pad2(Math.floor(Number(t.hour))) + ':' + pad2(t.minute != null && Number.isFinite(Number(t.minute)) ? Math.floor(Number(t.minute)) : 0))
      : '';
    const yearPrefix = (t && Number(t.year) > 1) ? (Number(t.year) + '年') : '';
    const timeText = t ? (yearPrefix + t.month + '月' + t.day + '日' + hmText + ' · ' + (periodMap[t.period] || t.period)) : '未接入星历时钟';
    const loc = skyContext && skyContext.location;
    const locText = loc ? (loc.regionName + (loc.gateMode === 'sanctuary' ? '（室内庇护）' : '（露天原野）')) : '独立工坊室内';
    const weatherText = (skyContext && skyContext.activeSkyOccult && skyContext.activeSkyOccult.length > 0)
      ? skyContext.activeSkyOccult.map((a) => a.name).join(' / ')
      : '天象平稳';

    const moons = skyContext && skyContext.ephemeris && skyContext.ephemeris.threeMoons;
    const moonBadges = [];
    if (moons && moons.redMoon) moonBadges.push('<span class="aoc-badge' + (moons.redMoon.tidalStrength >= 1 ? ' aoc-badge-warn' : '') + '">赤月 · ' + aocEscapeHtml(moons.redMoon.phaseText || '平') + '</span>');
    if (moons && moons.silverMoon) moonBadges.push('<span class="aoc-badge' + (moons.silverMoon.tidalStrength >= 1 ? ' aoc-badge-accent' : '') + '">银月 · ' + aocEscapeHtml(moons.silverMoon.phaseText || '平') + '</span>');
    if (moons && moons.cyanMoon) moonBadges.push('<span class="aoc-badge' + (moons.cyanMoon.tidalStrength >= 1 ? ' aoc-badge-good' : '') + '">青月 · ' + aocEscapeHtml(moons.cyanMoon.phaseText || '平') + '</span>');

    const starTags = (skyContext && skyContext.ephemeris && Array.isArray(skyContext.ephemeris.highlightedStars) && skyContext.ephemeris.highlightedStars.length > 0)
      ? skyContext.ephemeris.highlightedStars.map((s) => '<span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(s.starName) + '</span>').join('')
      : '<span class="aoc-muted">无高亮星体</span>';

    let realSkyHtml = '';
    if (skyModel) {
      const periodCn = { morning: '晨', noon: '午', dusk: '暮', night: '夜' }[skyModel.period] || skyModel.period;
      const visibleBodies = skyModel.bodies
        .filter((b) => b.visible && b.kind !== 'ring' && b.kind !== 'aggregate')
        .sort((a, b) => a.magnitudeRank - b.magnitudeRank)
        .slice(0, 8);
      const bodyBadges = visibleBodies.map((b) =>
        '<span class="aoc-badge aoc-badge-accent" title="' + aocEscapeHtml(b.visibilityNote + (b.note ? ' · ' + b.note : '')) + '">' +
          aocEscapeHtml(b.starName) + ' ' + Math.round(b.lonDeg) + '°' +
        '</span>'
      ).join('');
      const phenRows = skyModel.phenomena.length > 0
        ? skyModel.phenomena.map((p) =>
            '<div class="aoc-op-item"><div class="aoc-op-top"><span>' + aocEscapeHtml(p.name) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(p.detail) + '</div></div>'
          ).join('')
        : '<div class="aoc-muted">暂无特殊天象</div>';
      const sourceLabel = skyModel.activationSource === 'celestial-lorebook'
        ? '真实星象（天穹世界书已接入）'
        : '真实星象（星历条目已接入）';
      const sourceDetailParts = [];
      if (skyModel.matchedBookName) sourceDetailParts.push(skyModel.matchedBookName);
      if (Array.isArray(skyModel.matchedEntries) && skyModel.matchedEntries.length > 0) {
        sourceDetailParts.push(skyModel.matchedEntries.join(' / '));
      }
      const sourceDetailHtml = sourceDetailParts.length > 0
        ? '<div class="aoc-muted">' + aocEscapeHtml(sourceDetailParts.join(' · ')) + '</div>'
        : '';
      const clockStamp = skyModel.year + '年' + skyModel.month + '月' + skyModel.day + '日 ' +
        pad2(skyModel.hourInt != null ? skyModel.hourInt : Math.floor(skyModel.hour || 0)) + ':' +
        pad2(skyModel.minuteInt != null ? skyModel.minuteInt : 0) + ' · ' + periodCn;
      realSkyHtml =
        '<div class="aoc-op-item" data-aoc-role="real-sky-summary">' +
          '<div class="aoc-op-top"><span>' + aocEscapeHtml(sourceLabel) + '</span>' +
            '<span class="aoc-badge aoc-badge-good">' + aocEscapeHtml(clockStamp) + '</span></div>' +
          sourceDetailHtml +
          '<div class="aoc-muted">太阳黄经 ' + skyModel.sun.lonDeg + '° · 星环' +
            (skyModel.ring.brightness === 'bright' ? '较亮' : (skyModel.ring.brightness === 'dim' ? '较暗' : '隐没')) + '</div>' +
        '</div>' +
        '<div class="aoc-filter-row">' + bodyBadges + '</div>' +
        phenRows;
    }

    $skyPopover.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('moon', 14) + ' 天幕星历明细 · ' + (isLive ? '星联实时' : '离线推演') + '</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      '<div class="aoc-op-item">' +
        '<div class="aoc-op-top"><span>时空坐标</span><span class="aoc-muted">' + aocEscapeHtml(timeText) + '</span></div>' +
        '<div class="aoc-muted">' + aocEscapeHtml(locText + ' · ' + weatherText) + '</div>' +
      '</div>' +
      '<div class="aoc-filter-row">' + (moonBadges.join('') || '<span class="aoc-muted">三月潮汐平稳</span>') + '</div>' +
      '<div class="aoc-filter-row">' + starTags + '</div>' +
      realSkyHtml;
  }

  function renderSettingsPopover() {
    $settingsPopover.classList.toggle('aoc-visible', Boolean(state.settingsPopoverOpen));
    if ($customPromptSwitch) {
      $customPromptSwitch.setAttribute('aria-checked', state.customPromptEnabled ? 'true' : 'false');
      $customPromptSwitch.classList.toggle('is-on', Boolean(state.customPromptEnabled));
    }
    const modeBtns = $settingsPopover.querySelectorAll('[data-aoc-action="set-custom-prompt-mode"]');
    for (let i = 0; i < modeBtns.length; i++) {
      const m = modeBtns[i].getAttribute('data-aoc-value');
      modeBtns[i].classList.toggle('aoc-active', m === state.customPromptMode);
    }
    if ($customPromptTextarea && doc.activeElement !== $customPromptTextarea) {
      $customPromptTextarea.value = state.customPromptText || '';
    }
    if ($fontScaleValue) $fontScaleValue.textContent = Math.round(state.fontScale * 100) + '%';
    const channelBtns = $settingsPopover.querySelectorAll('[data-aoc-action="set-update-channel"]');
    for (let i = 0; i < channelBtns.length; i++) {
      channelBtns[i].classList.toggle('aoc-active', channelBtns[i].getAttribute('data-aoc-value') === state.updateChannel);
    }
    if ($updateRepoInput && doc.activeElement !== $updateRepoInput) $updateRepoInput.value = state.updateRepo;
    if ($updateManifestInput && doc.activeElement !== $updateManifestInput) $updateManifestInput.value = state.updateManifestUrl;
    if ($updateRepoInput) $updateRepoInput.hidden = state.updateChannel === 'custom';
    if ($updateManifestInput) $updateManifestInput.hidden = state.updateChannel !== 'custom';

    const status = state.updateStatus;
    if ($updateBadge) {
      $updateBadge.classList.toggle('aoc-update-available', Boolean(status && status.ok && status.hasUpdate && status.sameLineSafe));
      $updateBadge.classList.toggle('aoc-update-crossline', Boolean(status && status.ok && status.hasUpdate && !status.sameLineSafe));
      $updateBadge.textContent = state.updateBusy
        ? '检测中'
        : (status && status.ok && status.hasUpdate
          ? ('可更新 v' + status.remoteVersion.replace(/^v/, ''))
          : (status && status.ok ? '已是最新' : '当前版本'));
    }
    if ($updateStatus) {
      $updateStatus.classList.toggle('aoc-update-error', Boolean(state.updateError || (status && !status.ok)));
      $updateStatus.classList.toggle('aoc-update-success', Boolean(status && status.ok && status.hasUpdate));
      $updateStatus.textContent = state.updateBusy
        ? '正在连接更新渠道…'
        : (state.updateError || (status && status.message) || (status && status.ok
          ? (status.hasUpdate
            ? ('发现 v' + status.remoteVersion.replace(/^v/, '') + (status.sameLine ? ' · 同线安全更新' : ' · 跨小版本，请核对兼容性'))
            : '当前渠道未发现更新。')
          : '填写发布仓库后即可检查更新；未配置时不会发起网络请求。'));
    }
    if ($applyUpdateButton) {
      $applyUpdateButton.disabled = state.updateBusy || !status || !status.ok || !status.hasUpdate;
      $applyUpdateButton.textContent = state.updateBusy ? '处理中…' : '本次会话热更新';
    }
  }

  const SHELL_MIN_WIDTH = 860;
  const SHELL_MIN_HEIGHT = 560;
  const WINDOW_DRAG_THRESHOLD = 4;

  // Single mobile/desktop boundary: everything <= 959px uses the combined bottom-sheet model.
  function isMobileViewport() {
    return !win || !win.innerWidth || win.innerWidth <= 959;
  }

  function isWindowFloatingDisabled() {
    return isMobileViewport();
  }

  // One place that enforces "only one transient layer open at a time", so the mobile
  // bottom sheets, the top popovers and the slot overlay can never stack on each other.
  function clearAstroFocusNodes() {
    const focused = $arena ? $arena.querySelectorAll('.aoc-astro-target.is-astro-focus') : [];
    for (let i = 0; i < focused.length; i++) {
      focused[i].classList.remove('is-astro-focus');
    }
  }

  function setAstrolabeZoom(active) {
    const $wrap = $arena ? $arena.querySelector('.aoc-stage-wrap') : null;
    if (!$wrap) return;
    const allow = Boolean(active && !state.expandedSlot);
    $wrap.classList.toggle('is-astro-zoomed', allow);
  }

  function hideAstroTip(clearZoom) {
    if (state.astroTipSettleTimer) {
      clearTimeout(state.astroTipSettleTimer);
      state.astroTipSettleTimer = null;
    }
    state.astroFocusKey = null;
    state.astroTipPinned = false;
    state.astroTipTargetEl = null;
    clearAstroFocusNodes();
    if ($astroTip) {
      $astroTip.classList.remove('aoc-tip-visible');
      $astroTip.setAttribute('aria-hidden', 'true');
    }
    if (clearZoom) {
      setAstrolabeZoom(false);
    }
  }

  function getAstroTargetKey(targetEl) {
    if (!targetEl || !targetEl.getAttribute) return '';
    const kind = targetEl.getAttribute('data-aoc-astro-kind') || '';
    if (kind === 'star') return 'star:' + (targetEl.getAttribute('data-aoc-star') || '');
    if (kind === 'luminary') return 'luminary:' + (targetEl.getAttribute('data-aoc-luminary') || '');
    if (kind === 'extra-star') return 'extra-star:' + (targetEl.getAttribute('data-aoc-star-extra') || '');
    if (kind === 'slot-anchor') return 'slot-anchor:' + (targetEl.getAttribute('data-aoc-slot') || '');
    return '';
  }

  function collectSlotMatchesForStar(starName) {
    const shell = getDisciplineShell(state.discipline);
    const matches = [];
    const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let i = 0; i < slotKeys.length; i++) {
      const sk = slotKeys[i];
      const items = normalizeSlotItems(state.slots[sk]);
      for (let j = 0; j < items.length; j++) {
        const it = items[j];
        const stars = it && it.profile && Array.isArray(it.profile.stars) ? it.profile.stars : [];
        if (stars.some((s) => s && s.starName === starName)) {
          const orbLabel = (shell.slots[sk] && shell.slots[sk].orbLabel) || sk;
          matches.push(orbLabel + '·' + (it.displayName || (it.profile && it.profile.name) || '材料'));
        }
      }
    }
    return matches;
  }

  function collectActiveStarsForLuminary(lumId) {
    const seen = new Set();
    const list = [];
    const slotKeys = ['primary', 'secondary', 'medium', 'catalyst'];
    for (let i = 0; i < slotKeys.length; i++) {
      const items = normalizeSlotItems(state.slots[slotKeys[i]]);
      for (let j = 0; j < items.length; j++) {
        const stars = items[j] && items[j].profile && Array.isArray(items[j].profile.stars)
          ? items[j].profile.stars
          : [];
        for (let k = 0; k < stars.length; k++) {
          if (stars[k] && stars[k].luminary === lumId && stars[k].starName && !seen.has(stars[k].starName)) {
            seen.add(stars[k].starName);
            list.push(stars[k].starName);
          }
        }
      }
    }
    return list;
  }

  function renderAstroTipMarkup(targetEl) {
    if (!targetEl || !targetEl.getAttribute) return '';
    const kind = targetEl.getAttribute('data-aoc-astro-kind');
    const isOpenMode = state.revealMode === 'open';
    const skyModel = state.lastSkyModel;
    const shell = getDisciplineShell(state.discipline);

    if (kind === 'star') {
      const starName = targetEl.getAttribute('data-aoc-star') || '';
      const st = getStarInfo(starName) || STAR_LEXICON.find((s) => s.starName === starName);
      if (!st) return '';
      const lum = LUMINARIES[st.luminary];
      const pal = LUMINARY_COLOR_PALETTE[st.luminary];
      const hue = resolveThemeAwareHue((pal && pal.hex) || '', state.theme);
      const slotMatches = collectSlotMatchesForStar(st.starName);
      const tierText = (lum ? lum.name : '') + (st.tier === 'primary' ? '主星' : '次星');
      const realBody = skyModel ? findRealSkyBody(skyModel, st.starName) : null;
      const skyLine = realBody
        ? '<div class="aoc-astro-tip-line aoc-tabular">天穹实测：黄经 ' + Math.round(realBody.lonDeg) + '°' +
            (realBody.visibilityNote ? ' · ' + aocEscapeHtml(realBody.visibilityNote) : '') +
          '</div>'
        : '';
      const slotLine = slotMatches.length > 0
        ? '<div class="aoc-astro-tip-line"><strong>已点亮：</strong>' + aocEscapeHtml(slotMatches.join('、')) + '</div>'
        : '<div class="aoc-astro-tip-line">星位静默（投入对应星曜材料可唤醒）</div>';
      let openLine = '';
      if (isOpenMode && st.dTri && st.field) {
        const tempSign = st.field.temp > 0 ? '+' + st.field.temp : String(st.field.temp || 0);
        const fluxSign = st.field.flux > 0 ? '+' + st.field.flux : String(st.field.flux || 0);
        openLine = '<div class="aoc-astro-tip-line aoc-tabular">星偏：寒热 ' + tempSign + ' · 动静 ' + fluxSign + '</div>';
      }
      return (
        '<div class="aoc-astro-tip-head"' + (hue ? ' style="--aoc-astro-hue:' + hue + ';"' : '') + '>' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon(st.luminary || 'spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(st.starName) + '</span>' +
          '<span class="aoc-astro-tip-pill">' + aocEscapeHtml(tierText) + '</span>' +
          (st.traitLabel ? '<span class="aoc-astro-tip-pill' + (slotMatches.length > 0 ? ' aoc-astro-tip-pill-active' : '') + '">' + aocEscapeHtml(st.traitLabel) + '</span>' : '') +
        '</div>' +
        slotLine +
        skyLine +
        openLine
      );
    }

    if (kind === 'luminary') {
      const lumId = targetEl.getAttribute('data-aoc-luminary') || '';
      const lum = LUMINARIES[lumId];
      if (!lum) return '';
      const pal = LUMINARY_COLOR_PALETTE[lumId];
      const hue = resolveThemeAwareHue((pal && pal.hex) || '', state.theme);
      const activeStars = collectActiveStarsForLuminary(lumId);
      const statusLine = activeStars.length > 0
        ? '<div class="aoc-astro-tip-line"><strong>已共鸣星曜：</strong>' + aocEscapeHtml(activeStars.join('、')) + '</div>'
        : '<div class="aoc-astro-tip-line">当前未投入该曜属材料</div>';
      const openLine = isOpenMode && lum.triPrima
        ? '<div class="aoc-astro-tip-line aoc-tabular">基底：S ' + lum.triPrima.sulfur.toFixed(1) + ' · M ' + lum.triPrima.mercury.toFixed(1) + ' · L ' + lum.triPrima.salt.toFixed(1) + '</div>'
        : '';
      return (
        '<div class="aoc-astro-tip-head"' + (hue ? ' style="--aoc-astro-hue:' + hue + ';"' : '') + '>' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon(lumId, 14) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(lum.name) + '</span>' +
          '<span class="aoc-astro-tip-pill' + (activeStars.length > 0 ? ' aoc-astro-tip-pill-active' : '') + '">' + aocEscapeHtml(lum.title) + '</span>' +
        '</div>' +
        '<div class="aoc-astro-tip-line">司职：' + aocEscapeHtml(lum.role) + '</div>' +
        statusLine +
        openLine
      );
    }

    if (kind === 'extra-star') {
      const satName = targetEl.getAttribute('data-aoc-star-extra') || '';
      const satMeta = EXTRA_SATELLITES.find((s) => s.name === satName);
      const eb = skyModel && Array.isArray(skyModel.extraBodies)
        ? skyModel.extraBodies.find((b) => b && b.name === satName)
        : null;
      return (
        '<div class="aoc-astro-tip-head">' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon('spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(satName) + '</span>' +
          '<span class="aoc-astro-tip-pill">伴行卫星</span>' +
        '</div>' +
        '<div class="aoc-astro-tip-line">绕行母星：' + aocEscapeHtml((satMeta && satMeta.parent) || '主星') +
          (eb && Number.isFinite(eb.dialAzimuthDeg) ? ' · 黄经 ' + Math.round(eb.dialAzimuthDeg) + '°' : '') +
        '</div>'
      );
    }

    if (kind === 'slot-anchor') {
      const slotKey = targetEl.getAttribute('data-aoc-slot') || 'primary';
      const slotDef = (shell.slots && shell.slots[slotKey]) || { orbLabel: slotKey };
      const items = normalizeSlotItems(state.slots[slotKey]);
      if (items.length === 0) return '';
      let leadStar = null;
      for (let i = 0; i < items.length; i++) {
        const stars = items[i] && items[i].profile && Array.isArray(items[i].profile.stars)
          ? items[i].profile.stars
          : [];
        if (stars[0]) {
          leadStar = stars[0];
          break;
        }
      }
      const itemNames = items.map((it) => it.displayName || (it.profile && it.profile.name) || '材料').join('、');
      const bothAB = normalizeSlotItems(state.slots.primary).length > 0 && normalizeSlotItems(state.slots.secondary).length > 0;
      const chordNote = (bothAB && (slotKey === 'primary' || slotKey === 'secondary'))
        ? '<div class="aoc-astro-tip-line">嬗变双弦已贯通（' + aocEscapeHtml(shell.slots.primary.orbLabel + ' → ' + shell.slots.secondary.orbLabel) + '）</div>'
        : '';
      return (
        '<div class="aoc-astro-tip-head">' +
          '<span class="aoc-astro-tip-icon">' + renderAocIcon((leadStar && leadStar.luminary) || 'spark', 13) + '</span>' +
          '<span class="aoc-astro-tip-name">' + aocEscapeHtml(slotDef.orbLabel + '星锚') + '</span>' +
          (leadStar ? '<span class="aoc-astro-tip-pill aoc-astro-tip-pill-active">' + aocEscapeHtml('锚定：' + leadStar.starName) + '</span>' : '') +
        '</div>' +
        '<div class="aoc-astro-tip-line"><strong>投入：</strong>' + aocEscapeHtml(itemNames) + '</div>' +
        chordNote
      );
    }

    return '';
  }

  function positionAstroTip(targetEl) {
    if (!$astroTip || !targetEl || typeof targetEl.getBoundingClientRect !== 'function') return;
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    const rect = targetEl.getBoundingClientRect();
    const tw = Math.round($astroTip.offsetWidth || 196);
    const th = Math.round($astroTip.offsetHeight || 64);
    let left = Math.round(rect.left + rect.width / 2 - tw / 2);
    left = Math.round(Math.max(10, Math.min(left, vw - tw - 10)));
    let top = Math.round(rect.top - th - 10);
    if (top < 10) {
      top = Math.round(rect.bottom + 10);
    }
    top = Math.round(Math.max(10, Math.min(top, vh - th - 10)));
    $astroTip.style.left = left + 'px';
    $astroTip.style.top = top + 'px';
  }

  function showAstroTip(targetEl, pinned) {
    if (!$astroTip || !targetEl || state.expandedSlot) return;
    const html = renderAstroTipMarkup(targetEl);
    if (!html) return;
    if (state.astroTipSettleTimer) {
      clearTimeout(state.astroTipSettleTimer);
      state.astroTipSettleTimer = null;
    }
    clearAstroFocusNodes();
    targetEl.classList.add('is-astro-focus');
    state.astroFocusKey = getAstroTargetKey(targetEl);
    state.astroTipPinned = Boolean(pinned);
    state.astroTipTargetEl = targetEl;
    $astroTip.innerHTML = html;
    $astroTip.classList.add('aoc-tip-visible');
    $astroTip.setAttribute('aria-hidden', 'false');
    positionAstroTip(targetEl);
    // Re-snap integer pixel coordinates once the 300ms disc micro-zoom transition settles
    state.astroTipSettleTimer = setTimeout(() => {
      state.astroTipSettleTimer = null;
      if (state.open && state.astroTipTargetEl === targetEl && targetEl.isConnected && $astroTip.classList.contains('aoc-tip-visible')) {
        positionAstroTip(targetEl);
      }
    }, 310);
  }

  function closeTransientLayers(keep) {
    if (keep !== 'astro') {
      hideAstroTip(true);
    }
    if (keep !== 'drawer') {
      state.drawerOpen = false;
      state.pendingTargetSlot = null;
    }
    if (keep !== 'preview') state.previewDrawerOpen = false;
    if (keep !== 'inspector') state.inspectorOpen = false;
    if (keep !== 'sky') state.skyPopoverOpen = false;
    if (keep !== 'settings') state.settingsPopoverOpen = false;
    if (keep !== 'blueprint') state.blueprintPopoverOpen = false;
    if (keep !== 'preprocess' && state.preprocessOpen) {
      state.preprocessOpen = false;
      state.preprocessItem = null;
    }
    if (keep !== 'slot') state.expandedSlot = null;
    hideItemFlyout(true);
  }

  function clampWindowRect(rect) {
    const vw = Math.max(1, Math.round(win.innerWidth));
    const vh = Math.max(1, Math.round(win.innerHeight));
    const w = Math.round(Math.min(Math.max(rect.w, Math.min(SHELL_MIN_WIDTH, vw)), vw));
    const h = Math.round(Math.min(Math.max(rect.h, Math.min(SHELL_MIN_HEIGHT, vh)), vh));
    const x = Math.round(Math.min(Math.max(rect.x, 0), Math.max(0, vw - w)));
    const y = Math.round(Math.min(Math.max(rect.y, 0), Math.max(0, vh - h)));
    return { x, y, w, h };
  }

  function applyWindowRect() {
    if (!$shell) return;
    if (isWindowFloatingDisabled() || !state.windowRect) {
      $shell.classList.remove('aoc-shell-floating');
      $shell.style.left = '';
      $shell.style.top = '';
      $shell.style.width = '';
      $shell.style.height = '';
      return;
    }
    const rect = clampWindowRect(state.windowRect);
    state.windowRect = rect;
    $shell.classList.add('aoc-shell-floating');
    $shell.style.left = rect.x + 'px';
    $shell.style.top = rect.y + 'px';
    $shell.style.width = rect.w + 'px';
    $shell.style.height = rect.h + 'px';
  }

  function beginWindowInteract(mode, ev, pending) {
    if (isWindowFloatingDisabled() || !ev || ev.button > 0) return false;
    const origin = $shell.getBoundingClientRect();
    state.windowInteract = {
      mode,
      pending: Boolean(pending),
      moved: false,
      startX: ev.clientX,
      startY: ev.clientY,
      origin: { x: origin.left, y: origin.top, w: origin.width, h: origin.height }
    };
    if (!pending) {
      $shell.classList.add('aoc-shell-interacting');
      ev.preventDefault();
    }
    return true;
  }

  // Whole title bar is draggable: buttons only become a drag after the pointer travels
  // past WINDOW_DRAG_THRESHOLD, so a plain click keeps its original meaning.
  function onHeaderPointerDown(ev) {
    const target = ev && ev.target;
    if (target && target.closest && target.closest('select, input, textarea, [data-aoc-input]')) return;
    state.windowSuppressClick = false;
    beginWindowInteract('move', ev, true);
  }

  function onHeaderClickCapture(ev) {
    if (!state.windowSuppressClick) return;
    state.windowSuppressClick = false;
    ev.stopPropagation();
    ev.preventDefault();
  }

  function onResizeHandlePointerDown(ev) {
    beginWindowInteract('resize', ev, false);
  }

  function onWindowPointerMove(ev) {
    const session = state.windowInteract;
    if (!session) return;
    const dx = ev.clientX - session.startX;
    const dy = ev.clientY - session.startY;
    if (session.pending) {
      if (Math.abs(dx) < WINDOW_DRAG_THRESHOLD && Math.abs(dy) < WINDOW_DRAG_THRESHOLD) return;
      session.pending = false;
      session.moved = true;
      if ($shell) $shell.classList.add('aoc-shell-interacting');
    } else {
      session.moved = true;
    }
    state.windowRect = clampWindowRect(session.mode === 'move'
      ? { x: session.origin.x + dx, y: session.origin.y + dy, w: session.origin.w, h: session.origin.h }
      : { x: session.origin.x, y: session.origin.y, w: session.origin.w + dx, h: session.origin.h + dy });
    applyWindowRect();
  }

  function endWindowInteract() {
    const session = state.windowInteract;
    if (!session) return;
    state.windowInteract = null;
    if ($shell) $shell.classList.remove('aoc-shell-interacting');
    if (!session.moved) return;
    if (session.mode === 'move') {
      state.windowSuppressClick = true;
      setTimeout(() => { state.windowSuppressClick = false; }, 0);
    }
    saveAocPrefs({ windowRect: state.windowRect }, win);
  }

  function resetWindowRect() {
    state.windowRect = null;
    state.windowInteract = null;
    saveAocPrefs({ windowRect: null }, win);
    applyWindowRect();
  }

  function applyFontScale(next) {
    state.fontScale = Math.round(Math.min(1.3, Math.max(0.9, next)) * 100) / 100;
    overlay.style.setProperty('--aoc-font-scale', String(state.fontScale));
    saveAocPrefs({ fontScale: state.fontScale }, win);
    renderSettingsPopover();
  }

  function setUpdateChannel(channel) {
    state.updateChannel = ['stable', 'dev', 'custom'].includes(channel) ? channel : 'stable';
    state.updateStatus = null;
    state.updateError = '';
    saveAocPrefs({ updateChannel: state.updateChannel }, win);
    renderSettingsPopover();
  }

  async function runUpdateCheck(force) {
    if (state.updateBusy) return;
    state.updateBusy = true;
    state.updateError = '';
    renderSettingsPopover();
    let storage = null;
    try { storage = win.localStorage; } catch (_) {}
    const result = await checkAocUpdates({
      currentVersion: AOC_VERSION,
      channel: state.updateChannel,
      repo: state.updateRepo,
      manifestUrl: state.updateManifestUrl,
      storage,
      force: Boolean(force)
    });
    state.updateBusy = false;
    state.updateStatus = result;
    if (!result.ok && result.message) state.updateError = result.message;
    renderSettingsPopover();
  }

  async function applyDownloadedUpdate() {
    const status = state.updateStatus;
    if (!status || !status.ok || !status.hasUpdate || state.updateBusy) return;
    state.updateBusy = true;
    state.updateError = '';
    renderSettingsPopover();
    const downloaded = await downloadAocUpdate(status);
    if (!downloaded.ok) {
      state.updateBusy = false;
      state.updateError = downloaded.message || '新版下载或校验失败。';
      renderSettingsPopover();
      return;
    }
    const result = await hotUpdateAocInSession({
      host: scriptWin,
      topWin: win,
      code: downloaded.code,
      evalCode: (code) => (0, eval)(code),
      closePanel: () => close(),
      isDestroyed: () => state.disposed
    });
    if (!result.ok) {
      state.updateBusy = false;
      state.updateError = result.message || '热更新失败：' + result.reason;
      renderSettingsPopover();
    }
  }


  function renderInventory() {
    $bodyGrid.classList.toggle('aoc-inv-collapsed', Boolean(state.invCollapsed));
    $invPanel.classList.toggle('aoc-drawer-open', Boolean(state.drawerOpen));
    $invCount.textContent = '(' + state.inventory.length + ')';
    renderMobileSlotDock();
    const activeTargetSlot = ['primary', 'secondary', 'medium', 'catalyst'].indexOf(state.pendingTargetSlot) >= 0
      ? state.pendingTargetSlot
      : null;

    $invScope.innerHTML =
      '<button type="button" class="aoc-scope-btn' + (state.invScope === 'all' ? ' aoc-active' : '') + '" data-aoc-action="set-inv-scope" data-aoc-value="all">全部原料</button>' +
      '<button type="button" class="aoc-scope-btn' + (state.invScope === 'occult' ? ' aoc-active' : '') + '" data-aoc-action="set-inv-scope" data-aoc-value="occult">仅星曜定性</button>';

    const filters = [
      { id: 'all', label: '全' },
      { id: 'material', label: '材' },
      { id: 'plant', label: '植' },
      { id: 'blue-lamp', label: '野' }
    ];
    if (state.invScope === 'all') {
      filters.push({ id: 'plain', label: '凡' });
    } else if (state.invFilter === 'plain') {
      state.invFilter = 'all';
    }

    $invFilters.innerHTML = filters.map((f) => {
      const cls = state.invFilter === f.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-inv-filter" data-aoc-value="' + f.id + '">' + f.label + '</button>';
    }).join('');

    const q = state.searchQuery.trim().toLowerCase();
    const list = state.inventory.filter((item) => {
      if (state.invFilter === 'material' && item.profile.domain !== 'material' && item.profile.domain !== 'creature_drop') return false;
      if (state.invFilter === 'plant' && item.profile.domain !== 'plant') return false;
      if (state.invFilter === 'blue-lamp' && item.matchSource !== 'blue-lamp') return false;
      if (state.invFilter === 'plain' && item.profile.domain !== 'plain') return false;
      if (!q) return true;
      const haystack = [
        item.displayName,
        item.rawName,
        item.quality,
        (item.tags || []).join(' '),
        item.effectText || '',
        item.profile.occultRaw,
        (item.profile.aliases || []).join(' '),
        (item.profile.stars || []).map((s) => s.starName + (LUMINARIES[s.luminary] ? LUMINARIES[s.luminary].name : '')).join(' ')
      ].join(' ').toLowerCase();
      return haystack.indexOf(q) >= 0;
    });

    if (list.length === 0) {
      $invList.innerHTML = '<div class="aoc-muted" style="grid-column:1/-1;padding:14px 4px;text-align:center;">暂无匹配原料</div>';
      return;
    }

    const allocations = computeSlotAllocations(state.inventory, state);

    $invList.innerHTML = list.map((item) => {
      const shortQuality = String(item.quality || '普通').slice(0, 1);
      const alloc = allocations.byStackId[item.stackId] || {
        totalCount: item.quantity,
        allocatedCount: 0,
        remainingCount: item.quantity,
        isExhausted: item.quantity <= 0
      };
      const isExhausted = Boolean(alloc.isExhausted);
      const isAllocated = alloc.allocatedCount > 0;

      const leftBadges = [];
      if (item.matchSource === 'blue-lamp') {
        leftBadges.push('<span class="aoc-inv-wild-tag">蓝灯自解</span>');
      } else if (item.profile.domain === 'plain') {
        leftBadges.push('<span class="aoc-inv-plain-tag">凡尘</span>');
      }
      if (isExhausted) {
        leftBadges.push('<span class="aoc-inv-used-tag">已耗尽</span>');
      }
      const sourceBadge = leftBadges.length > 0 ? '<span style="display:inline-flex;gap:2px;flex-wrap:wrap;">' + leftBadges.join('') + '</span>' : '<span></span>';

      const qtyText = isAllocated
        ? '余' + alloc.remainingCount + '/' + alloc.totalCount
        : shortQuality + '×' + alloc.totalCount;
      const qtyCls = isExhausted
        ? 'aoc-inv-qty aoc-qty-zero'
        : (isAllocated ? 'aoc-inv-qty aoc-qty-used' : 'aoc-inv-qty');

      const cardCls = 'aoc-inv-card' +
        (isExhausted ? ' aoc-inv-exhausted' : (isAllocated ? ' aoc-inv-allocated' : ''));

      const prepOk = canAllocateToPreprocess(state.inventory, state, item, 1).ok;
      const pOk = canAllocateToSlot(state.inventory, state, 'primary', item).ok;
      const sOk = canAllocateToSlot(state.inventory, state, 'secondary', item).ok;
      const mOk = canAllocateToSlot(state.inventory, state, 'medium', item).ok;
      const cOk = canAllocateToSlot(state.inventory, state, 'catalyst', item).ok;

      const miniTagsHtml = renderInlineMiniTags(item);

      return '<div class="' + cardCls + '" draggable="' + (isExhausted ? 'false' : 'true') + '" aria-disabled="' + (isExhausted ? 'true' : 'false') + '" tabindex="0" data-aoc-item="' + aocEscapeHtml(item.displayName) + '" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" data-aoc-remaining="' + alloc.remainingCount + '" data-aoc-total="' + alloc.totalCount + '" data-aoc-allocated="' + alloc.allocatedCount + '" data-aoc-exhausted="' + (isExhausted ? 'true' : 'false') + '">' +
        '<div class="aoc-inv-top-meta">' +
          sourceBadge +
          '<span class="aoc-inv-top-right">' +
            '<span class="' + qtyCls + '" data-aoc-role="item-qty">' + aocEscapeHtml(qtyText) + '</span>' +
            '<button type="button" class="aoc-peek-btn" data-aoc-action="peek-item" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" aria-label="查看材料档案详情">' + renderAocIcon('loupe', 11) + '</button>' +
          '</span>' +
        '</div>' +
        renderMaterialThumb(item.profile, false) +
        '<div class="aoc-inv-name">' + aocEscapeHtml(item.displayName) + '</div>' +
        '<div class="aoc-inv-tag-strip" data-aoc-role="card-tags">' + miniTagsHtml + '</div>' +
        '<div class="aoc-tile-actions">' +
          '<button type="button" class="aoc-micro-btn' + (prepOk ? '' : ' aoc-micro-disabled') + '" aria-disabled="' + (prepOk ? 'false' : 'true') + '" data-aoc-action="to-preprocess" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="送入前道基础加工">' + aocEscapeHtml(getDisciplineShell(state.discipline).prepMicroLabel) + '</button>' +
          '<button type="button" class="aoc-micro-btn' + (pOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'primary' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (pOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="primary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 A">主</button>' +
          '<button type="button" class="aoc-micro-btn' + (sOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'secondary' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (sOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="secondary" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 B">副</button>' +
          '<button type="button" class="aoc-micro-btn' + (mOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'medium' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (mOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="medium" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 C">中</button>' +
          '<button type="button" class="aoc-micro-btn' + (cOk ? '' : ' aoc-micro-disabled') + (activeTargetSlot === 'catalyst' ? ' aoc-micro-target' : '') + '" aria-disabled="' + (cOk ? 'false' : 'true') + '" data-aoc-action="assign-slot" data-aoc-slot="catalyst" data-aoc-stack="' + aocEscapeHtml(item.stackId) + '" title="填入槽位 D">催</button>' +
        '</div>' +
      '</div>';
    }).join('');
  }

  function renderStepper(reaction) {
    const shell = getDisciplineShell(state.discipline);
    const hasPreprocessed = reaction.entries.some((e) => e.item.preprocessMeta && e.item.preprocessMeta.applied);
    const hasPrimary = normalizeSlotItems(state.slots.primary).length > 0;
    const hasSecondary = normalizeSlotItems(state.slots.secondary).length > 0;
    const hasMedium = normalizeSlotItems(state.slots.medium).length > 0;
    const hasCatalyst = normalizeSlotItems(state.slots.catalyst).length > 0;

    $stepper.innerHTML = shell.steps.map((step) => {
      let stateCls = '';
      if (step.index === 0) {
        if (state.preprocessOpen) stateCls = ' aoc-step-active';
        else if (hasPreprocessed) stateCls = ' aoc-step-done';
        else if (hasPrimary) stateCls = ' aoc-step-skipped';
      } else if (step.index === 1) {
        if (state.pendingTargetSlot === 'primary') stateCls = ' aoc-step-active';
        else if (hasPrimary) stateCls = ' aoc-step-done';
      } else if (step.index === 2) {
        if (state.pendingTargetSlot === 'secondary' || state.pendingTargetSlot === 'medium') stateCls = ' aoc-step-active';
        else if (hasSecondary || hasMedium) stateCls = ' aoc-step-done';
      } else if (step.index === 3) {
        if (state.pendingTargetSlot === 'catalyst') stateCls = ' aoc-step-active';
        else if (hasCatalyst || reaction.canProduce) stateCls = ' aoc-step-done';
      }

      return '<button type="button" class="aoc-step-btn' + stateCls + '" data-aoc-action="click-step" data-aoc-step="' + step.index + '">' +
        '<span class="aoc-step-node">' + aocEscapeHtml(step.roman) + '</span>' +
        '<span class="aoc-step-text">' +
          '<span class="aoc-step-title">' + aocEscapeHtml(step.label) + '</span>' +
          '<span class="aoc-step-sub">' + aocEscapeHtml(step.sub) + '</span>' +
        '</span>' +
      '</button>';
    }).join('');
  }

  function renderPreprocessPopover() {
    const shell = getDisciplineShell(state.discipline);
    $preprocess.classList.toggle('aoc-visible', Boolean(state.preprocessOpen));
    if (!state.preprocessOpen) return;

    const methods = listPreprocessMethods(state.discipline);
    const activeMethod = getPreprocessMethod(state.discipline, state.preprocessMethodId);
    state.preprocessMethodId = activeMethod.id;

    const prepIconMap = {
      alchemy: 'mortar',
      forging: 'anvilHammer',
      cooking: 'ladle',
      tailoring: 'needle'
    };

    const methodBtns = methods.map((m) => {
      const cls = m.id === activeMethod.id ? ' aoc-btn-active' : '';
      return '<button type="button" class="aoc-btn aoc-btn-sm' + cls + '" data-aoc-action="set-prep-method" data-aoc-value="' + m.id + '">' + aocEscapeHtml(m.label) + '</button>';
    }).join('');

    let bodyHtml = '';
    if (!state.preprocessItem) {
      bodyHtml = '<div class="aoc-muted">点素材卡上的「' + aocEscapeHtml(shell.prepMicroLabel) + '」字按钮投入原料，可先柔化转化再入主/副槽，或直接发起无检定基础加工。</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active aoc-mobile-only" data-aoc-action="open-drawer">' +
          renderAocIcon('drawer', 12) + ' 打开素材匣选材' +
        '</button>';
    } else {
      const previewItem = applyPreprocessTransform(state.preprocessItem, activeMethod.id, state.discipline, state.preprocessQty);
      bodyHtml =
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' +
            renderMaterialThumb(state.preprocessItem.profile, true) +
            '<span>' + aocEscapeHtml(state.preprocessItem.displayName) + ' → ' + aocEscapeHtml(previewItem.displayName) + '</span>' +
          '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-preprocess">' + renderAocIcon('trash', 12) + '</button>' +
        '</div>' +
        '<div class="aoc-filter-row">' + methodBtns + '</div>' +
        '<div class="aoc-filter-row">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="commit-preprocess" data-aoc-slot="primary">入' + aocEscapeHtml(shell.slots.primary.title) + '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="commit-preprocess" data-aoc-slot="secondary">入' + aocEscapeHtml(shell.slots.secondary.title) + '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="produce-preprocess-only">直发基础加工</button>' +
        '</div>';
    }

    $preprocess.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon(prepIconMap[state.discipline] || 'mortar', 14) + ' ' + aocEscapeHtml(shell.preprocessTitle) + '</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      bodyHtml;
  }

  function renderSlotOrb(slotDef, corner) {
    const key = slotDef.key;
    const items = normalizeSlotItems(state.slots[key]);
    const isExpanded = state.expandedSlot === key;
    const isTarget = state.pendingTargetSlot === key;
    const shellForOrb = getDisciplineShell(state.discipline);
    const shortTag = (shellForOrb.slots[key] && shellForOrb.slots[key].orbLabel) || slotDef.title.slice(0, 2);
    const totalUseQty = items.reduce((acc, it) => acc + Math.max(1, parseInt(it.useQty, 10) || 1), 0);

    const cls = 'aoc-slot aoc-slot-orb' +
      (items.length > 0 ? ' aoc-slot-filled' : '') +
      (isTarget ? ' aoc-slot-target' : '') +
      (isExpanded ? ' aoc-slot-expanded' : '');

    let coreHtml = '';
    let leadPrima = 'plain';
    if (items.length === 0) {
      coreHtml = '<span class="aoc-orb-plus">' + renderAocIcon('plus', 15) + '</span>';
    } else if (items.length === 1) {
      const emb = resolveMaterialVisualEmblem(items[0].profile);
      leadPrima = emb.prima;
      coreHtml = '<span class="aoc-orb-glyph aoc-orb-glyph-single" data-aoc-prima="' + emb.prima + '">' +
        renderAocIcon(emb.key, 24) +
      '</span>';
    } else {
      const emb0 = resolveMaterialVisualEmblem(items[0].profile);
      leadPrima = emb0.prima;
      coreHtml = '<span class="aoc-orb-cluster aoc-orb-cluster-' + Math.min(3, items.length) + '">' +
        items.slice(0, 3).map((it) => {
          const emb = resolveMaterialVisualEmblem(it.profile);
          return '<span class="aoc-orb-glyph" data-aoc-prima="' + emb.prima + '">' + renderAocIcon(emb.key, 15) + '</span>';
        }).join('') +
      '</span>';
    }

    const badgeHtml = items.length > 0
      ? '<span class="aoc-orb-count aoc-tabular">' + (totalUseQty > items.length ? totalUseQty : items.length) + '</span>'
      : (slotDef.required ? '<span class="aoc-orb-req-dot" aria-hidden="true"></span>' : '');

    const slotItemAttr = items.length > 0
      ? ' data-aoc-slot-item="' + aocEscapeHtml(items[0].displayName) + '"'
      : '';

    return '<button type="button" class="' + cls + '" data-aoc-corner="' + corner + '" data-aoc-slot="' + key + '" data-aoc-prima="' + leadPrima + '" data-aoc-action="pick-slot"' + slotItemAttr + ' aria-expanded="' + (isExpanded ? 'true' : 'false') + '" aria-label="' + aocEscapeHtml(slotDef.title + '（已装 ' + items.length + '/' + MAX_ITEMS_PER_SLOT + '）') + '">' +
      '<span class="aoc-orb-sphere">' +
        coreHtml +
        badgeHtml +
      '</span>' +
      '<span class="aoc-orb-label">' + aocEscapeHtml(shortTag) + '</span>' +
    '</button>';
  }

  // Shared "one filled slot entry" row used by the desktop stage overlay and the mobile dock tray.
  function renderSlotItemRow(key, item, idx) {
    const prepBadge = item.preprocessMeta && item.preprocessMeta.applied
      ? '<span class="aoc-badge aoc-badge-good">前道·' + aocEscapeHtml(item.preprocessMeta.methodLabel) + '</span>'
      : '';
    const prof = getMaterialProficiency(state.actorGrimoire, item.profile && item.profile.name);
    const profBadge = prof && prof.tier > 0
      ? '<span class="aoc-prof-tag">' + aocEscapeHtml(prof.label) + '</span>'
      : '';
    const stars = (item.profile && Array.isArray(item.profile.stars)) ? item.profile.stars : [];
    const starText = stars.length > 0
      ? stars.map((s) => s.starName).join(' / ')
      : (item.profile && item.profile.domain === 'plain' ? '凡尘原料' : '');
    const occultSub = [starText, item.profile && item.profile.essenceHead].filter(Boolean).join(' · ');

    return '<div class="aoc-slot-chip aoc-orb-item-row" data-aoc-slot="' + key + '" data-aoc-item-idx="' + idx + '" data-aoc-slot-item="' + aocEscapeHtml(item.displayName) + '">' +
      renderMaterialThumb(item.profile, false) +
      '<div class="aoc-orb-item-main">' +
        '<div class="aoc-orb-item-head">' +
          '<span class="aoc-slot-item-name">' + aocEscapeHtml(item.displayName) + '</span>' +
          '<span class="aoc-badge aoc-badge-accent aoc-tabular">' + aocEscapeHtml(item.quality) + '</span>' +
          prepBadge +
          profBadge +
        '</div>' +
        (occultSub ? '<div class="aoc-orb-item-sub">' + aocEscapeHtml(occultSub) + '</div>' : '') +
      '</div>' +
      '<div class="aoc-slot-qty-ctrl">' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="adjust-slot-qty" data-aoc-slot="' + key + '" data-aoc-value="' + idx + ':-1" aria-label="减少一件">' + renderAocIcon('minus', 10) + '</button>' +
        '<span class="aoc-slot-qty-num aoc-tabular">' + (item.useQty || 1) + '</span>' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="adjust-slot-qty" data-aoc-slot="' + key + '" data-aoc-value="' + idx + ':1" aria-label="增加一件">' + renderAocIcon('plus', 10) + '</button>' +
        '<button type="button" class="aoc-slot-mini-btn" data-aoc-action="peek-slot" data-aoc-slot="' + key + '" data-aoc-value="' + idx + '" aria-label="查看详情">' + renderAocIcon('loupe', 10) + '</button>' +
        '<button type="button" class="aoc-slot-mini-btn aoc-slot-mini-close" data-aoc-action="remove-slot-item" data-aoc-slot="' + key + '" data-aoc-value="' + idx + '" aria-label="移出材料">' + renderAocIcon('close', 10) + '</button>' +
      '</div>' +
    '</div>';
  }

  // Mobile-only: the drawer header that fuses "which slot am I filling" with "what is already in it",
  // so the player never has to close the sheet to see or edit the four slots.
  function renderMobileSlotDock() {
    if (!$mobileSlotDock) return;
    const shell = getDisciplineShell(state.discipline);
    const slotOrder = ['primary', 'secondary', 'medium', 'catalyst'];
    const active = state.pendingTargetSlot && shell.slots[state.pendingTargetSlot] ? state.pendingTargetSlot : 'primary';
    const items = normalizeSlotItems(state.slots[active]);
    const slotDef = shell.slots[active];

    const tabsHtml = slotOrder.map((sk) => {
      const def = shell.slots[sk];
      const cnt = normalizeSlotItems(state.slots[sk]).length;
      const cls = 'aoc-dock-tab' +
        (sk === active ? ' aoc-active' : '') +
        (def.required && cnt === 0 ? ' aoc-dock-req' : '') +
        (cnt > 0 ? ' aoc-dock-filled' : '');
      return '<button type="button" class="' + cls + '" data-aoc-action="select-drawer-slot" data-aoc-slot="' + sk + '" aria-pressed="' + (sk === active ? 'true' : 'false') + '">' +
        '<span class="aoc-dock-tab-name">' + aocEscapeHtml(def.title) + '</span>' +
        '<span class="aoc-dock-tab-num aoc-tabular">' + cnt + '</span>' +
      '</button>';
    }).join('');

    const trayHtml = items.length === 0
      ? '<div class="aoc-dock-tray-empty">点选下方原料直接投入【' + aocEscapeHtml(slotDef.title) + '】· 同槽可混投 ' + MAX_ITEMS_PER_SLOT + ' 种</div>'
      : '<div class="aoc-dock-tray-list">' + items.map((item, idx) => renderSlotItemRow(active, item, idx)).join('') + '</div>';

    $mobileSlotDock.innerHTML =
      '<div class="aoc-dock-head">' +
        '<span class="aoc-section-label">' + renderAocIcon('drawer', 13) + ' 配料素材匣 <span class="aoc-muted aoc-tabular">(' + state.inventory.length + ')</span></span>' +
        '<span class="aoc-dock-head-actions">' +
          (items.length > 0
            ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + active + '">' + renderAocIcon('trash', 12) + ' 清空本槽</button>'
            : '') +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="close-drawer">' + renderAocIcon('check', 13) + ' 完成</button>' +
        '</span>' +
      '</div>' +
      '<div class="aoc-dock-tabs">' + tabsHtml + '</div>' +
      '<div class="aoc-mobile-slot-tray" data-aoc-role="mobile-slot-tray" data-aoc-slot="' + active + '">' + trayHtml + '</div>';
  }

  function renderExpandedSlotPanel(shell) {
    const key = state.expandedSlot;
    if (!key || !shell.slots[key] || isMobileViewport()) {
      state.lastRenderedExpandedSlot = null;
      return '';
    }
    const shouldAnimate = state.lastRenderedExpandedSlot !== key;
    state.lastRenderedExpandedSlot = key;
    const slotDef = shell.slots[key];
    const items = normalizeSlotItems(state.slots[key]);
    const slotOrder = ['primary', 'secondary', 'medium', 'catalyst'];

    const tabsHtml = slotOrder.map((sk) => {
      const def = shell.slots[sk];
      const cnt = normalizeSlotItems(state.slots[sk]).length;
      const act = sk === key ? ' aoc-active' : '';
      return '<button type="button" class="aoc-orb-panel-tab' + act + '" data-aoc-action="expand-slot" data-aoc-slot="' + sk + '">' +
        '<span>' + aocEscapeHtml(def.title) + '</span>' +
        '<span class="aoc-orb-tab-num aoc-tabular">' + cnt + '</span>' +
      '</button>';
    }).join('');

    let bodyHtml = '';
    if (items.length === 0) {
      bodyHtml =
        '<div class="aoc-orb-panel-empty">' +
          '<div class="aoc-orb-panel-empty-icon">' + renderAocIcon('plus', 18) + '</div>' +
          '<div class="aoc-orb-panel-empty-title">' + aocEscapeHtml(slotDef.title) + ' 尚未投入原料</div>' +
          '<div class="aoc-muted">' + aocEscapeHtml(slotDef.hint) + ' · 支持同槽混投最多 ' + MAX_ITEMS_PER_SLOT + ' 种材料，点击左侧素材匣或直接拖入此处</div>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active aoc-mobile-only" data-aoc-action="open-drawer">' +
            renderAocIcon('drawer', 12) + ' 打开素材匣选材' +
          '</button>' +
        '</div>';
    } else {
      bodyHtml = '<div class="aoc-orb-panel-list">' +
        items.map((item, idx) => renderSlotItemRow(key, item, idx)).join('') +
      '</div>';
    }

    return '<div class="aoc-slot aoc-slot-stage-panel' + (shouldAnimate ? ' aoc-panel-entering' : '') + '" data-aoc-role="slot-stage-panel" data-aoc-slot="' + key + '">' +
      '<div class="aoc-orb-panel-head">' +
        '<div class="aoc-orb-panel-tabs">' + tabsHtml + '</div>' +
        '<div class="aoc-orb-panel-actions">' +
          (items.length > 0
            ? '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="clear-slot" data-aoc-slot="' + key + '" aria-label="清空本槽">' + renderAocIcon('trash', 11) + ' 清空</button>'
            : '') +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="collapse-slot" aria-label="收起悬浮槽">' + renderAocIcon('close', 12) + '</button>' +
        '</div>' +
      '</div>' +
      '<div class="aoc-orb-panel-body">' + bodyHtml + '</div>' +
      '<div class="aoc-orb-panel-foot">' +
        '<span class="aoc-muted">当前装填 ' + items.length + '/' + MAX_ITEMS_PER_SLOT + ' · 左侧点选或拖入原料可继续追加</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="collapse-slot">收起回星盘</button>' +
      '</div>' +
    '</div>';
  }

  function renderBlueprintPopover() {
    const shell = getDisciplineShell(state.discipline);
    const bps = Array.isArray(state.blueprints) ? state.blueprints : [];
    const selfRecipes = (state.actorGrimoire && Array.isArray(state.actorGrimoire.recipes)) ? state.actorGrimoire.recipes : [];
    const totalCount = bps.length + selfRecipes.length;

    if (totalCount > 0) {
      $bpPillSlot.innerHTML =
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-bp-pill" data-aoc-action="toggle-bp-popover" title="查看背包图纸与角色' + aocEscapeHtml(shell.selfRecipeLabel) + '簿">' +
          renderAocIcon('book', 12) + ' ' + aocEscapeHtml(shell.grimoirePillLabel) + '(' + totalCount + ')' +
        '</button>';
    } else {
      $bpPillSlot.innerHTML = '';
      state.blueprintPopoverOpen = false;
    }

    $bpPopover.classList.toggle('aoc-visible', Boolean(state.blueprintPopoverOpen && totalCount > 0));
    if (!state.blueprintPopoverOpen || totalCount === 0) return;

    const activeTab = (state.grimoireTab === 'recipes' && selfRecipes.length > 0) || bps.length === 0 ? 'recipes' : 'blueprints';

    let bodyHtml = '';
    if (activeTab === 'blueprints') {
      bodyHtml = bps.length > 0
        ? bps.map((bp, idx) => {
            const matHint = bp.mentionedMaterials && bp.mentionedMaterials.length > 0
              ? '<div class="aoc-muted">提及原料：' + aocEscapeHtml(bp.mentionedMaterials.join(' · ')) + '</div>'
              : '';
            return '<div class="aoc-bp-card">' +
              '<div class="aoc-bp-card-head">' +
                '<span class="aoc-bp-card-title">' + aocEscapeHtml(bp.name) + ' <span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(bp.quality) + '</span></span>' +
                '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="apply-blueprint" data-aoc-value="' + idx + '">套用目标</button>' +
              '</div>' +
              (bp.summary ? '<div class="aoc-bp-card-summary">' + aocEscapeHtml(bp.summary) + '</div>' : '') +
              matHint +
            '</div>';
          }).join('')
        : '<div class="aoc-muted">背包暂无标准生产图纸。</div>';
    } else {
      bodyHtml = selfRecipes.length > 0
        ? selfRecipes.map((rec) => {
            const badgeHtml = rec.status === 'verified'
              ? '<span class="aoc-badge aoc-badge-good">已认证 · 可批量</span>'
              : '<span class="aoc-badge">待验证（成器入包自动转正）</span>';
            const snap = rec.slotsSnapshot || {};
            const flatMats = ['primary', 'secondary', 'medium', 'catalyst'].reduce((acc, sk) => {
              const arr = Array.isArray(snap[sk]) ? snap[sk] : [];
              for (let k = 0; k < arr.length; k++) acc.push((arr[k].displayName || arr[k].name) + '×' + (arr[k].useQty || 1));
              return acc;
            }, []);
            const matSummary = flatMats.join(' + ');
            return '<div class="aoc-bp-card">' +
              '<div class="aoc-bp-card-head">' +
                '<span class="aoc-bp-card-title">' + aocEscapeHtml(rec.targetName) + ' ' + badgeHtml + '</span>' +
                '<span class="aoc-inv-top-right">' +
                  '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="apply-self-recipe" data-aoc-value="' + aocEscapeHtml(rec.id) + '">一键装填</button>' +
                  '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="delete-self-recipe" data-aoc-value="' + aocEscapeHtml(rec.id) + '" aria-label="删除' + aocEscapeHtml(shell.selfRecipeLabel) + '">' + renderAocIcon('trash', 11) + '</button>' +
                '</span>' +
              '</div>' +
              '<div class="aoc-muted">' + aocEscapeHtml(matSummary) + '</div>' +
            '</div>';
          }).join('')
        : '<div class="aoc-muted">尚无' + aocEscapeHtml(shell.selfRecipeLabel) + '，发起一次生产后自动记入本角色手札。</div>';
    }

    $bpPopover.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<div class="aoc-grimoire-tabs">' +
          '<button type="button" class="aoc-btn aoc-btn-sm' + (activeTab === 'blueprints' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-grimoire-tab" data-aoc-value="blueprints">背包图纸(' + bps.length + ')</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm' + (activeTab === 'recipes' ? ' aoc-btn-active' : '') + '" data-aoc-action="set-grimoire-tab" data-aoc-value="recipes">' + aocEscapeHtml(shell.selfRecipeLabel) + '(' + selfRecipes.length + ')</button>' +
        '</div>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="close-popovers">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      bodyHtml;
  }

  function patchAstrolabeSvg($wrap, model) {
    if (!$wrap || !model) return;
    const $svg = $wrap.querySelector('.aoc-astrolabe-svg');
    if (!$svg) return;

    const prevDepth = Number($svg.getAttribute('data-aoc-stage-depth') || 0);
    const nextDepth = model.activeDepth;
    const prefersReduced = typeof win.matchMedia === 'function' &&
      win.matchMedia('(prefers-reduced-motion: reduce)').matches;

    $wrap.setAttribute('data-aoc-stage-state', model.visualState);
    const attrKeys = Object.keys(model.rootAttrs);
    for (let i = 0; i < attrKeys.length; i++) {
      $svg.setAttribute(attrKeys[i], model.rootAttrs[attrKeys[i]]);
    }

    if ($svg._aocDefsSig !== model.defsSig) {
      const $defs = $svg.querySelector('defs');
      if ($defs) $defs.innerHTML = model.defsInnerHtml;
      $svg._aocDefsSig = model.defsSig;
    }

    const layerKeys = AST_LAYER_KEYS;
    for (let i = 0; i < layerKeys.length; i++) {
      const key = layerKeys[i];
      const spec = model.layers[key];
      const $layer = $svg.querySelector('[data-aoc-layer="' + key + '"]');
      if (!$layer || !spec) continue;

      if ($layer._aocSig !== spec.signature) {
        if (key === 'rank0' && typeof spec.dialInnerHtml === 'string') {
          const $dialNode = $layer.querySelector('.aoc-astrolabe-dial');
          if ($dialNode) $dialNode.innerHTML = spec.dialInnerHtml;
          else {
            const $body = $layer.querySelector('[data-aoc-layer-body="' + key + '"]');
            if ($body) $body.innerHTML = spec.bodyHtml;
          }
        } else {
          const $body = $layer.querySelector('[data-aoc-layer-body="' + key + '"]');
          if ($body) $body.innerHTML = spec.bodyHtml;
        }
        $layer._aocSig = spec.signature;
      }

      $layer.setAttribute('opacity', spec.opacity);
      $layer.setAttribute('data-aoc-dof-diff', String(spec.dofDiff || 0));

      const prevDiff = Number($layer._aocPrevDiff || 0);
      const nextDiff = Number(spec.dofDiff || 0);
      if ($layer._aocFilterTimer) {
        clearTimeout($layer._aocFilterTimer);
        $layer._aocFilterTimer = null;
      }
      if (!prefersReduced && nextDiff > prevDiff && spec.filterUrl) {
        $layer._aocFilterTimer = setTimeout(() => {
          $layer._aocFilterTimer = null;
          if ($layer.isConnected) $layer.setAttribute('filter', spec.filterUrl);
        }, 140);
      } else if (spec.filterUrl) {
        $layer.setAttribute('filter', spec.filterUrl);
      } else {
        $layer.removeAttribute('filter');
      }
      $layer._aocPrevDiff = nextDiff;

      if (!prefersReduced && nextDepth !== prevDepth && spec.rank !== null) {
        $layer.classList.remove('is-awakening', 'is-refocusing');
        if (nextDepth > prevDepth && spec.rank === nextDepth) {
          void $layer.getBoundingClientRect();
          $layer.classList.add('is-awakening');
        } else if (nextDepth < prevDepth && spec.rank === nextDepth) {
          void $layer.getBoundingClientRect();
          $layer.classList.add('is-refocusing');
        }
      }
    }

    const $dial = $svg.querySelector('.aoc-astrolabe-dial');
    if ($dial) $dial.style.transform = 'rotate(' + model.dialRotateDeg + 'deg)';
    const $bary = $svg.querySelector('.aoc-bary-carrier');
    if ($bary && model.barycenter) {
      $bary.style.transform = 'translate(' + model.barycenter.bx + 'px, ' + model.barycenter.by + 'px)';
    }
  }

  function renderArenaAndTargetBar(reaction, composed, skyModel) {
    const shell = getDisciplineShell(state.discipline);
    const stageState = resolveStageVisualState(reaction);
    const bb = composed.blackbox;
    const stageModel = buildDisciplineStageModel(state.discipline, reaction, state.slots, {
      alchemySolvent: getCurrentTechnique().id,
      craftTechnique: getCurrentTechnique(),
      craftTechniques: state.craftTechniques,
      skyModel
    });

    const rawVesselHex = bb.vesselHex || '#6eb5c0';
    $shell.style.setProperty('--aoc-vessel-hue', resolveThemeAwareHue(rawVesselHex, state.theme) || '#6eb5c0');
    $shell.style.setProperty('--aoc-vessel-glow', hexToRgbaGlow(rawVesselHex, state.theme === 'parchment' ? 0.22 : 0.28));

    $arena.classList.toggle('aoc-arena-has-expanded', Boolean(state.expandedSlot));

    const orbSpecs = [
      { key: 'primary', html: renderSlotOrb(shell.slots.primary, 'tl') },
      { key: 'secondary', html: renderSlotOrb(shell.slots.secondary, 'tr') },
      { key: 'medium', html: renderSlotOrb(shell.slots.medium, 'bl') },
      { key: 'catalyst', html: renderSlotOrb(shell.slots.catalyst, 'br') }
    ];
    const panelHtml = renderExpandedSlotPanel(shell);

    const existingWrap = $arena.querySelector('.aoc-stage-wrap');
    if (!existingWrap) {
      $arena.innerHTML =
        orbSpecs[0].html +
        orbSpecs[1].html +
        '<div class="aoc-stage-center">' +
          '<div class="aoc-stage-wrap" data-aoc-stage-state="' + stageState + '">' +
            '<div class="aoc-stage-aura"></div>' +
            renderDisciplineStageSvg(state.discipline, reaction, state.slots, {
              alchemySolvent: getCurrentTechnique().id,
              craftTechnique: getCurrentTechnique(),
              craftTechniques: state.craftTechniques,
              skyModel
            }) +
          '</div>' +
        '</div>' +
        orbSpecs[2].html +
        orbSpecs[3].html +
        panelHtml;
      const mountedSvg = $arena.querySelector('.aoc-astrolabe-svg');
      if (mountedSvg) {
        mountedSvg._aocDefsSig = stageModel.defsSig;
        AST_LAYER_KEYS.forEach((k) => {
          const $l = mountedSvg.querySelector('[data-aoc-layer="' + k + '"]');
          if ($l && stageModel.layers[k]) {
            $l._aocSig = stageModel.layers[k].signature;
            $l._aocPrevDiff = Number(stageModel.layers[k].dofDiff || 0);
          }
        });
      }
      $arena._aocOrbCache = {
        primary: orbSpecs[0].html,
        secondary: orbSpecs[1].html,
        medium: orbSpecs[2].html,
        catalyst: orbSpecs[3].html
      };
      $arena._aocPanelCache = panelHtml;
    } else {
      // Patch corner orbs in-place without destroying the persistent astrolabe SVG timeline
      const cache = $arena._aocOrbCache || {};
      for (let i = 0; i < orbSpecs.length; i++) {
        const sp = orbSpecs[i];
        if (cache[sp.key] !== sp.html) {
          const oldOrb = $arena.querySelector('.aoc-slot-orb[data-aoc-slot="' + sp.key + '"]');
          if (oldOrb) {
            const tpl = doc.createElement('div');
            tpl.innerHTML = sp.html;
            if (tpl.firstElementChild) oldOrb.replaceWith(tpl.firstElementChild);
          }
          cache[sp.key] = sp.html;
        }
      }
      $arena._aocOrbCache = cache;

      // Patch expanded stage overlay without touching central SVG
      if ($arena._aocPanelCache !== panelHtml) {
        const oldPanel = $arena.querySelector('.aoc-slot-stage-panel');
        if (!panelHtml) {
          if (oldPanel) oldPanel.remove();
        } else {
          const tpl = doc.createElement('div');
          tpl.innerHTML = panelHtml;
          const nextPanel = tpl.firstElementChild;
          if (nextPanel) {
            if (oldPanel) oldPanel.replaceWith(nextPanel);
            else $arena.appendChild(nextPanel);
          }
        }
        $arena._aocPanelCache = panelHtml;
      }

      // Keyed in-place patch of the 5-layer living astrolabe SVG
      patchAstrolabeSvg(existingWrap, stageModel);
    }

    if ($stageCaption) {
      $stageCaption.innerHTML =
        '<span class="aoc-vessel-dot"></span>' +
        '<span>' + aocEscapeHtml(shell.vesselStatusTitle + ' · ' + bb.vesselColorName) + '</span>' +
        '<span class="aoc-muted">' + aocEscapeHtml(bb.thermalState) + '</span>';
    }
    if ($solventSwitch) {
      const sw = shell.techniqueSwitch;
      const tech = getCurrentTechnique();
      const isRight = isTechniqueRight(tech);
      const sig = state.discipline + '|' + sw.inputAttr + '|' + tech.id;
      if ($solventSwitch._aocTechSig !== sig) {
        $solventSwitch._aocTechSig = sig;
        $solventSwitch.setAttribute('data-aoc-input', sw.inputAttr);
        $solventSwitch.setAttribute('aria-label', sw.ariaLabel);
        $solventSwitch.innerHTML =
          '<span class="aoc-solvent-thumb" aria-hidden="true"></span>' +
          '<span class="aoc-solvent-opt aoc-solvent-water">' + renderAocIcon(sw.left.icon, 12) + ' ' + aocEscapeHtml(sw.left.short) + '</span>' +
          '<span class="aoc-solvent-opt aoc-solvent-oil">' + renderAocIcon(sw.right.icon, 12) + ' ' + aocEscapeHtml(sw.right.short) + '</span>';
      }
      $solventSwitch.classList.remove('aoc-hidden');
      $solventSwitch.classList.toggle('is-oil', isRight);
      $solventSwitch.setAttribute('aria-checked', isRight ? 'true' : 'false');
    }

    // Target bar controls
    $tierToggle.innerHTML =
      '<button type="button" class="' + (state.craftTier === 'semi' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="semi">半成品</button>' +
      '<button type="button" class="' + (state.craftTier === 'final' ? 'aoc-active' : '') + '" data-aoc-action="set-tier" data-aoc-value="final">成品</button>';
    syncTargetNameControls(shell, false);
    const hasBp = Boolean(state.hasBlueprint);
    $blueprintSwitch.setAttribute('aria-checked', hasBp ? 'true' : 'false');
    $blueprintSwitch.classList.toggle('is-on', hasBp);

    const alerts = [];
    const allocations = computeSlotAllocations(state.inventory, state);
    if (allocations.hasShortage) {
      const shortageDesc = allocations.overAllocatedItems
        .map((it) => '「' + it.displayName + '」需 ' + it.allocatedCount + ' 份但仅有 ' + it.totalCount + ' 份')
        .join('；');
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="stock-shortage">' + renderAocIcon('warning', 13) + '<span>库存余量不足：' + aocEscapeHtml(shortageDesc) + '，请调低制作份数或调整槽位。</span></div>');
    }
    if (reaction.downgradeWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="same-quality">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.downgradeWarning) + '</span></div>');
    }
    if (reaction.controlledLicenseWarning) {
      alerts.push('<div class="aoc-alert aoc-alert-danger" data-aoc-warning="controlled">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.controlledLicenseWarning) + '</span></div>');
    }
    if (reaction.blueprintWarning) {
      alerts.push('<div class="aoc-alert" data-aoc-warning="blueprint">' + renderAocIcon('warning', 13) + '<span>' + aocEscapeHtml(reaction.blueprintWarning) + '</span></div>');
    }
    $warningsArea.innerHTML = alerts.join('');
  }

  function renderPreviewRail(reaction, composed) {
    const isOpen = state.revealMode === 'open';
    const tp = reaction.triPrima;
    const bb = composed.blackbox;

    const sPct = Math.round((tp.ratios.sulfur || 0) * 100);
    const mPct = Math.round((tp.ratios.mercury || 0) * 100);
    const lPct = Math.round((tp.ratios.salt || 0) * 100);

    // Liquid heights: minimal 8% shimmer when ready so tubes feel alive, 0% when idle
    const sH = reaction.ready ? Math.max(sPct > 0 ? 10 : 4, sPct) : 6;
    const mH = reaction.ready ? Math.max(mPct > 0 ? 10 : 4, mPct) : 6;
    const lH = reaction.ready ? Math.max(lPct > 0 ? 10 : 4, lPct) : 6;

    $preview.setAttribute('data-aoc-preview-mode', state.revealMode);
    $preview.classList.toggle('aoc-preview-drawer-open', Boolean(state.previewDrawerOpen));

    const previewShell = getDisciplineShell(state.discipline);
    const triSub = previewShell.triPrimaSub || {};
    const mobileCloseBtnHtml =
      '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="close-preview-drawer">' +
        renderAocIcon('close', 13) + ' 收起' +
      '</button>';

    const headHtml = isOpen
      ? '<div class="aoc-preview-head">' +
          '<div class="aoc-preview-head-main">' +
            '<span class="aoc-preview-title">' + renderAocIcon('eyeOpen', 13) + ' 明牌算子与 DC 修正解析</span>' +
            '<span class="aoc-badge' + (tp.inGoldenMercuryBand ? ' aoc-badge-good' : '') + '">' +
              (reaction.mutationMeta && reaction.mutationMeta.name ? aocEscapeHtml(reaction.mutationMeta.name) : (tp.inGoldenMercuryBand ? aocEscapeHtml(previewShell.goldenBandTitle) : '三原素分布')) +
            '</span>' +
          '</div>' +
          mobileCloseBtnHtml +
        '</div>'
      : '<div class="aoc-preview-head">' +
          '<div class="aoc-preview-head-main">' +
            '<span class="aoc-preview-title">' + renderAocIcon('eyeClosed', 13) + ' ' + aocEscapeHtml(previewShell.blackboxWindowTitle) + '</span>' +
            '<span class="aoc-badge">盲测态</span>' +
          '</div>' +
          mobileCloseBtnHtml +
        '</div>';

    const gaugesHtml =
      '<div class="aoc-gauges-rail">' +
        '<div class="aoc-gauge-col" data-aoc-prima="sulfur">' +
          '<span class="aoc-gauge-val">' + (isOpen ? sPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-s" style="--aoc-liq-fill:' + sH + '%;height:' + sH + '%;"></div></div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('sulfur', 11) + (isOpen ? ' 硫 S' : ' 硫') + '</span>' +
            (isOpen && triSub.sulfur ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.sulfur) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="aoc-gauge-col" data-aoc-prima="mercury">' +
          '<span class="aoc-gauge-val">' + (isOpen ? mPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube">' +
            (isOpen ? '<div class="aoc-gauge-golden-band" title="25%-50% ' + aocEscapeHtml(previewShell.goldenBandTitle) + '区间"></div>' : '') +
            '<div class="aoc-gauge-liquid aoc-liq-m" style="--aoc-liq-fill:' + mH + '%;height:' + mH + '%;"></div>' +
          '</div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('mercuryPrima', 11) + (isOpen ? ' 汞 M' : ' 汞') + '</span>' +
            (isOpen && triSub.mercury ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.mercury) + '</span>' : '') +
          '</div>' +
        '</div>' +
        '<div class="aoc-gauge-col" data-aoc-prima="salt">' +
          '<span class="aoc-gauge-val">' + (isOpen ? lPct + '%' : '') + '</span>' +
          '<div class="aoc-gauge-tube"><div class="aoc-gauge-liquid aoc-liq-l" style="--aoc-liq-fill:' + lH + '%;height:' + lH + '%;"></div></div>' +
          '<div class="aoc-gauge-meta">' +
            '<span class="aoc-gauge-label">' + renderAocIcon('salt', 11) + (isOpen ? ' 盐 L' : ' 盐') + '</span>' +
            (isOpen && triSub.salt ? '<span class="aoc-gauge-sub">' + aocEscapeHtml(triSub.salt) + '</span>' : '') +
          '</div>' +
        '</div>' +
      '</div>';
    const vol = Number(reaction.volatility) || 0;
    const volDots = [1, 2, 3, 4, 5].map((n) => {
      const cls = n <= vol ? (vol >= 4 ? ' is-hot' : ' is-lit') : '';
      return '<span class="aoc-vol-dot' + cls + '"></span>';
    }).join('');
    const volMeterHtml =
      '<div class="aoc-vol-meter" title="' + aocEscapeHtml(previewShell.volHintTitle) + '">' +
        '<span>' + renderAocIcon('flame', 11) + ' ' + aocEscapeHtml(bb.volatilityLabel || '平缓可控') + '</span>' +
        '<span class="aoc-vol-dots" aria-hidden="true">' + volDots + '</span>' +
      '</div>';

    const polarMasterySuffix = isOpen && reaction.polarization && Number(reaction.polarization.masteryShift)
      ? ' · 精益线 ' + reaction.polarization.masteryShift
      : '';
    const polarHtml = reaction.polarization
      ? '<div class="aoc-polar-banner" data-aoc-role="polarization-banner">' +
          renderAocIcon('crown', 13) +
          '<span><strong>' + aocEscapeHtml(reaction.polarization.name) + '</strong>' +
            (isOpen
              ? ' · ' + aocEscapeHtml(reaction.polarization.rangeAdvice + polarMasterySuffix)
              : ' · 单极星芒高悬') +
          '</span>' +
        '</div>'
      : '';

    let bottomHtml = '';
    if (!isOpen) {
      const fragsHtml = (bb.fragments || []).map((f) => '<span class="aoc-fragment">' + aocEscapeHtml(f) + '</span>').join('');
      bottomHtml =
        volMeterHtml +
        polarHtml +
        '<div class="aoc-thermo-wrap">' +
          '<div class="aoc-thermo-bar" title="' + aocEscapeHtml(previewShell.thermoHintTitle) + '"><div class="aoc-thermo-fill" style="width:' + bb.thermalLevel + '%;"></div></div>' +
          '<div class="aoc-fragment-list">' + fragsHtml + '</div>' +
          (reaction.ready && bb.lossSensory ? '<div class="aoc-muted" style="font-size:10.5px;line-height:1.35;">' + aocEscapeHtml(bb.lossSensory) + '</div>' : '') +
        '</div>';
    } else {
      const dcMod = Number(reaction.dcMod) || 0;
      const dcBigText = dcMod < 0
        ? '配伍 ' + formatDcMod(dcMod) + '（增益）'
        : (dcMod > 0 ? '配伍 ' + formatDcMod(dcMod) + '（增难）' : '配伍 DC ±0');
      const formatSignedDelta = (n) => {
        const v = Number(n) || 0;
        return v > 0 ? '+' + v : (v < 0 ? String(v) : '±0');
      };
      const bd = reaction.ready ? reaction.dcBreakdown : null;
      let breakdownSubHtml = '';
      if (bd) {
        const parts = ['仪式 ' + formatSignedDelta(bd.ritualDcMod)];
        if (bd.abTameDc) parts.push('驯主材 -' + bd.abTameDc);
        if (bd.auxCalibratedExemptDc) parts.push('免辅媒 -' + bd.auxCalibratedExemptDc);
        if (Array.isArray(bd.auxUncalibratedSlots) && bd.auxUncalibratedSlots.length) {
          const pctText = bd.auxUncalibratedSlots.map((s) => s.exemptPercent + '%').join('/');
          parts.push('未标辅媒免 ' + pctText);
        }
        if (bd.floorAdjustmentDc) parts.push('保底回补 +' + bd.floorAdjustmentDc);
        breakdownSubHtml = '<span class="aoc-bonus-sub" data-aoc-role="open-dc-breakdown">' + aocEscapeHtml(parts.join(' · ')) + '</span>';
      }
      bottomHtml =
        volMeterHtml +
        polarHtml +
        '<div class="aoc-open-bonus-card" data-aoc-role="open-bonus-banner" data-aoc-dcmod="' + dcMod + '">' +
          '<span class="aoc-bonus-big">' + aocEscapeHtml(dcBigText) + '</span>' +
          '<span class="aoc-bonus-sub">原版基准 DC ' + reaction.baseDc + ' · 含材最终保底 ≥' + reaction.dcFloor + '</span>' +
          breakdownSubHtml +
          (reaction.directedSubstate ? '<span class="aoc-bonus-sub">' + aocEscapeHtml(reaction.directedSubstate.label) + '</span>' : '') +
          (reaction.clampNote ? '<span class="aoc-bonus-sub">' + aocEscapeHtml(reaction.clampNote) + '</span>' : '') +
        '</div>';
    }

    $preview.innerHTML = headHtml + gaugesHtml + bottomHtml;
  }

  function renderInspectorDrawer(reaction, composed, actionText) {
    $inspector.classList.toggle('aoc-visible', Boolean(state.inspectorOpen));
    if (!state.inspectorOpen) return;

    const isOpen = state.revealMode === 'open';
    const bb = composed.blackbox;

    if (!isOpen) {
      $inspector.innerHTML =
        '<div class="aoc-inv-title-row">' +
          '<span class="aoc-section-label">' + renderAocIcon('eyeClosed', 14) + ' ' + aocEscapeHtml(getDisciplineShell(state.discipline).inspectorBlackboxTitle) + '</span>' +
          '<div class="aoc-filter-row">' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="set-reveal" data-aoc-value="open">' + renderAocIcon('eyeOpen', 12) + ' 切换明牌查看算子</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
          '</div>' +
        '</div>' +
        '<div class="aoc-riddle-box">' +
          '<div>' + aocEscapeHtml(bb.sensoryVisual) + '</div>' +
          '<div class="aoc-muted" style="margin-top:4px;">' + aocEscapeHtml(bb.balanceHint + ' ' + bb.skyWhisper + ' ' + (bb.lossSensory || '')) + '</div>' +
        '</div>';
      return;
    }

    const opRowsHtml = reaction.allModifiers.length > 0
      ? reaction.allModifiers.map((op) => {
          const badgeCls = op.delta < 0 ? 'aoc-badge-good' : (op.delta > 0 ? 'aoc-badge-danger' : 'aoc-badge-accent');
          return '<div class="aoc-op-item">' +
            '<div class="aoc-op-top"><span>' + aocEscapeHtml(op.name) + '</span><span class="aoc-badge ' + badgeCls + '">' + aocEscapeHtml(formatDcModLabel(op.delta)) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(op.detail) + '</div>' +
          '</div>';
        }).join('')
      : '<div class="aoc-muted">当前未触发特殊神秘学配伍算子（DC ±0）。</div>';

    let ledgerRowsHtml = '';
    if (reaction.ready && reaction.dcBreakdown) {
      const bd = reaction.dcBreakdown;
      const formatSignedDelta = (n) => {
        const v = Number(n) || 0;
        return v > 0 ? '+' + v : (v < 0 ? String(v) : '±0');
      };
      const summaryParts = [
        '星轨仪式 ' + formatSignedDelta(bd.ritualDcMod) + (bd.backlashDc ? '（含反噬 +' + bd.backlashDc + '）' : ''),
        '驯主副材 ' + (bd.abTameDc ? '-' + bd.abTameDc : '±0'),
        '已标辅媒免阻 ' + (bd.auxCalibratedExemptDc ? '-' + bd.auxCalibratedExemptDc : '±0')
      ];
      if (bd.floorAdjustmentDc) summaryParts.push('保底回补 +' + bd.floorAdjustmentDc);
      summaryParts.push('含材最终保底 ≥' + reaction.dcFloor);
      const dcBadgeCls = reaction.dcMod < 0 ? 'aoc-badge-good' : (reaction.dcMod > 0 ? 'aoc-badge-danger' : 'aoc-badge-accent');
      const rows = [
        '<div class="aoc-op-item" data-aoc-ledger="dc-summary">' +
          '<div class="aoc-op-top"><span>阶位驯材与配伍总账（' + aocEscapeHtml(reaction.effectiveQuality || '普通') + '）</span>' +
            '<span class="aoc-badge ' + dcBadgeCls + '">' + aocEscapeHtml(formatDcModLabel(reaction.dcMod)) + '</span></div>' +
          '<div class="aoc-muted">' + aocEscapeHtml(summaryParts.join(' · ')) + '</div>' +
        '</div>'
      ];
      if (Array.isArray(bd.auxUncalibratedSlots) && bd.auxUncalibratedSlots.length) {
        const auxLabels = bd.auxUncalibratedSlots.map(({ slotKey, slotIndex, exemptPercent }) => {
          const entry = (reaction.entries || []).find((c) => c.slotKey === slotKey && c.slotIndex === slotIndex);
          const item = entry && entry.item;
          const label = entry
            ? entry.slotLabel + '[' + (item.displayName || item.profile.name) + '(' + (item.quality || '普通') + ')]'
            : (slotKey === 'medium' ? '中和辅媒' : '引星辅媒') + '[未命名材料]';
          return label + ' 免计 ' + exemptPercent + '%（计余下 ' + (100 - exemptPercent) + '%）';
        });
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="aux-uncalibrated">' +
            '<div class="aoc-op-top"><span>未标定辅媒顺应免阻</span><span class="aoc-badge aoc-badge-good">按项折免</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(auxLabels.join('；') + '；独立结算不并入总账。') + '</div>' +
          '</div>'
        );
      }
      const ms = reaction.masteryShifts || {};
      const totalMastery = (Number(ms.polarization) || 0) + (Number(ms.refinement) || 0);
      if (totalMastery < 0) {
        const msParts = [];
        if (ms.polarization) msParts.push('极端偏科 ' + ms.polarization);
        if (ms.refinement) msParts.push('半成品提纯 ' + ms.refinement);
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="mastery-shift">' +
            '<div class="aoc-op-top"><span>高阶精益线迁移</span><span class="aoc-badge aoc-badge-good">' + aocEscapeHtml('精益线 ' + totalMastery) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(msParts.join(' · ') + '（不改变成败基础 DC）') + '</div>' +
          '</div>'
        );
      }
      const natOne = reaction.protection && reaction.protection.naturalOne;
      if (natOne) {
        const protBadge = natOne.rerollOnce ? '重骰 + 保核' : '守恒保核';
        const protDetail = '守恒星辰[' + natOne.starName + ']护持：d20=1 时' +
          (natOne.rerollOnce ? '可重骰一次，若仍大失败则' : '') + '主副核心材料最多损毁一半。';
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="protection">' +
            '<div class="aoc-op-top"><span>稳态守恒契约</span><span class="aoc-badge aoc-badge-good">' + aocEscapeHtml(protBadge) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(protDetail) + '</div>' +
          '</div>'
        );
      }
      if (reaction.inscriptionAnchor) {
        const anchor = reaction.inscriptionAnchor;
        rows.push(
          '<div class="aoc-op-item" data-aoc-ledger="inscription-anchor">' +
            '<div class="aoc-op-top"><span>微弱法则 / 铭文锚定</span><span class="aoc-badge aoc-badge-accent">' + aocEscapeHtml(anchor.starName) + '</span></div>' +
            '<div class="aoc-muted">' + aocEscapeHtml(anchor.domain + '（仅在检定成功或达精益线时生效）') + '</div>' +
          '</div>'
        );
      }
      ledgerRowsHtml = rows.join('');
    }

    $inspector.innerHTML =
      '<div class="aoc-inv-title-row">' +
        '<span class="aoc-section-label">' + renderAocIcon('sliders', 14) + ' 明牌算子明细与行动文本预览</span>' +
        '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector">' + renderAocIcon('close', 12) + '</button>' +
      '</div>' +
      '<div class="aoc-inspector-grid">' +
        '<div class="aoc-op-list">' +
          opRowsHtml +
          ledgerRowsHtml +
          (composed.riddle && composed.riddle.fullText
            ? '<div class="aoc-riddle-box">' + aocEscapeHtml(composed.riddle.fullText) + '</div>'
            : '') +
        '</div>' +
        '<div>' +
          (actionText
            ? '<pre class="aoc-pre-preview">' + aocEscapeHtml(actionText) + '</pre>'
            : '<div class="aoc-muted">请至少填入主材与副材以生成行动文本预览。</div>') +
        '</div>' +
      '</div>';
  }

  function renderFooter(reaction, composed) {
    const shell = getDisciplineShell(state.discipline);
    const bb = composed.blackbox;
    let confirmHtml = '';
    if (state.pendingConfirm) {
      confirmHtml =
        '<div class="aoc-confirm-strip" data-aoc-role="overwrite-confirm">' +
          '<div class="aoc-confirm-text">' +
            '<strong>输入框已有草稿：</strong>「' + aocEscapeHtml(state.pendingConfirm.existingPreview) + '」' +
          '</div>' +
          '<div class="aoc-confirm-btns">' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-active" data-aoc-action="confirm-append">追加到末尾</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-replace">替换现有内容</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="confirm-copy">仅复制到剪贴板</button>' +
            '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="confirm-cancel">取消</button>' +
          '</div>' +
        '</div>';
    }

    const allocations = computeSlotAllocations(state.inventory, state);
    const whisperMsg = state.statusMessage || (reaction.ready ? bb.sensoryVisual : bb.balanceHint);
    const canProduce = Boolean(reaction.canProduce) && !allocations.hasShortage;

    $footer.innerHTML =
      confirmHtml +
      '<div class="aoc-footer-main">' +
        '<div class="aoc-whisper-strip">' +
          renderAocIcon('spark', 13) +
          '<span class="aoc-whisper-text" data-aoc-role="status-msg" title="' + aocEscapeHtml(whisperMsg) + '">' + aocEscapeHtml(whisperMsg) + '</span>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost aoc-mobile-only' + (state.previewDrawerOpen ? ' aoc-btn-active' : '') + '" data-aoc-action="toggle-preview-drawer" title="展开三原素与状态视窗">' +
            renderAocIcon('mercuryPrima', 12) + ' 三原素' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-btn-ghost" data-aoc-action="toggle-inspector" title="展开算子明细与行动文本预览">' +
            renderAocIcon(state.inspectorOpen ? 'chevronDown' : 'chevronUp', 12) + ' 明细' +
          '</button>' +
        '</div>' +
        '<div class="aoc-footer-actions">' +
          '<button type="button" class="aoc-btn aoc-btn-sm aoc-mobile-only" data-aoc-action="open-drawer">' +
            renderAocIcon('drawer', 13) + ' 素材匣(' + state.inventory.length + ')' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-sm" data-aoc-action="copy-action"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('copy', 13) + ' 复制' +
          '</button>' +
          '<button type="button" class="aoc-btn aoc-btn-primary" data-aoc-action="produce"' + (!canProduce ? ' disabled' : '') + '>' +
            renderAocIcon('spark', 14) + ' ' + aocEscapeHtml(shell.produceLabel) +
          '</button>' +
        '</div>' +
      '</div>';
  }

  function syncSheetClass() {
    if (!$shell) return;
    $shell.classList.toggle('aoc-has-sheet', Boolean(state.drawerOpen || state.previewDrawerOpen || state.inspectorOpen));
  }

  function renderAll() {
    overlay.classList.toggle('aoc-open', Boolean(state.open));
    overlay.style.setProperty('--aoc-font-scale', String(state.fontScale));
    applyWindowRect();
    overlay.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
    overlay.classList.add('aoc-theme-' + state.theme);
    overlay.setAttribute('data-aoc-theme', state.theme);
    const { skyContext, skyModel, reaction, composed, actionText } = computeCurrentReaction();
    state.lastSkyModel = skyModel;
    if (state.expandedSlot && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
      hideAstroTip(true);
    }
    renderHeader(skyContext, reaction, skyModel);
    renderSkyPopover(skyContext, skyModel);
    renderSettingsPopover();
    renderInventory();
    syncSheetClass();
    renderStepper(reaction);
    renderPreprocessPopover();
    renderArenaAndTargetBar(reaction, composed, skyModel);
    renderBlueprintPopover();
    renderPreviewRail(reaction, composed);
    renderInspectorDrawer(reaction, composed, actionText);
    renderFooter(reaction, composed);
  }

  function findInventoryByStackId(stackId) {
    return state.inventory.find((it) => it.stackId === stackId) || null;
  }

  function pickAutoTargetSlot() {
    if (state.pendingTargetSlot) return state.pendingTargetSlot;
    if (normalizeSlotItems(state.slots.primary).length === 0) return 'primary';
    if (normalizeSlotItems(state.slots.secondary).length === 0) return 'secondary';
    if (normalizeSlotItems(state.slots.medium).length === 0) return 'medium';
    if (normalizeSlotItems(state.slots.catalyst).length === 0) return 'catalyst';
    return 'primary';
  }

  function assignItemToSlot(slotKey, itemEntry, assignOpts) {
    if (!itemEntry || ['primary', 'secondary', 'medium', 'catalyst'].indexOf(slotKey) < 0) return false;
    const currentList = normalizeSlotItems(state.slots[slotKey]);
    const existingIdx = currentList.findIndex((it) =>
      it.stackId && itemEntry.stackId && it.stackId === itemEntry.stackId &&
      Boolean(it.preprocessMeta && it.preprocessMeta.applied) === Boolean(itemEntry.preprocessMeta && itemEntry.preprocessMeta.applied)
    );
    const shouldReplace = Boolean(assignOpts && assignOpts.replaceSlot) || (existingIdx < 0 && currentList.length >= MAX_ITEMS_PER_SLOT);

    const check = canAllocateToSlot(state.inventory, state, slotKey, itemEntry, {
      ...(assignOpts || {}),
      replaceSlot: shouldReplace
    });
    if (!check.ok) {
      state.statusMessage = check.reason || '该材料可用余量不足，已被其他槽位占用。';
      renderAll();
      return false;
    }
    if (assignOpts && assignOpts.releasePreprocess) {
      state.preprocessItem = null;
      state.preprocessOpen = false;
    }
    if (shouldReplace) {
      state.slots[slotKey] = [{ ...itemEntry, useQty: itemEntry.useQty || 1 }];
    } else if (existingIdx >= 0) {
      const next = currentList.slice();
      next[existingIdx] = {
        ...next[existingIdx],
        useQty: (next[existingIdx].useQty || 1) + (itemEntry.useQty || 1)
      };
      state.slots[slotKey] = next;
    } else {
      state.slots[slotKey] = [...currentList, { ...itemEntry, useQty: itemEntry.useQty || 1 }];
    }
    if (slotKey === 'primary' && itemEntry.quality) {
      state.targetQuality = itemEntry.quality;
      $targetQualitySelect.value = state.targetQuality;
    }
    state.pendingConfirm = null;
    state.statusMessage = '';
    if (isMobileViewport()) {
      // Mobile keeps the combined sheet open and stays locked on the slot just filled, so the
      // player can keep tapping materials (same-slot mixing) without reopening anything.
      state.pendingTargetSlot = slotKey;
    } else {
      state.pendingTargetSlot = null;
      state.drawerOpen = false;
    }
    hideItemFlyout(true);
    renderAll();
    triggerDropPulse(slotKey, itemEntry);
    return true;
  }

  function recordCurrentAttemptToGrimoire() {
    const actorName = (state.craftCredentials && state.craftCredentials.actorName) ||
      (state.actorStats && state.actorStats.name) || '主角';
    const nextGrim = recordCraftAttempt(state.actorGrimoire, {
      discipline: state.discipline,
      targetName: state.autoTargetName ? '' : state.targetName,
      autoTargetName: state.autoTargetName,
      targetQuality: state.targetQuality,
      slots: state.slots,
      craftTechnique: getCurrentTechnique().id,
      alchemySolvent: state.discipline === 'alchemy' ? getCurrentTechnique().id : null
    });
    state.actorGrimoire = saveActorGrimoire(actorName, nextGrim, win);
  }

  async function dispatchActionText(actionText, mode, sourceLabel, isMainReaction) {
    if (!actionText) return;
    hideItemFlyout(true);
    const res = await writeTextToChatInput(actionText, { mode: mode || 'auto', win });
    if (res.status === 'needs-confirm') {
      // Bottom sheets would cover the confirm bar, so fold them before asking.
      if (isMobileViewport()) {
        state.drawerOpen = false;
        state.previewDrawerOpen = false;
        state.inspectorOpen = false;
      }
      state.pendingConfirm = {
        actionText,
        existingPreview: res.existingPreview || '（已有内容）',
        sourceLabel: sourceLabel || '生产行动文本',
        isMainReaction: Boolean(isMainReaction)
      };
      state.statusMessage = '检测到聊天输入框非空，请选择追加、替换或仅复制。';
      renderAll();
      return;
    }
    state.pendingConfirm = null;
    if (res.status === 'written') {
      if (isMainReaction) recordCurrentAttemptToGrimoire();
      state.statusMessage = '已将' + (sourceLabel || '生产行动文本') + '填入聊天输入框。';
      renderAll();
      const wrap = overlay.querySelector('.aoc-stage-wrap');
      const prefersReduced = typeof win.matchMedia === 'function' &&
        win.matchMedia('(prefers-reduced-motion: reduce)').matches;
      if (wrap && !prefersReduced) {
        wrap.classList.add('aoc-stage-sealing');
        if (state.sealCloseTimer) clearTimeout(state.sealCloseTimer);
        state.sealCloseTimer = setTimeout(() => {
          state.sealCloseTimer = null;
          close();
        }, 210);
      } else {
        close();
      }
      return;
    }
    if (res.status === 'copied' || res.status === 'copied-no-textarea') {
      if (isMainReaction) recordCurrentAttemptToGrimoire();
      state.statusMessage = res.status === 'copied-no-textarea'
        ? '未定位到聊天输入框，已复制到剪贴板。'
        : '已将行动文本复制到剪贴板。';
      renderAll();
      return;
    }
    state.statusMessage = '未能写入输入框，可在明牌明细中手动复制。';
    renderAll();
  }

  // Click delegation on overlay
  overlay.addEventListener('click', (ev) => {
    if (ev.target === overlay) {
      close();
      return;
    }

    const actionEl = ev.target && ev.target.closest ? ev.target.closest('[data-aoc-action]') : null;
    if (actionEl) {
      const action = actionEl.getAttribute('data-aoc-action');
      if (action !== 'set-reveal') {
        hideAstroTip(true);
      }
      const val = actionEl.getAttribute('data-aoc-value');
      const slotKey = actionEl.getAttribute('data-aoc-slot');
      const stackId = actionEl.getAttribute('data-aoc-stack');

      if (action === 'close') {
        close();
      } else if (action === 'close-popovers') {
        state.skyPopoverOpen = false;
        state.settingsPopoverOpen = false;
        state.blueprintPopoverOpen = false;
        state.expandedSlot = null;
        if (state.preprocessOpen) {
          state.preprocessOpen = false;
          state.preprocessItem = null;
        }
        renderAll();
      } else if (action === 'toggle-sky-popover') {
        if (state.skyPopoverOpen) {
          state.skyPopoverOpen = false;
        } else {
          closeTransientLayers('sky');
          state.skyPopoverOpen = true;
        }
        renderAll();
      } else if (action === 'toggle-settings-popover') {
        if (state.settingsPopoverOpen) {
          state.settingsPopoverOpen = false;
        } else {
          closeTransientLayers('settings');
          state.settingsPopoverOpen = true;
        }
        renderAll();
        if (state.settingsPopoverOpen) runUpdateCheck(false);
      } else if (action === 'adjust-font-scale') {
        applyFontScale(state.fontScale + (val === '-1' ? -0.05 : 0.05));
      } else if (action === 'reset-font-scale') {
        applyFontScale(1);
      } else if (action === 'reset-window-rect') {
        resetWindowRect();
      } else if (action === 'set-update-channel') {
        setUpdateChannel(val);
      } else if (action === 'check-updates') {
        runUpdateCheck(true);
      } else if (action === 'apply-update') {
        applyDownloadedUpdate();
      } else if (action === 'toggle-custom-prompt') {
        state.customPromptEnabled = !state.customPromptEnabled;
        saveAocPrefs({ customPromptEnabled: state.customPromptEnabled }, win);
        renderAll();
      } else if (action === 'set-custom-prompt-mode') {
        state.customPromptMode = val === 'replace' ? 'replace' : 'append';
        saveAocPrefs({ customPromptMode: state.customPromptMode }, win);
        renderAll();
      } else if (action === 'insert-prompt-var' && val && $customPromptTextarea) {
        const start = typeof $customPromptTextarea.selectionStart === 'number'
          ? $customPromptTextarea.selectionStart
          : state.customPromptText.length;
        const end = typeof $customPromptTextarea.selectionEnd === 'number'
          ? $customPromptTextarea.selectionEnd
          : start;
        const nextText = state.customPromptText.slice(0, start) + val + state.customPromptText.slice(end);
        state.customPromptText = nextText;
        $customPromptTextarea.value = nextText;
        saveAocPrefs({ customPromptText: nextText }, win);
        $customPromptTextarea.focus();
        try { $customPromptTextarea.setSelectionRange(start + val.length, start + val.length); } catch (_) {}
        if (state.inspectorOpen) {
          const { reaction, composed, actionText } = computeCurrentReaction();
          renderInspectorDrawer(reaction, composed, actionText);
        }
      } else if (action === 'reset-custom-prompt') {
        state.customPromptText = DEFAULT_CUSTOM_PROMPT_TEMPLATE;
        if ($customPromptTextarea) $customPromptTextarea.value = DEFAULT_CUSTOM_PROMPT_TEMPLATE;
        saveAocPrefs({ customPromptText: DEFAULT_CUSTOM_PROMPT_TEMPLATE }, win);
        renderAll();
      } else if (action === 'clear-custom-prompt') {
        state.customPromptText = '';
        if ($customPromptTextarea) $customPromptTextarea.value = '';
        saveAocPrefs({ customPromptText: '' }, win);
        renderAll();
      } else if (action === 'toggle-sky-window') {
        state.openSkyWindow = !state.openSkyWindow;
        saveAocPrefs({ openSkyWindow: state.openSkyWindow }, win);
        state.statusMessage = state.openSkyWindow
          ? '已推开工坊天窗，室外天象与星潮正汇入反应阵列。'
          : '已闭合工坊天窗，室内静谧庇护屏蔽外界天象波动。';
        renderAll();
      } else if (action === 'toggle-bp-popover') {
        if (state.blueprintPopoverOpen) {
          state.blueprintPopoverOpen = false;
        } else {
          closeTransientLayers('blueprint');
          state.blueprintPopoverOpen = true;
        }
        renderAll();
      } else if (action === 'set-grimoire-tab') {
        state.grimoireTab = val === 'recipes' ? 'recipes' : 'blueprints';
        renderBlueprintPopover();
      } else if (action === 'apply-self-recipe') {
        const rec = state.actorGrimoire && Array.isArray(state.actorGrimoire.recipes)
          ? state.actorGrimoire.recipes.find((r) => r.id === val)
          : null;
        if (rec) {
          state.discipline = CRAFT_DISCIPLINES[rec.discipline] ? rec.discipline : state.discipline;
          state.targetName = rec.targetName || '';
          if (state.autoTargetName) {
            state.autoTargetName = false;
            saveAocPrefs({ autoTargetName: false }, win);
          }
          syncTargetNameControls(getDisciplineShell(state.discipline), true);
          if (rec.quality && QUALITY_TIERS.some((q) => q.id === rec.quality)) {
            state.targetQuality = rec.quality;
            $targetQualitySelect.value = state.targetQuality;
          }
          state.slots = { primary: [], secondary: [], medium: [], catalyst: [] };
          const missing = [];
          const snap = rec.slotsSnapshot || {};
          const skList = ['primary', 'secondary', 'medium', 'catalyst'];
          for (let sIdx = 0; sIdx < skList.length; sIdx++) {
            const sk = skList[sIdx];
            const arr = Array.isArray(snap[sk]) ? snap[sk] : [];
            for (let i = 0; i < arr.length; i++) {
              const m = arr[i];
              const found = state.inventory.find((it) =>
                (it.profile && it.profile.name === m.name) || it.displayName === m.displayName || it.displayName === m.name
              );
              if (found) {
                state.slots[sk].push({ ...found, useQty: Math.max(1, m.useQty || 1) });
              } else {
                missing.push(m.displayName || m.name);
              }
            }
          }
          state.blueprintPopoverOpen = false;
          state.statusMessage = missing.length > 0
            ? '已装填' + getDisciplineShell(state.discipline).selfRecipeLabel + '《' + rec.targetName + '》，缺少原料：' + missing.join('、')
            : '已一键装填' + getDisciplineShell(state.discipline).selfRecipeLabel + '《' + rec.targetName + '》' + (rec.status === 'verified' ? '（已认证，可批量投产）。' : '（待验证）。');
          renderAll();
        }
      } else if (action === 'delete-self-recipe') {
        const actorName = (state.craftCredentials && state.craftCredentials.actorName) ||
          (state.actorStats && state.actorStats.name) || '主角';
        state.actorGrimoire = saveActorGrimoire(actorName, deleteSelfRecipe(state.actorGrimoire, val), win);
        renderAll();
      } else if (action === 'apply-blueprint') {
        const bpIdx = parseInt(val, 10);
        const bp = Number.isFinite(bpIdx) ? state.blueprints[bpIdx] : null;
        if (bp) {
          state.targetName = bp.targetProductName || bp.name;
          if (state.autoTargetName) {
            state.autoTargetName = false;
            saveAocPrefs({ autoTargetName: false }, win);
          }
          syncTargetNameControls(getDisciplineShell(state.discipline), true);
          if (bp.quality && QUALITY_TIERS.some((q) => q.id === bp.quality)) {
            state.targetQuality = bp.quality;
            $targetQualitySelect.value = state.targetQuality;
          }
          if (bp.disciplineHint && CRAFT_DISCIPLINES[bp.disciplineHint]) {
            state.discipline = bp.disciplineHint;
          }
          state.craftTier = 'final';
          state.hasBlueprint = true;
          state.blueprintPopoverOpen = false;
          state.statusMessage = '已套用背包图纸《' + bp.name + '》并开启持图纸批量开关。';
          renderAll();
        }
      } else if (action === 'peek-item') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        const anchor = actionEl.closest('.aoc-inv-card') || actionEl;
        if (found) {
          const samePinned = state.flyoutPinned && state.flyoutItemKey === found.stackId;
          if (samePinned) {
            hideItemFlyout(true);
          } else {
            showItemFlyout(found, anchor, true);
          }
        }
      } else if (action === 'peek-slot' && slotKey) {
        ev.stopPropagation();
        const list = normalizeSlotItems(state.slots[slotKey]);
        const idx = val != null ? parseInt(val, 10) : 0;
        const item = list[Number.isFinite(idx) && idx >= 0 ? idx : 0] || list[0];
        const anchor = actionEl.closest('.aoc-slot') || actionEl;
        if (item) {
          const key = item.stackId || item.displayName;
          if (state.flyoutPinned && state.flyoutItemKey === key) {
            hideItemFlyout(true);
          } else {
            showItemFlyout(item, anchor, true);
          }
        }
      } else if (action === 'adjust-slot-qty' && slotKey && val) {
        ev.stopPropagation();
        const parts = String(val).split(':');
        const idx = parseInt(parts[0], 10);
        const delta = parseInt(parts[1], 10);
        const list = normalizeSlotItems(state.slots[slotKey]).slice();
        const target = list[idx];
        if (target && Number.isFinite(delta)) {
          const nextQty = (target.useQty || 1) + delta;
          if (nextQty <= 0) {
            list.splice(idx, 1);
            state.slots[slotKey] = list;
            state.statusMessage = '';
            renderAll();
          } else {
            const simSlots = { ...state.slots, [slotKey]: list.map((it, i) => (i === idx ? { ...it, useQty: nextQty } : it)) };
            const simAlloc = computeSlotAllocations(state.inventory, { ...state, slots: simSlots });
            if (simAlloc.hasShortage) {
              state.statusMessage = '该材料可用余量不足，无法再增加件数。';
              renderAll();
            } else {
              state.slots[slotKey] = simSlots[slotKey];
              state.statusMessage = '';
              renderAll();
            }
          }
        }
      } else if (action === 'remove-slot-item' && slotKey) {
        ev.stopPropagation();
        const idx = parseInt(val, 10);
        const list = normalizeSlotItems(state.slots[slotKey]).slice();
        if (Number.isFinite(idx) && idx >= 0 && idx < list.length) {
          list.splice(idx, 1);
          state.slots[slotKey] = list;
          state.pendingConfirm = null;
          state.statusMessage = '';
          hideItemFlyout(true);
          renderAll();
        }
      } else if (action === 'close-flyout') {
        ev.stopPropagation();
        hideItemFlyout(true);
      } else if (action === 'toggle-inspector') {
        if (state.inspectorOpen) {
          state.inspectorOpen = false;
        } else {
          closeTransientLayers('inspector');
          state.inspectorOpen = true;
        }
        renderAll();
      } else if (action === 'toggle-inv-collapse') {
        state.invCollapsed = !state.invCollapsed;
        renderInventory();
      } else if (action === 'refresh-inv') {
        refreshInventoryFromHost();
        state.statusMessage = '已刷新背包（识别 ' + state.inventory.length + ' 种原料）。';
        renderAll();
      } else if (action === 'toggle-theme') {
        state.theme = state.theme === 'obsidian' ? 'parchment' : 'obsidian';
        saveAocPrefs({ theme: state.theme }, win);
        onThemeChange(state.theme);
        renderAll();
      } else if (action === 'set-discipline' && CRAFT_DISCIPLINES[val]) {
        state.discipline = val;
        state.expandedSlot = null;
        const methods = listPreprocessMethods(val);
        state.preprocessMethodId = methods[0].id;
        saveAocPrefs({ discipline: val }, win);
        try { onDisciplineChange(val); } catch (_) {}
        renderAll();
      } else if (action === 'set-reveal') {
        state.revealMode = val === 'open' ? 'open' : 'blackbox';
        saveAocPrefs({ revealMode: state.revealMode }, win);
        renderAll();
        if (state.astroTipTargetEl && state.astroTipTargetEl.isConnected && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
          $astroTip.innerHTML = renderAstroTipMarkup(state.astroTipTargetEl);
          positionAstroTip(state.astroTipTargetEl);
        }
        if (state.flyoutItemKey && $flyout.classList.contains('aoc-flyout-visible')) {
          const allSlotItems = ['primary', 'secondary', 'medium', 'catalyst'].reduce(
            (acc, k) => acc.concat(normalizeSlotItems(state.slots[k])),
            []
          );
          const activeItem = findInventoryByStackId(state.flyoutItemKey) ||
            allSlotItems.find((s) => s && (s.stackId === state.flyoutItemKey || s.displayName === state.flyoutItemKey));
          if (activeItem) {
            $flyout.innerHTML = renderItemFlyoutMarkup(activeItem);
          }
        }
      } else if (action === 'set-inv-scope') {
        state.invScope = val === 'occult' ? 'occult' : 'all';
        saveAocPrefs({ invScope: state.invScope }, win);
        refreshInventoryFromHost();
        renderAll();
      } else if (action === 'set-inv-filter') {
        state.invFilter = val || 'all';
        renderInventory();
      } else if (action === 'open-drawer') {
        if (state.drawerOpen) {
          state.drawerOpen = false;
          state.pendingTargetSlot = null;
        } else {
          closeTransientLayers('drawer');
          state.drawerOpen = true;
          if (isMobileViewport()) {
            state.pendingTargetSlot = state.pendingTargetSlot || pickAutoTargetSlot();
          }
        }
        renderAll();
      } else if (action === 'close-drawer') {
        state.drawerOpen = false;
        state.pendingTargetSlot = null;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'select-drawer-slot' && slotKey) {
        ev.stopPropagation();
        state.pendingTargetSlot = slotKey;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'toggle-preview-drawer') {
        if (state.previewDrawerOpen) {
          state.previewDrawerOpen = false;
        } else {
          closeTransientLayers('preview');
          state.previewDrawerOpen = true;
        }
        renderAll();
      } else if (action === 'open-preview-drawer') {
        closeTransientLayers('preview');
        state.previewDrawerOpen = true;
        renderAll();
      } else if (action === 'close-preview-drawer') {
        state.previewDrawerOpen = false;
        renderAll();
      } else if (action === 'click-step') {
        const stepIdx = parseInt(actionEl.getAttribute('data-aoc-step'), 10);
        if (stepIdx === 0) {
          if (state.preprocessOpen) {
            state.preprocessOpen = false;
            state.preprocessItem = null;
          } else {
            closeTransientLayers('preprocess');
            state.preprocessOpen = true;
          }
          renderAll();
        } else {
          let target = 'primary';
          if (stepIdx === 1) target = 'primary';
          else if (stepIdx === 2) target = normalizeSlotItems(state.slots.secondary).length === 0 ? 'secondary' : 'medium';
          else if (stepIdx === 3) target = 'catalyst';
          if (isMobileViewport()) {
            closeTransientLayers('drawer');
            state.pendingTargetSlot = target;
            state.drawerOpen = true;
          } else {
            if (state.preprocessOpen) {
              state.preprocessOpen = false;
              state.preprocessItem = null;
            }
            state.pendingTargetSlot = target;
          }
          renderAll();
        }
      } else if (action === 'pick-slot' && slotKey) {
        hideItemFlyout(true);
        if (isMobileViewport()) {
          // Mobile has no dead overlay panel: the orb opens the combined sheet locked on this slot.
          closeTransientLayers('drawer');
          state.expandedSlot = null;
          state.pendingTargetSlot = slotKey;
          state.drawerOpen = true;
        } else if (state.expandedSlot === slotKey) {
          state.expandedSlot = null;
        } else {
          state.expandedSlot = slotKey;
          state.pendingTargetSlot = slotKey;
        }
        renderAll();
      } else if (action === 'expand-slot' && slotKey) {
        ev.stopPropagation();
        state.expandedSlot = slotKey;
        state.pendingTargetSlot = slotKey;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'collapse-slot') {
        ev.stopPropagation();
        state.expandedSlot = null;
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'assign-slot') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        if (found) assignItemToSlot(slotKey, found);
      } else if (action === 'clear-slot' && slotKey) {
        ev.stopPropagation();
        state.slots[slotKey] = [];
        state.pendingConfirm = null;
        state.statusMessage = '';
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'clear-all-slots') {
        state.slots = { primary: [], secondary: [], medium: [], catalyst: [] };
        state.expandedSlot = null;
        state.preprocessItem = null;
        state.preprocessOpen = false;
        state.pendingConfirm = null;
        state.statusMessage = '已清空全槽，材料余量已全部归还。';
        hideItemFlyout(true);
        renderAll();
      } else if (action === 'to-preprocess') {
        ev.stopPropagation();
        const found = findInventoryByStackId(stackId);
        if (found) {
          const prepCheck = canAllocateToPreprocess(state.inventory, state, found, 1);
          if (!prepCheck.ok) {
            state.statusMessage = prepCheck.reason || '该材料可用余量不足，无法重复送入前道加工。';
            renderAll();
            return;
          }
          state.preprocessItem = found;
          state.preprocessOpen = true;
          state.skyPopoverOpen = false;
          state.settingsPopoverOpen = false;
          state.blueprintPopoverOpen = false;
          state.preprocessQty = 1;
          if (!isMobileViewport()) {
            state.drawerOpen = false;
          }
          state.statusMessage = '';
          renderAll();
        }
      } else if (action === 'set-prep-method') {
        state.preprocessMethodId = val;
        renderPreprocessPopover();
      } else if (action === 'clear-preprocess') {
        state.preprocessItem = null;
        state.statusMessage = '';
        renderAll();
      } else if (action === 'commit-preprocess') {
        if (state.preprocessItem) {
          const transformed = applyPreprocessTransform(
            state.preprocessItem,
            state.preprocessMethodId,
            state.discipline,
            state.preprocessQty
          );
          if (transformed) {
            assignItemToSlot(slotKey || 'primary', transformed, { releasePreprocess: true });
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
          state.preprocessItem = null;
          state.preprocessOpen = false;
          dispatchActionText(text, 'auto', '基础加工文本');
        }
      } else if (action === 'set-tier') {
        state.craftTier = val === 'semi' ? 'semi' : 'final';
        renderAll();
      } else if (action === 'toggle-auto-name') {
        state.autoTargetName = !state.autoTargetName;
        saveAocPrefs({ autoTargetName: state.autoTargetName }, win);
        syncTargetNameControls(getDisciplineShell(state.discipline), true);
        renderAll();
      } else if (action === 'toggle-blueprint') {
        state.hasBlueprint = !state.hasBlueprint;
        renderAll();
      } else if (action === 'toggle-technique' || action === 'toggle-solvent') {
        const sw = getDisciplineShell(state.discipline).techniqueSwitch;
        const cur = getCurrentTechnique();
        const nextId = cur.id === sw.right.id ? sw.left.id : sw.right.id;
        state.craftTechniques[state.discipline] = nextId;
        if (state.discipline === 'alchemy') {
          state.alchemySolvent = nextId === 'oil' ? 'oil' : 'water';
        }
        saveAocPrefs({ craftTechniques: { ...state.craftTechniques }, alchemySolvent: state.alchemySolvent }, win);
        renderAll();
      } else if (action === 'produce') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'auto', '生产制作文本', true);
      } else if (action === 'copy-action') {
        const { actionText } = computeCurrentReaction();
        dispatchActionText(actionText, 'copy', '生产制作文本', true);
      } else if (action === 'confirm-append' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'append', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-replace' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'replace', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-copy' && state.pendingConfirm) {
        dispatchActionText(state.pendingConfirm.actionText, 'copy', state.pendingConfirm.sourceLabel, state.pendingConfirm.isMainReaction);
      } else if (action === 'confirm-cancel') {
        state.pendingConfirm = null;
        state.statusMessage = '已取消写入，保留原草稿。';
        renderAll();
      }
      return;
    }

    // Suppress click right after mobile long-press peek
    if (state.longPressHandled) {
      state.longPressHandled = false;
      return;
    }

    // Direct click on a material tile assigns to active/next empty slot
    const cardEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-inv-card[data-aoc-stack]') : null;
    if (cardEl) {
      hideAstroTip(true);
      const found = findInventoryByStackId(cardEl.getAttribute('data-aoc-stack'));
      if (found) {
        assignItemToSlot(pickAutoTargetSlot(), found);
      }
      return;
    }

    // Tap / click on an astrolabe star, luminary glyph, extra satellite, or chord anchor node
    const astroTarget = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind]') : null;
    if (astroTarget && !state.expandedSlot) {
      const targetKey = getAstroTargetKey(astroTarget);
      if (state.astroTipPinned && state.astroFocusKey === targetKey && $astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
        hideAstroTip(true);
        return;
      }
      const hasOpenMobileSheet = isMobileViewport() && Boolean(state.drawerOpen || state.previewDrawerOpen || state.inspectorOpen);
      if (hasOpenMobileSheet) {
        state.drawerOpen = false;
        state.previewDrawerOpen = false;
        state.inspectorOpen = false;
        state.pendingTargetSlot = null;
        renderAll();
        const refreshedTarget = targetKey.startsWith('star:')
          ? $arena.querySelector('.aoc-astro-target[data-aoc-star="' + targetKey.slice(5) + '"]')
          : (targetKey.startsWith('luminary:')
              ? $arena.querySelector('.aoc-astro-target[data-aoc-luminary="' + targetKey.slice(9) + '"]')
              : astroTarget);
        setAstrolabeZoom(true);
        showAstroTip(refreshedTarget || astroTarget, true);
        return;
      }
      setAstrolabeZoom(true);
      showAstroTip(astroTarget, true);
      return;
    }

    if (($astroTip && $astroTip.classList.contains('aoc-tip-visible')) || ($arena && $arena.querySelector('.aoc-stage-wrap.is-astro-zoomed'))) {
      hideAstroTip(true);
    }

    // Mobile outside-sheet tap dismisses open bottom drawers cleanly
    if (isMobileViewport() && ev.target && ev.target.closest) {
      if (state.previewDrawerOpen && !ev.target.closest('[data-aoc-section="preview"]')) {
        state.previewDrawerOpen = false;
        renderAll();
        return;
      }
      if (state.drawerOpen && !ev.target.closest('[data-aoc-section="inventory"], [data-aoc-role="item-flyout"], [data-aoc-section="preprocess"]')) {
        state.drawerOpen = false;
        state.pendingTargetSlot = null;
        renderAll();
        return;
      }
      if (state.inspectorOpen && !ev.target.closest('[data-aoc-section="inspector"]')) {
        state.inspectorOpen = false;
        renderAll();
      }
    }
  });

  // Desktop hover / keyboard focus flyout triggers (auto-flipping integer-pixel Top-Portal card)
  function resolveFlyoutTargetFromEvent(target) {
    if (!target || !target.closest) return null;
    const invCard = target.closest('.aoc-inv-card[data-aoc-stack]');
    if (invCard) {
      const found = findInventoryByStackId(invCard.getAttribute('data-aoc-stack'));
      return found ? { item: found, anchor: invCard } : null;
    }
    const chipEl = target.closest('.aoc-slot-chip[data-aoc-slot]');
    if (chipEl) {
      const slotKey = chipEl.getAttribute('data-aoc-slot');
      const idx = parseInt(chipEl.getAttribute('data-aoc-item-idx'), 10);
      const list = slotKey ? normalizeSlotItems(state.slots[slotKey]) : [];
      const item = list[Number.isFinite(idx) ? idx : 0] || list[0];
      return item ? { item, anchor: chipEl.closest('.aoc-slot') || chipEl } : null;
    }
    const filledSlot = target.closest('.aoc-slot-filled[data-aoc-slot]');
    if (filledSlot) {
      const slotKey = filledSlot.getAttribute('data-aoc-slot');
      const list = slotKey ? normalizeSlotItems(state.slots[slotKey]) : [];
      const item = list[0] || null;
      return item ? { item, anchor: filledSlot } : null;
    }
    return null;
  }

  overlay.addEventListener('mouseover', (ev) => {
    if (!isMobileViewport() && !state.expandedSlot) {
      const astroTarget = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind]') : null;
      if (astroTarget) {
        if (!ev.relatedTarget || !astroTarget.contains(ev.relatedTarget)) {
          setAstrolabeZoom(true);
          if (!state.astroTipPinned) {
            showAstroTip(astroTarget, false);
          }
        }
        return;
      }
      const discHit = ev.target && ev.target.closest ? ev.target.closest('.aoc-astro-disc-hit') : null;
      if (discHit) {
        setAstrolabeZoom(true);
        if (!state.astroTipPinned) {
          hideAstroTip(false);
        }
        return;
      }
      if (!state.astroTipPinned) {
        hideAstroTip(true);
      }
    }
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.relatedTarget && resolved.anchor.contains(ev.relatedTarget)) return;
    scheduleHoverFlyout(resolved.item, resolved.anchor);
  });

  overlay.addEventListener('mouseout', (ev) => {
    if (!isMobileViewport()) {
      const fromAstro = ev.target && ev.target.closest
        ? ev.target.closest('.aoc-astro-target[data-aoc-astro-kind], .aoc-astro-disc-hit')
        : null;
      if (fromAstro) {
        const toTarget = ev.relatedTarget && ev.relatedTarget.closest
          ? ev.relatedTarget.closest('.aoc-astro-target[data-aoc-astro-kind]')
          : null;
        const toDisc = ev.relatedTarget && ev.relatedTarget.closest
          ? ev.relatedTarget.closest('.aoc-astro-disc-hit')
          : null;
        if (toTarget) {
          // Moving onto another star/glyph target; mouseover transitions tooltip seamlessly
        } else if (toDisc) {
          if (!state.astroTipPinned) {
            hideAstroTip(false);
          }
        } else if (!state.astroTipPinned) {
          hideAstroTip(true);
        }
      }
    }
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.relatedTarget && resolved.anchor.contains(ev.relatedTarget)) return;
    scheduleHideHoverFlyout();
  });

  overlay.addEventListener('focusin', (ev) => {
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved || (win.innerWidth || 1280) <= 959) return;
    if (!state.flyoutPinned) {
      showItemFlyout(resolved.item, resolved.anchor, false);
    }
  });

  // Mobile long-press (380ms with <8px movement) safely peeks without breaking scroll or tap-to-assign
  overlay.addEventListener('touchstart', (ev) => {
    if (!ev.touches || ev.touches.length !== 1) return;
    const resolved = resolveFlyoutTargetFromEvent(ev.target);
    if (!resolved) return;
    if (ev.target && ev.target.closest && ev.target.closest('button')) return;
    state.longPressHandled = false;
    state.longPressStartX = ev.touches[0].clientX;
    state.longPressStartY = ev.touches[0].clientY;
    if (state.longPressTimer) clearTimeout(state.longPressTimer);
    state.longPressTimer = setTimeout(() => {
      state.longPressTimer = null;
      state.longPressHandled = true;
      showItemFlyout(resolved.item, resolved.anchor, true);
    }, 380);
  }, { passive: true });

  overlay.addEventListener('touchmove', (ev) => {
    if (!state.longPressTimer || !ev.touches || ev.touches.length !== 1) return;
    const dx = Math.abs(ev.touches[0].clientX - state.longPressStartX);
    const dy = Math.abs(ev.touches[0].clientY - state.longPressStartY);
    if (dx >= 8 || dy >= 8) {
      clearTimeout(state.longPressTimer);
      state.longPressTimer = null;
    }
  }, { passive: true });

  function cancelLongPressTimer() {
    if (state.longPressTimer) {
      clearTimeout(state.longPressTimer);
      state.longPressTimer = null;
    }
  }
  overlay.addEventListener('touchend', cancelLongPressTimer, { passive: true });
  overlay.addEventListener('touchcancel', cancelLongPressTimer, { passive: true });

  // HTML5 Drag & Drop from Inventory Tile onto Any Satellite Crystal Slot
  overlay.addEventListener('dragstart', (ev) => {
    hideItemFlyout(true);
    hideAstroTip(true);
    const cardEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-inv-card[data-aoc-stack]') : null;
    if (!cardEl || !ev.dataTransfer) return;
    if (cardEl.getAttribute('draggable') !== 'true' || cardEl.getAttribute('data-aoc-exhausted') === 'true') {
      ev.preventDefault();
      return;
    }
    ev.dataTransfer.setData('text/plain', cardEl.getAttribute('data-aoc-stack') || '');
    ev.dataTransfer.effectAllowed = 'copy';
  });

  overlay.addEventListener('dragover', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (!slotEl) return;
    ev.preventDefault();
    slotEl.classList.add('aoc-slot-dragover');
  });

  overlay.addEventListener('dragleave', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (slotEl) slotEl.classList.remove('aoc-slot-dragover');
  });

  overlay.addEventListener('drop', (ev) => {
    const slotEl = ev.target && ev.target.closest ? ev.target.closest('.aoc-slot[data-aoc-slot]') : null;
    if (!slotEl) return;
    ev.preventDefault();
    slotEl.classList.remove('aoc-slot-dragover');
    const stackId = ev.dataTransfer ? ev.dataTransfer.getData('text/plain') : '';
    const found = findInventoryByStackId(stackId);
    const slotKey = slotEl.getAttribute('data-aoc-slot');
    if (found && slotKey) {
      assignItemToSlot(slotKey, found);
    }
  });

  // Stable form input listeners (no focus loss on typing)
  $searchInput.addEventListener('input', () => {
    state.searchQuery = $searchInput.value;
    renderInventory();
  });

  $targetNameInput.addEventListener('input', () => {
    if (state.autoTargetName) {
      $targetNameInput.value = AUTO_TARGET_NAME_TOKEN;
      return;
    }
    state.targetName = $targetNameInput.value;
    if (state.inspectorOpen) {
      const { reaction, composed, actionText } = computeCurrentReaction();
      renderInspectorDrawer(reaction, composed, actionText);
    }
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

  if ($customPromptTextarea) {
    $customPromptTextarea.addEventListener('input', () => {
      state.customPromptText = $customPromptTextarea.value;
      saveAocPrefs({ customPromptText: state.customPromptText }, win);
      if (state.inspectorOpen) {
        const { reaction, composed, actionText } = computeCurrentReaction();
        renderInspectorDrawer(reaction, composed, actionText);
      }
    });
  }

  if ($updateRepoInput) {
    $updateRepoInput.addEventListener('input', () => {
      state.updateRepo = $updateRepoInput.value;
      state.updateStatus = null;
      state.updateError = '';
      saveAocPrefs({ updateRepo: state.updateRepo }, win);
      renderSettingsPopover();
    });
  }
  if ($updateManifestInput) {
    $updateManifestInput.addEventListener('input', () => {
      state.updateManifestUrl = $updateManifestInput.value;
      state.updateStatus = null;
      state.updateError = '';
      saveAocPrefs({ updateManifestUrl: state.updateManifestUrl }, win);
      renderSettingsPopover();
    });
  }

  overlay.addEventListener('change', (ev) => {
    const t = ev.target;
    if (!t || !t.getAttribute) return;
    const inputType = t.getAttribute('data-aoc-input');
    if (inputType === 'manual-sky' && provider && typeof provider.setManualSkyPreset === 'function') {
      provider.setManualSkyPreset(t.value);
      saveAocPrefs({ manualSkyPreset: t.value }, win);
      renderAll();
    }
  });

  function onKeyDown(ev) {
    if (!state.open || ev.key !== 'Escape') return;
    if ($astroTip && $astroTip.classList.contains('aoc-tip-visible')) {
      hideAstroTip(true);
      return;
    }
    if ($flyout.classList.contains('aoc-flyout-visible')) {
      hideItemFlyout(true);
      return;
    }
    if (state.skyPopoverOpen || state.settingsPopoverOpen || state.preprocessOpen || state.inspectorOpen || state.blueprintPopoverOpen || state.previewDrawerOpen || state.drawerOpen) {
      state.skyPopoverOpen = false;
      state.settingsPopoverOpen = false;
      state.blueprintPopoverOpen = false;
      state.previewDrawerOpen = false;
      state.drawerOpen = false;
      if (state.preprocessOpen) {
        state.preprocessOpen = false;
        state.preprocessItem = null;
      }
      state.inspectorOpen = false;
      renderAll();
      return;
    }
    close();
  }
  win.addEventListener('keydown', onKeyDown);
  if ($header) $header.addEventListener('pointerdown', onHeaderPointerDown);
  if ($header) $header.addEventListener('click', onHeaderClickCapture, true);
  if ($resizeHandle) $resizeHandle.addEventListener('pointerdown', onResizeHandlePointerDown);
  win.addEventListener('pointermove', onWindowPointerMove);
  win.addEventListener('pointerup', endWindowInteract);
  win.addEventListener('pointercancel', endWindowInteract);
  win.addEventListener('resize', applyWindowRect);

  // Crossing the 959px boundary must never leave a desktop-only overlay or a mobile-only sheet behind.
  function onViewportBreakpointChange() {
    const mobile = isMobileViewport();
    if (state.lastMobileViewport === mobile) return;
    state.lastMobileViewport = mobile;
    hideAstroTip(true);
    if (mobile) {
      if (state.expandedSlot) {
        state.pendingTargetSlot = state.expandedSlot;
        state.expandedSlot = null;
        state.drawerOpen = true;
      }
    } else {
      state.drawerOpen = false;
      state.previewDrawerOpen = false;
      state.pendingTargetSlot = null;
    }
    if (state.open) renderAll();
  }
  win.addEventListener('resize', onViewportBreakpointChange);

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
    state.drawerOpen = false;
    state.previewDrawerOpen = false;
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    state.expandedSlot = null;
    state.pendingTargetSlot = null;
    hideItemFlyout(true);
    hideAstroTip(true);
    renderAll();
    try { onOpenStateChange(true); } catch (_) {}
  }

  function close() {
    if (state.sealCloseTimer) {
      clearTimeout(state.sealCloseTimer);
      state.sealCloseTimer = null;
    }
    cancelLongPressTimer();
    hideItemFlyout(true);
    hideAstroTip(true);
    state.open = false;
    state.drawerOpen = false;
    state.previewDrawerOpen = false;
    state.skyPopoverOpen = false;
    state.settingsPopoverOpen = false;
    state.blueprintPopoverOpen = false;
    state.preprocessOpen = false;
    state.preprocessItem = null;
    state.inspectorOpen = false;
    state.pendingConfirm = null;
    state.expandedSlot = null;
    state.pendingTargetSlot = null;
    overlay.classList.remove('aoc-open');
    try { onOpenStateChange(false); } catch (_) {}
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
        invScope: state.invScope,
        craftTier: state.craftTier,
        autoTargetName: state.autoTargetName,
        openSkyWindow: state.openSkyWindow,
        inventoryCount: state.inventory.length,
        blueprintsCount: state.blueprints.length,
        blueprints: state.blueprints,
        craftCredentials: state.craftCredentials,
        actorGrimoire: state.actorGrimoire,
        plainCount: state.plainCount,
        filteredCount: state.filteredCount,
        sourceShape: state.sourceShape,
        allocations: computeSlotAllocations(state.inventory, state),
        skyContext,
        reaction,
        composed,
        actionText
      };
    },
    destroy() {
      if (state.disposed) return;
      state.disposed = true;
      if (state.dropPulseTimer) clearTimeout(state.dropPulseTimer);
      if (state.sealCloseTimer) clearTimeout(state.sealCloseTimer);
      clearFlyoutTimers();
      hideAstroTip(true);
      cancelLongPressTimer();
      overlay.removeEventListener('load', onThumbImgLoad, true);
      overlay.removeEventListener('error', onThumbImgError, true);
      win.removeEventListener('keydown', onKeyDown);
      if ($header) $header.removeEventListener('pointerdown', onHeaderPointerDown);
      if ($header) $header.removeEventListener('click', onHeaderClickCapture, true);
      if ($resizeHandle) $resizeHandle.removeEventListener('pointerdown', onResizeHandlePointerDown);
      win.removeEventListener('pointermove', onWindowPointerMove);
      win.removeEventListener('pointerup', endWindowInteract);
      win.removeEventListener('pointercancel', endWindowInteract);
      win.removeEventListener('resize', applyWindowRect);
      win.removeEventListener('resize', onViewportBreakpointChange);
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
