'use strict';

const { AOC_VERSION, AOC_MOD_ID, AOC_BUILD_META } = require('./versioning.js');
const { resolveTopWindow, loadAocPrefs } = require('./bridge/hostBridge.js');
const { createOccultWorldProvider } = require('./bridge/astariaProvider.js');
const { injectAocStyles, removeAocStyles, AOC_STYLE_ELEMENT_ID } = require('./ui/styles.js');
const { createFloatingLauncher, AOC_LAUNCHER_ID, AOC_HUD_APPLET_ID } = require('./ui/floatingLauncher.js');
const { createCraftingWorkbench, AOC_WORKBENCH_OVERLAY_ID } = require('./ui/craftingWorkbench.js');

const AOC_GLOBAL_INSTANCE_KEY = '__AOC_INSTANCE__';
const AOC_GLOBAL_API_KEY = '__AOC_API__';
const AOC_ACTIVE_TOKEN_KEY = '__AOC_ACTIVE_TOKEN__';

function readSafeFrameElement(win) {
  if (!win) return null;
  try {
    return win.frameElement || null;
  } catch (_) {
    return null;
  }
}

function sweepOrphanTopNodes(topWin) {
  const doc = topWin && topWin.document;
  if (!doc) return;
  const ids = [AOC_LAUNCHER_ID, AOC_WORKBENCH_OVERLAY_ID, AOC_STYLE_ELEMENT_ID, 'aoc-styles'];
  for (let i = 0; i < ids.length; i++) {
    const el = doc.getElementById(ids[i]);
    if (el && el.parentNode) {
      el.parentNode.removeChild(el);
    }
  }
  const strayFlyouts = doc.querySelectorAll('.aoc-item-flyout[data-aoc-role="item-flyout"], .aoc-astro-tip[data-aoc-role="astro-tip"]');
  for (let i = 0; i < strayFlyouts.length; i++) {
    if (strayFlyouts[i].parentNode) {
      strayFlyouts[i].parentNode.removeChild(strayFlyouts[i]);
    }
  }
  try {
    if (topWin.AstariaWeather && topWin.AstariaWeather.ui &&
        typeof topWin.AstariaWeather.ui.unregisterHudApplet === 'function') {
      topWin.AstariaWeather.ui.unregisterHudApplet(AOC_HUD_APPLET_ID);
    }
  } catch (_) {}
}

function bootstrapAstariaOccultCrafting(customWin) {
  const scriptWin = customWin || (typeof window !== 'undefined' ? window : null);
  const topWin = resolveTopWindow(scriptWin);
  if (!topWin || !topWin.document) {
    return null;
  }

  // 1. Cleanly tear down any previous instance to prevent duplicate launchers/listeners on reload
  if (topWin[AOC_GLOBAL_INSTANCE_KEY] && typeof topWin[AOC_GLOBAL_INSTANCE_KEY].destroy === 'function') {
    try {
      topWin[AOC_GLOBAL_INSTANCE_KEY].destroy();
    } catch (_) {}
  }

  // 2. Issue unique instance token so async unload/observer callbacks from retired iframes never kill a newer instance
  const instanceToken = 'aoc-' + Date.now() + '-' + Math.random().toString(36).slice(2);
  topWin[AOC_ACTIVE_TOKEN_KEY] = instanceToken;

  const isSandboxIframe = Boolean(scriptWin && scriptWin !== topWin);
  const initialFrameEl = isSandboxIframe ? readSafeFrameElement(scriptWin) : null;

  const prefs = loadAocPrefs(topWin);
  injectAocStyles(topWin.document);

  const provider = createOccultWorldProvider(topWin, prefs.manualSkyPreset);
  let launcher = null;

  const workbench = createCraftingWorkbench({
    win: topWin,
    scriptWin: scriptWin || topWin,
    provider,
    onThemeChange(themeName) {
      if (launcher) launcher.updateTheme(themeName);
    },
    onDisciplineChange(disciplineId) {
      if (launcher && typeof launcher.updateDiscipline === 'function') {
        launcher.updateDiscipline(disciplineId);
      }
    },
    onOpenStateChange(isOpen) {
      if (launcher && typeof launcher.updateOpenState === 'function') {
        launcher.updateOpenState(isOpen);
      }
    }
  });

  launcher = createFloatingLauncher({
    win: topWin,
    initialDiscipline: prefs.discipline || 'alchemy',
    isOpen: () => workbench.isOpen(),
    onOpen: () => workbench.open(),
    onClose: () => workbench.close(),
    onToggle: () => workbench.toggle()
  });
  launcher.updateModeBadge(provider.mode);

  const unsubMode = provider.subscribe(() => {
    if (launcher) launcher.updateModeBadge(provider.mode);
  });

  let destroyed = false;
  let frameObserver = null;
  let frameHeartbeatTimer = null;

  function isCurrentActiveInstance() {
    return topWin[AOC_ACTIVE_TOKEN_KEY] === instanceToken;
  }

  function detachSandboxWatchers() {
    if (frameHeartbeatTimer !== null) {
      try {
        topWin.clearInterval(frameHeartbeatTimer);
      } catch (_) {
        clearInterval(frameHeartbeatTimer);
      }
      frameHeartbeatTimer = null;
    }
    if (frameObserver) {
      try { frameObserver.disconnect(); } catch (_) {}
      frameObserver = null;
    }
    if (isSandboxIframe && scriptWin) {
      const evs = ['pagehide', 'beforeunload', 'unload'];
      for (let i = 0; i < evs.length; i++) {
        try { scriptWin.removeEventListener(evs[i], onSandboxUnload); } catch (_) {}
      }
    }
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    detachSandboxWatchers();

    if (typeof unsubMode === 'function') {
      try { unsubMode(); } catch (_) {}
    }
    if (launcher) {
      try { launcher.destroy(); } catch (_) {}
      launcher = null;
    }
    if (workbench) {
      try { workbench.destroy(); } catch (_) {}
    }
    if (provider) {
      try { provider.destroy(); } catch (_) {}
    }

    // Only remove shared top-document style / orphan nodes / active token if this instance still owns the active token
    if (isCurrentActiveInstance()) {
      removeAocStyles(topWin.document);
      sweepOrphanTopNodes(topWin);
      topWin[AOC_ACTIVE_TOKEN_KEY] = null;
      delete topWin[AOC_ACTIVE_TOKEN_KEY];
    }
    if (topWin[AOC_GLOBAL_INSTANCE_KEY] === api) {
      delete topWin[AOC_GLOBAL_INSTANCE_KEY];
    }
    if (topWin[AOC_GLOBAL_API_KEY] === api) {
      delete topWin[AOC_GLOBAL_API_KEY];
    }
    if (isSandboxIframe && scriptWin) {
      try {
        if (scriptWin[AOC_GLOBAL_API_KEY] === api) {
          delete scriptWin[AOC_GLOBAL_API_KEY];
        }
      } catch (_) {}
    }
  }

  function onSandboxUnload() {
    if (destroyed) return;
    if (!isCurrentActiveInstance()) {
      destroyed = true;
      detachSandboxWatchers();
      return;
    }
    destroy();
  }

  function isSandboxDisconnected() {
    if (!isSandboxIframe || !scriptWin) return false;
    try {
      if (scriptWin.closed === true) return true;
      if (initialFrameEl) {
        if (initialFrameEl.isConnected === false) return true;
        const curFe = readSafeFrameElement(scriptWin);
        if (!curFe || curFe.isConnected === false) return true;
      }
      if (!scriptWin.document || !scriptWin.document.defaultView) return true;
      return false;
    } catch (_) {
      return true;
    }
  }

  // Quadruple Sandbox Teardown Guards (scriptWin unload events + topWin MutationObserver + topWin 1200ms heartbeat)
  if (isSandboxIframe) {
    const evs = ['pagehide', 'beforeunload', 'unload'];
    for (let i = 0; i < evs.length; i++) {
      try { scriptWin.addEventListener(evs[i], onSandboxUnload, { once: true }); } catch (_) {}
    }

    if (initialFrameEl && typeof topWin.MutationObserver === 'function') {
      try {
        const watchRoot = topWin.document.documentElement || initialFrameEl.parentNode;
        if (watchRoot) {
          frameObserver = new topWin.MutationObserver(() => {
            if (!isCurrentActiveInstance()) {
              detachSandboxWatchers();
              return;
            }
            if (!initialFrameEl.isConnected || isSandboxDisconnected()) {
              onSandboxUnload();
            }
          });
          frameObserver.observe(watchRoot, { childList: true, subtree: true });
        }
      } catch (_) {
        frameObserver = null;
      }
    }

    const setIntervalFn = typeof topWin.setInterval === 'function' ? topWin.setInterval.bind(topWin) : setInterval;
    frameHeartbeatTimer = setIntervalFn(() => {
      if (!isCurrentActiveInstance()) {
        detachSandboxWatchers();
        return;
      }
      if (isSandboxDisconnected()) {
        onSandboxUnload();
      }
    }, 1200);
  }

  const api = {
    version: AOC_VERSION,
    modId: AOC_MOD_ID,
    meta: AOC_BUILD_META,
    token: instanceToken,
    getMode: () => provider.mode,
    open: () => workbench.open(),
    close: () => workbench.close(),
    toggle: () => workbench.toggle(),
    isOpen: () => workbench.isOpen(),
    refreshInventory: () => workbench.refreshInventory(),
    getDiagnostics: () => ({
      version: AOC_VERSION,
      mode: provider.mode,
      catalogSize: provider.listOccultCatalog().length,
      state: workbench.getState()
    }),
    destroy
  };

  topWin[AOC_GLOBAL_INSTANCE_KEY] = api;
  topWin[AOC_GLOBAL_API_KEY] = api;
  if (isSandboxIframe) {
    try {
      scriptWin[AOC_GLOBAL_API_KEY] = api;
    } catch (_) {}
  }

  return api;
}

// Auto-bootstrap in browser runtime (skip automatic DOM mount under Node unit tests)
if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  const startAoc = () => {
    try {
      bootstrapAstariaOccultCrafting(window);
    } catch (err) {
      if (typeof console !== 'undefined' && console.error) {
        console.error('[astaria-occult-crafting] bootstrap failed:', err);
      }
    }
  };
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', startAoc, { once: true });
  } else {
    startAoc();
  }
}

module.exports = {
  bootstrapAstariaOccultCrafting
};
