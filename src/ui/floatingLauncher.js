'use strict';

const { aocClamp } = require('../versioning.js');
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
      destroy() {}
    };
  }

  // Clean up any stale launcher from previous script reload
  const stale = doc.getElementById(AOC_LAUNCHER_ID);
  if (stale && stale.parentNode) {
    stale.parentNode.removeChild(stale);
  }

  const prefs = loadAocPrefs(win);
  const btn = doc.createElement('button');
  btn.id = AOC_LAUNCHER_ID;
  btn.type = 'button';
  btn.className = 'aoc-portal-root aoc-launcher aoc-theme-' + (prefs.theme || 'parchment');
  btn.setAttribute('aria-label', '打开阿斯塔利亚神秘学生产调剂台');
  btn.setAttribute('data-aoc-role', 'launcher');
  btn.innerHTML =
    renderAocIcon('launcher', 16) +
    '<span class="aoc-launcher-label">调剂台</span>' +
    '<span class="aoc-launcher-badge" data-aoc-role="launcher-badge">独立</span>';

  function applyClampedPosition(pos) {
    const vw = win.innerWidth || 1280;
    const vh = win.innerHeight || 800;
    const width = 128;
    const height = 40;
    const defaultX = Math.max(12, vw - width - 18);
    const defaultY = Math.max(12, vh - height - 88);
    const x = pos && Number.isFinite(pos.x) ? aocClamp(Math.round(pos.x), 8, Math.max(8, vw - width - 8)) : defaultX;
    const y = pos && Number.isFinite(pos.y) ? aocClamp(Math.round(pos.y), 8, Math.max(8, vh - height - 8)) : defaultY;
    btn.style.left = x + 'px';
    btn.style.top = y + 'px';
    return { x, y };
  }

  let currentPos = applyClampedPosition(prefs.launcherPos);

  // Pointer drag with click-vs-drag threshold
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
    origX = rect.left;
    origY = rect.top;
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

  function onPointerUp(ev) {
    if (!dragging) return;
    dragging = false;
    try {
      btn.releasePointerCapture(ev.pointerId);
    } catch (_) {}
    if (moved) {
      saveAocPrefs({ launcherPos: currentPos }, win);
    }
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
    currentPos = applyClampedPosition(currentPos);
  }

  btn.addEventListener('pointerdown', onPointerDown);
  btn.addEventListener('pointermove', onPointerMove);
  btn.addEventListener('pointerup', onPointerUp);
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
      btn.classList.add('aoc-theme-' + (themeName === 'obsidian' ? 'obsidian' : 'parchment'));
    },
    updateModeBadge(mode) {
      const badge = btn.querySelector('[data-aoc-role="launcher-badge"]');
      if (badge) {
        badge.textContent = mode === 'astaria-live' ? '星联' : '独立';
      }
      tryRegisterHudApplet();
    },
    destroy() {
      btn.removeEventListener('pointerdown', onPointerDown);
      btn.removeEventListener('pointermove', onPointerMove);
      btn.removeEventListener('pointerup', onPointerUp);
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
