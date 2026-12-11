'use strict';

const { LUMINARY_COLOR_PALETTE } = require('../core/riddleComposer.js');

const ASTROLABE_CX = 130;
const ASTROLABE_CY = 130;

const LUMINARY_ORDER = [
  { id: 'sun', angle: 0 },
  { id: 'moon', angle: 51.43 },
  { id: 'mars', angle: 102.86 },
  { id: 'mercury', angle: 154.29 },
  { id: 'jupiter', angle: 205.71 },
  { id: 'venus', angle: 257.14 },
  { id: 'saturn', angle: 308.57 }
];

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return {
    x: Number((cx + r * Math.cos(rad)).toFixed(2)),
    y: Number((cy + r * Math.sin(rad)).toFixed(2))
  };
}

function resolveStageVisualState(reaction) {
  if (!reaction || !reaction.ready) return 'idle';
  const f = reaction.flags || {};
  if (f.isInverted) return 'inverted';
  if (f.isThermalClash || f.hasOverload || f.isCookingTaboo || f.isDryStagnant || reaction.checkBonus <= -2) {
    return 'clash';
  }
  if (reaction.canProduce && ((reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) || f.isThermalSublimated || reaction.checkBonus >= 2)) {
    return 'harmonic';
  }
  return 'charging';
}

function renderMiniLuminaryGlyph(id, x, y, active) {
  const op = active ? '0.96' : '0.26';
  const sw = active ? '1.15' : '0.85';
  const stroke = active ? 'var(--aoc-vessel-hue)' : 'currentColor';
  let inner = '';
  if (id === 'sun') {
    inner = '<circle cx="0" cy="0" r="3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><circle cx="0" cy="0" r="1.05" fill="' + stroke + '" stroke="none"/>';
  } else if (id === 'moon') {
    inner = '<path d="M1.4-3.4a3.5 3.5 0 1 0 0 6.8 2.8 2.8 0 0 1 0-6.8Z" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mars') {
    inner = '<circle cx="-0.9" cy="1" r="2.7" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M1-0.9L3.5-3.4M1.5-3.4h2v2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mercury') {
    inner = '<circle cx="0" cy="0" r="2.3" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M-2.2-3.5a2.4 2.4 0 0 0 4.4 0M0 2.3v2.5M-1.5 3.8h3" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'jupiter') {
    inner = '<path d="M-2.6-2.8c2.2 0 3.2 1.2 2.2 3L-2.4 1.6h5.2M1-3.3v7.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'venus') {
    inner = '<circle cx="0" cy="-1.2" r="2.5" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M0 1.3v3.3M-1.8 3.2h3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else {
    inner = '<path d="M-2.2-3.6v6.4M-3.5-1.8h2.6M-2.2 0.3c1.6-1.4 3.5-0.8 3.5 1.1 0 1.3-0.7 2.2-1.8 2.8" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  }
  const halo = active
    ? '<circle cx="0" cy="0" r="7.2" fill="var(--aoc-vessel-hue)" opacity="0.14" stroke="none"/>'
    : '';
  return '<g class="aoc-astro-glyph' + (active ? ' aoc-glyph-active' : '') + '" transform="translate(' + x + ' ' + y + ')" opacity="' + op + '">' + halo + inner + '</g>';
}

function buildDialTicks() {
  const parts = [];
  for (let i = 0; i < 72; i++) {
    const deg = i * 5;
    const isMajor = i % 6 === 0;
    const rOuter = 109;
    const rInner = isMajor ? 102 : 105.5;
    const p1 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rOuter, deg);
    const p2 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rInner, deg);
    parts.push(
      '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"' +
      ' stroke="currentColor" stroke-width="' + (isMajor ? '0.95' : '0.6') + '"' +
      ' opacity="' + (isMajor ? '0.42' : '0.2') + '"/>'
    );
  }
  return parts.join('');
}

const CACHED_DIAL_TICKS = buildDialTicks();

function buildDisciplineWatermark(disciplineId, alchemySolvent) {
  if (disciplineId === 'forging') {
    // Classic horn anvil (smooth tapered horn, waist, flared base) + cross-peen hammer
    // with its handle thrown outward to the right, face poised just above the anvil face
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M92 135Q100 131 110 131H158V137H146Q140 139 139 146V150Q141 157 150 160L152 166H108L110 160Q119 157 121 150V146Q120 141 116 139Q102 139 92 135Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" fill="none"/>' +
        '<path d="M122 146H138" stroke="currentColor" stroke-width="0.65" opacity="0.4"/>' +
        '<g transform="translate(118 121) rotate(-6)">' +
          '<path d="M-6 -9L-2.5 -13H2.5L6 -9V6L7.5 9H-7.5L-6 6Z" stroke="currentColor" stroke-width="1.15" stroke-linejoin="round" fill="none"/>' +
          '<path d="M-6 -9H6" stroke="currentColor" stroke-width="0.7" opacity="0.5"/>' +
          '<path d="M6 0H52" stroke="currentColor" stroke-width="2.3" stroke-linecap="round"/>' +
          '<path d="M34 0H52" stroke="currentColor" stroke-width="4" stroke-linecap="round" opacity="0.9"/>' +
        '</g>' +
      '</g>'
    );
  }
  if (disciplineId === 'cooking') {
    // Etched twin-ring copper cauldron + resting ladle + three rising aroma arcs
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M104 128h52v11c0 12-10 21-26 21s-26-9-26-21v-11Z" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
        '<ellipse cx="130" cy="128" rx="26" ry="5" stroke="currentColor" stroke-width="1.05" fill="none"/>' +
        '<circle cx="99.5" cy="135" r="3.6" stroke="currentColor" stroke-width="0.95" fill="none"/>' +
        '<circle cx="160.5" cy="135" r="3.6" stroke="currentColor" stroke-width="0.95" fill="none"/>' +
        '<path d="M142 128l15-21" stroke="currentColor" stroke-width="1.05" fill="none"/>' +
        '<circle cx="158" cy="105.5" r="1.5" fill="currentColor" stroke="none"/>' +
        '<path d="M118 120c-3-5 3-9 0-15M130 119c-3-6 3-11 0-17M142 121c-2.5-5 2.5-8 0-13" stroke="currentColor" stroke-width="0.85" opacity="0.72" fill="none"/>' +
      '</g>'
    );
  }
  if (disciplineId === 'tailoring') {
    // Classical pointed weaving shuttle + crossed silver needle & flowing thread arc
    return (
      '<g class="aoc-astro-watermark" opacity="0.62">' +
        '<path d="M97 130c14-14 52-14 66 0-14 14-52 14-66 0Z" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
        '<path d="M114 130c7-5 25-5 32 0-7 5-25 5-32 0Z" stroke="currentColor" stroke-width="0.8" opacity="0.72" fill="none"/>' +
        '<path d="M122 126.5v7M130 125.5v9M138 126.5v7" stroke="currentColor" stroke-width="0.7" opacity="0.58" fill="none"/>' +
        '<path d="M112 153l36-46" stroke="currentColor" stroke-width="1.1" fill="none"/>' +
        '<ellipse cx="149.5" cy="105" rx="1.6" ry="3.2" transform="rotate(38 149.5 105)" stroke="currentColor" stroke-width="0.8" fill="none"/>' +
        '<path d="M149 107c11 6 14 20 2 32s-26 14-36 10" stroke="currentColor" stroke-width="0.8" stroke-dasharray="2.5 2.5" opacity="0.62" fill="none"/>' +
      '</g>'
    );
  }
  // Alchemy: Etched alembic flask with Water (▽) or Oil (△) inner alchemical seal
  const solventInner = alchemySolvent === 'oil'
    ? '<polygon points="130,130.5 137,142.5 123,142.5" stroke="var(--aoc-vessel-hue)" stroke-width="1" fill="var(--aoc-vessel-hue)" fill-opacity="0.14"/>' +
      '<circle cx="130" cy="138.8" r="1.5" fill="var(--aoc-vessel-hue)" stroke="none"/>'
    : '<polygon points="123,132 137,132 130,144" stroke="var(--aoc-vessel-hue)" stroke-width="1" fill="var(--aoc-vessel-hue)" fill-opacity="0.12"/>' +
      '<line x1="126" y1="135.5" x2="134" y2="135.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.8" opacity="0.75"/>';
  return (
    '<g class="aoc-astro-watermark" opacity="0.64">' +
      '<path d="M124 103h12M126 103v12l-13 18a18.5 18.5 0 1 0 34 0l-13-18v-12" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<path d="M114.5 136c9-3 22-3 31 0" stroke="currentColor" stroke-width="0.75" opacity="0.45" fill="none"/>' +
      '<path d="M119 158h22" stroke="currentColor" stroke-width="0.8" opacity="0.55" fill="none"/>' +
      solventInner +
    '</g>'
  );
}

function buildChordWebLayer(entries, flags, visualState, allPlain) {
  if (!entries || entries.length === 0 || allPlain) {
    return '<g class="aoc-astro-chords" opacity="0.18"><circle cx="130" cy="130" r="68" stroke="currentColor" stroke-width="0.7" stroke-dasharray="2 6" fill="none"/></g>';
  }

  // Map each occupied slot entry to a deterministic point on the r=76 chord ring
  const usedAngles = {};
  const pts = [];
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    const stars = entry.item && entry.item.profile && Array.isArray(entry.item.profile.stars)
      ? entry.item.profile.stars
      : [];
    const lumId = stars[0] ? stars[0].luminary : null;
    const baseObj = LUMINARY_ORDER.find((l) => l.id === lumId);
    let deg = baseObj ? baseObj.angle : ((i * 90 + 45) % 360);
    const key = String(Math.round(deg));
    if (usedAngles[key]) {
      deg = (deg + 24 * usedAngles[key]) % 360;
    }
    usedAngles[key] = (usedAngles[key] || 0) + 1;
    pts.push(polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 75, deg));
  }

  const isClash = visualState === 'clash';
  const isDry = Boolean(flags && flags.isDryStagnant);
  const isSublimated = Boolean(flags && flags.isThermalSublimated);
  const dashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="7 4 2 4"' : '');
  const chordStroke = isClash ? 'var(--aoc-bad)' : 'var(--aoc-vessel-hue)';
  const parts = [];

  if (pts.length === 1) {
    parts.push(
      '<line x1="130" y1="130" x2="' + pts[0].x + '" y2="' + pts[0].y + '" stroke="' + chordStroke + '" stroke-width="0.95" opacity="0.72"' + dashAttr + '/>'
    );
  } else {
    // Perimeter polygon connecting active slot star points
    const polyPoints = pts.map((p) => p.x + ',' + p.y).join(' ');
    parts.push(
      '<polygon points="' + polyPoints + '" stroke="' + chordStroke + '" stroke-width="1" fill="' + chordStroke + '" fill-opacity="0.05" opacity="0.78"' + dashAttr + '/>'
    );
    // For 4 slots, add subtle internal cross-chords completing the astral seal
    if (pts.length >= 4) {
      parts.push(
        '<line x1="' + pts[0].x + '" y1="' + pts[0].y + '" x2="' + pts[2].x + '" y2="' + pts[2].y + '" stroke="' + chordStroke + '" stroke-width="0.75" opacity="0.45"' + dashAttr + '/>' +
        '<line x1="' + pts[1].x + '" y1="' + pts[1].y + '" x2="' + pts[3].x + '" y2="' + pts[3].y + '" stroke="' + chordStroke + '" stroke-width="0.75" opacity="0.45"' + dashAttr + '/>'
      );
    }
  }

  // Vertex pin dots
  for (let i = 0; i < pts.length; i++) {
    parts.push(
      '<circle cx="' + pts[i].x + '" cy="' + pts[i].y + '" r="2.6" fill="' + chordStroke + '" stroke="none" opacity="0.92"/>' +
      '<circle cx="' + pts[i].x + '" cy="' + pts[i].y + '" r="5.5" stroke="' + chordStroke + '" stroke-width="0.7" opacity="0.35" fill="none"/>'
    );
  }

  // Thermal Sublimation twin counter-rings (Silver + Gold harmony halo)
  if (isSublimated) {
    parts.push(
      '<circle class="aoc-astro-subl-ring-a" cx="130" cy="130" r="65" stroke="#d4a56a" stroke-width="0.9" stroke-dasharray="28 16" opacity="0.68" fill="none"/>' +
      '<circle class="aoc-astro-subl-ring-b" cx="130" cy="130" r="60" stroke="#9fb4c7" stroke-width="0.9" stroke-dasharray="20 18" opacity="0.62" fill="none"/>'
    );
  }

  // Clash eccentric offset ring (subtle disharmony)
  const offsetTransform = isClash ? ' transform="translate(2.5 -1.8)"' : '';
  return '<g class="aoc-astro-chords"' + offsetTransform + '>' + parts.join('') + '</g>';
}

function buildBarycenterLayer(reaction, visualState, allPlain) {
  if (allPlain) {
    return (
      '<g class="aoc-astro-barycenter">' +
        '<circle cx="130" cy="130" r="46" stroke="currentColor" stroke-width="0.75" opacity="0.24" fill="none"/>' +
        '<circle cx="130" cy="130" r="24" stroke="currentColor" stroke-width="0.65" opacity="0.2" fill="none"/>' +
      '</g>'
    );
  }

  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const ratios = tp && tp.ratios ? tp.ratios : null;
  const rawS = hasPrima && ratios && Number.isFinite(ratios.sulfur) ? ratios.sulfur : (hasPrima ? (tp.sulfur / tp.total) : 0.333);
  const rawM = hasPrima && ratios && Number.isFinite(ratios.mercury) ? ratios.mercury : (hasPrima ? (tp.mercury / tp.total) : 0.334);
  const rawL = hasPrima && ratios && Number.isFinite(ratios.salt) ? ratios.salt : (hasPrima ? (tp.salt / tp.total) : 0.333);
  const ratioSum = (rawS + rawM + rawL) || 1;
  const sPct = rawS / ratioSum;
  const mPct = rawM / ratioSum;
  const lPct = rawL / ratioSum;

  // Equilateral alchemical triangle vertices (radius 48 around 130,130)
  // Top = Sulfur, Bottom-Left = Mercury, Bottom-Right = Salt (NO text labels inside!)
  const vS = { x: 130, y: 82 };
  const vM = { x: 88.43, y: 154 };
  const vL = { x: 171.57, y: 154 };

  const bx = Number((vS.x * sPct + vM.x * mPct + vL.x * lPct).toFixed(2));
  const by = Number((vS.y * sPct + vM.y * mPct + vL.y * lPct).toFixed(2));

  const isInverted = visualState === 'inverted';
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const invertTransform = isInverted ? ' transform="translate(0 260) scale(1 -1)"' : '';

  const coreNode = isInverted
    ? (
      // Hollow eclipse ring when mirror-inverted
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="6.2" fill="#0d0c14" stroke="#b8c4d4" stroke-width="1.4"/>' +
      '<circle cx="' + bx + '" cy="' + by + '" r="10.5" fill="none" stroke="#9fb4c7" stroke-width="0.7" opacity="0.45"/>'
    )
    : (
      '<circle cx="' + bx + '" cy="' + by + '" r="' + (isGolden ? '11.5' : '8.5') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.18' : '0.08') + '" stroke="none"/>' +
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="' + (hasPrima ? '3.4' : '2.2') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.96' : '0.45') + '" stroke="none"/>'
    );

  return (
    '<g class="aoc-astro-barycenter"' + invertTransform + '>' +
      '<polygon points="' + vS.x + ',' + vS.y + ' ' + vM.x + ',' + vM.y + ' ' + vL.x + ',' + vL.y + '" stroke="currentColor" stroke-width="0.75" opacity="' + (hasPrima ? '0.32' : '0.16') + '" fill="none"/>' +
      '<circle cx="' + vS.x + '" cy="' + vS.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      '<circle cx="' + vM.x + '" cy="' + vM.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      '<circle cx="' + vL.x + '" cy="' + vL.y + '" r="1.6" fill="currentColor" opacity="0.42" stroke="none"/>' +
      // Center golden equilibrium target ring (subtle visual tell in blackbox mode)
      '<circle cx="130" cy="130" r="16" stroke="' + (isGolden ? '#d4a56a' : 'currentColor') + '" stroke-width="' + (isGolden ? '1.1' : '0.7') + '" stroke-dasharray="' + (isGolden ? 'none' : '2 4') + '" opacity="' + (isGolden ? '0.78' : '0.24') + '" fill="none"/>' +
      coreNode +
    '</g>'
  );
}

function renderDisciplineStageSvg(disciplineId, reaction, slots, options) {
  const disc = disciplineId || 'alchemy';
  const visualState = resolveStageVisualState(reaction);
  const entries = (reaction && Array.isArray(reaction.entries)) ? reaction.entries : [];
  const flags = (reaction && reaction.flags) ? reaction.flags : {};
  const alchemySolvent = (options && options.alchemySolvent === 'oil') ? 'oil' : 'water';
  const allPlain = entries.length > 0 && entries.every((e) => e.item && e.item.profile && e.item.profile.domain === 'plain');

  const hasP = Boolean(slots && slots.primary);
  const hasS = Boolean(slots && slots.secondary);
  const hasM = Boolean(slots && slots.medium);
  const hasC = Boolean(slots && slots.catalyst);

  // Determine dominant & secondary luminary hues for subsurface mist veil (L1)
  const domLums = (reaction && Array.isArray(reaction.dominantLuminaries)) ? reaction.dominantLuminaries : [];
  const activeLumSet = new Set();
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item && entries[i].item.profile && Array.isArray(entries[i].item.profile.stars)
      ? entries[i].item.profile.stars
      : [];
    for (let j = 0; j < stars.length; j++) {
      if (stars[j] && stars[j].luminary) activeLumSet.add(stars[j].luminary);
    }
  }

  let primaryHue = (domLums[0] && LUMINARY_COLOR_PALETTE[domLums[0].id]) ? LUMINARY_COLOR_PALETTE[domLums[0].id].hex : '#8e887f';
  let secondaryHue = (domLums[1] && LUMINARY_COLOR_PALETTE[domLums[1].id]) ? LUMINARY_COLOR_PALETTE[domLums[1].id].hex : '#5f8fa0';
  if (disc === 'alchemy' && alchemySolvent === 'oil' && !allPlain) {
    secondaryHue = '#c88c42';
    if (entries.length === 0) primaryHue = '#b9884a';
  }
  if (visualState === 'inverted') {
    primaryHue = '#9fb4c7';
    secondaryHue = '#5e6b7c';
  } else if (allPlain) {
    primaryHue = '#9a9387';
    secondaryHue = '#6d6962';
  }

  // Deterministic rotation angle for the astrolabe dial (aligns dominant luminary smoothly toward North)
  const primaryLumObj = domLums[0] ? LUMINARY_ORDER.find((l) => l.id === domLums[0].id) : null;
  const dialRotateDeg = (!allPlain && primaryLumObj) ? Number((-primaryLumObj.angle).toFixed(2)) : 0;

  // Mist centers drift apart on clash, intertwine on harmonic/sublimation
  const mistA = visualState === 'clash' ? { cx: 92, cy: 96, r: 66 } : { cx: 112, cy: 112, r: 74 };
  const mistB = visualState === 'clash' ? { cx: 168, cy: 164, r: 66 } : { cx: 150, cy: 148, r: 72 };
  const mistOpacity = entries.length === 0 ? '0.11' : (allPlain ? '0.13' : '0.26');

  // Four hairline conduits linking center astrolabe to surrounding satellite slots
  const tethers =
    '<g class="aoc-svg-tethers">' +
      '<line class="aoc-tether' + (hasP ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" x1="54" y1="54" x2="10" y2="10"/>' +
      '<line class="aoc-tether' + (hasS ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" x1="206" y1="54" x2="250" y2="10"/>' +
      '<line class="aoc-tether' + (hasM ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" x1="54" y1="206" x2="10" y2="250"/>' +
      '<line class="aoc-tether' + (hasC ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" x1="206" y1="206" x2="250" y2="250"/>' +
    '</g>';

  // L1: Subsurface Mist Veil
  const defs =
    '<defs>' +
      '<clipPath id="aoc-astrolabe-clip"><circle cx="130" cy="130" r="102"/></clipPath>' +
      '<radialGradient id="aoc-veil-grad-a" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="' + primaryHue + '" stop-opacity="0.9"/>' +
        '<stop offset="65%" stop-color="' + primaryHue + '" stop-opacity="0.22"/>' +
        '<stop offset="100%" stop-color="' + primaryHue + '" stop-opacity="0"/>' +
      '</radialGradient>' +
      '<radialGradient id="aoc-veil-grad-b" cx="50%" cy="50%" r="50%">' +
        '<stop offset="0%" stop-color="' + secondaryHue + '" stop-opacity="0.85"/>' +
        '<stop offset="65%" stop-color="' + secondaryHue + '" stop-opacity="0.2"/>' +
        '<stop offset="100%" stop-color="' + secondaryHue + '" stop-opacity="0"/>' +
      '</radialGradient>' +
    '</defs>';

  const layerMist =
    '<g class="aoc-astro-mist" clip-path="url(#aoc-astrolabe-clip)" opacity="' + mistOpacity + '">' +
      '<circle class="aoc-mist-orb-a" cx="' + mistA.cx + '" cy="' + mistA.cy + '" r="' + mistA.r + '" fill="url(#aoc-veil-grad-a)" stroke="none"/>' +
      '<circle class="aoc-mist-orb-b" cx="' + mistB.cx + '" cy="' + mistB.cy + '" r="' + mistB.r + '" fill="url(#aoc-veil-grad-b)" stroke="none"/>' +
    '</g>';

  // L2: Outer hairline bezels + rotating 7-luminary ecliptic dial
  const lumGlyphs = allPlain
    ? ''
    : LUMINARY_ORDER.map((lum) => {
        const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 91, lum.angle);
        return renderMiniLuminaryGlyph(lum.id, pt.x, pt.y, activeLumSet.has(lum.id));
      }).join('');

  const layerDial =
    '<g class="aoc-astro-bezel">' +
      '<circle cx="130" cy="130" r="111" stroke="currentColor" stroke-width="0.65" opacity="0.24" fill="none"/>' +
      '<circle cx="130" cy="130" r="102" stroke="currentColor" stroke-width="0.85" opacity="0.34" fill="none"/>' +
      '<circle cx="130" cy="130" r="81" stroke="currentColor" stroke-width="0.65" stroke-dasharray="1.5 5" opacity="0.26" fill="none"/>' +
      '<path d="M130 14v7M130 239v7M14 130h7M239 130h7" stroke="currentColor" stroke-width="1" opacity="0.48"/>' +
      CACHED_DIAL_TICKS +
    '</g>' +
    '<g class="aoc-astrolabe-dial" style="transform:rotate(' + dialRotateDeg + 'deg);">' +
      lumGlyphs +
    '</g>';

  // L3: Geometric Chord Web
  const layerChords = buildChordWebLayer(entries, flags, visualState, allPlain);

  // L4: Tri-Prima Barycenter Compass
  const layerBarycenter = buildBarycenterLayer(reaction, visualState, allPlain);

  // L5: Etched Discipline Micro-Watermark
  const layerWatermark = buildDisciplineWatermark(disc, alchemySolvent);

  return (
    '<svg class="aoc-stage-svg aoc-astrolabe-svg" viewBox="0 0 260 260" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      ' data-aoc-stage-discipline="' + disc + '" data-aoc-stage-state="' + visualState + '"' +
      ' data-aoc-solvent="' + (disc === 'alchemy' ? alchemySolvent : 'none') + '"' +
      ' data-aoc-slot-count="' + entries.length + '" aria-hidden="true">' +
      defs +
      tethers +
      layerMist +
      layerDial +
      layerChords +
      layerBarycenter +
      layerWatermark +
    '</svg>'
  );
}

module.exports = {
  resolveStageVisualState,
  renderStageArtSvg: renderDisciplineStageSvg,
  renderDisciplineStageSvg
};
