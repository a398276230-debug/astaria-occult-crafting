'use strict';

const AOC_STYLE_ELEMENT_ID = 'aoc-occult-crafting-styles';

const AOC_WORKBENCH_CSS = `
:root {
  --aoc-font-scale: 1;
}

.aoc-portal-root,
.aoc-portal-root * {
  box-sizing: border-box;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
}

.aoc-portal-root {
  font-family: "Noto Serif SC", "Source Han Serif SC", "PingFang SC", "Microsoft YaHei", Georgia, serif;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  line-height: 1.48;
}

/* Parchment theme (default alchemical manuscript) */
.aoc-theme-parchment {
  --aoc-bg: #f3ece0;
  --aoc-surface: #fbf7ef;
  --aoc-surface-alt: #ede3d2;
  --aoc-surface-elev: #fffdf8;
  --aoc-border: #cbbba0;
  --aoc-border-strong: #9f8969;
  --aoc-ink: #271e16;
  --aoc-ink-muted: #665748;
  --aoc-accent: #7f4c24;
  --aoc-accent-contrast: #fffaf2;
  --aoc-accent-soft: rgba(127, 76, 36, 0.12);
  --aoc-good: #2d6641;
  --aoc-good-soft: rgba(45, 102, 65, 0.12);
  --aoc-warn: #8f4a16;
  --aoc-warn-soft: rgba(143, 74, 22, 0.13);
  --aoc-danger: #922c24;
  --aoc-danger-soft: rgba(146, 44, 36, 0.12);
  --aoc-shadow: 0 12px 34px rgba(39, 30, 22, 0.28);
  --aoc-backdrop: rgba(24, 18, 12, 0.52);
}

/* Obsidian theme (dark stargazing desk) */
.aoc-theme-obsidian {
  --aoc-bg: #17161b;
  --aoc-surface: #201e26;
  --aoc-surface-alt: #2a2732;
  --aoc-surface-elev: #26232e;
  --aoc-border: #3d3848;
  --aoc-border-strong: #675e78;
  --aoc-ink: #ece6da;
  --aoc-ink-muted: #a99fb3;
  --aoc-accent: #d3a663;
  --aoc-accent-contrast: #191512;
  --aoc-accent-soft: rgba(211, 166, 99, 0.16);
  --aoc-good: #6cc28a;
  --aoc-good-soft: rgba(108, 194, 138, 0.14);
  --aoc-warn: #e09c52;
  --aoc-warn-soft: rgba(224, 156, 82, 0.16);
  --aoc-danger: #e06d66;
  --aoc-danger-soft: rgba(224, 109, 102, 0.16);
  --aoc-shadow: 0 14px 40px rgba(0, 0, 0, 0.56);
  --aoc-backdrop: rgba(8, 7, 11, 0.66);
}

.aoc-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}

/* Floating Launcher (Top-Portal) */
.aoc-launcher {
  position: fixed;
  z-index: 2147482920;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  height: 40px;
  padding: 0 14px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-surface);
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow);
  cursor: pointer;
  user-select: none;
  touch-action: none;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.02em;
}

.aoc-launcher:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-launcher:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-launcher-badge {
  font-size: 10px;
  line-height: 1;
  padding: 3px 6px;
  border-radius: 999px;
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-weight: 600;
}

/* Modal Backdrop & Shell (Flex center avoids half-pixel transform blur in WebView2) */
.aoc-overlay {
  position: fixed;
  inset: 0;
  z-index: 2147483250;
  display: none;
  align-items: center;
  justify-content: center;
  padding: 16px;
  background: var(--aoc-backdrop);
  overflow: hidden;
}

.aoc-overlay.aoc-open {
  display: flex;
}

.aoc-shell {
  width: min(1180px, calc(100vw - 32px));
  height: min(748px, calc(100vh - 32px));
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--aoc-bg);
  color: var(--aoc-ink);
  border: 1px solid var(--aoc-border-strong);
  border-radius: 12px;
  box-shadow: var(--aoc-shadow);
  overflow: hidden;
}

/* Header & Sky Bar */
.aoc-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 10px 16px;
  background: var(--aoc-surface);
  border-bottom: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

.aoc-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 8px;
  min-width: 0;
  max-width: 100%;
}

.aoc-title {
  margin: 0;
  font-size: calc(15px * var(--aoc-font-scale, 1));
  font-weight: 700;
  letter-spacing: 0.03em;
  white-space: nowrap;
}

.aoc-sky-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  max-width: 100%;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-sky-pill.aoc-live {
  border-color: var(--aoc-good);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-sky-select {
  height: 28px;
  max-width: 100%;
  min-width: 0;
  padding: 0 8px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  color: var(--aoc-ink);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-family: inherit;
}

.aoc-header-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

/* Sub-toolbar: Disciplines + Actor Ref + Reveal Switch */
.aoc-subbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 16px;
  background: var(--aoc-surface-alt);
  border-bottom: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

.aoc-disc-tabs {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-btn:hover:not(:disabled) {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-btn:disabled {
  opacity: 0.48;
  cursor: not-allowed;
}

.aoc-btn-active {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-btn-active:hover:not(:disabled) {
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-primary {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  min-height: 34px;
  padding: 6px 14px;
  font-size: calc(13px * var(--aoc-font-scale, 1));
}

.aoc-btn-primary:hover:not(:disabled) {
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-ghost {
  background: transparent;
  border-color: var(--aoc-border);
}

.aoc-btn-sm {
  min-height: 24px;
  padding: 2px 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-reveal-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--aoc-border-strong);
  border-radius: 999px;
  background: var(--aoc-surface);
  padding: 2px;
  gap: 2px;
}

.aoc-reveal-opt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 3px 9px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
}

.aoc-reveal-opt.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-actor-ref {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  display: inline-flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

/* Main 3-column Body (Desktop) */
.aoc-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 296px minmax(0, 1fr) 338px;
  overflow: hidden;
}

.aoc-col {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

.aoc-col-inventory {
  border-right: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
}

.aoc-col-center {
  overflow-y: auto;
  padding: 12px 14px;
  gap: 12px;
}

.aoc-col-preview {
  border-left: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  overflow-y: auto;
  padding: 12px 14px;
  gap: 10px;
}

/* Inventory Drawer */
.aoc-inv-head {
  padding: 10px 12px 8px;
  border-bottom: 1px solid var(--aoc-border);
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-inv-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-section-label {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.aoc-muted {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  padding: 4px 9px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
}

.aoc-input:focus {
  outline: 1px solid var(--aoc-accent);
  border-color: var(--aoc-accent);
}

.aoc-filter-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.aoc-inv-list {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px 10px;
  display: flex;
  flex-direction: column;
  gap: 7px;
}

.aoc-inv-card {
  padding: 8px 9px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-inv-card-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-inv-name {
  font-weight: 700;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.aoc-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 4px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.3;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  color: var(--aoc-ink-muted);
  white-space: nowrap;
}

.aoc-badge-accent {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-badge-good {
  border-color: var(--aoc-good);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-badge-warn {
  border-color: var(--aoc-warn);
  color: var(--aoc-warn);
  background: var(--aoc-warn-soft);
}

.aoc-badge-danger {
  border-color: var(--aoc-danger);
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

.aoc-inv-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

/* Cards inside Center & Preview */
.aoc-card {
  border: 1px solid var(--aoc-border);
  border-radius: 9px;
  background: var(--aoc-surface);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-form-grid {
  display: grid;
  grid-template-columns: minmax(0, 1.4fr) minmax(0, 0.8fr) minmax(0, 0.7fr);
  gap: 8px;
  align-items: end;
}

.aoc-field {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.aoc-field label {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  font-weight: 600;
}

/* 4-Slot Reaction Vessel */
.aoc-slots-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px;
}

.aoc-slot {
  border: 1px dashed var(--aoc-border-strong);
  border-radius: 8px;
  background: var(--aoc-surface-elev);
  padding: 8px 10px;
  min-height: 86px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 6px;
}

.aoc-slot.aoc-slot-filled {
  border-style: solid;
  border-color: var(--aoc-accent);
}

.aoc-slot-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.aoc-slot-title {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink-muted);
}

.aoc-slot-empty {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  cursor: pointer;
}

.aoc-slot-item-name {
  font-weight: 700;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  display: flex;
  align-items: center;
  gap: 5px;
  flex-wrap: wrap;
}

/* Alerts */
.aoc-alert {
  display: flex;
  align-items: flex-start;
  gap: 7px;
  padding: 7px 9px;
  border-radius: 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.45;
  border: 1px solid var(--aoc-warn);
  background: var(--aoc-warn-soft);
  color: var(--aoc-warn);
}

.aoc-alert-danger {
  border-color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
  color: var(--aoc-danger);
}

/* Blackbox & Open Preview Panel */
.aoc-vessel-meter {
  border: 1px solid var(--aoc-border);
  border-radius: 8px;
  background: var(--aoc-surface-elev);
  padding: 10px;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-vessel-swatch-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-vessel-dot {
  width: 14px;
  height: 14px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  flex-shrink: 0;
}

.aoc-thermo-bar {
  width: 100%;
  height: 8px;
  border-radius: 999px;
  background: var(--aoc-surface-alt);
  border: 1px solid var(--aoc-border);
  overflow: hidden;
}

.aoc-thermo-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--aoc-accent);
}

.aoc-fragment-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.aoc-fragment {
  padding: 3px 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-surface-alt);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.06em;
}

.aoc-triprima-row {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-triprima-item {
  display: grid;
  grid-template-columns: 58px minmax(0, 1fr) 74px;
  align-items: center;
  gap: 6px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-bar-track {
  height: 7px;
  border-radius: 999px;
  background: var(--aoc-surface-alt);
  overflow: hidden;
}

.aoc-bar-fill {
  height: 100%;
  background: var(--aoc-accent);
}

.aoc-dc-banner {
  padding: 9px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-accent);
  background: var(--aoc-accent-soft);
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-dc-big {
  font-size: calc(16px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-accent);
}

.aoc-op-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-op-item {
  padding: 6px 8px;
  border-radius: 6px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-elev);
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-op-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  font-weight: 700;
}

.aoc-riddle-box {
  padding: 9px 10px;
  border-radius: 7px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-surface-elev);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.55;
}

.aoc-pre-preview {
  margin: 0;
  padding: 8px 9px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-surface-alt);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.48;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 180px;
  overflow-y: auto;
}

/* Footer Action Bar & Non-empty Confirm Strip */
.aoc-footer {
  border-top: 1px solid var(--aoc-border);
  background: var(--aoc-surface);
  padding: 9px 14px;
  display: flex;
  flex-direction: column;
  gap: 8px;
  flex-shrink: 0;
}

.aoc-footer-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  flex-wrap: wrap;
}

.aoc-footer-actions {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-confirm-strip {
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-warn);
  background: var(--aoc-warn-soft);
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.aoc-confirm-text {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink);
  min-width: 0;
  flex: 1 1 220px;
}

.aoc-confirm-btns {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-mobile-only {
  display: none;
}

/* Mobile Narrow Viewport (<= 959px, tested at 390x844) */
@media (max-width: 959px) {
  .aoc-overlay {
    padding: 0;
  }

  .aoc-shell {
    width: 100vw;
    height: 100vh;
    max-width: 100vw;
    max-height: 100vh;
    border-radius: 0;
    border: none;
    transform: none;
  }

  .aoc-header {
    padding: 8px 10px;
    gap: 6px;
  }

  .aoc-subbar {
    padding: 6px 10px;
    gap: 6px;
  }

  .aoc-body {
    display: block;
    overflow-y: auto;
    overflow-x: hidden;
    position: relative;
  }

  .aoc-col-center,
  .aoc-col-preview {
    overflow: visible;
    border-left: none;
    padding: 10px;
  }

  .aoc-col-preview {
    border-top: 1px solid var(--aoc-border);
  }

  .aoc-col-inventory {
    position: fixed;
    inset: 48px 0 0 0;
    z-index: 2147483260;
    border-right: none;
    border-top: 1px solid var(--aoc-border-strong);
    display: none;
    background: var(--aoc-surface);
  }

  .aoc-col-inventory.aoc-drawer-open {
    display: flex;
  }

  .aoc-mobile-only {
    display: inline-flex;
  }

  .aoc-form-grid {
    grid-template-columns: 1fr 1fr;
  }

  .aoc-slots-grid {
    grid-template-columns: 1fr;
  }

  .aoc-footer {
    padding: 8px 10px;
  }

  .aoc-footer-main {
    gap: 6px;
  }

  .aoc-footer-actions {
    width: 100%;
    justify-content: flex-end;
  }
}
`;

function injectAocStyles(doc) {
  if (!doc || !doc.head) return null;
  let styleEl = doc.getElementById(AOC_STYLE_ELEMENT_ID);
  if (!styleEl) {
    styleEl = doc.createElement('style');
    styleEl.id = AOC_STYLE_ELEMENT_ID;
    styleEl.textContent = AOC_WORKBENCH_CSS;
    doc.head.appendChild(styleEl);
  } else if (styleEl.textContent !== AOC_WORKBENCH_CSS) {
    styleEl.textContent = AOC_WORKBENCH_CSS;
  }
  return styleEl;
}

function removeAocStyles(doc) {
  if (!doc) return;
  const styleEl = doc.getElementById(AOC_STYLE_ELEMENT_ID);
  if (styleEl && styleEl.parentNode) {
    styleEl.parentNode.removeChild(styleEl);
  }
}

module.exports = {
  AOC_STYLE_ELEMENT_ID,
  AOC_WORKBENCH_CSS,
  injectAocStyles,
  removeAocStyles
};
