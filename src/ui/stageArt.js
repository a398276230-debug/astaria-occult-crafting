'use strict';

const { STAR_LEXICON } = require('../core/occultLexicon.js');
const { normalizeSlotItems } = require('../core/slotAllocation.js');
const { LUMINARY_COLOR_PALETTE } = require('../core/riddleComposer.js');

const ASTROLABE_CX = 180;
const ASTROLABE_CY = 180;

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
  const dcMod = Number(reaction.dcMod) || 0;
  const vol = Number(reaction.volatility) || 0;
  if (f.isInverted) return 'inverted';
  if (f.isThermalClash || f.hasOverload || f.isCookingTaboo || f.isDryStagnant || vol >= 4 || dcMod >= 3) {
    return 'clash';
  }
  if (reaction.polarization) return 'polarized';
  if (reaction.canProduce && ((reaction.triPrima && reaction.triPrima.inGoldenMercuryBand) || f.isThermalSublimated || dcMod <= -2)) {
    return 'harmonic';
  }
  return 'charging';
}

function renderMiniLuminaryGlyph(id, x, y, active) {
  const op = active ? '0.96' : '0.26';
  const sw = active ? '1.3' : '0.9';
  const stroke = active ? 'var(--aoc-vessel-hue)' : 'currentColor';
  let inner = '';
  if (id === 'sun') {
    inner = '<circle cx="0" cy="0" r="4.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><circle cx="0" cy="0" r="1.2" fill="' + stroke + '" stroke="none"/>';
  } else if (id === 'moon') {
    inner = '<path d="M1.6-4a4 4 0 1 0 0 8 3.2 3.2 0 0 1 0-8Z" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mars') {
    inner = '<circle cx="-1" cy="1.1" r="3.1" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M1.2-1L4-3.8M1.8-3.8h2.2v2.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'mercury') {
    inner = '<circle cx="0" cy="0" r="2.7" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M-2.6-4a2.8 2.8 0 0 0 5.2 0M0 2.7v2.8M-1.8 4.4h3.6" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'jupiter') {
    inner = '<path d="M-3-3.2c2.5 0 3.7 1.4 2.5 3.4L-2.8 1.9h6M1.2-3.8v8.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else if (id === 'venus') {
    inner = '<circle cx="0" cy="-1.4" r="2.9" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><path d="M0 1.5v3.8M-2.1 3.7h4.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  } else {
    inner = '<path d="M-2.5-4.1v7.4M-4-2.1h3M-2.5 0.4c1.9-1.6 4-0.9 4 1.3 0 1.5-0.8 2.5-2.1 3.2" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/>';
  }
  const halo = active
    ? '<circle cx="0" cy="0" r="8.6" fill="var(--aoc-vessel-hue)" opacity="0.16" stroke="none"/>'
    : '';
  return '<g class="aoc-astro-glyph' + (active ? ' aoc-glyph-active' : '') + '" transform="translate(' + x + ' ' + y + ')" opacity="' + op + '">' + halo + inner + '</g>';
}

function buildDialTicks() {
  const parts = [];
  for (let i = 0; i < 72; i++) {
    const deg = i * 5;
    const isMajor = i % 6 === 0;
    const rOuter = 156;
    const rInner = isMajor ? 147 : 151.5;
    const p1 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rOuter, deg);
    const p2 = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, rInner, deg);
    parts.push(
      '<line x1="' + p1.x + '" y1="' + p1.y + '" x2="' + p2.x + '" y2="' + p2.y + '"' +
      ' stroke="currentColor" stroke-width="' + (isMajor ? '1.05' : '0.65') + '"' +
      ' opacity="' + (isMajor ? '0.45' : '0.2') + '"/>'
    );
  }
  return parts.join('');
}

const CACHED_DIAL_TICKS = buildDialTicks();

function build26StarRingLayer(activeStarSet, allPlain) {
  if (allPlain) {
    return '<g class="aoc-astro-26stars" opacity="0.18"><circle cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.7" stroke-dasharray="1.5 6" fill="none"/></g>';
  }
  const parts = [
    '<circle cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.65" stroke-dasharray="1.5 4.5" opacity="0.28" fill="none"/>'
  ];
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    const st = STAR_LEXICON[i];
    const angle = Number.isFinite(st.orbitAngle) ? st.orbitAngle : (i * (360 / STAR_LEXICON.length));
    const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 122, angle);
    const active = activeStarSet.has(st.starName);
    const lumPal = LUMINARY_COLOR_PALETTE[st.luminary];
    const color = active && lumPal ? lumPal.hex : 'currentColor';
    if (active) {
      parts.push(
        '<g class="aoc-star-point aoc-star-active" data-aoc-star="' + st.starName + '">' +
          '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="6.5" fill="' + color + '" opacity="0.2" stroke="none"/>' +
          '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="2.6" fill="' + color + '" stroke="none" opacity="0.96"/>' +
          '<path d="M' + (pt.x - 5.2).toFixed(1) + ' ' + pt.y + 'H' + (pt.x + 5.2).toFixed(1) +
            'M' + pt.x + ' ' + (pt.y - 5.2).toFixed(1) + 'V' + (pt.y + 5.2).toFixed(1) +
            '" stroke="' + color + '" stroke-width="0.65" opacity="0.72"/>' +
        '</g>'
      );
    } else {
      const r = st.tier === 'primary' ? '1.35' : '0.95';
      parts.push(
        '<circle class="aoc-star-point" cx="' + pt.x + '" cy="' + pt.y + '" r="' + r + '" fill="currentColor" opacity="' + (st.tier === 'primary' ? '0.32' : '0.18') + '" stroke="none"/>'
      );
    }
  }
  return '<g class="aoc-astro-26stars">' + parts.join('') + '</g>';
}

function buildDisciplineWatermark(disciplineId, alchemySolvent) {
  // Centered around (180, 180) inside r=48 inner ring
  let inner = '';
  if (disciplineId === 'forging') {
    inner =
      '<path d="M-38 5Q-30 1-20 1H28V7H16Q10 9 9 16V20Q11 27 20 30L22 36H-22L-20 30Q-11 27-9 20V16Q-10 11-14 9Q-28 9-38 5Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" fill="none"/>' +
      '<path d="M-8 16H8" stroke="currentColor" stroke-width="0.7" opacity="0.4"/>' +
      '<g transform="translate(-12 -9) rotate(-6)">' +
        '<path d="M-6 -9L-2.5 -13H2.5L6 -9V6L7.5 9H-7.5L-6 6Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round" fill="none"/>' +
        '<path d="M-6 -9H6" stroke="currentColor" stroke-width="0.75" opacity="0.5"/>' +
        '<path d="M6 0H52" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M34 0H52" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" opacity="0.9"/>' +
      '</g>';
  } else if (disciplineId === 'cooking') {
    inner =
      '<path d="M-26 -2h52v11c0 12-10 21-26 21s-26-9-26-21v-11Z" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<ellipse cx="0" cy="-2" rx="26" ry="5" stroke="currentColor" stroke-width="1.1" fill="none"/>' +
      '<circle cx="-30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<circle cx="30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<path d="M12 -2l15-21" stroke="currentColor" stroke-width="1.1" fill="none"/>' +
      '<circle cx="28" cy="-24.5" r="1.6" fill="currentColor" stroke="none"/>' +
      '<path d="M-12 -10c-3-5 3-9 0-15M0 -11c-3-6 3-11 0-17M12 -9c-2.5-5 2.5-8 0-13" stroke="currentColor" stroke-width="0.9" opacity="0.72" fill="none"/>';
  } else if (disciplineId === 'tailoring') {
    inner =
      '<path d="M-33 0c14-14 52-14 66 0-14 14-52 14-66 0Z" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<path d="M-16 0c7-5 25-5 32 0-7 5-25 5-32 0Z" stroke="currentColor" stroke-width="0.85" opacity="0.72" fill="none"/>' +
      '<path d="M-8 -3.5v7M0 -4.5v9M8 -3.5v7" stroke="currentColor" stroke-width="0.75" opacity="0.58" fill="none"/>' +
      '<path d="M-18 23l36-46" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<ellipse cx="19.5" cy="-25" rx="1.6" ry="3.2" transform="rotate(38 19.5 -25)" stroke="currentColor" stroke-width="0.85" fill="none"/>' +
      '<path d="M19 -23c11 6 14 20 2 32s-26 14-36 10" stroke="currentColor" stroke-width="0.85" stroke-dasharray="2.5 2.5" opacity="0.62" fill="none"/>';
  } else {
    const solventInner = alchemySolvent === 'oil'
      ? '<polygon points="0,0.5 7,12.5 -7,12.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.16"/>' +
        '<circle cx="0" cy="8.8" r="1.6" fill="var(--aoc-vessel-hue)" stroke="none"/>'
      : '<polygon points="-7,2 7,2 0,14" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.14"/>' +
        '<line x1="-4" y1="5.5" x2="4" y2="5.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.85" opacity="0.75"/>';
    inner =
      '<path d="M-6 -27h12M-4 -27v12l-13 18a18.5 18.5 0 1 0 34 0l-13-18v-12" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<path d="M-15.5 6c9-3 22-3 31 0" stroke="currentColor" stroke-width="0.8" opacity="0.45" fill="none"/>' +
      '<path d="M-11 28h22" stroke="currentColor" stroke-width="0.85" opacity="0.55" fill="none"/>' +
      solventInner;
  }
  return '<g class="aoc-astro-watermark" transform="translate(180 180) scale(1.06)" opacity="0.64">' + inner + '</g>';
}

function getSlotLeadAngle(items, fallbackDeg) {
  for (let i = 0; i < items.length; i++) {
    const stars = items[i] && items[i].profile && Array.isArray(items[i].profile.stars)
      ? items[i].profile.stars
      : [];
    if (stars[0]) {
      const st = STAR_LEXICON.find((s) => s.starName === stars[0].starName);
      if (st && Number.isFinite(st.orbitAngle)) return st.orbitAngle;
      const lum = LUMINARY_ORDER.find((l) => l.id === stars[0].luminary);
      if (lum) return lum.angle;
    }
  }
  return fallbackDeg;
}

function buildDirectedChordWebLayer(slots, reaction, flags, visualState, allPlain) {
  const pItems = normalizeSlotItems(slots && slots.primary);
  const sItems = normalizeSlotItems(slots && slots.secondary);
  const mItems = normalizeSlotItems(slots && slots.medium);
  const cItems = normalizeSlotItems(slots && slots.catalyst);
  const totalCount = pItems.length + sItems.length + mItems.length + cItems.length;

  if (totalCount === 0 || allPlain) {
    return '<g class="aoc-astro-chords" opacity="0.18"><circle cx="180" cy="180" r="96" stroke="currentColor" stroke-width="0.75" stroke-dasharray="2 6" fill="none"/></g>';
  }

  const isClash = visualState === 'clash';
  const isDry = Boolean(flags && flags.isDryStagnant);
  const isSublimated = Boolean(flags && flags.isThermalSublimated);
  const isPolarized = Boolean(reaction && reaction.polarization);
  const dashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="8 4 2 4"' : '');
  const chordStroke = isClash ? 'var(--aoc-bad)' : (isPolarized ? '#e2984a' : 'var(--aoc-vessel-hue)');

  const parts = [];
  const pPt = pItems.length > 0 ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(pItems, 315)) : null;
  const sPt = sItems.length > 0 ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(sItems, 45)) : null;
  const mPt = mItems.length > 0 ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(mItems, 225)) : null;
  const cPt = cItems.length > 0 ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(cItems, 135)) : null;

  // Directed twin-strand arc from A (Matrix) -> B (Intruder)
  if (pPt && sPt) {
    const midX = (pPt.x + sPt.x) / 2;
    const midY = (pPt.y + sPt.y) / 2;
    const ctrl1X = Number(((midX + ASTROLABE_CX * 0.45) / 1.45).toFixed(2));
    const ctrl1Y = Number(((midY + ASTROLABE_CY * 0.45) / 1.45).toFixed(2));
    const ctrl2X = Number((midX + (ASTROLABE_CX - midX) * 0.58).toFixed(2));
    const ctrl2Y = Number((midY + (ASTROLABE_CY - midY) * 0.58).toFixed(2));
    parts.push(
      '<path d="M' + pPt.x + ' ' + pPt.y + ' Q' + ctrl1X + ' ' + ctrl1Y + ' ' + sPt.x + ' ' + sPt.y +
        '" stroke="' + chordStroke + '" stroke-width="1.35" opacity="0.86" fill="none"' + dashAttr + '/>' +
      '<path d="M' + pPt.x + ' ' + pPt.y + ' Q' + ctrl2X + ' ' + ctrl2Y + ' ' + sPt.x + ' ' + sPt.y +
        '" stroke="' + chordStroke + '" stroke-width="0.75" opacity="0.45" fill="none"' + dashAttr + '/>'
    );
  } else if (pPt) {
    parts.push('<line x1="180" y1="180" x2="' + pPt.x + '" y2="' + pPt.y + '" stroke="' + chordStroke + '" stroke-width="1.15" opacity="0.75"/>');
  } else if (sPt) {
    parts.push('<line x1="180" y1="180" x2="' + sPt.x + '" y2="' + sPt.y + '" stroke="' + chordStroke + '" stroke-width="1.05" opacity="0.65"/>');
  }

  // Slot C forms a harmonic buffer ring connecting toward center
  if (mPt) {
    parts.push(
      '<line x1="180" y1="180" x2="' + mPt.x + '" y2="' + mPt.y + '" stroke="' + chordStroke + '" stroke-width="0.95" opacity="0.62" stroke-dasharray="3 3"/>' +
      '<circle cx="180" cy="180" r="76" stroke="' + chordStroke + '" stroke-width="0.85" opacity="0.48" fill="none"/>'
    );
  }

  // Slot D projects an astral catalyst seal & internal diamond chord
  if (cPt) {
    parts.push(
      '<line x1="180" y1="180" x2="' + cPt.x + '" y2="' + cPt.y + '" stroke="' + chordStroke + '" stroke-width="0.95" opacity="0.74"/>' +
      '<polygon points="180,104 256,180 180,256 104,180" stroke="' + chordStroke + '" stroke-width="0.7" opacity="0.28" fill="none"' + dashAttr + '/>'
    );
  }

  // A (Matrix: double solid ring anchor), B (Intruder: diamond star arrow), C/D nodes
  if (pPt) {
    parts.push(
      '<circle cx="' + pPt.x + '" cy="' + pPt.y + '" r="7.5" stroke="' + chordStroke + '" stroke-width="1.1" opacity="0.68" fill="none"/>' +
      '<circle cx="' + pPt.x + '" cy="' + pPt.y + '" r="3.6" fill="' + chordStroke + '" stroke="none" opacity="0.96"/>'
    );
  }
  if (sPt) {
    parts.push(
      '<polygon points="' + sPt.x + ',' + (sPt.y - 5.6).toFixed(1) + ' ' + (sPt.x + 5.6).toFixed(1) + ',' + sPt.y + ' ' +
        sPt.x + ',' + (sPt.y + 5.6).toFixed(1) + ' ' + (sPt.x - 5.6).toFixed(1) + ',' + sPt.y +
        '" stroke="' + chordStroke + '" stroke-width="1.15" fill="' + chordStroke + '" fill-opacity="0.26"/>'
    );
  }
  if (mPt) {
    parts.push(
      '<circle cx="' + mPt.x + '" cy="' + mPt.y + '" r="4.5" stroke="' + chordStroke + '" stroke-width="1.1" fill="none" opacity="0.82"/>'
    );
  }
  if (cPt) {
    parts.push(
      '<circle cx="' + cPt.x + '" cy="' + cPt.y + '" r="3.2" fill="' + chordStroke + '" stroke="none" opacity="0.9"/>' +
      '<circle cx="' + cPt.x + '" cy="' + cPt.y + '" r="6.8" stroke="' + chordStroke + '" stroke-width="0.75" stroke-dasharray="2 2" opacity="0.55" fill="none"/>'
    );
  }

  // Thermal Sublimation twin counter-rings
  if (isSublimated) {
    parts.push(
      '<circle class="aoc-astro-subl-ring-a" cx="180" cy="180" r="88" stroke="#d4a56a" stroke-width="1.05" stroke-dasharray="32 18" opacity="0.72" fill="none"/>' +
      '<circle class="aoc-astro-subl-ring-b" cx="180" cy="180" r="82" stroke="#9fb4c7" stroke-width="1.05" stroke-dasharray="24 20" opacity="0.66" fill="none"/>'
    );
  }

  // Polarization crown pulse ring
  if (isPolarized) {
    parts.push(
      '<circle class="aoc-astro-polar-ring" cx="180" cy="180" r="106" stroke="#e2984a" stroke-width="1.2" stroke-dasharray="14 8" opacity="0.75" fill="none"/>'
    );
  }

  const offsetTransform = isClash ? ' transform="translate(2.5 -1.8)"' : '';
  return '<g class="aoc-astro-chords"' + offsetTransform + '>' + parts.join('') + '</g>';
}

function buildBarycenterLayer(reaction, visualState, allPlain) {
  if (allPlain) {
    return (
      '<g class="aoc-astro-barycenter">' +
        '<circle cx="180" cy="180" r="56" stroke="currentColor" stroke-width="0.8" opacity="0.24" fill="none"/>' +
        '<circle cx="180" cy="180" r="30" stroke="currentColor" stroke-width="0.7" opacity="0.2" fill="none"/>' +
      '</g>'
    );
  }

  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const ratios = tp && tp.ratios ? tp.ratios : null;
  const rawS = hasPrima && ratios && Number.isFinite(ratios.sulfur) ? ratios.sulfur : 0.333;
  const rawM = hasPrima && ratios && Number.isFinite(ratios.mercury) ? ratios.mercury : 0.334;
  const rawL = hasPrima && ratios && Number.isFinite(ratios.salt) ? ratios.salt : 0.333;
  const ratioSum = (rawS + rawM + rawL) || 1;
  const sPct = rawS / ratioSum;
  const mPct = rawM / ratioSum;
  const lPct = rawL / ratioSum;

  const vS = { x: 180, y: 122 };
  const vM = { x: 129.77, y: 209 };
  const vL = { x: 230.23, y: 209 };

  const bx = Number((vS.x * sPct + vM.x * mPct + vL.x * lPct).toFixed(2));
  const by = Number((vS.y * sPct + vM.y * mPct + vL.y * lPct).toFixed(2));

  const isInverted = visualState === 'inverted';
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const invertTransform = isInverted ? ' transform="translate(0 360) scale(1 -1)"' : '';

  const coreNode = isInverted
    ? (
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="7" fill="#0d0c14" stroke="#b8c4d4" stroke-width="1.5"/>' +
      '<circle cx="' + bx + '" cy="' + by + '" r="12" fill="none" stroke="#9fb4c7" stroke-width="0.75" opacity="0.48"/>'
    )
    : (
      '<circle cx="' + bx + '" cy="' + by + '" r="' + (isGolden ? '13.5' : '9.5') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.2' : '0.08') + '" stroke="none"/>' +
      '<circle class="aoc-bary-dot" cx="' + bx + '" cy="' + by + '" r="' + (hasPrima ? '4' : '2.4') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.96' : '0.45') + '" stroke="none"/>'
    );

  return (
    '<g class="aoc-astro-barycenter"' + invertTransform + '>' +
      '<polygon points="' + vS.x + ',' + vS.y + ' ' + vM.x + ',' + vM.y + ' ' + vL.x + ',' + vL.y + '" stroke="currentColor" stroke-width="0.85" opacity="' + (hasPrima ? '0.34' : '0.16') + '" fill="none"/>' +
      '<circle cx="' + vS.x + '" cy="' + vS.y + '" r="1.9" fill="currentColor" opacity="0.45" stroke="none"/>' +
      '<circle cx="' + vM.x + '" cy="' + vM.y + '" r="1.9" fill="currentColor" opacity="0.45" stroke="none"/>' +
      '<circle cx="' + vL.x + '" cy="' + vL.y + '" r="1.9" fill="currentColor" opacity="0.45" stroke="none"/>' +
      '<circle cx="180" cy="180" r="20" stroke="' + (isGolden ? '#d4a56a' : 'currentColor') + '" stroke-width="' + (isGolden ? '1.25' : '0.75') + '" stroke-dasharray="' + (isGolden ? 'none' : '2 4') + '" opacity="' + (isGolden ? '0.82' : '0.26') + '" fill="none"/>' +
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

  const hasP = normalizeSlotItems(slots && slots.primary).length > 0;
  const hasS = normalizeSlotItems(slots && slots.secondary).length > 0;
  const hasM = normalizeSlotItems(slots && slots.medium).length > 0;
  const hasC = normalizeSlotItems(slots && slots.catalyst).length > 0;

  const domLums = (reaction && Array.isArray(reaction.dominantLuminaries)) ? reaction.dominantLuminaries : [];
  const activeLumSet = new Set();
  const activeStarSet = new Set();
  for (let i = 0; i < entries.length; i++) {
    const stars = entries[i].item && entries[i].item.profile && Array.isArray(entries[i].item.profile.stars)
      ? entries[i].item.profile.stars
      : [];
    for (let j = 0; j < stars.length; j++) {
      if (stars[j] && stars[j].luminary) activeLumSet.add(stars[j].luminary);
      if (stars[j] && stars[j].starName) activeStarSet.add(stars[j].starName);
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

  const primaryLumObj = domLums[0] ? LUMINARY_ORDER.find((l) => l.id === domLums[0].id) : null;
  const dialRotateDeg = (!allPlain && primaryLumObj) ? Number((-primaryLumObj.angle).toFixed(2)) : 0;

  const mistA = visualState === 'clash' ? { cx: 126, cy: 132, r: 92 } : { cx: 155, cy: 155, r: 102 };
  const mistB = visualState === 'clash' ? { cx: 234, cy: 228, r: 92 } : { cx: 205, cy: 205, r: 98 };
  const mistOpacity = entries.length === 0 ? '0.12' : (allPlain ? '0.14' : '0.28');

  const tethers =
    '<g class="aoc-svg-tethers">' +
      '<line class="aoc-tether' + (hasP ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" x1="72" y1="72" x2="10" y2="10"/>' +
      '<line class="aoc-tether' + (hasS ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" x1="288" y1="72" x2="350" y2="10"/>' +
      '<line class="aoc-tether' + (hasM ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" x1="72" y1="288" x2="10" y2="350"/>' +
      '<line class="aoc-tether' + (hasC ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" x1="288" y1="288" x2="350" y2="350"/>' +
    '</g>';

  const defs =
    '<defs>' +
      '<clipPath id="aoc-astrolabe-clip"><circle cx="180" cy="180" r="146"/></clipPath>' +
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

  const lumGlyphs = allPlain
    ? ''
    : LUMINARY_ORDER.map((lum) => {
        const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 136, lum.angle);
        return renderMiniLuminaryGlyph(lum.id, pt.x, pt.y, activeLumSet.has(lum.id));
      }).join('');

  const layerDial =
    '<g class="aoc-astro-bezel">' +
      '<circle cx="180" cy="180" r="159" stroke="currentColor" stroke-width="0.7" opacity="0.24" fill="none"/>' +
      '<circle cx="180" cy="180" r="146" stroke="currentColor" stroke-width="0.9" opacity="0.36" fill="none"/>' +
      '<path d="M180 12v9M180 339v9M12 180h9M339 180h9" stroke="currentColor" stroke-width="1.1" opacity="0.5"/>' +
      CACHED_DIAL_TICKS +
    '</g>' +
    '<g class="aoc-astrolabe-dial" style="transform:rotate(' + dialRotateDeg + 'deg);">' +
      lumGlyphs +
    '</g>';

  const layer26Stars = build26StarRingLayer(activeStarSet, allPlain);
  const layerChords = buildDirectedChordWebLayer(slots, reaction, flags, visualState, allPlain);
  const layerBarycenter = buildBarycenterLayer(reaction, visualState, allPlain);
  const layerWatermark = buildDisciplineWatermark(disc, alchemySolvent);

  return (
    '<svg class="aoc-stage-svg aoc-astrolabe-svg" viewBox="0 0 360 360" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      ' data-aoc-stage-discipline="' + disc + '" data-aoc-stage-state="' + visualState + '"' +
      ' data-aoc-solvent="' + (disc === 'alchemy' ? alchemySolvent : 'none') + '"' +
      ' data-aoc-volatility="' + (Number(reaction && reaction.volatility) || 0) + '"' +
      ' data-aoc-slot-count="' + entries.length + '" aria-hidden="true">' +
      defs +
      tethers +
      layerMist +
      layerDial +
      layer26Stars +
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
