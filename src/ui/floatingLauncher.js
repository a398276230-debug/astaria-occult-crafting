'use strict';

const { aocClamp } = require('../versioning.js');
const { CRAFT_DISCIPLINES } = require('../core/occultLexicon.js');
const { loadAocPrefs, saveAocPrefs, resolveTopWindow } = require('../bridge/hostBridge.js');
const { renderAocIcon } = require('./icons.js');

const AOC_LAUNCHER_ID = 'aoc-floating-launcher';
const AOC_HUD_APPLET_ID = 'astaria-occult-crafting-applet';

function createFloatingLauncher(options) {
  const win = resolveTopWindow(options && options.win);
  const doc = win && win.document;
  const onOpen = (options && options.onOpen) || function () {};
  const onToggle = (options && options.onToggle) || onOpen;
  const isOpenFn = (options && options.isOpen) || function () { return false; };

  if (!win || !doc) {
    return {
      updateTheme() {},
      updateModeBadge() {},
      updateDiscipline() {},
      updateOpenState() {},
      destroy() {}
    };
  }

  // Clean up any stale launcher from previous script reload
  const stale = doc.getElementById(AOC_LAUNCHER_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  let currentDiscipline = (options && options.initialDiscipline && CRAFT_DISCIPLINES[options.initialDiscipline])
    ? options.initialDiscipline
    : (CRAFT_DISCIPLINES[prefs.discipline] ? prefs.discipline : 'alchemy');
  let currentMode = 'standalone-fallback';
  let currentOpen = Boolean(isOpenFn());

  const btn = doc.createElement('button');
  btn.id = AOC_LAUNCHER_ID;
  btn.type = 'button';
  const initTheme = prefs.theme === 'parchment' ? 'parchment' : 'obsidian';
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + initTheme +
    (currentOpen ? ' is-open' : '');
  btn.setAttribute('data-aoc-theme', initTheme);
  btn.setAttribute('data-aoc-role', 'launcher');
  btn.setAttribute('data-aoc-mode', currentMode);
  btn.setAttribute('data-aoc-discipline', currentDiscipline);
  btn.setAttribute('aria-expanded', currentOpen ? 'true' : 'false');

  btn.innerHTML =
    '<span class="aoc-launcher-aura" aria-hidden="true"></span>' +
    '<svg class="aoc-launcher-ring-svg" width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true">' +
      '<circle cx="22" cy="22" r="19.5" stroke="currentColor" stroke-width="0.75" opacity="0.34"/>' +
      '<g class="aoc-launcher-dial">' +
        '<circle cx="22" cy="22" r="16.5" stroke="currentColor" stroke-width="0.85" stroke-dasharray="1.5 3.6" opacity="0.62"/>' +
        '<path d="M22 3.5v2.5M22 38v2.5M3.5 22H6M38 22h2.5M8.9 8.9l1.6 1.6M33.5 33.5l1.6 1.6M35.1 8.9l-1.6 1.6M10.5 33.5l-1.6 1.6" stroke="currentColor" stroke-width="1" opacity="0.72" stroke-linecap="round"/>' +
      '</g>' +
    '</svg>' +
    '<span class="aoc-launcher-soul" data-aoc-role="launcher-soul" aria-hidden="true">' + renderAocIcon(currentDiscipline, 17) + '</span>' +
    '<span class="aoc-launcher-link-dot" data-aoc-role="launcher-badge" aria-hidden="true"></span>';

  const $soul = btn.querySelector('[data-aoc-role="launcher-soul"]');

  function syncAriaLabel() {
    const discObj = CRAFT_DISCIPLINES[currentDiscipline] || CRAFT_DISCIPLINES.alchemy;
    const modeLabel = currentMode === 'astaria-live' ? '星联在线' : '独立离线';
    const actionLabel = currentOpen ? '点击收起' : '点击展开';
    btn.setAttribute('aria-label', '阿斯塔利亚神秘学调剂台（当前：' + discObj.name + ' · ' + modeLabel + ' · ' + actionLabel + '）');
  }

  syncAriaLabel();

  function resolveLauncherSize(vw) {
    return vw <= 959 ? 40 : 44;
  }

  function readViewportBox() {
    const vv = win.visualViewport;
    const docEl = doc.documentElement;
    const rawW = (vv && vv.width > 0 ? vv.width : 0) || win.innerWidth || (docEl && docEl.clientWidth) || 1280;
    const rawH = (vv && vv.height > 0 ? vv.height : 0) || win.innerHeight || (docEl && docEl.clientHeight) || 800;
    const offsetLeft = vv && Number.isFinite(vv.offsetLeft) ? Math.max(0, Math.round(vv.offsetLeft)) : 0;
    const offsetTop = vv && Number.isFinite(vv.offsetTop) ? Math.max(0, Math.round(vv.offsetTop)) : 0;
    return {
      vw: Math.max(200, Math.round(rawW)),
      vh: Math.max(200, Math.round(rawH)),
      offsetLeft,
      offsetTop
    };
  }

  function applyClampedPosition(pos) {
    const { vw, vh, offsetLeft, offsetTop } = readViewportBox();
    const size = resolveLauncherSize(vw);
    const isNarrow = vw <= 959;
    const marginX = isNarrow ? 12 : 18;
    const marginBottom = isNarrow ? 116 : 92;
    const minEdge = 8;
    const minX = offsetLeft + minEdge;
    const maxX = Math.max(minX, offsetLeft + vw - size - minEdge);
    const minY = offsetTop + minEdge;
    const maxY = Math.max(minY, offsetTop + vh - size - minEdge);
    const defaultX = aocClamp(offsetLeft + vw - size - marginX, minX, maxX);
    const defaultY = aocClamp(offsetTop + vh - size - marginBottom, minY, maxY);
    const x = pos && Number.isFinite(pos.x)
      ? aocClamp(Math.round(pos.x), minX, maxX)
      : defaultX;
    const y = pos && Number.isFinite(pos.y)
      ? aocClamp(Math.round(pos.y), minY, maxY)
      : defaultY;
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
    return { x, y };
  }

  let savedUserPos = prefs.launcherPos && Number.isFinite(prefs.launcherPos.x) && Number.isFinite(prefs.launcherPos.y)
    ? { x: Math.round(prefs.launcherPos.x), y: Math.round(prefs.launcherPos.y) }
    : null;
  let currentPos = applyClampedPosition(savedUserPos);

  // Mobile-browser safe tap + drag state machine:
  // - Never call setPointerCapture on pointerdown before drag threshold (iOS Safari / mobile browsers drop synthetic click).
  // - Use 10px Euclidean slop for touch/pen so thumb pad roll doesn't get misclassified as a drag.
  // - Fire toggle directly on touch pointerup / touchend and dedupe trailing synthetic click within 420ms.
  const TAP_DEDUPE_MS = 420;
  let dragging = false;
  let activePointerId = null;
  let activePointerType = 'mouse';
  let pointerCaptured = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;
  let lastDirectToggleAt = 0;
  let suppressClickUntil = 0;

  let touchTracking = false;
  let touchMoved = false;
  let touchStartX = 0;
  let touchStartY = 0;
  let touchOrigX = 0;
  let touchOrigY = 0;

  function dragThresholdFor(pointerType) {
    return pointerType === 'mouse' ? 5 : 10;
  }

  function triggerDirectToggle() {
    const now = Date.now();
    if (now - lastDirectToggleAt < TAP_DEDUPE_MS) return;
    lastDirectToggleAt = now;
    onToggle();
  }

  function releaseCaptureSafe(pointerId) {
    if (!pointerCaptured || pointerId == null) return;
    pointerCaptured = false;
    try {
      btn.releasePointerCapture(pointerId);
    } catch (_) {}
  }

  function onPointerDown(ev) {
    if (ev.isPrimary === false) return;
    if (ev.button != null && ev.button !== 0 && ev.pointerType === 'mouse') return;
    if (ev.stopPropagation) ev.stopPropagation();
    dragging = true;
    activePointerId = ev.pointerId != null ? ev.pointerId : null;
    activePointerType = ev.pointerType || 'mouse';
    pointerCaptured = false;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = btn.getBoundingClientRect();
    origX = Math.round(rect.left);
    origY = Math.round(rect.top);
  }

  function onPointerMove(ev) {
    if (!dragging) return;
    if (activePointerId != null && ev.pointerId != null && ev.pointerId !== activePointerId) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (!moved && Math.hypot(dx, dy) > dragThresholdFor(activePointerType)) {
      moved = true;
      if (activePointerId != null && typeof btn.setPointerCapture === 'function') {
        try {
          btn.setPointerCapture(activePointerId);
          pointerCaptured = true;
        } catch (_) {}
      }
    }
    if (moved) {
      if (ev.cancelable && ev.preventDefault) ev.preventDefault();
      currentPos = applyClampedPosition({ x: origX + dx, y: origY + dy });
    }
  }

  function onPointerUp(ev) {
    if (!dragging) return;
    if (activePointerId != null && ev && ev.pointerId != null && ev.pointerId !== activePointerId) return;
    const wasMoved = moved;
    const pType = (ev && ev.pointerType) || activePointerType;
    const pId = ev && ev.pointerId != null ? ev.pointerId : activePointerId;
    dragging = false;
    moved = false;
    activePointerId = null;
    releaseCaptureSafe(pId);

    if (wasMoved) {
      suppressClickUntil = Date.now() + TAP_DEDUPE_MS;
      savedUserPos = { x: currentPos.x, y: currentPos.y };
      saveAocPrefs({ launcherPos: savedUserPos }, win);
      return;
    }
    if (pType && pType !== 'mouse') {
      triggerDirectToggle();
    }
  }

  function onPointerCancel(ev) {
    if (!dragging) return;
    const pId = ev && ev.pointerId != null ? ev.pointerId : activePointerId;
    dragging = false;
    moved = false;
    activePointerId = null;
    releaseCaptureSafe(pId);
  }

  // Legacy / mobile-browser touch fallback when PointerEvent click synthesis is suppressed by host drawers
  function onTouchStart(ev) {
    if (ev.stopPropagation) ev.stopPropagation();
    if (dragging) return; // PointerEvent session already active
    const t = ev.touches && ev.touches[0];
    if (!t) return;
    touchTracking = true;
    touchMoved = false;
    touchStartX = t.clientX;
    touchStartY = t.clientY;
    const rect = btn.getBoundingClientRect();
    touchOrigX = Math.round(rect.left);
    touchOrigY = Math.round(rect.top);
  }

  function onTouchMove(ev) {
    if (!touchTracking || dragging) return;
    const t = ev.touches && ev.touches[0];
    if (!t) return;
    const dx = t.clientX - touchStartX;
    const dy = t.clientY - touchStartY;
    if (!touchMoved && Math.hypot(dx, dy) > 10) {
      touchMoved = true;
    }
    if (touchMoved) {
      if (ev.cancelable && ev.preventDefault) ev.preventDefault();
      currentPos = applyClampedPosition({ x: touchOrigX + dx, y: touchOrigY + dy });
    }
  }

  function onTouchEnd(ev) {
    if (ev.stopPropagation) ev.stopPropagation();
    if (!touchTracking) return;
    const wasMoved = touchMoved;
    touchTracking = false;
    touchMoved = false;
    if (wasMoved) {
      suppressClickUntil = Date.now() + TAP_DEDUPE_MS;
      savedUserPos = { x: currentPos.x, y: currentPos.y };
      saveAocPrefs({ launcherPos: savedUserPos }, win);
      return;
    }
    triggerDirectToggle();
  }

  function onTouchCancel() {
    touchTracking = false;
    touchMoved = false;
  }

  function onClick(ev) {
    const now = Date.now();
    if (moved || now < suppressClickUntil) {
      moved = false;
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    if (now - lastDirectToggleAt < TAP_DEDUPE_MS) {
      ev.preventDefault();
      ev.stopPropagation();
      return;
    }
    onToggle();
  }

  function onResize() {
    currentPos = applyClampedPosition(savedUserPos);
  }

  btn.addEventListener('pointerdown', onPointerDown);
  win.addEventListener('pointermove', onPointerMove);
  win.addEventListener('pointerup', onPointerUp);
  win.addEventListener('pointercancel', onPointerCancel);
  btn.addEventListener('touchstart', onTouchStart, { passive: true });
  btn.addEventListener('touchmove', onTouchMove, { passive: false });
  btn.addEventListener('touchend', onTouchEnd);
  btn.addEventListener('touchcancel', onTouchCancel);
  btn.addEventListener('click', onClick);
  win.addEventListener('resize', onResize);
  if (win.visualViewport && typeof win.visualViewport.addEventListener === 'function') {
    win.visualViewport.addEventListener('resize', onResize);
  }

  let pendingDomReady = null;
  if (doc.body) {
    doc.body.appendChild(btn);
  } else {
    pendingDomReady = () => {
      pendingDomReady = null;
      const mountRoot = doc.body || doc.documentElement;
      if (mountRoot && !btn.parentNode) {
        mountRoot.appendChild(btn);
        currentPos = applyClampedPosition(savedUserPos);
      }
    };
    doc.addEventListener('DOMContentLoaded', pendingDomReady, { once: true });
  }

  // Optional read-only HUD applet registration when AstariaWeather.ui is present
  let hudAppletRegistered = false;
  function tryRegisterHudApplet() {
    if (hudAppletRegistered) return;
    try {
      const aw = win.AstariaWeather;
      if (aw && aw.ui && typeof aw.ui.registerHudApplet === 'function') {
        const ok = aw.ui.registerHudApplet({
          id: AOC_HUD_APPLET_ID,
          label: '神秘学调剂台',
          toolbarLabel: '调剂台',
          title: '打开阿斯塔利亚神秘学生产调剂台',
          order: 120,
          showInToolbar: true,
          isCornerPop: false,
          hudDraggable: false,
          isOpen: () => Boolean(isOpenFn()),
          open: () => onOpen(),
          toggle: () => onToggle(),
          close: () => {
            if (options && typeof options.onClose === 'function') options.onClose();
          }
        });
        hudAppletRegistered = Boolean(ok);
      }
    } catch (_) {
      // Standalone fallback remains intact
    }
  }

  tryRegisterHudApplet();

  return {
    element: btn,
    updateTheme(themeName) {
      const nextTheme = themeName === 'parchment' ? 'parchment' : 'obsidian';
      btn.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
      btn.classList.add('aoc-theme-' + nextTheme);
      btn.setAttribute('data-aoc-theme', nextTheme);
    },
    updateModeBadge(mode) {
      currentMode = mode === 'astaria-live' ? 'astaria-live' : 'standalone-fallback';
      btn.setAttribute('data-aoc-mode', currentMode);
      syncAriaLabel();
      tryRegisterHudApplet();
    },
    updateDiscipline(disciplineId) {
      if (!CRAFT_DISCIPLINES[disciplineId]) return;
      currentDiscipline = disciplineId;
      btn.setAttribute('data-aoc-discipline', currentDiscipline);
      if ($soul) {
        $soul.innerHTML = renderAocIcon(currentDiscipline, 17);
      }
      syncAriaLabel();
    },
    updateOpenState(isOpen) {
      currentOpen = Boolean(isOpen);
      btn.classList.toggle('is-open', currentOpen);
      btn.setAttribute('aria-expanded', currentOpen ? 'true' : 'false');
      syncAriaLabel();
    },
    destroy() {
      if (pendingDomReady) {
        doc.removeEventListener('DOMContentLoaded', pendingDomReady);
        pendingDomReady = null;
      }
      btn.removeEventListener('pointerdown', onPointerDown);
      win.removeEventListener('pointermove', onPointerMove);
      win.removeEventListener('pointerup', onPointerUp);
      win.removeEventListener('pointercancel', onPointerCancel);
      btn.removeEventListener('touchstart', onTouchStart);
      btn.removeEventListener('touchmove', onTouchMove);
      btn.removeEventListener('touchend', onTouchEnd);
      btn.removeEventListener('touchcancel', onTouchCancel);
      btn.removeEventListener('click', onClick);
      win.removeEventListener('resize', onResize);
      if (win.visualViewport && typeof win.visualViewport.removeEventListener === 'function') {
        win.visualViewport.removeEventListener('resize', onResize);
      }
      if (btn.parentNode) {
        btn.parentNode.removeChild(btn);
      }
      if (hudAppletRegistered) {
        try {
          if (win.AstariaWeather && win.AstariaWeather.ui && typeof win.AstariaWeather.ui.unregisterHudApplet === 'function') {
            win.AstariaWeather.ui.unregisterHudApplet(AOC_HUD_APPLET_ID);
          }
        } catch (_) {}
        hudAppletRegistered = false;
      }
    }
  };
}

module.exports = {
  AOC_LAUNCHER_ID,
  AOC_HUD_APPLET_ID,
  createFloatingLauncher
};
