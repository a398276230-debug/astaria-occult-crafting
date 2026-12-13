'use strict';

const AOC_STYLE_ELEMENT_ID = 'aoc-occult-crafting-styles';

const AOC_WORKBENCH_CSS = `
:root {
  --aoc-font-scale: 1;
  --aoc-prima-s: #d97a46;
  --aoc-prima-s-glow: rgba(217, 122, 70, 0.28);
  --aoc-prima-m: #6eb5c0;
  --aoc-prima-m-glow: rgba(110, 181, 192, 0.28);
  --aoc-prima-l: #a599c4;
  --aoc-prima-l-glow: rgba(165, 153, 196, 0.28);
  --aoc-prima-p: #8e887f;
  --aoc-prima-p-glow: rgba(142, 136, 127, 0.18);
  --aoc-vessel-hue: #6eb5c0;
  --aoc-vessel-glow: rgba(110, 181, 192, 0.24);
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
  line-height: 1.45;
}

/* Default theme: Obsidian Mist Glass (Hazy Obsidian Atelier) */
.aoc-theme-obsidian {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(28, 25, 38, 0.58), rgba(7, 6, 11, 0.80));
  --aoc-shell-bg: rgba(18, 17, 24, 0.86);
  --aoc-shell-fallback-bg: #15141c;
  --aoc-panel-bg: rgba(26, 24, 35, 0.62);
  --aoc-card-bg: rgba(34, 31, 46, 0.58);
  --aoc-card-hover-bg: rgba(46, 42, 62, 0.78);
  --aoc-btn-bg: rgba(34, 31, 46, 0.58);
  --aoc-popover-bg: rgba(21, 19, 29, 0.95);
  --aoc-flyout-bg: rgba(18, 16, 28, 0.985);
  --aoc-sheet-bg: rgba(19, 18, 27, 0.985);
  --aoc-slot-bg: rgba(25, 23, 34, 0.70);
  --aoc-tube-bg: rgba(11, 10, 17, 0.54);
  --aoc-pill-num-bg: rgba(255, 255, 255, 0.10);
  --aoc-inset-track-shadow: inset 0 1px 4px rgba(0, 0, 0, 0.34);
  --aoc-border: rgba(186, 174, 214, 0.15);
  --aoc-border-strong: rgba(214, 184, 132, 0.36);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.08);
  --aoc-ink: #efe9dc;
  --aoc-ink-secondary: #c1b8cc;
  --aoc-ink-muted: #8b8298;
  --aoc-accent: #d8ad6a;
  --aoc-accent-contrast: #17130e;
  --aoc-accent-soft: rgba(216, 173, 106, 0.17);
  --aoc-accent-glow: 0 0 18px rgba(216, 173, 106, 0.24);
  --aoc-good: #6ec490;
  --aoc-good-soft: rgba(110, 196, 144, 0.16);
  --aoc-good-border: rgba(110, 196, 144, 0.45);
  --aoc-warn: #e2a057;
  --aoc-warn-soft: rgba(226, 160, 87, 0.16);
  --aoc-warn-border: rgba(226, 160, 87, 0.48);
  --aoc-danger: #e26e67;
  --aoc-danger-soft: rgba(226, 110, 103, 0.18);
  --aoc-danger-border: rgba(226, 110, 103, 0.48);
  --aoc-dc-border: rgba(212, 165, 106, 0.48);
  --aoc-role-border: rgba(110, 181, 192, 0.45);
  --aoc-prima-s-ink: #e58c58;
  --aoc-prima-m-ink: #7ec8d4;
  --aoc-prima-l-ink: #b8ace2;
  --aoc-prima-p-ink: #9c958b;
  --aoc-thumb-base-s: rgba(20, 14, 12, 0.35);
  --aoc-thumb-base-m: rgba(12, 19, 22, 0.35);
  --aoc-thumb-base-l: rgba(18, 16, 26, 0.35);
  --aoc-thumb-base-p: rgba(20, 19, 18, 0.30);
  --aoc-bad: var(--aoc-danger);
  --aoc-eclipse-core: #0d0c14;
  --aoc-eclipse-corona: #b8c4d4;
  --aoc-harmonic-gold: #d8ad6a;
  --aoc-shadow-shell: 0 22px 56px rgba(0, 0, 0, 0.68), 0 0 0 1px rgba(255, 255, 255, 0.04);
  --aoc-shadow-float: 0 12px 32px rgba(0, 0, 0, 0.56);
  --aoc-sheet-shadow: 0 -16px 42px rgba(0, 0, 0, 0.72);
}

/* Optional secondary theme: Parchment Vellichor Glass */
.aoc-theme-parchment {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(54, 42, 28, 0.36), rgba(22, 16, 10, 0.62));
  --aoc-shell-bg: rgba(246, 239, 227, 0.90);
  --aoc-shell-fallback-bg: #f4ece0;
  --aoc-panel-bg: rgba(252, 248, 240, 0.72);
  --aoc-card-bg: rgba(255, 252, 246, 0.78);
  --aoc-card-hover-bg: rgba(255, 254, 250, 0.96);
  --aoc-btn-bg: rgba(255, 252, 246, 0.82);
  --aoc-popover-bg: rgba(251, 246, 237, 0.97);
  --aoc-flyout-bg: rgba(250, 244, 232, 0.988);
  --aoc-sheet-bg: rgba(250, 245, 236, 0.988);
  --aoc-slot-bg: rgba(244, 236, 222, 0.78);
  --aoc-tube-bg: rgba(108, 89, 64, 0.13);
  --aoc-pill-num-bg: rgba(122, 92, 56, 0.14);
  --aoc-inset-track-shadow: inset 0 1px 3px rgba(68, 46, 20, 0.16);
  --aoc-border: rgba(122, 98, 68, 0.20);
  --aoc-border-strong: rgba(138, 96, 50, 0.44);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.68);
  --aoc-ink: #281f16;
  --aoc-ink-secondary: #564737;
  --aoc-ink-muted: #7c6c5a;
  --aoc-accent: #864f24;
  --aoc-accent-contrast: #fffaf2;
  --aoc-accent-soft: rgba(134, 79, 36, 0.13);
  --aoc-accent-glow: 0 0 16px rgba(134, 79, 36, 0.18);
  --aoc-good: #2d6b43;
  --aoc-good-soft: rgba(45, 107, 67, 0.13);
  --aoc-good-border: rgba(45, 107, 67, 0.38);
  --aoc-warn: #944d15;
  --aoc-warn-soft: rgba(148, 77, 21, 0.14);
  --aoc-warn-border: rgba(148, 77, 21, 0.40);
  --aoc-danger: #992d25;
  --aoc-danger-soft: rgba(153, 45, 37, 0.14);
  --aoc-danger-border: rgba(153, 45, 37, 0.42);
  --aoc-dc-border: rgba(138, 96, 50, 0.44);
  --aoc-role-border: rgba(26, 109, 122, 0.38);
  --aoc-prima-s-ink: #b54d1e;
  --aoc-prima-m-ink: #1a6d7a;
  --aoc-prima-l-ink: #5b4394;
  --aoc-prima-p-ink: #5f5346;
  --aoc-thumb-base-s: rgba(255, 248, 238, 0.88);
  --aoc-thumb-base-m: rgba(244, 252, 253, 0.88);
  --aoc-thumb-base-l: rgba(248, 245, 255, 0.88);
  --aoc-thumb-base-p: rgba(250, 246, 238, 0.86);
  --aoc-bad: var(--aoc-danger);
  --aoc-eclipse-core: #1e1916;
  --aoc-eclipse-corona: #526378;
  --aoc-harmonic-gold: #9c6324;
  --aoc-shadow-shell: 0 18px 46px rgba(36, 26, 16, 0.30);
  --aoc-shadow-float: 0 10px 26px rgba(36, 26, 16, 0.22);
  --aoc-sheet-shadow: 0 -14px 36px rgba(42, 28, 14, 0.24);
}

/* Keyframes for Central SVG Stage & Micro-Interactions */
@keyframes aocSpinSlow {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}
@keyframes aocSpinReverse {
  from { transform: rotate(360deg); }
  to   { transform: rotate(0deg); }
}
@keyframes aocAuraBreathe {
  0%, 100% { opacity: 0.36; transform: scale(0.96); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.68; transform: scale(1.04); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}
@keyframes aocAuraPulseFast {
  0%, 100% { opacity: 0.35; transform: scale(0.97); }
  50%      { opacity: 0.78; transform: scale(1.05); }
}
@keyframes aocBubbleRise {
  0%   { transform: translateY(10px) scale(0.75); opacity: 0; }
  25%  { opacity: 0.88; }
  100% { transform: translateY(-28px) scale(1.12); opacity: 0; }
}
@keyframes aocWispFloat {
  0%   { transform: translateY(8px); opacity: 0; }
  30%  { opacity: 0.78; }
  100% { transform: translateY(-20px); opacity: 0; }
}
@keyframes aocSparkFly {
  0%   { transform: translate(0, 0) scale(1); opacity: 0.95; }
  100% { transform: translate(var(--aoc-dx, 18px), var(--aoc-dy, -22px)) scale(0.32); opacity: 0; }
}
@keyframes aocStitchFlow {
  from { stroke-dashoffset: 48; }
  to   { stroke-dashoffset: 0; }
}
@keyframes aocVesselTremor {
  0%, 76%, 100% { transform: translate(0, 0); }
  80% { transform: translate(-1.5px, 0.5px); }
  84% { transform: translate(1.5px, -0.5px); }
  88% { transform: translate(-1px, -1px); }
  92% { transform: translate(1px, 0.5px); }
}
@keyframes aocSigilPhantomMain {
  0%   { opacity: 0; transform: scale(1.28); filter: blur(5px); }
  20%  { opacity: 0.94; transform: scale(1); filter: blur(0px); }
  48%  { opacity: 0.78; transform: scale(1.02); filter: blur(0px); }
  100% { opacity: 0; transform: scale(1.18); filter: blur(6px); }
}
@keyframes aocSigilPhantomAfterimage {
  0%   { opacity: 0; transform: scale(1.1); filter: blur(3px); }
  18%  { opacity: 0.42; transform: scale(1); filter: blur(1px); }
  100% { opacity: 0; transform: scale(1.52); filter: blur(8px); }
}
@keyframes aocPopoverIn {
  from { opacity: 0; transform: translateY(6px); }
  to   { opacity: 1; transform: translateY(0); }
}

.aoc-icon {
  display: inline-block;
  vertical-align: middle;
  flex-shrink: 0;
}

.aoc-tabular {
  font-variant-numeric: tabular-nums;
}

/* Floating Launcher (Top-Portal): Veiled Astrolabe orb, zero text, monochrome SVG only */
.aoc-launcher {
  position: fixed;
  z-index: 2147482920;
  width: 44px;
  height: 44px;
  padding: 0;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  cursor: pointer;
  user-select: none;
  touch-action: none;
}

.aoc-launcher-aura {
  position: absolute;
  inset: -6px;
  border-radius: 50%;
  background: radial-gradient(circle, var(--aoc-accent-soft) 0%, transparent 68%);
  opacity: 0.5;
  animation: aocLauncherAura 11s ease-in-out infinite;
  pointer-events: none;
}

.aoc-launcher-ring-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  color: var(--aoc-accent);
  pointer-events: none;
}

.aoc-launcher-dial {
  transform-origin: 22px 22px;
  animation: aocLauncherPrecession 89s linear infinite;
}

.aoc-launcher-soul {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-ink);
  transition: color 220ms ease;
  pointer-events: none;
}

.aoc-launcher-link-dot {
  position: absolute;
  top: 3px;
  right: 3px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--aoc-ink-muted);
  opacity: 0.55;
  pointer-events: none;
}

.aoc-launcher[data-aoc-mode="astaria-live"] .aoc-launcher-link-dot {
  background: var(--aoc-good);
  box-shadow: 0 0 8px var(--aoc-good);
  animation: aocLauncherLinkPulse 5.6s ease-in-out infinite;
}

.aoc-launcher:hover {
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-shadow-float), var(--aoc-accent-glow);
}

.aoc-launcher:hover .aoc-launcher-soul {
  color: var(--aoc-accent);
}

.aoc-launcher.is-open {
  border-color: var(--aoc-accent);
}

.aoc-launcher.is-open .aoc-launcher-soul {
  color: var(--aoc-accent);
}

.aoc-launcher.is-open .aoc-launcher-dial {
  animation-duration: 19s;
}

.aoc-launcher:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

@keyframes aocLauncherAura {
  0%, 100% { opacity: 0.32; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50% { opacity: 0.7; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocLauncherPrecession {
  from { transform: rotate(0deg); }
  to { transform: rotate(360deg); }
}

@keyframes aocLauncherLinkPulse {
  0%, 100% { opacity: 0.45; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50% { opacity: 1; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@media (max-width: 959px) {
  .aoc-launcher {
    width: 40px;
    height: 40px;
  }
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
  position: relative;
  width: min(1120px, calc(100vw - 24px));
  height: min(708px, calc(100vh - 24px));
  max-width: 100%;
  max-height: 100%;
  display: flex;
  flex-direction: column;
  background: var(--aoc-shell-fallback-bg);
  color: var(--aoc-ink);
  border: 1px solid var(--aoc-border-strong);
  border-radius: 14px;
  box-shadow: var(--aoc-shadow-shell), var(--aoc-rim-highlight);
  overflow: hidden;
}

/* User-dragged / user-resized floating window (desktop only) */
.aoc-shell.aoc-shell-floating {
  position: absolute;
  margin: 0;
  max-width: none;
  max-height: none;
}

.aoc-shell.aoc-shell-interacting {
  user-select: none;
  transition: none;
}

.aoc-header {
  cursor: move;
  touch-action: none;
  user-select: none;
  -webkit-user-select: none;
}

.aoc-header button,
.aoc-header select,
.aoc-header input {
  cursor: pointer;
}

.aoc-header .aoc-sky-select {
  cursor: pointer;
}

.aoc-resize-handle {
  position: absolute;
  right: 4px;
  bottom: 4px;
  z-index: 12;
  width: 26px;
  height: 26px;
  display: flex;
  align-items: flex-end;
  justify-content: flex-end;
  padding: 4px;
  box-sizing: border-box;
  border-radius: 0 0 10px 0;
  color: var(--aoc-ink-muted);
  cursor: nwse-resize;
  touch-action: none;
  opacity: 0.55;
  transition: opacity 160ms ease, color 160ms ease;
}

.aoc-resize-handle:hover,
.aoc-shell-interacting .aoc-resize-handle {
  opacity: 1;
  color: var(--aoc-accent);
}

@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px))) {
  .aoc-launcher {
    background: var(--aoc-shell-bg);
    -webkit-backdrop-filter: blur(10px) saturate(125%);
    backdrop-filter: blur(10px) saturate(125%);
  }
  .aoc-popover,
  .aoc-inspector-drawer {
    background: var(--aoc-popover-bg);
    -webkit-backdrop-filter: blur(18px) saturate(130%);
    backdrop-filter: blur(18px) saturate(130%);
  }
}

/* Layer 0: Ambient Aura (decorative only, never wraps text) */
.aoc-ambient-layer {
  position: absolute;
  inset: 0;
  pointer-events: none;
  z-index: 0;
  overflow: hidden;
}

.aoc-ambient-orb {
  position: absolute;
  left: 50%;
  top: 48%;
  width: 380px;
  height: 380px;
  margin-left: -190px;
  margin-top: -190px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--aoc-vessel-glow) 0%, transparent 68%);
  filter: blur(28px);
  opacity: 0.55;
  transition: background 480ms ease, opacity 480ms ease;
}

.aoc-header,
.aoc-footer {
  position: relative;
  z-index: 1;
}

.aoc-body {
  position: relative;
  z-index: auto;
}

/* Minimalist Top Bar (48px) */
.aoc-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  min-height: 48px;
  padding: 6px 14px;
  background: var(--aoc-panel-bg);
  border-bottom: 1px solid var(--aoc-border);
  box-shadow: var(--aoc-rim-highlight);
  flex-shrink: 0;
}

.aoc-header-left,
.aoc-header-right {
  display: flex;
  align-items: center;
  gap: 6px;
  min-width: 0;
  flex-shrink: 0;
}

.aoc-header-center {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  min-width: 0;
  flex: 1 1 auto;
  overflow: hidden;
}

/* Graphical 4-Discipline Switcher */
.aoc-disc-bar {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  padding: 2px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-disc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  height: 32px;
  padding: 0 9px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: background 180ms ease, color 180ms ease, border-color 180ms ease;
}

.aoc-disc-btn:hover {
  color: var(--aoc-ink);
  background: var(--aoc-card-hover-bg);
}

.aoc-disc-btn.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-accent-glow);
}

/* Compact Sky Capsule & Offline Preset Select */
.aoc-sky-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 30px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  max-width: 240px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-sky-pill:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-ink);
}

.aoc-sky-pill.aoc-live {
  border-color: var(--aoc-good-border);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

.aoc-sky-select {
  height: 28px;
  max-width: 102px;
  min-width: 0;
  padding: 0 7px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-family: inherit;
}

.aoc-actor-pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 28px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
}

/* Reveal Toggle (Blackbox vs Open) */
.aoc-reveal-switch {
  display: inline-flex;
  align-items: center;
  border: 1px solid var(--aoc-border-strong);
  border-radius: 999px;
  background: var(--aoc-card-bg);
  padding: 2px;
  gap: 2px;
}

.aoc-reveal-opt {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 24px;
  padding: 0 9px;
  border-radius: 999px;
  border: none;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-reveal-opt.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

/* Shared Buttons */
.aoc-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  min-height: 30px;
  padding: 4px 10px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 150ms ease, background 150ms ease, color 150ms ease;
}

.aoc-btn:hover:not(:disabled) {
  border-color: var(--aoc-accent);
  background: var(--aoc-card-hover-bg);
  color: var(--aoc-accent);
}

.aoc-btn:disabled {
  opacity: 0.42;
  cursor: not-allowed;
}

.aoc-btn-icon {
  position: relative;
  width: 30px;
  height: 30px;
  padding: 0;
}

.aoc-btn-icon.aoc-has-update-dot::after {
  content: '';
  position: absolute;
  top: 4px;
  right: 4px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: #e2564f;
  box-shadow: 0 0 0 2px var(--aoc-shell-fallback-bg), 0 0 8px rgba(226, 86, 79, 0.7);
  pointer-events: none;
}

.aoc-btn-active {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-btn-active:hover:not(:disabled) {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  filter: brightness(1.06);
}

.aoc-btn-primary {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  min-height: 34px;
  padding: 5px 15px;
  font-size: calc(13px * var(--aoc-font-scale, 1));
  box-shadow: var(--aoc-accent-glow);
}

.aoc-btn-primary:hover:not(:disabled) {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  filter: brightness(1.08);
}

.aoc-btn-ghost {
  background: transparent;
}

.aoc-btn-sm {
  min-height: 24px;
  padding: 2px 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-muted {
  color: var(--aoc-ink-muted);
  font-size: calc(11px * var(--aoc-font-scale, 1));
}

.aoc-badge {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 6px;
  border-radius: 5px;
  font-size: 10px;
  font-weight: 600;
  line-height: 1.35;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
}

.aoc-badge-accent {
  border-color: var(--aoc-border-strong);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-badge-good {
  border-color: var(--aoc-good-border);
  color: var(--aoc-good);
  background: var(--aoc-good-soft);
}

/* Real-sky badge: shown only when the host ephemeris entry is detected */
.aoc-real-sky-badge {
  flex: 0 0 auto;
  white-space: nowrap;
  letter-spacing: 0.04em;
}

.aoc-badge-warn {
  border-color: var(--aoc-warn-border);
  color: var(--aoc-warn);
  background: var(--aoc-warn-soft);
}

.aoc-badge-danger {
  border-color: var(--aoc-danger-border);
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

/* Main Desktop 3-Zone Workspace: Collapsible Inventory | Central Stage | Vertical TriPrima Rail */
.aoc-body {
  flex: 1 1 auto;
  min-height: 0;
  display: grid;
  grid-template-columns: 244px minmax(0, 1fr) 204px;
  overflow: hidden;
  transition: grid-template-columns 220ms ease;
}

.aoc-body.aoc-inv-collapsed {
  grid-template-columns: 42px minmax(0, 1fr) 196px;
}

.aoc-col {
  min-height: 0;
  min-width: 0;
  display: flex;
  flex-direction: column;
  overflow: hidden;
}

/* Left Column: Collapsible Compact Inventory Grid */
.aoc-col-inventory {
  border-right: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
}

.aoc-inv-collapsed-rail {
  display: none;
  flex-direction: column;
  align-items: center;
  padding: 10px 4px;
  gap: 10px;
  height: 100%;
}

.aoc-body.aoc-inv-collapsed .aoc-inv-expanded {
  display: none;
}

.aoc-body.aoc-inv-collapsed .aoc-inv-collapsed-rail {
  display: flex;
}

.aoc-inv-expanded {
  display: flex;
  flex-direction: column;
  min-height: 0;
  height: 100%;
}

.aoc-inv-head {
  padding: 8px 9px 7px;
  border-bottom: 1px solid var(--aoc-border);
  display: flex;
  flex-direction: column;
  gap: 6px;
  flex-shrink: 0;
}

.aoc-inv-title-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
}

.aoc-inv-search-row {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

/* Mobile-only: the fused "which slot am I filling + what is already in it" drawer header. */
.aoc-mobile-slot-dock {
  display: none;
}

.aoc-section-label {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  display: inline-flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-input {
  width: 100%;
  min-width: 0;
  height: 30px;
  min-height: 30px;
  margin: 0 !important;
  padding: 0 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.2;
  box-sizing: border-box;
  vertical-align: middle;
}

select.aoc-input {
  padding: 0 22px 0 8px;
  height: 30px !important;
  min-height: 30px !important;
  line-height: 28px;
  cursor: pointer;
}

.aoc-input:focus {
  outline: none;
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft);
}

.aoc-scope-switch {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 2px;
  padding: 2px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
}

.aoc-scope-btn {
  height: 23px;
  padding: 0 5px;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
}

.aoc-scope-btn.aoc-active {
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
}

.aoc-filter-row {
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
}

.aoc-inv-grid {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  padding: 8px;
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  grid-auto-rows: max-content;
  gap: 7px;
}

/* Compact Square Material Tile */
.aoc-inv-card {
  position: relative;
  padding: 7px 6px 5px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  box-shadow: var(--aoc-rim-highlight);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition: border-color 160ms ease, background 160ms ease;
}

.aoc-inv-card:hover {
  border-color: var(--aoc-border-strong);
  background: var(--aoc-card-hover-bg);
}

.aoc-inv-card.aoc-inv-allocated {
  border-color: var(--aoc-border-strong);
}

.aoc-inv-card.aoc-inv-exhausted {
  opacity: 0.46;
  cursor: not-allowed;
  border-style: dashed;
}

.aoc-inv-card.aoc-inv-exhausted:hover {
  border-color: var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-inv-top-meta {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 3px;
  min-height: 15px;
}

.aoc-inv-qty {
  font-size: 10px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  padding: 0 4px;
  border-radius: 4px;
  background: var(--aoc-tube-bg);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.aoc-inv-qty.aoc-qty-used {
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-inv-qty.aoc-qty-zero {
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
}

.aoc-inv-used-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-danger);
  background: var(--aoc-danger-soft);
  font-weight: 700;
}

.aoc-inv-wild-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  font-weight: 600;
}

.aoc-inv-plain-tag {
  font-size: 10px;
  line-height: 1.1;
  padding: 1px 4px;
  border-radius: 4px;
  color: var(--aoc-ink-muted);
  background: var(--aoc-tube-bg);
  font-weight: 600;
}

/* Dual-layer Zero-Broken-Image Thumbnail */
.aoc-thumb {
  position: relative;
  width: 44px;
  height: 44px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  flex-shrink: 0;
}

.aoc-thumb-sm {
  width: 34px;
  height: 34px;
  border-radius: 7px;
}

.aoc-thumb[data-aoc-prima="sulfur"] {
  border-color: rgba(217, 122, 70, 0.45);
  background: radial-gradient(circle, var(--aoc-prima-s-glow), var(--aoc-thumb-base-s));
  color: var(--aoc-prima-s-ink);
}
.aoc-thumb[data-aoc-prima="mercury"] {
  border-color: var(--aoc-role-border);
  background: radial-gradient(circle, var(--aoc-prima-m-glow), var(--aoc-thumb-base-m));
  color: var(--aoc-prima-m-ink);
}
.aoc-thumb[data-aoc-prima="salt"] {
  border-color: rgba(154, 136, 196, 0.44);
  background: radial-gradient(circle, var(--aoc-prima-l-glow), var(--aoc-thumb-base-l));
  color: var(--aoc-prima-l-ink);
}
.aoc-thumb[data-aoc-prima="plain"] {
  border-color: rgba(142, 136, 127, 0.35);
  background: radial-gradient(circle, var(--aoc-prima-p-glow), var(--aoc-thumb-base-p));
  color: var(--aoc-prima-p-ink);
}

.aoc-thumb-emblem {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.aoc-thumb-img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
  z-index: 2;
  opacity: 0;
  transition: opacity 220ms ease;
}

.aoc-thumb-img.aoc-img-ready {
  opacity: 1;
}

.aoc-thumb-img.aoc-img-broken {
  display: none !important;
}

.aoc-inv-name {
  width: 100%;
  text-align: center;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-inv-top-right {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.aoc-peek-btn {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 5px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-muted);
  cursor: pointer;
  flex-shrink: 0;
  transition: color 140ms ease, border-color 140ms ease, background 140ms ease;
}

.aoc-peek-btn:hover,
.aoc-peek-btn:focus-visible,
.aoc-peek-btn.aoc-peek-active {
  color: var(--aoc-accent);
  border-color: var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
  outline: none;
}

.aoc-inv-tag-strip {
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  flex-wrap: nowrap;
  overflow: hidden;
  min-height: 16px;
}

.aoc-mini-tag {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  max-width: 66px;
  padding: 1px 4px;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-size: 10px;
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-mini-tag-dc {
  max-width: none;
  flex-shrink: 0;
  border-color: var(--aoc-dc-border);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.aoc-mini-tag-bp {
  flex-shrink: 0;
  padding: 1px 3px;
  color: var(--aoc-good);
  border-color: var(--aoc-good-border);
  background: var(--aoc-good-soft);
}

/* Always-clickable Micro Action Bar on Material Tile (never display:none) */
.aoc-tile-actions {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(5, minmax(0, 1fr));
  gap: 2px;
  opacity: 0.78;
  transition: opacity 150ms ease;
}

.aoc-inv-card:hover .aoc-tile-actions,
.aoc-inv-card:focus-within .aoc-tile-actions {
  opacity: 1;
}

.aoc-micro-btn {
  height: 19px;
  padding: 0;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: 10px;
  font-weight: 700;
  cursor: pointer;
  line-height: 1;
}

.aoc-micro-btn:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-micro-btn.aoc-micro-disabled {
  opacity: 0.38;
  cursor: not-allowed;
}

.aoc-micro-btn.aoc-micro-disabled:hover {
  border-color: var(--aoc-border);
  color: var(--aoc-ink-muted);
  background: var(--aoc-tube-bg);
}

/* Center Stage Column */
.aoc-col-center {
  position: relative;
  padding: 10px 14px 8px;
  gap: 10px;
  overflow-y: auto;
  overflow-x: hidden;
  justify-content: space-between;
}

/* 4-Stage Craft Progress Stepper */
.aoc-stepper {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 6px;
  padding: 6px 8px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  box-shadow: var(--aoc-rim-highlight);
  flex-shrink: 0;
}

.aoc-step-btn {
  position: relative;
  display: flex;
  align-items: center;
  gap: 7px;
  padding: 5px 8px;
  border-radius: 8px;
  border: 1px solid transparent;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  cursor: pointer;
  text-align: left;
  min-width: 0;
  transition: background 160ms ease, border-color 160ms ease, color 160ms ease;
}

.aoc-step-btn:hover {
  background: var(--aoc-card-bg);
  color: var(--aoc-ink);
}

.aoc-step-node {
  width: 22px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  font-weight: 700;
  flex-shrink: 0;
}

.aoc-step-text {
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.aoc-step-title {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  line-height: 1.2;
  white-space: nowrap;
}

.aoc-step-sub {
  font-size: 10px;
  color: var(--aoc-ink-muted);
  line-height: 1.2;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-step-btn.aoc-step-done {
  color: var(--aoc-ink);
}

.aoc-step-btn.aoc-step-done .aoc-step-node {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-step-btn.aoc-step-skipped .aoc-step-node {
  border-style: dashed;
  color: var(--aoc-ink-secondary);
}

.aoc-step-btn.aoc-step-active {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-border-strong);
  color: var(--aoc-ink);
}

.aoc-step-btn.aoc-step-active .aoc-step-node {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

/* Central Interactive Arena: Vast 356px Astrolabe + 4 Orbital Morphing Corner Pods */
.aoc-arena {
  position: relative;
  flex: 1 1 auto;
  min-height: 364px;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 2px 4px;
}

.aoc-stage-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  z-index: 1;
}

.aoc-stage-wrap {
  position: relative;
  width: 356px;
  height: 356px;
  display: flex;
  align-items: center;
  justify-content: center;
}

/* Sekiro-inspired Veiled Big Luminary Phantom (100% out-of-flow, zero astrolabe jitter) */
.aoc-sigil-phantom {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  pointer-events: none;
  z-index: 6;
  overflow: visible;
}

.aoc-sigil-phantom-layer {
  position: absolute;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-sigil-color, var(--aoc-vessel-hue));
  will-change: transform, opacity, filter;
}

.aoc-sigil-phantom-layer svg {
  width: 172px;
  height: 172px;
  stroke-width: 1.55;
  filter: drop-shadow(0 0 26px var(--aoc-sigil-color, var(--aoc-vessel-hue)));
}

.aoc-sigil-phantom-main {
  animation: aocSigilPhantomMain 1200ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.aoc-sigil-phantom-afterimage {
  animation: aocSigilPhantomAfterimage 1200ms cubic-bezier(0.16, 1, 0.3, 1) forwards;
}

.aoc-stage-aura {
  position: absolute;
  inset: 28px;
  border-radius: 999px;
  background: radial-gradient(circle, var(--aoc-vessel-glow) 0%, transparent 72%);
  filter: blur(26px);
  opacity: 0.78;
  pointer-events: none;
  z-index: 0;
  animation: aocAuraBreathe 15s ease-in-out infinite;
}

.aoc-stage-svg {
  position: relative;
  z-index: 1;
  width: 356px;
  height: 356px;
  color: var(--aoc-ink);
  overflow: visible;
  pointer-events: none;
}

/* === The Precision Astrolabe (C+): Zero-Blur Celestial Chords + Micro-Zoom Inspection === */
.aoc-stage-wrap[data-aoc-stage-state="clash"] .aoc-stage-aura {
  animation: aocAuraClashPulse 5.4s cubic-bezier(0.36, 0.07, 0.19, 0.97) infinite;
}

.aoc-stage-wrap[data-aoc-stage-state="harmonic"] .aoc-stage-aura {
  animation: aocAuraHarmonic 9.4s ease-in-out infinite;
}

.aoc-stage-wrap[data-aoc-stage-state="inverted"] .aoc-stage-aura {
  opacity: 0.26;
  filter: blur(30px) saturate(0.45);
  animation: aocAuraEclipse 23s ease-in-out infinite;
}

/* Layer Optical Shells & Mist: crisp vector strokes + bounded micro-zoom (corner tethers remain unscaled) */
.aoc-astrolabe-svg > .aoc-astro-mist,
.aoc-astrolabe-svg .aoc-layer-shell {
  transform-box: view-box;
  transform-origin: 180px 180px;
  transition:
    opacity 520ms cubic-bezier(0.22, 1, 0.36, 1),
    transform 300ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="1"] { transform: scale(0.992); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="2"] { transform: scale(0.984); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="3"] { transform: scale(0.976); }
.aoc-astrolabe-svg .aoc-layer-shell[data-aoc-dof-diff="4"] { transform: scale(0.968); }

.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-astro-mist,
.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-layer-shell:not(.aoc-astro-soul-base) {
  transform: scale(1.05);
}

.aoc-arena:not(.aoc-arena-has-expanded) .aoc-stage-wrap.is-astro-zoomed .aoc-astrolabe-svg > .aoc-astro-soul-base {
  transform: scale(1.015);
}

/* Circular disc hit zone (r=158) + interactive star / luminary / chord-anchor nodes */
.aoc-astrolabe-svg .aoc-astro-disc-hit {
  pointer-events: all;
}

.aoc-astrolabe-svg .aoc-astro-target {
  pointer-events: all;
  cursor: pointer;
  transition: opacity 160ms ease;
}

.aoc-astrolabe-svg .aoc-astro-node-kin {
  transform-box: view-box;
  transform-origin: 0px 0px;
  transition: transform 180ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-astro-focus-ring {
  transition: opacity 160ms ease;
}

.aoc-astrolabe-svg .aoc-astro-target:hover,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus {
  opacity: 1 !important;
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-astro-node-kin,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-astro-node-kin {
  transform: scale(1.52);
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-astro-focus-ring,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-astro-focus-ring {
  opacity: 0.92;
}

.aoc-astrolabe-svg .aoc-astro-target:hover .aoc-star-core,
.aoc-astrolabe-svg .aoc-astro-target.is-astro-focus .aoc-star-core {
  opacity: 0.98;
  fill: var(--aoc-accent);
}

/* Top-Portal Crisp Integer-Pixel Astrolabe Star & Luminary Tooltip (WebView2 sharp text, zero SVG text scaling) */
.aoc-astro-tip {
  position: fixed;
  z-index: 2147483285;
  top: 0;
  left: 0;
  display: none;
  flex-direction: column;
  gap: 4px;
  min-width: 172px;
  max-width: min(276px, calc(100vw - 20px));
  padding: 8px 11px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-flyout-bg, rgba(11, 15, 24, 0.96));
  color: var(--aoc-ink);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  pointer-events: none;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
  transform: none;
}

.aoc-theme-parchment .aoc-astro-tip,
#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-astro-tip {
  background: var(--aoc-flyout-bg, rgba(250, 244, 232, 0.988));
}

.aoc-astro-tip.aoc-tip-visible {
  display: flex;
  animation: aocFlyoutIn 130ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astro-tip-head {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 5px;
}

.aoc-astro-tip-icon {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-astro-hue, var(--aoc-accent));
  flex-shrink: 0;
}

.aoc-astro-tip-name {
  font-size: calc(12.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  line-height: 1.25;
}

.aoc-astro-tip-pill {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 999px;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  line-height: 1.35;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
}

.aoc-astro-tip-pill-active {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
}

.aoc-astro-tip-line {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.42;
  color: var(--aoc-ink-secondary);
}

.aoc-astro-tip-line strong {
  color: var(--aoc-ink);
  font-weight: 600;
}

/* Rack-Focus Awakening / Refocusing triggered only on depth transitions */
.aoc-astrolabe-svg .aoc-layer-shell.is-awakening {
  animation: aocLayerAwaken 720ms cubic-bezier(0.16, 1, 0.3, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell.is-refocusing {
  animation: aocLayerRefocus 560ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-layer-shell.is-awakening .aoc-draw-on-awaken {
  animation: aocRayDrawIn 640ms cubic-bezier(0.22, 1, 0.36, 1) both;
}

/* Centered Kinetic Cores (strictly isolated from static SVG coordinate transforms) */
.aoc-astrolabe-svg .aoc-astrolabe-dial,
.aoc-astrolabe-svg .aoc-astro-bezel,
.aoc-astrolabe-svg .aoc-star-orbit-ring,
.aoc-astrolabe-svg .aoc-bary-buffer-dashed,
.aoc-astrolabe-svg .aoc-astro-subl-ring-a,
.aoc-astrolabe-svg .aoc-astro-subl-ring-b,
.aoc-astrolabe-svg .aoc-astro-polar-ring,
.aoc-astrolabe-svg .aoc-harmonic-ripple,
.aoc-astrolabe-svg .aoc-apex-octagram-outer,
.aoc-astrolabe-svg .aoc-apex-octagram-inner,
.aoc-astrolabe-svg .aoc-kin-chords,
.aoc-astrolabe-svg .aoc-mist-orb-a,
.aoc-astrolabe-svg .aoc-mist-orb-b {
  transform-box: view-box;
  transform-origin: 180px 180px;
}

/* Rank -0.5: Deep Ether Mist (prime periods 17s / 23s) */
.aoc-astrolabe-svg .aoc-mist-orb-a {
  animation: aocMistDriftA 29s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-mist-orb-b {
  animation: aocMistDriftB 38s ease-in-out infinite alternate;
}

/* Rank 0: Precession Bezel & Damped Luminary Dial */
.aoc-astrolabe-svg .aoc-astro-bezel {
  animation: aocBezelPrecess 61s ease-in-out infinite alternate;
}

.aoc-astrolabe-svg .aoc-astrolabe-dial {
  transition: transform 980ms cubic-bezier(0.19, 1, 0.22, 1);
}

.aoc-astrolabe-svg .aoc-glyph-active .aoc-glyph-halo {
  transform-origin: 0px 0px;
  animation: aocGlyphHaloPulse 12.4s ease-in-out infinite;
}

/* Rank 1: 26-Star Orbit Drift, Staggered Star Twinkle & Anchor Ray Flow */
.aoc-astrolabe-svg .aoc-star-orbit-ring {
  animation: aocSpinSlow 148s linear infinite;
}

.aoc-astrolabe-svg .aoc-star-active {
  animation: aocStarTwinkle 10.3s ease-in-out infinite;
  animation-delay: var(--aoc-star-delay, 0s);
}

.aoc-astrolabe-svg .aoc-anchor-ray {
  animation: aocAnchorFlow 8.6s linear infinite;
}

/* Rank 2: Transmutation Twin Chords & Corner Silk Tethers */
.aoc-astrolabe-svg .aoc-chord-strand-sub {
  animation: aocSubStrandBreathe 9.1s ease-in-out infinite;
}

.aoc-stage-svg .aoc-tether {
  stroke-width: 0.85;
  stroke-dasharray: 2 5;
  opacity: 0.16;
  transition: opacity 380ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-stage-svg .aoc-tether.aoc-tether-active {
  stroke-width: 1.05;
  stroke-dasharray: none;
  opacity: 0.72;
  animation: aocTetherPulse 7.6s ease-in-out infinite;
}

/* Rank 3: Smooth Barycenter Carrier, Buffer Ring & Seals */
.aoc-astrolabe-svg .aoc-bary-carrier {
  transition: transform 620ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-astrolabe-svg .aoc-bary-halo {
  transform-origin: 0px 0px;
  animation: aocBaryHaloBreathe 7.2s ease-in-out infinite;
}

.aoc-astrolabe-svg .aoc-bary-buffer-dashed {
  animation: aocSpinReverse 71s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-a {
  animation: aocSpinSlow 61s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-subl-ring-b {
  animation: aocSpinReverse 48s linear infinite;
}

.aoc-astrolabe-svg .aoc-astro-polar-ring {
  animation: aocSpinReverse 38s linear infinite;
}

/* Rank 4: Octagram Escapement Lock & Razor-Sharp Discipline Soul */
.aoc-astrolabe-svg .aoc-apex-octagram-outer {
  animation: aocOctagramEscapement 19s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}

.aoc-astrolabe-svg .aoc-apex-octagram-inner {
  animation: aocOctagramEscapementRev 19s cubic-bezier(0.37, 0, 0.63, 1) infinite alternate;
}

.aoc-astrolabe-svg .aoc-astro-watermark-kin {
  animation: aocSoulPoise 10.7s ease-in-out infinite;
}

/* State: HARMONIC - Golden Mercury Resonance Ripples */
.aoc-astrolabe-svg .aoc-harmonic-ripple {
  opacity: 0;
  pointer-events: none;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-harmonic-ripple {
  animation: aocHarmonicRipple 8.8s cubic-bezier(0.22, 0.61, 0.36, 1) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-harmonic-ripple.aoc-ripple-2 {
  animation-delay: -2.6s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="harmonic"] .aoc-bary-halo {
  animation: aocHarmonicCoreBreathe 8.8s ease-in-out infinite;
}

/* State: POLARIZED - Ratchet Escapement Lock */
.aoc-astrolabe-svg[data-aoc-stage-state="polarized"] .aoc-astro-polar-ring {
  animation: aocPolarRatchet 31s steps(24, end) infinite;
}

/* State: CLASH - Taut Silence + Asymmetric Shear Micro-Tremor + Broken Arc */
.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-kin-chords {
  animation: aocClashShear 6.3s linear infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-chord-strand-main {
  animation: aocClashArcSnap 5.2s steps(2, end) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"] .aoc-chord-strand-sub {
  animation: aocClashArcSnapSub 4.1s steps(3, end) infinite;
}

.aoc-astrolabe-svg[data-aoc-stage-state="clash"][data-aoc-volatility="4"] .aoc-apex-octagram-outer,
.aoc-astrolabe-svg[data-aoc-stage-state="clash"][data-aoc-volatility="5"] .aoc-apex-octagram-outer {
  animation: aocClashCrownTension 7.4s linear infinite;
}

/* State: INVERTED - Cold Eclipse Stasis */
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-astro-bezel,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-star-orbit-ring,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-bary-buffer-dashed {
  animation-duration: 140s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-mist-orb-a,
.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-mist-orb-b {
  animation-duration: 47s;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-astro-watermark-kin {
  animation: none;
}

.aoc-astrolabe-svg[data-aoc-stage-state="inverted"] .aoc-eclipse-corona {
  transform-origin: 0px 0px;
  animation: aocEclipseCorona 14.5s ease-in-out infinite;
}

@keyframes aocLayerAwaken {
  0%   { opacity: 0.14; transform: scale(1.042) rotate(3.2deg); }
  58%  { opacity: 1;    transform: scale(0.996) rotate(-0.35deg); }
  100% { opacity: 1;    transform: scale(1) rotate(0deg); }
}

@keyframes aocLayerRefocus {
  0%   { transform: scale(0.982); }
  100% { transform: scale(1); }
}

@keyframes aocRayDrawIn {
  0%   { stroke-dashoffset: 100; opacity: 0.2; }
  100% { stroke-dashoffset: 0;   opacity: 1; }
}

@keyframes aocMistDriftA {
  0%   { transform: translate(-5px, -3px) scale(0.97); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: translate(0.5px, 1px) scale(1.005); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: translate(6px, 5px) scale(1.04); }
}

@keyframes aocMistDriftB {
  0%   { transform: translate(6px, 4px) scale(1.03); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: translate(0px, -0.5px) scale(0.995); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: translate(-6px, -5px) scale(0.96); }
}

@keyframes aocBezelPrecess {
  0%   { transform: rotate(-2.2deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(2.2deg); }
}

@keyframes aocGlyphHaloPulse {
  0%, 100% { opacity: 0.14; transform: scale(0.92); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.30; transform: scale(1.08); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocStarTwinkle {
  0%, 100% { opacity: 0.72; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 1; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAnchorFlow {
  from { stroke-dashoffset: 24; }
  to   { stroke-dashoffset: 0; }
}

@keyframes aocSubStrandBreathe {
  0%, 100% { opacity: 0.34; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.64; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocTetherPulse {
  0%, 100% { opacity: 0.56; animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.86; animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocBaryHaloBreathe {
  0%, 100% { opacity: 0.16; transform: scale(0.90); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.32; transform: scale(1.12); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocOctagramEscapement {
  0%   { transform: rotate(-1.6deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(1.6deg); }
}

@keyframes aocOctagramEscapementRev {
  0%   { transform: rotate(1.4deg); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%  { transform: rotate(0deg); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
  100% { transform: rotate(-1.4deg); }
}

@keyframes aocSoulPoise {
  0%, 100% { transform: translateY(1px); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { transform: translateY(-1.5px); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocHarmonicRipple {
  0%   { opacity: 0.54; transform: scale(1); }
  100% { opacity: 0;    transform: scale(2.85); }
}

@keyframes aocHarmonicCoreBreathe {
  0%, 100% { opacity: 0.20; transform: scale(0.94); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.42; transform: scale(1.22); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAuraHarmonic {
  0%, 100% { opacity: 0.44; transform: scale(0.97); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.78; transform: scale(1.06); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocPolarRatchet {
  from { transform: rotate(360deg); }
  to   { transform: rotate(0deg); }
}

@keyframes aocClashShear {
  0%, 76%, 100% { transform: translate(1.2px, -0.8px); }
  79%           { transform: translate(-1.6px, 1.1px); }
  83%           { transform: translate(1.9px, -1.3px); }
  87%           { transform: translate(-0.9px, -0.6px); }
  91%           { transform: translate(1.4px, -0.9px); }
}

@keyframes aocClashArcSnap {
  0%, 74%, 100% { stroke-dashoffset: 0;   opacity: 0.94; }
  78%           { stroke-dashoffset: -14; opacity: 0.42; }
  84%           { stroke-dashoffset: -28; opacity: 1; }
}

@keyframes aocClashArcSnapSub {
  0%, 68%, 100% { stroke-dashoffset: 0;  opacity: 0.48; }
  74%           { stroke-dashoffset: 19; opacity: 0.88; }
  82%           { stroke-dashoffset: 38; opacity: 0.22; }
}

@keyframes aocClashCrownTension {
  0%, 82%, 100% { transform: rotate(0deg); }
  85%           { transform: rotate(-1.4deg); }
  89%           { transform: rotate(1.1deg); }
}

@keyframes aocAuraClashPulse {
  0%, 72%, 100% { opacity: 0.38; transform: scale(0.97); }
  80%           { opacity: 0.82; transform: scale(1.05); }
  88%           { opacity: 0.52; transform: scale(0.99); }
}

@keyframes aocEclipseCorona {
  0%, 100% { opacity: 0.34; transform: translate(-0.7px, 0.5px) scale(0.96); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.72; transform: translate(0.7px, -0.5px) scale(1.06); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

@keyframes aocAuraEclipse {
  0%, 100% { opacity: 0.18; transform: scale(0.94); animation-timing-function: cubic-bezier(0.33, 1, 0.68, 1); }
  50%      { opacity: 0.30; transform: scale(0.99); animation-timing-function: cubic-bezier(0.32, 0, 0.67, 0); }
}

/* Stage Footer Tray: Status Pill + Modern Alchemy Solvent Switch */
.aoc-stage-tray {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  /* Keep solvent and sensory capsule on one baseline: longer drop text must not reflow the arena */
  flex-wrap: nowrap;
  min-height: 28px;
  margin-top: -2px;
}

.aoc-stage-caption {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 28px;
  padding: 0 10px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  min-width: 0;
  max-width: min(440px, calc(100% - 130px));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
  box-sizing: border-box;
}

.aoc-vessel-dot {
  width: 8px;
  height: 8px;
  border-radius: 999px;
  background: var(--aoc-vessel-hue);
  box-shadow: 0 0 8px var(--aoc-vessel-hue);
  flex-shrink: 0;
}

/* Modern Animated Dual-Pole Solvent Switch (Water Aqua <-> Oil Oleum) */
.aoc-solvent-switch {
  position: relative;
  display: inline-grid;
  grid-template-columns: 64px 64px;
  align-items: center;
  width: 132px;
  height: 28px;
  padding: 2px;
  margin: 0;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  cursor: pointer;
  user-select: none;
  font-family: inherit;
  box-sizing: border-box;
  transition: border-color 220ms ease, box-shadow 220ms ease;
}

.aoc-solvent-switch.aoc-hidden {
  display: none;
}

.aoc-solvent-switch:hover {
  border-color: var(--aoc-accent);
}

.aoc-solvent-switch:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-solvent-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 62px;
  height: 22px;
  border-radius: 999px;
  border: 1px solid rgba(114, 196, 214, 0.56);
  background: linear-gradient(180deg, rgba(96, 174, 194, 0.32), rgba(62, 130, 150, 0.22));
  box-shadow: 0 1px 8px rgba(88, 176, 196, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.22);
  transform: translateX(0px);
  transition: transform 250ms cubic-bezier(0.22, 1, 0.36, 1), background 240ms ease, border-color 240ms ease, box-shadow 240ms ease;
  pointer-events: none;
  z-index: 0;
}

.aoc-solvent-switch.is-oil .aoc-solvent-thumb,
.aoc-solvent-switch[aria-checked="true"] .aoc-solvent-thumb {
  transform: translateX(64px);
  border-color: rgba(226, 172, 90, 0.66);
  background: linear-gradient(180deg, rgba(214, 152, 66, 0.34), rgba(164, 108, 38, 0.24));
  box-shadow: 0 1px 9px rgba(214, 152, 66, 0.32), inset 0 1px 0 rgba(255, 240, 200, 0.25);
}

.aoc-solvent-opt {
  position: relative;
  z-index: 1;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 3px;
  font-size: 11px;
  font-weight: 600;
  color: var(--aoc-ink-muted);
  transition: color 200ms ease;
  white-space: nowrap;
}

.aoc-solvent-switch:not(.is-oil) .aoc-solvent-water {
  color: #bceaf5;
}

.aoc-solvent-switch.is-oil .aoc-solvent-oil {
  color: #f6d59e;
}

.aoc-theme-parchment .aoc-solvent-switch:not(.is-oil) .aoc-solvent-water {
  color: #164e5e;
}

.aoc-theme-parchment .aoc-solvent-switch.is-oil .aoc-solvent-oil {
  color: #7c4c12;
}

/* Floating Orbital Star-Orbs + Modern Translucent Stage Expansion */
@keyframes aocOrbPanelIn {
  0% {
    opacity: 0;
    transform: translateY(10px);
  }
  100% {
    opacity: 1;
    transform: translateY(0);
  }
}

.aoc-slot-orb {
  position: absolute;
  z-index: 5;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 0;
  margin: 0;
  border: none;
  background: transparent;
  color: var(--aoc-ink);
  cursor: pointer;
  outline: none;
  transition: opacity 220ms ease, transform 240ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-slot-orb[data-aoc-corner="tl"] { top: 14px; left: 22px; }
.aoc-slot-orb[data-aoc-corner="tr"] { top: 14px; right: 22px; }
.aoc-slot-orb[data-aoc-corner="bl"] { bottom: 14px; left: 22px; }
.aoc-slot-orb[data-aoc-corner="br"] { bottom: 14px; right: 22px; }

.aoc-arena-has-expanded .aoc-slot-orb {
  opacity: 0.22;
  pointer-events: none;
}

.aoc-orb-sphere {
  position: relative;
  width: 60px;
  height: 60px;
  border-radius: 999px;
  border: 1px dashed var(--aoc-border-strong);
  background: radial-gradient(circle at 32% 28%, rgba(34, 42, 62, 0.92), rgba(12, 16, 26, 0.90) 70%);
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.16), 0 8px 20px rgba(0, 0, 0, 0.36);
  display: flex;
  align-items: center;
  justify-content: center;
  transition: border-color 180ms ease, box-shadow 220ms ease, background 220ms ease;
}

.aoc-theme-parchment .aoc-orb-sphere {
  background: radial-gradient(circle at 32% 28%, rgba(255, 253, 247, 0.96), rgba(235, 224, 204, 0.93) 72%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.88), 0 6px 16px rgba(68, 46, 20, 0.16);
}

.aoc-slot-orb.aoc-slot-filled .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-border-strong);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.18), 0 0 18px rgba(212, 169, 98, 0.16), 0 8px 22px rgba(0, 0, 0, 0.36);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="sulfur"] .aoc-orb-sphere {
  border-color: rgba(232, 134, 84, 0.65);
  box-shadow: inset 0 1px 0 rgba(255, 220, 190, 0.22), 0 0 20px rgba(226, 118, 66, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="mercury"] .aoc-orb-sphere {
  border-color: rgba(114, 202, 214, 0.65);
  box-shadow: inset 0 1px 0 rgba(210, 248, 255, 0.22), 0 0 20px rgba(96, 188, 204, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-slot-orb.aoc-slot-filled[data-aoc-prima="salt"] .aoc-orb-sphere {
  border-color: rgba(178, 158, 226, 0.65);
  box-shadow: inset 0 1px 0 rgba(236, 226, 255, 0.22), 0 0 20px rgba(154, 132, 212, 0.24), 0 8px 22px rgba(0, 0, 0, 0.34);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled .aoc-orb-sphere {
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.90), 0 0 16px rgba(156, 99, 36, 0.16), 0 6px 16px rgba(68, 46, 20, 0.16);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="sulfur"] .aoc-orb-sphere {
  border-color: rgba(181, 77, 30, 0.56);
  box-shadow: inset 0 1px 0 rgba(255, 250, 242, 0.90), 0 0 16px rgba(181, 77, 30, 0.18), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="mercury"] .aoc-orb-sphere {
  border-color: rgba(26, 109, 122, 0.52);
  box-shadow: inset 0 1px 0 rgba(248, 254, 255, 0.90), 0 0 16px rgba(26, 109, 122, 0.17), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-theme-parchment .aoc-slot-orb.aoc-slot-filled[data-aoc-prima="salt"] .aoc-orb-sphere {
  border-color: rgba(91, 67, 148, 0.50);
  box-shadow: inset 0 1px 0 rgba(252, 249, 255, 0.90), 0 0 16px rgba(91, 67, 148, 0.17), 0 6px 16px rgba(68, 46, 20, 0.15);
}

.aoc-slot-orb:hover .aoc-orb-sphere,
.aoc-slot-orb:focus-visible .aoc-orb-sphere,
.aoc-slot-orb.aoc-slot-dragover .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 3px var(--aoc-accent-soft), 0 0 24px rgba(212, 169, 98, 0.32), 0 10px 24px rgba(0, 0, 0, 0.38);
}

.aoc-theme-parchment .aoc-slot-orb:hover .aoc-orb-sphere,
.aoc-theme-parchment .aoc-slot-orb:focus-visible .aoc-orb-sphere,
.aoc-theme-parchment .aoc-slot-orb.aoc-slot-dragover .aoc-orb-sphere {
  box-shadow: 0 0 0 3px var(--aoc-accent-soft), 0 0 18px rgba(134, 79, 36, 0.22), 0 8px 18px rgba(68, 46, 20, 0.18);
}

.aoc-slot-orb.aoc-slot-target .aoc-orb-sphere {
  border-style: solid;
  border-color: var(--aoc-accent);
}

.aoc-orb-plus {
  color: var(--aoc-ink-muted);
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.aoc-orb-glyph {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-ink);
}

.aoc-orb-glyph[data-aoc-prima="sulfur"] { color: #f2a274; }
.aoc-orb-glyph[data-aoc-prima="mercury"] { color: #8be0ec; }
.aoc-orb-glyph[data-aoc-prima="salt"] { color: #c8b6f2; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="sulfur"] { color: #b54d1e; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="mercury"] { color: #1a6d7a; }
.aoc-theme-parchment .aoc-orb-glyph[data-aoc-prima="salt"] { color: #5b4394; }

.aoc-orb-cluster {
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 3px;
  max-width: 44px;
}

.aoc-orb-count {
  position: absolute;
  top: -3px;
  right: -3px;
  min-width: 19px;
  height: 19px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
  font-size: 10.5px;
  font-weight: 700;
  line-height: 19px;
  text-align: center;
  box-shadow: 0 2px 6px rgba(0, 0, 0, 0.38);
}

.aoc-orb-req-dot {
  position: absolute;
  top: 4px;
  right: 5px;
  width: 6px;
  height: 6px;
  border-radius: 999px;
  background: var(--aoc-accent);
  opacity: 0.78;
}

.aoc-orb-label {
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  letter-spacing: 0.04em;
  color: var(--aoc-ink-secondary);
  padding: 1px 7px;
  border-radius: 999px;
  background: rgba(10, 14, 22, 0.86);
  border: 1px solid rgba(255, 255, 255, 0.14);
  white-space: nowrap;
}

.aoc-theme-parchment .aoc-orb-label {
  background: rgba(246, 240, 228, 0.94);
  border-color: rgba(124, 92, 48, 0.28);
}

/* Expanded Frosted Stage Panel (crisp readable foreground over veiled Astrolabe silhouette) */
.aoc-slot-stage-panel {
  position: absolute;
  inset: 6px 8px;
  z-index: 12;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 11px 13px;
  border-radius: 16px;
  border: 1px solid rgba(212, 169, 98, 0.38);
  background: rgba(11, 15, 24, 0.84);
  backdrop-filter: blur(10px) saturate(115%);
  -webkit-backdrop-filter: blur(10px) saturate(115%);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 12px 30px rgba(0, 0, 0, 0.38);
}

.aoc-slot-stage-panel.aoc-panel-entering {
  animation: aocOrbPanelIn 220ms cubic-bezier(0.22, 1, 0.36, 1) forwards;
}

.aoc-theme-parchment .aoc-slot-stage-panel {
  border-color: rgba(124, 92, 48, 0.36);
  background: rgba(248, 242, 230, 0.90);
  box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.84), 0 10px 26px rgba(68, 46, 20, 0.18);
}

.aoc-slot-stage-panel.aoc-slot-dragover {
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft), 0 16px 38px rgba(0, 0, 0, 0.44);
}

.aoc-orb-panel-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-shrink: 0;
}

.aoc-orb-panel-tabs {
  display: flex;
  align-items: center;
  gap: 4px;
  flex-wrap: wrap;
  min-width: 0;
}

.aoc-orb-panel-tab {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  height: 27px;
  padding: 0 9px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: rgba(16, 21, 34, 0.76);
  color: var(--aoc-ink-secondary);
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  transition: border-color 160ms ease, background 160ms ease, color 160ms ease;
}

.aoc-theme-parchment .aoc-orb-panel-tab {
  background: rgba(255, 252, 245, 0.82);
}

.aoc-orb-panel-tab:hover {
  border-color: var(--aoc-border-strong);
  color: var(--aoc-ink);
}

.aoc-orb-panel-tab.aoc-active {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-ink);
}

.aoc-orb-tab-num {
  min-width: 15px;
  height: 15px;
  padding: 0 4px;
  border-radius: 999px;
  background: var(--aoc-pill-num-bg);
  font-size: 10px;
  line-height: 15px;
  text-align: center;
}

.aoc-orb-panel-actions {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  flex-shrink: 0;
}

.aoc-orb-panel-body {
  flex: 1 1 auto;
  min-height: 0;
  overflow-y: auto;
  display: flex;
  flex-direction: column;
  justify-content: center;
}

.aoc-orb-panel-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-orb-item-row {
  display: flex;
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 9px 11px;
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 21, 34, 0.86);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.aoc-theme-parchment .aoc-orb-item-row {
  border-color: rgba(124, 92, 48, 0.28);
  background: rgba(255, 252, 245, 0.92);
}

.aoc-orb-item-main {
  flex: 1 1 auto;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 3px;
}

.aoc-orb-item-head {
  display: flex;
  align-items: center;
  gap: 6px;
  flex-wrap: wrap;
}

.aoc-orb-item-row .aoc-slot-item-name {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-orb-item-sub {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-muted);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-orb-panel-empty {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 7px;
  padding: 20px 14px;
  text-align: center;
}

.aoc-orb-panel-empty-icon {
  width: 38px;
  height: 38px;
  border-radius: 999px;
  border: 1px dashed var(--aoc-border-strong);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  color: var(--aoc-accent);
}

.aoc-orb-panel-empty-title {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-orb-panel-foot {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding-top: 8px;
  border-top: 1px solid var(--aoc-border);
  flex-shrink: 0;
}

@media (prefers-reduced-motion: reduce) {
  .aoc-slot-stage-panel {
    animation: none;
  }
}

.aoc-slot-items-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
  max-height: 124px;
  overflow-y: auto;
}

.aoc-slot-chip {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 5px 6px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  min-width: 0;
}

.aoc-slot-chip.aoc-orb-item-row {
  flex-direction: row;
  align-items: center;
  gap: 10px;
  padding: 8px 11px;
  border-radius: 11px;
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 21, 34, 0.86);
  backdrop-filter: blur(8px);
  -webkit-backdrop-filter: blur(8px);
}

.aoc-theme-parchment .aoc-slot-chip.aoc-orb-item-row {
  border-color: rgba(124, 92, 48, 0.28);
  background: rgba(255, 252, 245, 0.92);
}

.aoc-slot-chip-top {
  display: flex;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-slot-chip-top .aoc-thumb-sm {
  width: 20px;
  height: 20px;
  flex-shrink: 0;
}

.aoc-slot-chip-top .aoc-slot-item-name {
  flex: 1 1 auto;
  min-width: 0;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-chip-bottom {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 4px;
  min-width: 0;
}

.aoc-slot-filled-body {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
}

.aoc-slot-meta {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-slot-item-name {
  font-weight: 700;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-slot-sub {
  display: flex;
  align-items: center;
  gap: 3px;
  flex-wrap: wrap;
}

.aoc-slot-qty-ctrl {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  flex-shrink: 0;
}

.aoc-slot-mini-btn {
  width: 18px;
  height: 18px;
  padding: 0;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-btn-bg);
  color: var(--aoc-ink-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  font-size: 11px;
  line-height: 1;
  cursor: pointer;
}

.aoc-slot-mini-btn:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-ink);
}

.aoc-slot-qty-num {
  min-width: 16px;
  text-align: center;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

/* v0.4.0 Sky Window Switch, Credentials Pill, Polarization Banner & Volatility Meter */
.aoc-sky-window-btn {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 28px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-btn-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  cursor: pointer;
  white-space: nowrap;
}

.aoc-sky-window-btn.is-open {
  border-color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
  color: var(--aoc-ink);
}

.aoc-cred-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  height: 26px;
  max-width: 132px;
  padding: 0 8px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-polar-banner {
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  border-radius: 8px;
  border: 1px solid rgba(226, 152, 74, 0.45);
  background: rgba(226, 152, 74, 0.12);
  color: var(--aoc-ink);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.35;
}

.aoc-vol-meter {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  padding: 5px 7px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  white-space: nowrap;
}

.aoc-vol-meter > span {
  white-space: nowrap;
}

.aoc-vol-dots {
  display: inline-flex;
  align-items: center;
  gap: 3px;
}

.aoc-vol-dot {
  width: 7px;
  height: 7px;
  border-radius: 999px;
  background: var(--aoc-border-strong);
}

.aoc-vol-dot.is-lit { background: var(--aoc-accent); }
.aoc-vol-dot.is-hot { background: var(--aoc-bad); }

.aoc-grimoire-tabs {
  display: inline-flex;
  gap: 4px;
}

.aoc-prof-tag {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 1px 5px;
  border-radius: 4px;
  border: 1px solid var(--aoc-border);
  background: rgba(212, 165, 106, 0.12);
  color: var(--aoc-accent);
  font-size: 10px;
  font-weight: 700;
}

/* Structured 2-Row Target Control Deck under Arena:
   Row 1: [ 半成品|成品 ] + [ 造物名称输入框 | (o ) 自拟 ] + [ 清空全槽 ]
   Row 2: [ 品质基准DC ] + [ 数量 ] + [ (o ) 图纸 ] + (右侧) [ 图纸/秘方手札 ] */
.aoc-target-bar {
  display: flex;
  align-items: center;
  gap: 5px 6px;
  flex-wrap: wrap;
  padding: 6px 9px;
  border-radius: 10px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  flex-shrink: 0;
}

.aoc-target-bar > * {
  margin: 0 !important;
  align-self: center;
}

.aoc-target-bar > [data-aoc-role="tier-toggle"] {
  order: 1;
}

.aoc-target-bar > .aoc-target-name-wrap {
  order: 2;
}

.aoc-target-bar > [data-aoc-action="clear-all-slots"] {
  order: 3;
  width: 30px;
  height: 30px;
  min-height: 30px;
  padding: 0;
  flex-shrink: 0;
}

.aoc-target-bar::before {
  content: '';
  order: 4;
  flex: 0 0 100%;
  height: 0;
}

.aoc-target-bar > .aoc-target-quality-wrap {
  order: 5;
}

.aoc-target-bar > .aoc-target-qty-wrap {
  order: 6;
}

.aoc-target-bar > .aoc-blueprint-toggle {
  order: 7;
}

.aoc-target-bar > [data-aoc-role="bp-pill-slot"] {
  order: 8;
  margin-left: auto;
}

.aoc-tier-pill {
  display: inline-flex;
  align-items: center;
  height: 30px;
  padding: 2px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  box-sizing: border-box;
  flex-shrink: 0;
}

.aoc-tier-pill button {
  height: 24px;
  padding: 0 8px;
  margin: 0;
  border: none;
  border-radius: 5px;
  background: transparent;
  color: var(--aoc-ink-muted);
  font-family: inherit;
  font-size: 11px;
  font-weight: 600;
  cursor: pointer;
}

.aoc-tier-pill button.aoc-active {
  background: var(--aoc-accent);
  color: var(--aoc-accent-contrast);
}

.aoc-target-name-wrap {
  display: inline-flex;
  align-items: stretch;
  flex: 1 1 200px;
  min-width: 0;
  height: 30px;
}

.aoc-target-name-wrap > .aoc-input {
  flex: 1 1 auto;
  min-width: 0;
  height: 30px;
  min-height: 30px;
  border-radius: 7px 0 0 7px;
  transition: background 180ms ease, border-color 180ms ease, color 180ms ease;
}

.aoc-target-name-wrap > .aoc-input:focus {
  position: relative;
  z-index: 1;
}

.aoc-target-name-wrap.is-auto-name > .aoc-input,
.aoc-input.aoc-input-auto-name {
  background: var(--aoc-accent-soft);
  border-color: var(--aoc-border-strong);
  color: var(--aoc-accent);
  font-weight: 600;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  cursor: default;
}

.aoc-switch.aoc-autoname-toggle {
  flex: 0 0 auto;
  height: 30px;
  min-height: 30px;
  gap: 5px;
  padding: 0 8px 0 7px;
  border: 1px solid var(--aoc-border);
  border-left: none;
  border-radius: 0 7px 7px 0;
  background: var(--aoc-tube-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  transition: background 180ms ease, border-color 180ms ease, color 160ms ease;
}

.aoc-switch.aoc-autoname-toggle:hover {
  background: var(--aoc-card-hover-bg);
}

.aoc-switch.aoc-autoname-toggle .aoc-switch-track {
  width: 30px;
  height: 16px;
}

.aoc-switch.aoc-autoname-toggle .aoc-switch-thumb {
  top: 1px;
  left: 1px;
  width: 12px;
  height: 12px;
}

.aoc-switch.aoc-autoname-toggle.is-on,
.aoc-switch.aoc-autoname-toggle[aria-checked="true"] {
  border-color: var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
}

.aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
.aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
  transform: translateX(14px);
}

.aoc-target-quality-wrap {
  display: inline-flex;
  align-items: center;
  width: 114px;
  height: 30px;
}

.aoc-target-qty-wrap {
  display: inline-flex;
  align-items: center;
  width: 58px;
  height: 30px;
}

.aoc-target-bar [data-aoc-role="bp-pill-slot"] {
  display: inline-flex;
  align-items: center;
}

.aoc-target-bar [data-aoc-role="bp-pill-slot"]:empty {
  display: none;
}

.aoc-switch {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  height: 30px;
  min-height: 30px;
  margin: 0;
  padding: 0 4px;
  border: 1px solid transparent;
  border-radius: 8px;
  background: transparent;
  color: var(--aoc-ink-secondary);
  font-family: inherit;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  cursor: pointer;
  white-space: nowrap;
  user-select: none;
  box-sizing: border-box;
  transition: color 160ms ease;
}

.aoc-switch:hover {
  color: var(--aoc-ink);
}

.aoc-switch:focus-visible {
  outline: 2px solid var(--aoc-accent);
  outline-offset: 2px;
}

.aoc-switch-track {
  position: relative;
  display: inline-block;
  width: 36px;
  height: 20px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  flex-shrink: 0;
  transition: background 200ms ease, border-color 200ms ease, box-shadow 200ms ease;
}

.aoc-switch-thumb {
  position: absolute;
  top: 2px;
  left: 2px;
  width: 14px;
  height: 14px;
  border-radius: 999px;
  background: var(--aoc-ink-secondary);
  box-shadow: 0 1px 3px rgba(0, 0, 0, 0.34);
  transition: transform 200ms cubic-bezier(0.22, 1, 0.36, 1), background 200ms ease, box-shadow 200ms ease;
}

.aoc-theme-parchment .aoc-switch:not(.is-on):not([aria-checked="true"]) .aoc-switch-thumb {
  background: #fffdf8;
  box-shadow: 0 1px 2px rgba(68, 46, 20, 0.28), 0 0 0 1px rgba(122, 92, 56, 0.28);
}

.aoc-switch.is-on .aoc-switch-track,
.aoc-switch[aria-checked="true"] .aoc-switch-track {
  background: var(--aoc-accent);
  border-color: var(--aoc-accent);
  box-shadow: var(--aoc-accent-glow), inset 0 1px 1px rgba(255, 255, 255, 0.28);
}

.aoc-switch.is-on .aoc-switch-thumb,
.aoc-switch[aria-checked="true"] .aoc-switch-thumb {
  transform: translateX(16px);
  background: #fffaf0;
  box-shadow: 0 1px 4px rgba(0, 0, 0, 0.42), 0 0 6px rgba(255, 248, 226, 0.65);
}

.aoc-switch.is-on .aoc-switch-label,
.aoc-switch[aria-checked="true"] .aoc-switch-label {
  color: var(--aoc-accent);
  font-weight: 700;
}

.aoc-warnings-row {
  position: absolute;
  left: 96px;
  right: 96px;
  top: 68px;
  z-index: 9;
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 5px;
  max-height: 58px;
  overflow-y: auto;
  pointer-events: none;
}

.aoc-warnings-row > * {
  pointer-events: none;
  backdrop-filter: blur(10px);
  -webkit-backdrop-filter: blur(10px);
  box-shadow: var(--aoc-shadow-float);
}

.aoc-warnings-row:empty {
  display: none;
}

.aoc-alert {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  padding: 4px 9px;
  border-radius: 7px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  border: 1px solid var(--aoc-warn-border);
  background: var(--aoc-warn-soft);
  color: var(--aoc-warn);
}

.aoc-alert-danger {
  border-color: var(--aoc-danger-border);
  background: var(--aoc-danger-soft);
  color: var(--aoc-danger);
}

/* Right Column: Vertical TriPrima Glass Liquid Tubes */
.aoc-col-preview {
  border-left: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  padding: 10px 10px 8px;
  display: flex;
  flex-direction: column;
  justify-content: space-between;
  gap: 10px;
  overflow-y: auto;
}

.aoc-preview-head {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.aoc-preview-head-main {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  text-align: center;
}

.aoc-preview-title {
  font-size: 11px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  display: inline-flex;
  align-items: center;
  gap: 4px;
  white-space: nowrap;
}

.aoc-gauges-rail {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-items: start;
  padding: 6px 2px;
}

.aoc-gauge-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  min-width: 0;
}

.aoc-gauge-val {
  font-size: 10px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  min-height: 14px;
  font-variant-numeric: tabular-nums;
}

.aoc-gauge-tube {
  position: relative;
  width: 22px;
  height: 142px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  box-shadow: var(--aoc-inset-track-shadow), var(--aoc-rim-highlight);
  overflow: hidden;
}

.aoc-gauge-liquid {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border-radius: 999px;
  transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1), filter 320ms ease;
}

.aoc-gauge-liquid.aoc-liq-s {
  background: linear-gradient(180deg, #efb086 0%, var(--aoc-prima-s) 45%, #8f3f1c 100%);
  box-shadow: 0 0 12px var(--aoc-prima-s-glow);
}
.aoc-gauge-liquid.aoc-liq-m {
  background: linear-gradient(180deg, #a6dde6 0%, var(--aoc-prima-m) 45%, #376e78 100%);
  box-shadow: 0 0 12px var(--aoc-prima-m-glow);
}
.aoc-gauge-liquid.aoc-liq-l {
  background: linear-gradient(180deg, #cdc3e6 0%, var(--aoc-prima-l) 45%, #5c507a 100%);
  box-shadow: 0 0 12px var(--aoc-prima-l-glow);
}

[data-aoc-preview-mode="blackbox"] .aoc-gauge-liquid {
  filter: blur(1.4px);
  opacity: 0.84;
}

.aoc-gauge-golden-band {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 25%;
  height: 25%;
  border-top: 1px dashed var(--aoc-good);
  border-bottom: 1px dashed var(--aoc-good);
  background: rgba(110, 196, 144, 0.16);
  pointer-events: none;
}

.aoc-gauge-meta {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-width: 0;
  width: 100%;
}

.aoc-gauge-label {
  display: inline-flex;
  align-items: center;
  gap: 2px;
  font-size: 11px;
  font-weight: 700;
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
}

.aoc-gauge-sub {
  font-size: 9.5px;
  line-height: 1.2;
  color: var(--aoc-ink-muted);
  text-align: center;
  overflow-wrap: anywhere;
}
.aoc-thermo-wrap {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.aoc-thermo-bar {
  width: 100%;
  height: 6px;
  border-radius: 999px;
  background: var(--aoc-tube-bg);
  border: 1px solid var(--aoc-border);
  overflow: hidden;
}

.aoc-thermo-fill {
  height: 100%;
  border-radius: 999px;
  background: var(--aoc-vessel-hue);
  transition: width 320ms ease;
}

.aoc-fragment-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 4px;
}

.aoc-fragment {
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-card-bg);
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.06em;
  color: var(--aoc-ink-secondary);
}

.aoc-open-bonus-card {
  padding: 7px 6px;
  border-radius: 9px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-accent-soft);
  text-align: center;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.aoc-bonus-big {
  font-size: calc(14px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-accent);
  font-variant-numeric: tabular-nums;
}

.aoc-bonus-sub {
  font-size: 10px;
  color: var(--aoc-ink-secondary);
  line-height: 1.3;
}

/* Floating Popover Cards (Sky Detail & Preprocess Workshop) */
.aoc-popover {
  position: absolute;
  z-index: 20;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  padding: 12px 14px;
  display: none;
  flex-direction: column;
  gap: 8px;
  animation: aocPopoverIn 180ms ease;
}

.aoc-popover.aoc-visible {
  display: flex;
}

.aoc-sky-popover {
  top: 54px;
  left: 250px;
  width: min(360px, calc(100% - 24px));
}

.aoc-settings-popover {
  top: 54px;
  right: 14px;
  width: min(408px, calc(100% - 24px));
  max-height: calc(100vh - 76px);
  overflow-y: auto;
  overscroll-behavior: contain;
  z-index: 32;
}

.aoc-settings-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  flex-wrap: wrap;
}

.aoc-settings-label {
  color: var(--aoc-ink-secondary);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
}

.aoc-scale-stepper {
  display: inline-flex;
  align-items: center;
  gap: 4px;
}

.aoc-scale-value {
  min-width: 48px;
  text-align: center;
  color: var(--aoc-accent);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 700;
}

.aoc-settings-divider {
  height: 1px;
  background: var(--aoc-border);
  margin: 2px 0;
}

.aoc-settings-hint {
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.45;
}

.aoc-version-card {
  border: 1px solid var(--aoc-border);
  border-radius: 10px;
  padding: 10px;
  background: linear-gradient(135deg, var(--aoc-card-bg), transparent);
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.aoc-version-head {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 8px;
}

.aoc-version-kicker {
  display: block;
  color: var(--aoc-ink-muted);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.2;
  letter-spacing: 0.16em;
}

.aoc-version-number {
  margin-top: 3px;
  color: var(--aoc-ink);
  font-family: Georgia, "Times New Roman", serif;
  font-size: calc(26px * var(--aoc-font-scale, 1));
  font-weight: 400;
  line-height: 1;
  letter-spacing: 0.02em;
  font-variant-numeric: lining-nums tabular-nums;
}

.aoc-version-number > span {
  margin-right: 3px;
  color: var(--aoc-accent);
  font-size: 0.48em;
  vertical-align: 0.28em;
}

.aoc-version-meta {
  display: block;
  margin-top: 4px;
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
}

.aoc-version-badge {
  flex: 0 0 auto;
  padding: 3px 7px;
  border: 1px solid var(--aoc-border);
  border-radius: 999px;
  color: var(--aoc-ink-secondary);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.2;
}

.aoc-version-badge.aoc-update-available {
  border-color: rgba(226, 160, 87, 0.55);
  color: var(--aoc-accent);
  background: var(--aoc-accent-soft);
}

.aoc-version-badge.aoc-update-crossline {
  border-color: rgba(226, 160, 87, 0.4);
  color: var(--aoc-warn);
}

.aoc-channel-pill {
  width: 100%;
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}

.aoc-update-input {
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
  padding: 6px 8px;
  border: 1px solid var(--aoc-border);
  border-radius: 7px;
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  outline: none;
}

.aoc-update-input:focus {
  border-color: var(--aoc-accent);
}

.aoc-update-input[hidden] {
  display: none;
}

.aoc-update-status {
  min-width: 0;
  color: var(--aoc-ink-secondary);
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  line-height: 1.45;
  overflow-wrap: anywhere;
}

.aoc-update-status.aoc-update-error { color: var(--aoc-warn); }
.aoc-update-status.aoc-update-success { color: var(--aoc-accent); }

.aoc-update-actions {
  flex-wrap: nowrap;
}

.aoc-update-note {
  margin: 0;
  color: var(--aoc-ink-muted);
  font-size: calc(10px * var(--aoc-font-scale, 1));
  line-height: 1.4;
}

.aoc-prompt-textarea {
  width: 100%;
  min-height: 96px;
  resize: vertical;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink);
  font-family: inherit;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.5;
  outline: none;
  box-sizing: border-box;
}

.aoc-prompt-textarea:focus {
  border-color: var(--aoc-accent);
  box-shadow: 0 0 0 2px var(--aoc-accent-soft);
}

.aoc-prompt-vars {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-var-chip {
  padding: 2px 6px;
  border-radius: 5px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: 10.5px;
  cursor: pointer;
  font-family: inherit;
}

.aoc-settings-actions {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.aoc-var-chip:hover {
  border-color: var(--aoc-accent);
  color: var(--aoc-accent);
}

.aoc-prep-popover {
  top: 56px;
  left: 14px;
  right: 14px;
  max-width: 520px;
  margin: 0 auto;
}

.aoc-bp-pill {
  color: var(--aoc-good);
  border-color: var(--aoc-good-border);
  background: var(--aoc-good-soft);
}

.aoc-bp-popover {
  left: 14px;
  right: 14px;
  bottom: 58px;
  max-width: 460px;
  margin: 0 auto;
  z-index: 22;
}

.aoc-bp-card {
  display: flex;
  flex-direction: column;
  gap: 5px;
  padding: 8px 10px;
  border-radius: 8px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
}

.aoc-bp-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.aoc-bp-card-title {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
}

.aoc-bp-card-summary {
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  line-height: 1.45;
}

/* Top-Portal Singleton Material Floating Tag Flyout (WebView2 sharp integer coordinates) */
.aoc-item-flyout {
  position: fixed;
  z-index: 2147483280;
  top: 0;
  left: 0;
  width: 304px;
  max-height: min(460px, calc(100vh - 24px));
  overflow-y: auto;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-flyout-bg, rgba(18, 16, 28, 0.985));
  backdrop-filter: blur(12px);
  -webkit-backdrop-filter: blur(12px);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  color: var(--aoc-ink);
  padding: 11px 12px;
  display: none;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  text-rendering: auto;
  -webkit-font-smoothing: antialiased;
}

.aoc-theme-parchment .aoc-item-flyout,
#aoc-workbench-overlay[data-aoc-theme="parchment"] .aoc-item-flyout {
  background: var(--aoc-flyout-bg, rgba(250, 244, 232, 0.988));
}

.aoc-item-flyout.aoc-flyout-visible {
  display: flex;
  animation: aocFlyoutIn 150ms cubic-bezier(0.22, 1, 0.36, 1);
}

.aoc-item-flyout.aoc-flyout-pinned {
  pointer-events: auto;
}

@keyframes aocFlyoutIn {
  0% { opacity: 0; transform: translateY(4px); }
  100% { opacity: 1; transform: translateY(0); }
}

.aoc-flyout-head {
  display: flex;
  align-items: flex-start;
  gap: 8px;
}

.aoc-flyout-title-wrap {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-flyout-name-row {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-flyout-name {
  font-size: calc(13px * var(--aoc-font-scale, 1));
  font-weight: 700;
  color: var(--aoc-ink);
  line-height: 1.25;
}

.aoc-flyout-stars {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  color: var(--aoc-accent);
  font-weight: 600;
}

.aoc-flyout-close {
  display: none;
  min-width: 24px;
  height: 24px;
  padding: 0;
  flex-shrink: 0;
}

.aoc-item-flyout.aoc-flyout-pinned .aoc-flyout-close {
  display: inline-flex;
}

.aoc-flyout-tags {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.aoc-tag-chip {
  display: inline-flex;
  align-items: center;
  gap: 3px;
  padding: 2px 7px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-card-bg);
  color: var(--aoc-ink-secondary);
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  font-weight: 600;
  line-height: 1.25;
}

.aoc-tag-chip.aoc-tag-dc {
  border-color: var(--aoc-dc-border);
  background: var(--aoc-accent-soft);
  color: var(--aoc-accent);
  font-variant-numeric: tabular-nums;
}

.aoc-tag-chip.aoc-tag-role {
  border-color: var(--aoc-role-border);
  color: var(--aoc-prima-m-ink);
}

.aoc-flyout-occult {
  padding: 7px 9px;
  border-radius: 8px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-card-bg);
  display: flex;
  flex-direction: column;
  gap: 3px;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.42;
}

.aoc-flyout-occult-line {
  color: var(--aoc-ink);
}

.aoc-flyout-occult-head {
  font-weight: 700;
  color: var(--aoc-accent);
}

.aoc-flyout-prima-metrics {
  font-size: calc(10.5px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  font-weight: 600;
}

.aoc-flyout-effects {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-flyout-effect-item {
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.44;
  color: var(--aoc-ink-secondary);
}

.aoc-theme-parchment .aoc-flyout-effect-item {
  background: var(--aoc-slot-bg);
}

.aoc-flyout-effect-key {
  font-weight: 700;
  color: var(--aoc-ink);
  margin-right: 4px;
}

.aoc-flyout-desc {
  margin: 0;
  font-size: calc(11.5px * var(--aoc-font-scale, 1));
  line-height: 1.48;
  color: var(--aoc-ink-secondary);
}

.aoc-flyout-bp-hint {
  display: flex;
  align-items: center;
  gap: 5px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-good-border);
  background: var(--aoc-good-soft);
  color: var(--aoc-good);
  font-size: calc(11px * var(--aoc-font-scale, 1));
  font-weight: 600;
}

/* Bottom Slide-Over Inspector Drawer (Operators + Full Riddle + Action Preview) */
.aoc-inspector-drawer {
  position: absolute;
  left: 12px;
  right: 12px;
  bottom: 54px;
  z-index: 18;
  max-height: 54%;
  border-radius: 12px;
  border: 1px solid var(--aoc-border-strong);
  background: var(--aoc-shell-fallback-bg);
  box-shadow: var(--aoc-shadow-float), var(--aoc-rim-highlight);
  padding: 12px 14px;
  display: none;
  flex-direction: column;
  gap: 8px;
  overflow-y: auto;
  animation: aocPopoverIn 180ms ease;
}

.aoc-inspector-drawer.aoc-visible {
  display: flex;
}

.aoc-inspector-grid {
  display: grid;
  grid-template-columns: minmax(0, 1fr) minmax(0, 1.1fr);
  gap: 10px;
}

.aoc-op-list {
  display: flex;
  flex-direction: column;
  gap: 5px;
}

.aoc-op-item {
  padding: 6px 8px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-card-bg);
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
  padding: 8px 10px;
  border-radius: 7px;
  border-left: 3px solid var(--aoc-accent);
  background: var(--aoc-card-bg);
  font-size: calc(12px * var(--aoc-font-scale, 1));
  line-height: 1.5;
}

.aoc-pre-preview {
  margin: 0;
  padding: 8px 9px;
  border-radius: 7px;
  border: 1px solid var(--aoc-border);
  background: var(--aoc-tube-bg);
  color: var(--aoc-ink-secondary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: calc(11px * var(--aoc-font-scale, 1));
  line-height: 1.46;
  white-space: pre-wrap;
  word-break: break-word;
  max-height: 170px;
  overflow-y: auto;
}

/* Footer Whisper Bar + Primary Action + Overwrite Confirm */
.aoc-footer {
  border-top: 1px solid var(--aoc-border);
  background: var(--aoc-panel-bg);
  padding: 7px 14px;
  display: flex;
  flex-direction: column;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-footer-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.aoc-whisper-strip {
  display: flex;
  align-items: center;
  gap: 7px;
  min-width: 0;
  flex: 1 1 auto;
}

.aoc-whisper-text {
  font-size: calc(12px * var(--aoc-font-scale, 1));
  color: var(--aoc-ink-secondary);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.aoc-footer-actions {
  display: flex;
  align-items: center;
  gap: 7px;
  flex-shrink: 0;
}

.aoc-confirm-strip {
  padding: 8px 10px;
  border-radius: 9px;
  border: 1px solid var(--aoc-warn-border);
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

@media (prefers-reduced-motion: reduce) {
  .aoc-stage-aura,
  .aoc-stage-svg *,
  .aoc-stage-wrap,
  .aoc-sigil-phantom-layer,
  .aoc-item-flyout,
  .aoc-astro-tip {
    animation: none !important;
    transition: none !important;
  }
  .aoc-launcher-aura,
  .aoc-launcher-dial,
  .aoc-launcher-link-dot {
    animation: none !important;
  }
  .aoc-launcher-soul {
    transition: none !important;
  }
}

/* Mobile Narrow Viewport (<= 959px, verified at 390x844) */
@media (max-width: 959px) {
  .aoc-overlay {
    /* Mobile SillyTavern's transformed html can have zero layout height. */
    height: 100vh;
    height: 100dvh;
    padding: 0;
  }

  .aoc-header {
    cursor: default;
    touch-action: auto;
  }

  .aoc-resize-handle {
    display: none;
  }

  .aoc-shell {
    width: 100vw;
    height: 100vh;
    height: 100dvh;
    max-width: 100vw;
    max-height: 100vh;
    max-height: 100dvh;
    border-radius: 0;
    border: none;
    transform: none;
  }

  /* Two fixed rows: [4 disciplines] [4 tool icons] / [sky capsule + window + preset] [blackbox|open] */
  .aoc-header {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: flex-start;
    padding: 4px 8px;
    gap: 3px 6px;
    min-height: 0;
  }

  .aoc-header-left,
  .aoc-header-center,
  .aoc-header-right {
    display: contents;
  }

  .aoc-header::after {
    content: '';
    order: 5;
    flex: 0 0 100%;
    height: 0;
  }

  .aoc-disc-bar {
    order: 1;
    margin-right: auto;
  }

  .aoc-header-right > .aoc-btn-icon {
    order: 2;
    width: 30px;
    height: 30px;
  }

  .aoc-sky-pill {
    order: 6;
    flex: 1 1 0;
    min-width: 0;
    max-width: none;
    height: 26px;
    padding: 0 8px;
  }

  .aoc-sky-window-btn {
    order: 7;
    flex-shrink: 0;
    height: 26px;
  }

  .aoc-sky-select {
    order: 8;
    flex: 0 1 96px;
    min-width: 0;
    max-width: 104px;
    height: 26px;
  }

  .aoc-real-sky-badge {
    order: 9;
    flex-shrink: 0;
  }

  .aoc-reveal-switch {
    order: 10;
    margin-left: auto;
    flex-shrink: 0;
  }

  .aoc-disc-btn {
    height: 28px;
    padding: 0 7px;
  }

  .aoc-disc-label {
    display: none;
  }

  .aoc-actor-pill,
  .aoc-desktop-only {
    display: none;
  }

  .aoc-mobile-only {
    display: inline-flex;
  }

  .aoc-body,
  .aoc-body.aoc-inv-collapsed {
    /* Let both bottom sheets anchor to the shell, outside this scrollport. */
    position: static;
    display: flex;
    flex-direction: column;
    overflow-y: auto;
    overflow-x: hidden;
  }

  /* Anchor to the viewport-sized shell, not SillyTavern's transformed root. */
  .aoc-col-inventory {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: 58vh;
    height: 58dvh;
    min-height: 360px;
    max-height: 520px;
    z-index: 2147483265;
    border-right: none;
    border-top: 1px solid var(--aoc-border-strong);
    border-radius: 14px 14px 0 0;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    display: none;
  }

  .aoc-inv-collapsed-rail {
    display: none !important;
  }

  .aoc-body.aoc-inv-collapsed .aoc-inv-expanded {
    display: flex;
  }

  /* Dock: slot tabs + the already-filled rows of the focused slot, always visible while picking. */
  .aoc-mobile-slot-dock {
    display: flex;
    flex-direction: column;
    gap: 5px;
    padding: 7px 10px 6px;
    border-bottom: 1px solid var(--aoc-border);
    flex-shrink: 0;
  }

  .aoc-dock-head {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .aoc-dock-head-actions {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    flex-shrink: 0;
  }

  .aoc-dock-tabs {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 5px;
  }

  .aoc-dock-tab {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 4px;
    height: 34px;
    padding: 0 4px;
    border-radius: 8px;
    border: 1px solid var(--aoc-border);
    background: var(--aoc-tube-bg);
    color: var(--aoc-ink-secondary);
    font-family: inherit;
    font-size: calc(11px * var(--aoc-font-scale, 1));
    font-weight: 600;
    cursor: pointer;
    min-width: 0;
  }

  .aoc-dock-tab-name {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }

  .aoc-dock-tab-num {
    flex-shrink: 0;
    min-width: 15px;
    height: 15px;
    padding: 0 3px;
    border-radius: 8px;
    background: var(--aoc-pill-num-bg);
    font-size: 10px;
    line-height: 15px;
    text-align: center;
  }

  .aoc-dock-tab.aoc-dock-req {
    border-color: var(--aoc-warn);
  }

  .aoc-dock-tab.aoc-active {
    border-color: var(--aoc-accent);
    background: var(--aoc-accent);
    color: var(--aoc-accent-contrast);
    box-shadow: var(--aoc-accent-glow);
  }

  .aoc-dock-tab.aoc-active .aoc-dock-tab-num {
    background: rgba(255, 255, 255, 0.22);
  }

  .aoc-mobile-slot-tray {
    display: flex;
    flex-direction: column;
    gap: 5px;
    max-height: 98px;
    overflow-y: auto;
  }

  .aoc-dock-tray-empty {
    font-size: calc(11px * var(--aoc-font-scale, 1));
    color: var(--aoc-ink-muted);
    padding: 7px 8px;
    border-radius: 7px;
    border: 1px dashed var(--aoc-border);
    text-align: center;
  }

  .aoc-dock-tray-list {
    display: flex;
    flex-direction: column;
    gap: 5px;
  }

  .aoc-mobile-slot-tray .aoc-orb-item-row {
    padding: 3px 8px;
    gap: 8px;
  }

  .aoc-mobile-slot-tray .aoc-orb-item-sub {
    display: none;
  }

  .aoc-mobile-slot-tray .aoc-thumb {
    width: 26px;
    height: 26px;
  }

  .aoc-mobile-slot-tray .aoc-slot-qty-ctrl {
    gap: 4px;
  }

  .aoc-mobile-slot-tray .aoc-slot-mini-btn {
    width: 28px;
    height: 28px;
    border-radius: 6px;
  }

  .aoc-mobile-slot-tray .aoc-slot-qty-num {
    min-width: 18px;
    text-align: center;
  }

  /* Search + scope share one row; the drawer title now lives in the dock. */
  .aoc-col-inventory .aoc-inv-title-row {
    display: none;
  }

  .aoc-col-inventory .aoc-inv-head {
    padding: 6px 10px 5px;
    gap: 4px;
  }

  .aoc-inv-search-row {
    flex-direction: row;
    align-items: center;
    gap: 6px;
  }

  .aoc-inv-search-row .aoc-input {
    flex: 1 1 auto;
    min-width: 0;
    height: 26px;
  }

  .aoc-inv-search-row .aoc-scope-switch {
    flex: 0 0 108px;
  }

  .aoc-col-inventory .aoc-filter-row .aoc-btn {
    height: 26px;
    min-width: 34px;
  }

  /* Single-column wide cards: name + tags on the left, qty/peek on the right, big touch row below. */
  .aoc-inv-grid {
    grid-template-columns: minmax(0, 1fr);
    gap: 6px;
    padding: 6px 10px calc(10px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-inv-card {
    display: grid;
    grid-template-columns: 32px minmax(0, 1fr) auto;
    grid-template-areas:
      "thumb name meta"
      "thumb tags meta"
      "actions actions actions";
    align-items: center;
    gap: 3px 8px;
    padding: 6px 8px;
  }

  .aoc-inv-card > .aoc-thumb {
    grid-area: thumb;
    width: 32px;
    height: 32px;
  }

  .aoc-inv-card > .aoc-inv-name {
    grid-area: name;
    text-align: left;
  }

  .aoc-inv-card > .aoc-inv-tag-strip {
    grid-area: tags;
    justify-content: flex-start;
  }

  .aoc-inv-card > .aoc-inv-top-meta {
    grid-area: meta;
    width: auto;
    min-height: 0;
    flex-direction: column;
    align-items: flex-end;
    justify-content: center;
    gap: 4px;
  }

  .aoc-inv-card > .aoc-tile-actions {
    grid-area: actions;
    gap: 5px;
    opacity: 1;
  }

  .aoc-inv-card .aoc-micro-btn {
    height: 26px;
    font-size: 11px;
    border-radius: 6px;
  }

  .aoc-inv-card .aoc-micro-btn.aoc-micro-target {
    border-color: var(--aoc-accent);
    color: var(--aoc-accent);
    background: var(--aoc-accent-soft);
  }

  .aoc-inv-card .aoc-peek-btn {
    width: 30px;
    height: 30px;
  }

  .aoc-theme-parchment .aoc-col-inventory,
  .aoc-theme-parchment .aoc-col-preview,
  .aoc-theme-parchment .aoc-inspector-drawer {
    background: rgba(250, 245, 236, 0.985);
    box-shadow: 0 -14px 36px rgba(42, 28, 14, 0.24), var(--aoc-rim-highlight);
  }

  .aoc-col-inventory.aoc-drawer-open {
    display: flex;
  }

  .aoc-col-center {
    flex: 1 1 auto;
    width: 100%;
    height: auto;
    min-height: auto;
    overflow: visible;
    padding: 8px 10px 6px;
    gap: 8px;
    justify-content: space-between;
  }

  .aoc-stepper {
    padding: 3px 4px;
    gap: 3px;
  }

  .aoc-step-btn {
    padding: 3px 4px;
    gap: 4px;
    justify-content: center;
  }

  .aoc-step-sub {
    display: none;
  }

  .aoc-step-node {
    width: 18px;
    height: 18px;
  }

  /* Mobile Arena: Astrolabe (top) + 4 Floating Orbs in a single crisp row below + Full-Stage Glass Expansion */
  .aoc-arena {
    position: relative;
    flex: 1 1 auto;
    height: auto;
    min-height: 0;
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    align-items: center;
    justify-items: center;
    gap: 6px;
    padding: 4px 4px 6px;
  }

  .aoc-stage-tray {
    flex-shrink: 0;
    margin-top: 2px;
    gap: 6px;
  }

  .aoc-stage-center {
    grid-column: 1 / 5;
    order: -1;
    padding: 0;
    align-self: start;
  }

  .aoc-stage-wrap,
  .aoc-stage-svg {
    /* Sheet closed: let the dial use the freed height instead of leaving a dead band. */
    width: clamp(176px, calc(100vh - 492px), 300px);
    width: clamp(176px, calc(100dvh - 492px), 300px);
    height: clamp(176px, calc(100vh - 492px), 300px);
    height: clamp(176px, calc(100dvh - 492px), 300px);
  }

  .aoc-shell.aoc-has-sheet .aoc-stage-wrap,
  .aoc-shell.aoc-has-sheet .aoc-stage-svg {
    /* Sheet open: shrink so the sheet never crops the dial. */
    width: clamp(132px, calc(42vh - 150px), 216px);
    width: clamp(132px, calc(42dvh - 150px), 216px);
    height: clamp(132px, calc(42vh - 150px), 216px);
    height: clamp(132px, calc(42dvh - 150px), 216px);
  }

  .aoc-slot-orb,
  .aoc-slot-orb[data-aoc-corner="tl"],
  .aoc-slot-orb[data-aoc-corner="tr"],
  .aoc-slot-orb[data-aoc-corner="bl"],
  .aoc-slot-orb[data-aoc-corner="br"] {
    position: static;
    top: auto;
    right: auto;
    bottom: auto;
    left: auto;
  }

  .aoc-orb-sphere {
    width: 54px;
    height: 54px;
    backdrop-filter: none;
    -webkit-backdrop-filter: none;
  }

  .aoc-slot-stage-panel {
    /* Mobile never shows the desktop stage overlay; the drawer dock replaces it. */
    display: none;
  }

  .aoc-cred-pill,
  .aoc-actor-pill,
  .aoc-sky-window-btn .aoc-desktop-text {
    display: none;
  }

  .aoc-warnings-row {
    left: 8px;
    right: 8px;
    top: 44px;
    max-height: 82px;
  }

  .aoc-warnings-row .aoc-alert {
    padding: 4px 8px;
    font-size: calc(11px * var(--aoc-font-scale, 1));
    line-height: 1.3;
  }

  /* TriPrima & Vessel Preview becomes slide-up bottom drawer with 3 full-width horizontal liquid channels */
  .aoc-col-preview {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    top: auto;
    height: auto;
    max-height: 74vh;
    max-height: 74dvh;
    z-index: 2147483265;
    border-left: none;
    border-top: 1px solid var(--aoc-border-strong);
    border-radius: 14px 14px 0 0;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
    flex-direction: column;
    align-items: stretch;
    justify-content: flex-start;
    gap: 10px;
    overflow-y: auto;
    display: none;
  }

  .aoc-col-preview.aoc-preview-drawer-open {
    display: flex;
  }

  .aoc-col-preview .aoc-preview-head {
    flex-direction: row;
    align-items: center;
    justify-content: space-between;
    text-align: left;
    max-width: none;
    width: 100%;
    gap: 8px;
  }

  .aoc-col-preview .aoc-preview-head-main {
    flex-direction: row;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px;
    text-align: left;
  }

  .aoc-col-preview .aoc-gauges-rail {
    grid-template-columns: 1fr;
    gap: 8px;
    padding: 2px 0;
  }

  .aoc-col-preview .aoc-gauge-col {
    display: grid;
    grid-template-columns: 100px minmax(0, 1fr) 38px;
    align-items: center;
    gap: 10px;
    padding: 8px 11px;
    border-radius: 9px;
    border: 1px solid var(--aoc-border);
    background: rgba(34, 31, 46, 0.78);
  }

  .aoc-theme-parchment .aoc-col-preview .aoc-gauge-col {
    background: rgba(255, 252, 246, 0.88);
  }

  .aoc-col-preview[data-aoc-preview-mode="blackbox"] .aoc-gauge-col {
    grid-template-columns: 56px minmax(0, 1fr);
  }

  .aoc-col-preview[data-aoc-preview-mode="blackbox"] .aoc-gauge-val {
    display: none;
  }

  .aoc-col-preview .aoc-gauge-meta {
    order: 1;
    align-items: flex-start;
    text-align: left;
  }

  .aoc-col-preview .aoc-gauge-sub {
    text-align: left;
  }

  .aoc-col-preview .aoc-gauge-tube {
    order: 2;
    width: 100%;
    height: 14px;
  }

  .aoc-col-preview .aoc-gauge-liquid {
    top: 2px;
    bottom: 2px;
    left: 2px;
    right: auto;
    height: auto !important;
    width: var(--aoc-liq-fill, 6%);
    transition: width 360ms cubic-bezier(0.22, 1, 0.36, 1), filter 320ms ease;
  }

  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-s {
    background: linear-gradient(90deg, #8f3f1c 0%, var(--aoc-prima-s) 55%, #efb086 100%);
  }
  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-m {
    background: linear-gradient(90deg, #376e78 0%, var(--aoc-prima-m) 55%, #a6dde6 100%);
  }
  .aoc-col-preview .aoc-gauge-liquid.aoc-liq-l {
    background: linear-gradient(90deg, #5c507a 0%, var(--aoc-prima-l) 55%, #cdc3e6 100%);
  }

  .aoc-col-preview .aoc-gauge-golden-band {
    top: 0;
    bottom: 0;
    left: 25%;
    width: 25%;
    right: auto;
    height: auto;
    border-top: none;
    border-bottom: none;
    border-left: 1px dashed var(--aoc-good);
    border-right: 1px dashed var(--aoc-good);
  }

  .aoc-col-preview .aoc-gauge-val {
    order: 3;
    min-width: 34px;
    min-height: 0;
    text-align: right;
    font-size: calc(11px * var(--aoc-font-scale, 1));
  }

  .aoc-sky-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 78px;
    z-index: 2147483270;
  }

  .aoc-settings-popover {
    left: 8px;
    right: 8px;
    width: auto;
    top: 78px;
    max-height: calc(100vh - 92px);
    max-height: calc(100dvh - 92px);
    z-index: 2147483270;
  }

  .aoc-prep-popover {
    left: 8px;
    right: 8px;
    top: 40px;
    z-index: 2147483272;
  }

  .aoc-bp-popover {
    left: 8px;
    right: 8px;
    bottom: 88px;
    z-index: 2147483270;
  }

  .aoc-peek-btn {
    width: 24px;
    height: 24px;
  }

  .aoc-item-flyout {
    left: 10px !important;
    right: 10px !important;
    top: 52px !important;
    width: auto !important;
    max-height: 44vh;
    transform: none !important;
    z-index: 2147483280;
  }

  .aoc-item-flyout.aoc-flyout-visible {
    animation: none;
  }

  .aoc-inspector-drawer {
    left: 0;
    right: 0;
    bottom: 0;
    max-height: 76vh;
    max-height: 76dvh;
    z-index: 32;
    border-radius: 14px 14px 0 0;
    border-left: none;
    border-right: none;
    border-bottom: none;
    background: var(--aoc-sheet-bg);
    -webkit-backdrop-filter: blur(18px) saturate(125%);
    backdrop-filter: blur(18px) saturate(125%);
    box-shadow: var(--aoc-sheet-shadow), var(--aoc-rim-highlight);
    padding: 12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-inspector-grid {
    grid-template-columns: 1fr;
  }

  .aoc-target-bar {
    padding: 5px 7px;
    gap: 4px 5px;
  }

  /* Lock the target bar to two rows: [tier | name | clear] / [quality | qty | blueprint | grimoire] */
  .aoc-target-bar > [data-aoc-role="tier-toggle"] {
    order: 1;
  }

  .aoc-target-bar > .aoc-target-name-wrap {
    order: 2;
    flex: 1 1 120px;
    min-width: 0;
  }

  .aoc-target-bar > [data-aoc-action="clear-all-slots"] {
    order: 3;
    width: 30px;
    height: 30px;
  }

  .aoc-target-bar::before {
    content: '';
    order: 4;
    flex: 0 0 100%;
    height: 0;
  }

  .aoc-target-quality-wrap {
    order: 5;
    width: 104px;
  }

  .aoc-target-qty-wrap {
    order: 6;
    width: 48px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle {
    order: 7;
  }

  .aoc-target-bar > [data-aoc-role="bp-pill-slot"] {
    order: 8;
    flex: 1 1 auto;
    min-width: 0;
    margin-left: 0;
    display: flex;
    justify-content: flex-end;
  }

  .aoc-target-name-wrap.is-auto-name > .aoc-input,
  .aoc-input.aoc-input-auto-name {
    padding: 0 5px;
    font-size: calc(10.5px * var(--aoc-font-scale, 1));
    letter-spacing: -0.02em;
  }

  .aoc-switch.aoc-autoname-toggle {
    padding: 0 6px 0 5px;
    gap: 4px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-track {
    width: 28px;
    height: 16px;
  }

  .aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
  .aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(12px);
  }

  .aoc-footer {
    padding: 6px 8px calc(6px + env(safe-area-inset-bottom, 0px));
  }

  .aoc-footer-main {
    flex-wrap: wrap;
    gap: 6px;
  }

  .aoc-whisper-strip {
    width: 100%;
  }

  .aoc-footer-actions {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
  }

  .aoc-footer-actions > .aoc-btn {
    min-height: 36px;
  }

  .aoc-footer-actions > [data-aoc-action="produce"] {
    flex: 1 1 auto;
    justify-content: center;
  }
}

/* Ultra-narrow mobile viewports (<= 400px, e.g. SillyTavern 360x704): guarantee strict 2-row target bar & zero auto-name clipping */
@media (max-width: 400px) {
  .aoc-target-bar {
    padding: 5px 6px;
    gap: 4px;
  }

  .aoc-target-bar .aoc-tier-pill button {
    padding: 0 6px;
  }

  .aoc-target-bar > [data-aoc-action="clear-all-slots"] {
    width: 26px;
    height: 28px;
    min-height: 28px;
  }

  .aoc-switch.aoc-autoname-toggle {
    padding: 0 5px 0 4px;
    gap: 3px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-track {
    width: 26px;
    height: 15px;
  }

  .aoc-switch.aoc-autoname-toggle .aoc-switch-thumb {
    width: 11px;
    height: 11px;
  }

  .aoc-switch.aoc-autoname-toggle.is-on .aoc-switch-thumb,
  .aoc-switch.aoc-autoname-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(11px);
  }

  .aoc-target-quality-wrap {
    width: 96px;
  }

  .aoc-target-quality-wrap > select.aoc-input {
    padding: 0 18px 0 6px;
  }

  .aoc-target-qty-wrap {
    width: 44px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle {
    gap: 4px;
    padding: 0 2px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle .aoc-switch-track {
    width: 30px;
    height: 18px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle .aoc-switch-thumb {
    width: 12px;
    height: 12px;
  }

  .aoc-target-bar > .aoc-blueprint-toggle.is-on .aoc-switch-thumb,
  .aoc-target-bar > .aoc-blueprint-toggle[aria-checked="true"] .aoc-switch-thumb {
    transform: translateX(12px);
  }
}

/* Short mobile viewports (SillyTavern 360x704): keep the orb row thumb-sized under the smaller dial. */
@media (max-width: 959px) and (max-height: 760px) {
  .aoc-orb-sphere {
    width: 50px;
    height: 50px;
  }

  .aoc-col-center {
    padding: 6px 8px;
    gap: 6px;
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
