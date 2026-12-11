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

  if (!win || !doc || !doc.body) {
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
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + (prefs.theme === 'parchment' ? 'parchment' : 'obsidian') +
    (currentOpen ? ' is-open' : '');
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

  function applyClampedPosition(pos) {
    const vw = Math.round(win.innerWidth || 1280);
    const vh = Math.round(win.innerHeight || 800);
    const size = resolveLauncherSize(vw);
    const isNarrow = vw <= 959;
    const marginX = isNarrow ? 12 : 18;
    const marginBottom = isNarrow ? 116 : 92;
    const minEdge = 8;
    const defaultX = Math.max(minEdge, vw - size - marginX);
    const defaultY = Math.max(minEdge, vh - size - marginBottom);
    const x = pos && Number.isFinite(pos.x)
      ? aocClamp(Math.round(pos.x), minEdge, Math.max(minEdge, vw - size - minEdge))
      : defaultX;
    const y = pos && Number.isFinite(pos.y)
      ? aocClamp(Math.round(pos.y), minEdge, Math.max(minEdge, vh - size - minEdge))
      : defaultY;
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
    return { x, y };
  }

  let savedUserPos = prefs.launcherPos && Number.isFinite(prefs.launcherPos.x) && Number.isFinite(prefs.launcherPos.y)
    ? { x: Math.round(prefs.launcherPos.x), y: Math.round(prefs.launcherPos.y) }
    : null;
  let currentPos = applyClampedPosition(savedUserPos);

  // Pointer drag with 5px threshold + pointercancel safety + synthetic click suppression
  let dragging = false;
  let moved = false;
  let startX = 0;
  let startY = 0;
  let origX = 0;
  let origY = 0;

  function onPointerDown(ev) {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    dragging = true;
    moved = false;
    startX = ev.clientX;
    startY = ev.clientY;
    const rect = btn.getBoundingClientRect();
    origX = Math.round(rect.left);
    origY = Math.round(rect.top);
    try {
      btn.setPointerCapture(ev.pointerId);
    } catch (_) {}
  }

  function onPointerMove(ev) {
    if (!dragging) return;
    const dx = ev.clientX - startX;
    const dy = ev.clientY - startY;
    if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
      moved = true;
    }
    if (moved) {
      currentPos = applyClampedPosition({ x: origX + dx, y: origY + dy });
    }
  }

  function finishPointerSession(ev, persist) {
    if (!dragging) return;
    dragging = false;
    if (ev && ev.pointerId != null) {
      try {
        btn.releasePointerCapture(ev.pointerId);
      } catch (_) {}
    }
    if (persist && moved) {
      savedUserPos = { x: currentPos.x, y: currentPos.y };
      saveAocPrefs({ launcherPos: savedUserPos }, win);
    }
  }

  function onPointerUp(ev) {
    finishPointerSession(ev, true);
  }

  function onPointerCancel(ev) {
    finishPointerSession(ev, false);
    moved = false;
  }

  function onClick(ev) {
    if (moved) {
      moved = false;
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
  btn.addEventListener('pointermove', onPointerMove);
  btn.addEventListener('pointerup', onPointerUp);
  btn.addEventListener('pointercancel', onPointerCancel);
  btn.addEventListener('click', onClick);
  win.addEventListener('resize', onResize);

  doc.body.appendChild(btn);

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
      btn.classList.remove('aoc-theme-parchment', 'aoc-theme-obsidian');
      btn.classList.add('aoc-theme-' + (themeName === 'parchment' ? 'parchment' : 'obsidian'));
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
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointermove', onPointerMove);
      btn.removeEventListener('pointerup', onPointerUp);
      btn.removeEventListener('pointercancel', onPointerCancel);
      btn.removeEventListener('click', onClick);
      win.removeEventListener('resize', onResize);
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
