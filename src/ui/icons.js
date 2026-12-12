'use strict';

const AOC_SVG_PATHS = Object.freeze({
  // Seven Luminaries (monochrome line art, 24x24)
  sun: '<circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r="1" fill="currentColor" stroke="none"/><path d="M12 2.5v2.5M12 19v2.5M2.5 12H5M19 12h2.5M5.3 5.3l1.8 1.8M16.9 16.9l1.8 1.8M18.7 5.3l-1.8 1.8M7.1 16.9l-1.8 1.8"/>',
  moon: '<path d="M17.5 14.8A6.8 6.8 0 0 1 9.2 6.5a6.8 6.8 0 1 0 8.3 8.3Z"/>',
  mars: '<circle cx="10" cy="14" r="5"/><path d="M13.6 10.4L19.5 4.5M14.5 4.5h5v5"/>',
  mercury: '<circle cx="12" cy="11" r="4"/><path d="M8.5 5.2a4.2 4.2 0 0 0 7 0M12 15v6M9.5 18.5h5"/>',
  jupiter: '<path d="M7.5 6.5c2.2 0 3.5 1.3 3.5 3.3 0 2.5-2.8 4.2-4.5 4.7h11M14.5 5.5v13"/>',
  venus: '<circle cx="12" cy="9.5" r="4.5"/><path d="M12 14v6.5M9 17.5h6"/>',
  saturn: '<path d="M7 5.5h5M9.5 3.5v12.5c0-3 2.2-4.8 4.5-4.8 2 0 3.2 1.3 3.2 3.1 0 2.2-1.8 3.6-1.8 5.2 0 .7.4 1.3 1.2 1.5"/>',

  // TriPrima symbols
  sulfur: '<path d="M12 3.5L18.5 13h-13L12 3.5ZM12 13v7.5M8.5 17h7"/>',
  mercuryPrima: '<circle cx="12" cy="11" r="3.8"/><path d="M8.5 5.2a4 4 0 0 0 7 0M12 14.8v5.7M9.2 17.8h5.6"/>',
  salt: '<circle cx="12" cy="12" r="7"/><path d="M5 12h14"/>',

  // Four Material Visual Provenance Emblems (v0.3 thumbnail fallback)
  emblemSulfur: '<polygon points="12 2.2 19.2 6.8 19.2 15.2 12 19.8 4.8 15.2 4.8 6.8" opacity=".28"/><path d="M12 4.5L16.8 12.2H7.2L12 4.5Z"/><path d="M12 12.2v8M9 16.5h6M12 4.5v4.2" opacity=".95"/>',
  emblemMercury: '<path d="M12 4.2c2.8 4.2 5.2 7.1 5.2 10a5.2 5.2 0 1 1-10.4 0c0-2.9 2.4-5.8 5.2-10Z"/><path d="M9.5 14.2a2.6 2.6 0 0 0 2.5 2.5" opacity=".75"/><path d="M8.2 3.5a5 5 0 0 0 7.6 0" opacity=".8"/><path d="M6 20.5c1.8.8 10.2.8 12 0" opacity=".45"/>',
  emblemSalt: '<polygon points="12 3 18.8 7 18.8 17 12 21 5.2 17 5.2 7"/><path d="M5.2 12h13.6M12 3v18M8.6 5.2L15.4 18.8M15.4 5.2L8.6 18.8" opacity=".62"/><circle cx="12" cy="12" r="2.2" fill="currentColor" stroke="none" opacity=".75"/>',
  emblemPlain: '<path d="M6.5 7.5L12 4l5.5 3.5 1.5 7-4 5.5H9L5 14.5l1.5-7Z"/><path d="M9.5 15.5l5-7M11.5 11.2l2.2 1.2M10.2 13.6l2.2 1.2" opacity=".72"/>',

  // Four Crafting Disciplines (graphical switcher icons)
  alchemy: '<path d="M9.5 3.5h5M10.5 3.5v5.2L5.6 17.4A2 2 0 0 0 7.3 20.5h9.4a2 2 0 0 0 1.7-3.1l-4.9-8.7V3.5"/><path d="M7.5 14.5h9"/><circle cx="11" cy="17" r=".9" fill="currentColor" stroke="none"/><circle cx="14" cy="16" r=".7" fill="currentColor" stroke="none"/>',
  forging: '<path d="M3.5 9.5h17v2.5c0 1.8-1.6 3-3.5 3H15l1.5 4.5H7.5L9 15H7c-2 0-3.5-1.2-3.5-3V9.5Z"/><path d="M6.5 9.5V7h11v2.5"/><path d="M12 3.5v2M15.5 4.2l-1 1.4M8.5 4.2l1 1.4"/>',
  cooking: '<path d="M4.5 10.5h15v5.5a4 4 0 0 1-4 4h-7a4 4 0 0 1-4-4v-5.5Z"/><path d="M2.5 11.5h2M19.5 11.5h2M8.5 7.5c0-1.2.8-2 .8-3M12 7.5c0-1.2.8-2 .8-3M15.5 7.5c0-1.2.8-2 .8-3"/>',
  tailoring: '<circle cx="12" cy="12" r="7.5"/><path d="M10.5 3.2h3M7 15.5L17 8.5"/><path d="M9 9.5c2 1.8 4 3.2 6 5" opacity=".7"/>',

  // Stage & Discipline Prep Icons
  mortar: '<path d="M4.5 11.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8 19h8M14 11.5l4.2-6.2a1.2 1.2 0 0 1 2 1.3l-3.4 4.9"/>',
  anvilHammer: '<path d="M14.5 4.5l5 5-2.5 2.5-5-5 2.5-2.5Z"/><path d="M13 11l-7.5 7.5"/>',
  ladle: '<path d="M5 14a4.5 4.5 0 0 0 9 0H5Z"/><path d="M14 14l4.5-9.5"/>',
  needle: '<path d="M19 5L5 19"/><circle cx="17.2" cy="6.8" r="1.2"/><path d="M6 12c3.5-2.5 7.5 2.5 11 0" opacity=".68"/>',

  // Workbench Controls
  eyeClosed: '<path d="M3 12s3.6-5.5 9-5.5S21 12 21 12s-3.6 5.5-9 5.5S3 12 3 12Z"/><path d="M4 4l16 16"/>',
  eyeOpen: '<path d="M2.5 12s3.8-6 9.5-6 9.5 6 9.5 6-3.8 6-9.5 6-9.5-6-9.5-6Z"/><circle cx="12" cy="12" r="2.8"/>',
  warning: '<path d="M12 3.8L20.5 19H3.5L12 3.8Z"/><path d="M12 9.5v4.5"/><circle cx="12" cy="16.5" r=".7" fill="currentColor" stroke="none"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  theme: '<circle cx="12" cy="12" r="6.5"/><path d="M12 5.5v13"/><path d="M12 5.5a6.5 6.5 0 0 1 0 13" fill="currentColor" stroke="none" opacity=".28"/>',
  refresh: '<path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3"/><path d="M19.5 4.5v4h-4"/>',
  spark: '<path d="M12 3l1.9 6.1L20 11l-6.1 1.9L12 19l-1.9-6.1L4 11l6.1-1.9L12 3Z"/>',
  drawer: '<rect x="3.5" y="4.5" width="17" height="15" rx="2"/><path d="M3.5 13.5h5l1.5 2h4l1.5-2h5"/>',
  trash: '<path d="M5 7h14M9.5 7V4.8h5V7M7.5 7l.8 12.2h7.4l.8-12.2"/>',
  copy: '<rect x="9" y="8" width="10" height="11.5" rx="1.5"/><path d="M6.5 16H5.8A1.3 1.3 0 0 1 4.5 14.7V5.8A1.3 1.3 0 0 1 5.8 4.5h8.4a1.3 1.3 0 0 1 1.3 1.3v.7"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M15 15l4.5 4.5"/>',
  chevronDown: '<path d="M6.5 9.5L12 15l5.5-5.5"/>',
  chevronUp: '<path d="M6.5 14.5L12 9l5.5 5.5"/>',
  collapseLeft: '<path d="M15 6l-6 6 6 6"/><path d="M5 5v14" opacity=".6"/>',
  expandRight: '<path d="M9 6l6 6-6 6"/><path d="M19 5v14" opacity=".6"/>',
  sliders: '<path d="M4 7h16M4 12h16M4 17h16"/><circle cx="9" cy="7" r="2" fill="currentColor"/><circle cx="15" cy="12" r="2" fill="currentColor"/><circle cx="11" cy="17" r="2" fill="currentColor"/>',
  info: '<circle cx="12" cy="12" r="8"/><path d="M12 11v5"/><circle cx="12" cy="8" r=".8" fill="currentColor" stroke="none"/>',
  loupe: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="M14.8 14.8L19.5 19.5"/><path d="M10.5 8.2v4.6M8.2 10.5h4.6" opacity=".78"/>',
  scroll: '<path d="M7 4.5h10a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6.5a2 2 0 0 1-2-2v-1h10.5"/><path d="M7 4.5a2 2 0 0 0-2 2v9h10"/><path d="M8.5 8.5h6M8.5 11.5h4.5" opacity=".75"/>',
  tag: '<path d="M3.8 12.2V5.8a2 2 0 0 1 2-2h6.4l8 8-6.4 6.4-8-8Z"/><circle cx="7.8" cy="7.8" r="1.1" fill="currentColor" stroke="none"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9c.26.6.85 1 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"/>',
  solventWater: '<polygon points="4.5,6.2 19.5,6.2 12,18.8"/><line x1="8.2" y1="10.2" x2="15.8" y2="10.2" opacity=".75"/>',
  solventOil: '<polygon points="12,5.2 19.5,17.8 4.5,17.8"/><circle cx="12" cy="13.6" r="1.9" fill="currentColor" stroke="none"/>',
  quenchWater: '<path d="M12 3.8L16.8 11.2a5.5 5.5 0 1 1-9.6 0L12 3.8Z"/><path d="M9.5 14.5L12 11l2.5 3.5" opacity=".78"/>',
  quenchOil: '<path d="M12 4.2c3 4.2 5.4 7 5.4 9.8a5.4 5.4 0 1 1-10.8 0c0-2.8 2.4-5.6 5.4-9.8Z"/><circle cx="12" cy="14.2" r="2.1" fill="currentColor" stroke="none"/><path d="M7.5 19.8c2.6 1.1 6.4 1.1 9 0" opacity=".68"/>',
  cookSimmer: '<path d="M5 17.5h14"/><path d="M7.5 14c-1.4-2.1 1.4-4 0-6.2M12 14c-1.4-2.3 1.4-4.2 0-6.8M16.5 14c-1.4-2.1 1.4-4 0-6.2"/>',
  cookSear: '<path d="M12 3.8c2.8 3.1 5.4 5.8 5.4 9.2a5.4 5.4 0 1 1-10.8 0c0-2.2 1.2-4.2 2.6-5.9.3 1.5 1.3 2.3 2.1 2.3.3-1.9.3-3.7.7-5.6Z"/><path d="M9.8 16.5c.7-1.1 1.5-1.8 2.2-2.6.8.9 1.5 1.6 2.2 2.6" opacity=".78"/>',
  weaveDense: '<rect x="5" y="5" width="14" height="14" rx="1.5"/><path d="M5 9.6h14M5 14.4h14M9.6 5v14M14.4 5v14" opacity=".82"/>',
  weaveLight: '<path d="M4 12c4.5-5.2 11.5-5.2 16 0-4.5 5.2-11.5 5.2-16 0Z"/><path d="M7.5 12c2.8-2.2 6.2-2.2 9 0-2.8 2.2-6.2 2.2-9 0Z" opacity=".72"/><path d="M4.5 7.2c3.5 1.2 11.5 1.2 15 0M4.5 16.8c3.5-1.2 11.5-1.2 15 0" opacity=".52"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  minus: '<path d="M5 12h14"/>',
  windowOpen: '<rect x="3.5" y="4.5" width="17" height="15" rx="1.8"/><path d="M12 4.5v15M3.5 12h17M7.5 8.5l2-1.5M14.5 15.5l2-1.5" opacity=".78"/>',
  crown: '<path d="M3.5 17.5L5.5 7.5l4.2 4.2L12 6l2.3 5.7 4.2-4.2 2 10H3.5Z"/><path d="M5 20h14" opacity=".7"/>',
  flame: '<path d="M12 3.5c2.8 3.2 5.5 6 5.5 9.7a5.5 5.5 0 1 1-11 0c0-2.4 1.3-4.6 2.8-6.4.4 1.6 1.4 2.4 2.2 2.4.3-2 .2-3.8.5-5.7Z"/>',
  book: '<path d="M4.5 5.5A2.5 2.5 0 0 1 7 3h12.5v16.5H7a2.5 2.5 0 0 0-2.5 2.5V5.5Z"/><path d="M4.5 19.5A2.5 2.5 0 0 1 7 17h12.5M9 7.5h6.5M9 11h4.5" opacity=".78"/>',
  resizeGrip: '<path d="M20 10L10 20M20 15.5L15.5 20"/>',
  moveGrip: '<path d="M12 3v18M3 12h18"/><path d="M9.5 5.5L12 3l2.5 2.5M9.5 18.5L12 21l2.5-2.5M5.5 9.5L3 12l2.5 2.5M18.5 9.5L21 12l-2.5 2.5"/>',
  launcher: '<path d="M12 3L19.5 7.5v9L12 21l-7.5-4.5v-9L12 3Z"/><circle cx="12" cy="12" r="3"/><path d="M12 3v6M12 15v6"/>'
});

function renderAocIcon(name, size, extraClass) {
  const px = Number.isFinite(size) ? size : 16;
  const cls = extraClass ? 'aoc-icon ' + extraClass : 'aoc-icon';
  const body = AOC_SVG_PATHS[name] || AOC_SVG_PATHS.spark;
  return '<svg class="' + cls + '" width="' + px + '" height="' + px + '" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + body + '</svg>';
}

module.exports = {
  AOC_SVG_PATHS,
  renderAocIcon
};
