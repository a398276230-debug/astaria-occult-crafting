'use strict';

const { AOC_VERSION, AOC_MOD_ID, AOC_BUILD_META } = require('./versioning.js');
const { resolveTopWindow, loadAocPrefs } = require('./bridge/hostBridge.js');
const { createOccultWorldProvider } = require('./bridge/astariaProvider.js');
const { injectAocStyles, removeAocStyles } = require('./ui/styles.js');
const { createFloatingLauncher } = require('./ui/floatingLauncher.js');
const { createCraftingWorkbench } = require('./ui/craftingWorkbench.js');

const AOC_GLOBAL_INSTANCE_KEY = '__AOC_INSTANCE__';
const AOC_GLOBAL_API_KEY = '__AOC_API__';

function bootstrapAstariaOccultCrafting(customWin) {
  const topWin = resolveTopWindow(customWin);
  if (!topWin || !topWin.document) {
    return null;
  }

  // Cleanly tear down any previous instance to prevent duplicate launchers/listeners on reload
  if (topWin[AOC_GLOBAL_INSTANCE_KEY] && typeof topWin[AOC_GLOBAL_INSTANCE_KEY].destroy === 'function') {
    try {
      topWin[AOC_GLOBAL_INSTANCE_KEY].destroy();
    } catch (_) {}
  }

  const prefs = loadAocPrefs(topWin);
  injectAocStyles(topWin.document);

  const provider = createOccultWorldProvider(topWin, prefs.manualSkyPreset);
  let launcher = null;

  const workbench = createCraftingWorkbench({
    win: topWin,
    scriptWin: customWin || topWin,
    provider,
    onThemeChange(themeName) {
      if (launcher) launcher.updateTheme(themeName);
    }
  });

  launcher = createFloatingLauncher({
    win: topWin,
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
  function destroy() {
    if (destroyed) return;
    destroyed = true;
    if (typeof unsubMode === 'function') {
      try { unsubMode(); } catch (_) {}
    }
    if (launcher) launcher.destroy();
    if (workbench) workbench.destroy();
    if (provider) provider.destroy();
    removeAocStyles(topWin.document);
    if (topWin[AOC_GLOBAL_INSTANCE_KEY] === api) {
      delete topWin[AOC_GLOBAL_INSTANCE_KEY];
    }
    if (topWin[AOC_GLOBAL_API_KEY] === api) {
      delete topWin[AOC_GLOBAL_API_KEY];
    }
  }

  const api = {
    version: AOC_VERSION,
    modId: AOC_MOD_ID,
    meta: AOC_BUILD_META,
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
  if (typeof window !== 'undefined' && window !== topWin) {
    try {
      window[AOC_GLOBAL_API_KEY] = api;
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
