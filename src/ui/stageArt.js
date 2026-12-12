'use strict';

const { STAR_LEXICON, resolveCraftTechnique } = require('../core/occultLexicon.js');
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

const AST_LAYER_ORDER = Object.freeze([
  'mist',
  'tethers',
  'soul',
  'rank0',
  'rank1',
  'rank2',
  'rank3',
  'rank4'
]);

// C+ Precision Astrolabe Optics:
// Celestial rings, 26 stars, luminary glyphs, and transmutation twin chords NEVER apply gaussian DOF blur,
// keeping every star flare and Bezier chord razor-sharp at all depths.
// Only the central discipline vessel watermark (soul backdrop at 180,180) recedes in opacity and soft DOF
// as materials enter so it never collides visually with center chords or the TriPrima barycenter.
const SOUL_DOF_OPACITY_BY_DEPTH = [0.50, 0.24, 0.20, 0.18, 0.16];
const SOUL_DOF_FILTER_BY_DEPTH = ['', 'url(#aoc-dof-1)', 'url(#aoc-dof-2)', 'url(#aoc-dof-3)', 'url(#aoc-dof-4)'];

function resolveSoulBackdropOptics(activeDepth, allPlain) {
  if (allPlain) {
    return {
      opacity: 0.62,
      filterUrl: '',
      dofDiff: 0
    };
  }
  const diff = Math.max(0, Math.min(4, Number(activeDepth) || 0));
  return {
    opacity: SOUL_DOF_OPACITY_BY_DEPTH[diff],
    filterUrl: SOUL_DOF_FILTER_BY_DEPTH[diff],
    dofDiff: diff
  };
}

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
  const op = active ? '0.96' : '0.44';
  const sw = active ? '1.3' : '0.92';
  const stroke = active ? 'var(--aoc-vessel-hue)' : 'currentColor';
  let inner = '';
  if (id === 'sun') {
    inner = '<circle cx="0" cy="0" r="4.1" stroke="' + stroke + '" stroke-width="' + sw + '" fill="none"/><circle cx="0" cy="0" r="1.2" fill="' + stroke + '" stroke="none"/>';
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
    ? '<circle class="aoc-glyph-halo" cx="0" cy="0" r="8.2" fill="var(--aoc-vessel-hue)" opacity="0.20" stroke="none"/>'
    : '';
  const focusRing = '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="7.8" fill="none" stroke="var(--aoc-accent)" stroke-width="0.8" opacity="0"/>';
  return (
    '<g class="aoc-astro-glyph aoc-astro-target' + (active ? ' aoc-glyph-active' : '') + '"' +
      ' data-aoc-astro-kind="luminary" data-aoc-luminary="' + id + '"' +
      ' transform="translate(' + x + ' ' + y + ')" opacity="' + op + '">' +
      '<circle class="aoc-astro-hit" cx="0" cy="0" r="10.5" fill="transparent" stroke="none"/>' +
      '<g class="aoc-astro-node-kin">' + halo + focusRing + inner + '</g>' +
    '</g>'
  );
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
      ' stroke="currentColor" stroke-width="' + (isMajor ? '1.05' : '0.6') + '"' +
      ' opacity="' + (isMajor ? '0.54' : '0.24') + '"/>'
    );
  }
  return parts.join('');
}

const CACHED_DIAL_TICKS = buildDialTicks();

function resolveRealSkyAzimuth(skyModel, starName) {
  if (!skyModel || !Array.isArray(skyModel.bodies)) return null;
  for (let i = 0; i < skyModel.bodies.length; i++) {
    const b = skyModel.bodies[i];
    if (b && b.starName === starName && Number.isFinite(b.dialAzimuthDeg)) {
      return b.dialAzimuthDeg;
    }
  }
  return null;
}

function getSlotLeadAngle(items, fallbackDeg, skyModel) {
  for (let i = 0; i < items.length; i++) {
    const stars = items[i] && items[i].profile && Array.isArray(items[i].profile.stars)
      ? items[i].profile.stars
      : [];
    if (stars[0]) {
      const real = resolveRealSkyAzimuth(skyModel, stars[0].starName);
      if (Number.isFinite(real)) return real;
      const st = STAR_LEXICON.find((s) => s.starName === stars[0].starName);
      if (st && Number.isFinite(st.orbitAngle)) return st.orbitAngle;
      const lum = LUMINARY_ORDER.find((l) => l.id === stars[0].luminary);
      if (lum) return lum.angle;
    }
  }
  return fallbackDeg;
}

// Isolated Corner Silk Tethers (pinned to the 4 corner slot orbs so inner astrolabe micro-zoom never detaches them)
function buildCornerTethersBody(hasSlots) {
  return (
    '<g class="aoc-svg-tethers" pointer-events="none">' +
      '<line class="aoc-tether' + (hasSlots.p ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" style="animation-delay:0s;" x1="76" y1="76" x2="18" y2="18" stroke="url(#aoc-tether-tl)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.s ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" style="animation-delay:0.6s;" x1="284" y1="76" x2="342" y2="18" stroke="url(#aoc-tether-tr)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.m ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" style="animation-delay:1.2s;" x1="76" y1="284" x2="18" y2="342" stroke="url(#aoc-tether-bl)" stroke-width="0.95"/>' +
      '<line class="aoc-tether' + (hasSlots.c ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" style="animation-delay:1.8s;" x1="284" y1="284" x2="342" y2="342" stroke="url(#aoc-tether-br)" stroke-width="0.95"/>' +
    '</g>'
  );
}

// Rank 1 Body: 26-Star Celestial Ring + First-Slot Anchor Ray
// Active stars render on top of dormant stars & satellites so lit stars always take hit-testing priority.
function buildStarFieldBody(activeStarSet, pPt, chordStroke, allPlain, skyModel) {
  if (allPlain) {
    return '<circle class="aoc-star-orbit-ring" cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.7" stroke-dasharray="1.5 6" fill="none" pointer-events="none"/>';
  }
  const baseParts = [
    '<circle class="aoc-star-orbit-ring" cx="180" cy="180" r="122" stroke="currentColor" stroke-width="0.68" stroke-dasharray="1.5 4.5" opacity="0.38" fill="none" pointer-events="none"/>'
  ];
  if (pPt) {
    baseParts.push(
      '<line class="aoc-anchor-ray aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pPt.x + '" y2="' + pPt.y + '" stroke="' + chordStroke + '" stroke-width="1.2" opacity="0.84" stroke-dasharray="3 3" pointer-events="none"/>'
    );
  }

  const dormantParts = [];
  const activeParts = [];
  for (let i = 0; i < STAR_LEXICON.length; i++) {
    const st = STAR_LEXICON[i];
    const realAngle = resolveRealSkyAzimuth(skyModel, st.starName);
    const angle = Number.isFinite(realAngle)
      ? realAngle
      : (Number.isFinite(st.orbitAngle) ? st.orbitAngle : (i * (360 / STAR_LEXICON.length)));
    const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 122, angle);
    const active = activeStarSet.has(st.starName);
    const lumPal = LUMINARY_COLOR_PALETTE[st.luminary];
    const color = active && lumPal ? lumPal.hex : 'currentColor';
    if (active) {
      const delay = ((i % 7) * 0.41).toFixed(2);
      activeParts.push(
        '<g class="aoc-star-point aoc-star-active aoc-astro-target"' +
          ' data-aoc-astro-kind="star" data-aoc-star="' + st.starName + '" data-aoc-luminary="' + st.luminary + '"' +
          ' style="--aoc-star-delay:' + delay + 's;">' +
          '<circle class="aoc-astro-hit" cx="' + pt.x + '" cy="' + pt.y + '" r="8.5" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + pt.x + 'px ' + pt.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="8.6" fill="none" stroke="' + color + '" stroke-width="0.85" opacity="0"/>' +
            '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="7.4" fill="' + color + '" opacity="0.24" stroke="none"/>' +
            '<circle cx="' + pt.x + '" cy="' + pt.y + '" r="2.7" fill="' + color + '" stroke="none" opacity="0.98"/>' +
            '<path d="M' + (pt.x - 6).toFixed(1) + ' ' + pt.y + 'H' + (pt.x + 6).toFixed(1) +
              'M' + pt.x + ' ' + (pt.y - 6).toFixed(1) + 'V' + (pt.y + 6).toFixed(1) +
              '" stroke="' + color + '" stroke-width="0.8" opacity="0.84"/>' +
          '</g>' +
        '</g>'
      );
    } else {
      const r = st.tier === 'primary' ? '1.6' : '1.1';
      const op = st.tier === 'primary' ? '0.46' : '0.28';
      dormantParts.push(
        '<g class="aoc-star-point aoc-astro-target"' +
          ' data-aoc-astro-kind="star" data-aoc-star="' + st.starName + '" data-aoc-luminary="' + st.luminary + '">' +
          '<circle class="aoc-astro-hit" cx="' + pt.x + '" cy="' + pt.y + '" r="8" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + pt.x + 'px ' + pt.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + pt.x + '" cy="' + pt.y + '" r="5.4" fill="none" stroke="var(--aoc-accent)" stroke-width="0.75" opacity="0"/>' +
            '<circle class="aoc-star-core" cx="' + pt.x + '" cy="' + pt.y + '" r="' + r + '" fill="currentColor" opacity="' + op + '" stroke="none"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  const extraParts = [];
  // Real-sky extras: the four satellites absent from STAR_LEXICON (晓侍星 / 暮侍星 / 前丝星 / 后丝星)
  if (skyModel && Array.isArray(skyModel.extraBodies)) {
    for (let i = 0; i < skyModel.extraBodies.length; i++) {
      const eb = skyModel.extraBodies[i];
      if (!eb || !Number.isFinite(eb.dialAzimuthDeg)) continue;
      const ept = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 128, eb.dialAzimuthDeg);
      extraParts.push(
        '<g class="aoc-star-point aoc-star-extra aoc-astro-target"' +
          ' data-aoc-astro-kind="extra-star" data-aoc-star-extra="' + eb.name + '">' +
          '<circle class="aoc-astro-hit" cx="' + ept.x + '" cy="' + ept.y + '" r="7.5" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin" style="transform-origin:' + ept.x + 'px ' + ept.y + 'px;">' +
            '<circle class="aoc-astro-focus-ring" cx="' + ept.x + '" cy="' + ept.y + '" r="4.6" fill="none" stroke="var(--aoc-accent)" stroke-width="0.7" opacity="0"/>' +
            '<circle class="aoc-star-core" cx="' + ept.x + '" cy="' + ept.y + '" r="1.05" fill="currentColor" opacity="0.34" stroke="none"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  const anchorParts = [];
  if (pPt) {
    anchorParts.push(
      '<g class="aoc-slot-anchor-node aoc-astro-target"' +
        ' data-aoc-astro-kind="slot-anchor" data-aoc-slot="primary"' +
        ' transform="translate(' + pPt.x + ' ' + pPt.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.4" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<circle cx="0" cy="0" r="6.8" stroke="' + chordStroke + '" stroke-width="1.05" opacity="0.72" fill="none"/>' +
          '<circle cx="0" cy="0" r="3.3" fill="' + chordStroke + '" stroke="none" opacity="0.98"/>' +
        '</g>' +
      '</g>'
    );
  }

  return baseParts.join('') + dormantParts.join('') + extraParts.join('') + anchorParts.join('') + activeParts.join('');
}

// Rank 2 Body: Directed A -> B Transmutation Chords + TriPrima Base Triangle
// Kinetic Core (.aoc-kin-chords) is isolated from the Optical Shell so CSS shear tremor never overwrites SVG positioning.
function buildChordMatrixBody(pts, flags, visualState, chordStroke, allPlain) {
  const isClash = visualState === 'clash';
  const isDry = Boolean(flags && flags.isDryStagnant);
  const mainDashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="14 5 3 6"' : '');
  const subDashAttr = isDry ? ' stroke-dasharray="2.5 5"' : (isClash ? ' stroke-dasharray="6 9 2 7"' : '');

  if (allPlain) {
    return (
      '<g class="aoc-kin-chords" pointer-events="none">' +
        '<circle cx="180" cy="180" r="96" stroke="currentColor" stroke-width="0.75" stroke-dasharray="2 6" fill="none"/>' +
      '</g>'
    );
  }

  const innerParts = [];
  const vS = { x: 180, y: 118 };
  const vM = { x: 126.3, y: 211 };
  const vL = { x: 233.7, y: 211 };
  innerParts.push(
    '<polygon points="' + vS.x + ',' + vS.y + ' ' + vM.x + ',' + vM.y + ' ' + vL.x + ',' + vL.y + '" stroke="currentColor" stroke-width="0.88" opacity="0.40" fill="none" pointer-events="none"/>' +
    '<circle cx="' + vS.x + '" cy="' + vS.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>' +
    '<circle cx="' + vM.x + '" cy="' + vM.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>' +
    '<circle cx="' + vL.x + '" cy="' + vL.y + '" r="1.8" fill="currentColor" opacity="0.52" stroke="none" pointer-events="none"/>'
  );

  if (pts.p && pts.s) {
    const midX = (pts.p.x + pts.s.x) / 2;
    const midY = (pts.p.y + pts.s.y) / 2;
    const ctrl1X = Number(((midX + ASTROLABE_CX * 0.45) / 1.45).toFixed(2));
    const ctrl1Y = Number(((midY + ASTROLABE_CY * 0.45) / 1.45).toFixed(2));
    const ctrl2X = Number((midX + (ASTROLABE_CX - midX) * 0.58).toFixed(2));
    const ctrl2Y = Number((midY + (ASTROLABE_CY - midY) * 0.58).toFixed(2));
    innerParts.push(
      '<path class="aoc-chord-strand-main aoc-draw-on-awaken" pathLength="100" d="M' + pts.p.x + ' ' + pts.p.y + ' Q' + ctrl1X + ' ' + ctrl1Y + ' ' + pts.s.x + ' ' + pts.s.y +
        '" stroke="' + chordStroke + '" stroke-width="1.5" opacity="0.96" fill="none" pointer-events="none"' + mainDashAttr + '/>' +
      '<path class="aoc-chord-strand-sub" pathLength="100" d="M' + pts.p.x + ' ' + pts.p.y + ' Q' + ctrl2X + ' ' + ctrl2Y + ' ' + pts.s.x + ' ' + pts.s.y +
        '" stroke="' + chordStroke + '" stroke-width="0.9" opacity="0.54" fill="none" pointer-events="none"' + subDashAttr + '/>' +
      '<circle cx="' + pts.p.x + '" cy="' + pts.p.y + '" r="8.2" stroke="' + chordStroke + '" stroke-width="1.15" opacity="0.74" fill="none" pointer-events="none"/>' +
      '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="secondary" transform="translate(' + pts.s.x + ' ' + pts.s.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.2" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<polygon points="0,-6 6,0 0,6 -6,0" stroke="' + chordStroke + '" stroke-width="1.25" fill="' + chordStroke + '" fill-opacity="0.30"/>' +
        '</g>' +
      '</g>'
    );
  } else if (pts.s) {
    innerParts.push(
      '<line class="aoc-chord-strand-main aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.s.x + '" y2="' + pts.s.y + '" stroke="' + chordStroke + '" stroke-width="1.2" opacity="0.78" pointer-events="none"/>' +
      '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="secondary" transform="translate(' + pts.s.x + ' ' + pts.s.y + ')">' +
        '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
        '<g class="aoc-astro-node-kin">' +
          '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.2" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
          '<polygon points="0,-6 6,0 0,6 -6,0" stroke="' + chordStroke + '" stroke-width="1.25" fill="' + chordStroke + '" fill-opacity="0.28"/>' +
        '</g>' +
      '</g>'
    );
  }

  return '<g class="aoc-kin-chords">' + innerParts.join('') + '</g>';
}

// Rank 3 Body: Harmonic Mercury Closure Rings + Sublimation/Polarization Seal + Smooth Barycenter Carrier
function buildHarmonicClosureBody(pts, reaction, flags, visualState, chordStroke, allPlain, activeDepth, barycenter) {
  if (allPlain) {
    return '<circle cx="180" cy="180" r="64" stroke="currentColor" stroke-width="0.85" opacity="0.38" fill="none" pointer-events="none"/>';
  }

  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const isInverted = visualState === 'inverted';
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const isSublimated = Boolean(flags && flags.isThermalSublimated);
  const isPolarized = Boolean(reaction && reaction.polarization);
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';
  const eclipseCore = 'var(--aoc-eclipse-core, #0d0c14)';
  const eclipseCorona = 'var(--aoc-eclipse-corona, #b8c4d4)';

  const parts = [];

  if (pts.m || activeDepth >= 3) {
    parts.push(
      '<circle cx="180" cy="180" r="78" stroke="' + chordStroke + '" stroke-width="1.15" opacity="0.74" fill="none" pointer-events="none"/>' +
      '<circle class="aoc-bary-buffer-dashed" cx="180" cy="180" r="70" stroke="' + chordStroke + '" stroke-width="0.68" stroke-dasharray="6 4" opacity="0.48" fill="none" pointer-events="none"/>'
    );
    if (pts.m) {
      parts.push(
        '<line class="aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.m.x + '" y2="' + pts.m.y + '" stroke="' + chordStroke + '" stroke-width="1.05" opacity="0.72" stroke-dasharray="3 3" pointer-events="none"/>' +
        '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="medium" transform="translate(' + pts.m.x + ' ' + pts.m.y + ')">' +
          '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
          '<g class="aoc-astro-node-kin">' +
            '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="8.4" fill="none" stroke="' + chordStroke + '" stroke-width="0.8" opacity="0"/>' +
            '<circle cx="0" cy="0" r="4.8" stroke="' + chordStroke + '" stroke-width="1.25" fill="none" opacity="0.92"/>' +
          '</g>' +
        '</g>'
      );
    }
  }

  if (isSublimated) {
    parts.push(
      '<circle class="aoc-astro-subl-ring-a" cx="180" cy="180" r="88" stroke="' + goldTone + '" stroke-width="1.15" stroke-dasharray="32 16" opacity="0.84" fill="none" pointer-events="none"/>' +
      '<circle class="aoc-astro-subl-ring-b" cx="180" cy="180" r="82" stroke="' + eclipseCorona + '" stroke-width="1.1" stroke-dasharray="22 18" opacity="0.76" fill="none" pointer-events="none"/>'
    );
  }

  if (isPolarized) {
    parts.push(
      '<circle class="aoc-astro-polar-ring" cx="180" cy="180" r="102" stroke="#e2984a" stroke-width="1.25" stroke-dasharray="14 8" opacity="0.84" fill="none" pointer-events="none"/>'
    );
  }

  // Golden center sanctuary ring + Twin Harmonic Resonance Ripples (revealed in harmonic state)
  parts.push(
    '<circle cx="180" cy="180" r="22" stroke="' + (isGolden ? goldTone : 'currentColor') + '" stroke-width="' + (isGolden ? '1.3' : '0.75') + '" stroke-dasharray="' + (isGolden ? 'none' : '2 4') + '" opacity="' + (isGolden ? '0.90' : '0.32') + '" fill="none" pointer-events="none"/>' +
    '<circle class="aoc-harmonic-ripple aoc-ripple-1" cx="180" cy="180" r="22" stroke="' + goldTone + '" stroke-width="0.9" fill="none" pointer-events="none"/>' +
    '<circle class="aoc-harmonic-ripple aoc-ripple-2" cx="180" cy="180" r="22" stroke="var(--aoc-vessel-hue)" stroke-width="0.75" fill="none" pointer-events="none"/>'
  );

  // Smooth gliding barycenter carrier (origin-centered so CSS transition slides cleanly between ratios)
  const carrierInner = isInverted
    ? '<circle class="aoc-bary-dot" cx="0" cy="0" r="7" fill="' + eclipseCore + '" stroke="' + eclipseCorona + '" stroke-width="1.5"/>' +
      '<circle class="aoc-eclipse-corona" cx="0" cy="0" r="12" fill="none" stroke="' + eclipseCorona + '" stroke-width="0.8" opacity="0.56"/>'
    : '<circle class="aoc-bary-halo" cx="0" cy="0" r="' + (isGolden ? '14' : '9.5') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.24' : '0.08') + '" stroke="none"/>' +
      '<circle class="aoc-bary-dot" cx="0" cy="0" r="' + (hasPrima ? '4.1' : '2.4') + '" fill="var(--aoc-vessel-hue)" opacity="' + (hasPrima ? '0.98' : '0.45') + '" stroke="none"/>';

  parts.push(
    '<g class="aoc-bary-carrier" pointer-events="none" style="transform:translate(' + barycenter.bx + 'px, ' + barycenter.by + 'px);">' +
      carrierInner +
    '</g>'
  );

  const mirrorAttr = isInverted ? ' transform="translate(0 360) scale(1 -1)"' : '';
  return '<g class="aoc-bary-mirror"' + mirrorAttr + '>' + parts.join('') + '</g>';
}

// Base Layer Body (Rank 0 backdrop): Discipline Vessel Soul + Craft Technique Motif
// Sits beneath all astrolabe rings, chords, barycenter and apex crown, and recedes when materials enter.
function buildDisciplineSoulBody(disciplineId, techniqueId) {
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';
  let inner = '';
  if (disciplineId === 'forging') {
    const forgeMotif = techniqueId === 'quench_oil'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="quench_oil">' +
          '<path d="M-15 22C-9 18 -3 26 3 22C9 18 14 25 18 22" stroke="' + goldTone + '" stroke-width="1.15" fill="none" opacity="0.92"/>' +
          '<path d="M-13 26.5C-7 23 -1 29.5 5 26.5C11 23.5 14 28.5 17 26.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" fill="none" opacity="0.8"/>' +
          '<circle cx="0" cy="11.5" r="2.2" fill="' + goldTone + '" fill-opacity="0.28" stroke="' + goldTone + '" stroke-width="0.95"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="quench_water">' +
          '<polygon points="0,7 5,9.8 5,15.5 0,18.3 -5,15.5 -5,9.8" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<path d="M0 4.8V20.5M-6.8 8.8L6.8 16.5M-6.8 16.5L6.8 8.8" stroke="var(--aoc-vessel-hue)" stroke-width="0.85" opacity="0.88"/>' +
        '</g>';
    inner =
      '<path d="M-38 5Q-30 1-20 1H28V7H16Q10 9 9 16V20Q11 27 20 30L22 36H-22L-20 30Q-11 27-9 20V16Q-10 11-14 9Q-28 9-38 5Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" fill="none"/>' +
      '<path d="M-8 16H8" stroke="currentColor" stroke-width="0.7" opacity="0.38"/>' +
      forgeMotif +
      '<g transform="translate(-12 -9) rotate(-6)">' +
        '<path d="M-6 -9L-2.5 -13H2.5L6 -9V6L7.5 9H-7.5L-6 6Z" stroke="currentColor" stroke-width="1.25" stroke-linejoin="round" fill="none"/>' +
        '<path d="M-6 -9H6" stroke="currentColor" stroke-width="0.75" opacity="0.5"/>' +
        '<path d="M6 0H52" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/>' +
        '<path d="M34 0H52" stroke="currentColor" stroke-width="4.2" stroke-linecap="round" opacity="0.9"/>' +
      '</g>';
  } else if (disciplineId === 'cooking') {
    const cookMotif = techniqueId === 'sear'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="sear">' +
          '<path d="M-18 33L-13 23.5L-8 31L0 19.5L8 31L13 23.5L18 33" stroke="var(--aoc-prima-s, #d97a46)" stroke-width="1.2" fill="var(--aoc-prima-s, #d97a46)" fill-opacity="0.22"/>' +
          '<path d="M-9 -9L-6 -16L-3 -10M2 -11L5 -19L8 -11" stroke="var(--aoc-vessel-hue)" stroke-width="1" opacity="0.86" fill="none"/>' +
          '<circle cx="-11" cy="-18" r="1.3" fill="var(--aoc-prima-s, #d97a46)" stroke="none"/>' +
          '<circle cx="0.5" cy="-22.5" r="1.5" fill="' + goldTone + '" stroke="none"/>' +
          '<circle cx="11" cy="-15.5" r="1.2" fill="var(--aoc-prima-s, #d97a46)" stroke="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="simmer">' +
          '<path d="M-12 -10c-3-5 3-9 0-15M0 -11c-3-6 3-11 0-17M12 -9c-2.5-5 2.5-8 0-13" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.86" fill="none"/>' +
          '<path d="M-16 11C-10 8 -4 14 2 11C8 8 12 13 16 11" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" opacity="0.72" fill="none"/>' +
        '</g>';
    inner =
      '<path d="M-26 -2h52v11c0 12-10 21-26 21s-26-9-26-21v-11Z" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<ellipse cx="0" cy="-2" rx="26" ry="5" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<circle cx="-30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<circle cx="30.5" cy="5" r="3.6" stroke="currentColor" stroke-width="1" fill="none"/>' +
      '<path d="M12 -2l15-21" stroke="currentColor" stroke-width="1.15" fill="none"/>' +
      '<circle cx="28" cy="-24.5" r="1.6" fill="currentColor" stroke="none"/>' +
      cookMotif;
  } else if (disciplineId === 'tailoring') {
    const tailorMotif = techniqueId === 'gossamer'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="gossamer">' +
          '<path d="M-27 -10.5C-11 -21 11 -21 27 -10.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.88" fill="none"/>' +
          '<path d="M-27 10.5C-11 21 11 21 27 10.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" opacity="0.88" fill="none"/>' +
          '<path d="M-12 0C-4 -4 4 4 12 0" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" opacity="0.82" fill="none"/>' +
          '<circle cx="0" cy="0" r="2.1" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" fill="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="brocade">' +
          '<polygon points="0,-7.5 11,0 0,7.5 -11,0" stroke="var(--aoc-vessel-hue)" stroke-width="1.05" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<path d="M-8 -4.5L8 4.5M-8 4.5L8 -4.5M0 -7.5V7.5M-11 0H11" stroke="var(--aoc-vessel-hue)" stroke-width="0.85" opacity="0.86"/>' +
        '</g>';
    inner =
      '<path d="M-33 0c14-14 52-14 66 0-14 14-52 14-66 0Z" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<path d="M-16 0c7-5 25-5 32 0-7 5-25 5-32 0Z" stroke="currentColor" stroke-width="0.9" opacity="0.75" fill="none"/>' +
      tailorMotif +
      '<path d="M-18 23l36-46" stroke="currentColor" stroke-width="1.2" fill="none"/>' +
      '<ellipse cx="19.5" cy="-25" rx="1.6" ry="3.2" transform="rotate(38 19.5 -25)" stroke="currentColor" stroke-width="0.9" fill="none"/>' +
      '<path d="M19 -23c11 6 14 20 2 32s-26 14-36 10" stroke="currentColor" stroke-width="0.9" stroke-dasharray="2.5 2.5" opacity="0.68" fill="none"/>';
  } else {
    const solventInner = techniqueId === 'oil'
      ? '<g class="aoc-soul-motif" data-aoc-soul-motif="oil">' +
          '<polygon points="0,0.5 7,12.5 -7,12.5" stroke="var(--aoc-vessel-hue)" stroke-width="1.1" fill="var(--aoc-vessel-hue)" fill-opacity="0.22"/>' +
          '<circle cx="0" cy="8.8" r="1.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
        '</g>'
      : '<g class="aoc-soul-motif" data-aoc-soul-motif="water">' +
          '<polygon points="-7,2 7,2 0,14" stroke="var(--aoc-vessel-hue)" stroke-width="1.1" fill="var(--aoc-vessel-hue)" fill-opacity="0.18"/>' +
          '<line x1="-4" y1="5.5" x2="4" y2="5.5" stroke="var(--aoc-vessel-hue)" stroke-width="0.9" opacity="0.82"/>' +
        '</g>';
    inner =
      '<path d="M-6 -27h12M-4 -27v12l-13 18a18.5 18.5 0 1 0 34 0l-13-18v-12" stroke="currentColor" stroke-width="1.25" fill="none"/>' +
      '<path d="M-15.5 6c9-3 22-3 31 0" stroke="currentColor" stroke-width="0.85" opacity="0.52" fill="none"/>' +
      '<path d="M-11 28h22" stroke="currentColor" stroke-width="0.9" opacity="0.62" fill="none"/>' +
      solventInner;
  }

  return (
    '<g class="aoc-astro-watermark" transform="translate(180 180)" pointer-events="none">' +
      '<g class="aoc-astro-watermark-kin">' +
        inner +
      '</g>' +
    '</g>'
  );
}

// Rank 4 Body: Apex Catalyst Octagram Crown
function buildFocalHeroBody(pts, chordStroke, visualState, allPlain, activeDepth) {
  const parts = [];
  const goldTone = 'var(--aoc-harmonic-gold, #d8ad6a)';

  if (!allPlain && (pts.c || activeDepth >= 4)) {
    const isApexFocal = activeDepth >= 4;
    const apexOp = isApexFocal ? 0.96 : 0.66;
    const glowAttr = isApexFocal ? ' filter="url(#aoc-focal-glow)"' : '';
    const isClash = visualState === 'clash';
    const crownStroke = isClash ? 'var(--aoc-bad, var(--aoc-danger))' : (isApexFocal ? goldTone : chordStroke);
    parts.push(
      '<g class="aoc-astro-apex-crown" opacity="' + apexOp.toFixed(2) + '"' + glowAttr + '>' +
        '<g class="aoc-apex-octagram-outer" pointer-events="none">' +
          '<polygon points="180,108 252,180 180,252 108,180" stroke="' + crownStroke + '" stroke-width="1.15" opacity="0.88" fill="none"/>' +
          '<circle cx="180" cy="108" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="252" cy="180" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="180" cy="252" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
          '<circle cx="108" cy="180" r="2.6" fill="' + crownStroke + '" stroke="none"/>' +
        '</g>' +
        '<g class="aoc-apex-octagram-inner" pointer-events="none">' +
          '<polygon points="129.1,129.1 230.9,129.1 230.9,230.9 129.1,230.9" stroke="' + chordStroke + '" stroke-width="0.7" opacity="0.46" fill="none"/>' +
        '</g>' +
        (pts.c
          ? '<line class="aoc-draw-on-awaken" pathLength="100" x1="180" y1="180" x2="' + pts.c.x + '" y2="' + pts.c.y + '" stroke="' + crownStroke + '" stroke-width="1.15" opacity="0.84" pointer-events="none"/>' +
            '<g class="aoc-slot-anchor-node aoc-astro-target" data-aoc-astro-kind="slot-anchor" data-aoc-slot="catalyst" transform="translate(' + pts.c.x + ' ' + pts.c.y + ')">' +
              '<circle class="aoc-astro-hit" cx="0" cy="0" r="8" fill="transparent" stroke="none"/>' +
              '<g class="aoc-astro-node-kin">' +
                '<circle class="aoc-astro-focus-ring" cx="0" cy="0" r="9.4" fill="none" stroke="' + crownStroke + '" stroke-width="0.8" opacity="0"/>' +
                '<circle cx="0" cy="0" r="3.4" fill="' + crownStroke + '" stroke="none"/>' +
                '<circle cx="0" cy="0" r="7.4" stroke="' + crownStroke + '" stroke-width="0.85" stroke-dasharray="2.5 2.5" opacity="0.76" fill="none"/>' +
              '</g>' +
            '</g>'
          : '') +
      '</g>'
    );
  }

  return parts.join('');
}

function buildDisciplineStageModel(disciplineId, reaction, slots, options) {
  const disc = disciplineId || 'alchemy';
  const visualState = resolveStageVisualState(reaction);
  const entries = (reaction && Array.isArray(reaction.entries)) ? reaction.entries : [];
  const flags = (reaction && reaction.flags) ? reaction.flags : {};
  const tech = resolveCraftTechnique(
    disc,
    options && (options.craftTechnique || options.craftTechniques),
    options && options.alchemySolvent
  );
  const alchemySolvent = disc === 'alchemy' ? tech.id : 'none';
  const skyModel = (options && options.skyModel && options.skyModel.mode === 'real') ? options.skyModel : null;
  const allPlain = entries.length > 0 && entries.every((e) => e.item && e.item.profile && e.item.profile.domain === 'plain');

  const pItems = normalizeSlotItems(slots && slots.primary);
  const sItems = normalizeSlotItems(slots && slots.secondary);
  const mItems = normalizeSlotItems(slots && slots.medium);
  const cItems = normalizeSlotItems(slots && slots.catalyst);
  const hasSlots = {
    p: pItems.length > 0,
    s: sItems.length > 0,
    m: mItems.length > 0,
    c: cItems.length > 0
  };
  const activeDepth = (hasSlots.p ? 1 : 0) + (hasSlots.s ? 1 : 0) + (hasSlots.m ? 1 : 0) + (hasSlots.c ? 1 : 0);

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
  if (!allPlain) {
    if (disc === 'alchemy' && tech.id === 'oil') {
      secondaryHue = '#c88c42';
      if (entries.length === 0) primaryHue = '#b9884a';
    } else if (disc === 'forging' && tech.id === 'quench_oil') {
      secondaryHue = '#c4934b';
      if (entries.length === 0) primaryHue = '#b58442';
    } else if (disc === 'cooking' && tech.id === 'sear') {
      secondaryHue = '#d46a3a';
      if (entries.length === 0) primaryHue = '#c46236';
    } else if (disc === 'tailoring' && tech.id === 'gossamer') {
      secondaryHue = '#93bed1';
      if (entries.length === 0) primaryHue = '#8fa9bf';
    }
  }
  if (visualState === 'inverted') {
    primaryHue = '#9fb4c7';
    secondaryHue = '#5e6b7c';
  } else if (allPlain) {
    primaryHue = '#9a9387';
    secondaryHue = '#6d6962';
  }

  const isClash = visualState === 'clash';
  const isPolarized = Boolean(reaction && reaction.polarization);
  const chordStroke = isClash ? 'var(--aoc-bad, var(--aoc-danger))' : (isPolarized ? '#e2984a' : 'var(--aoc-vessel-hue)');

  const primaryLumObj = domLums[0] ? LUMINARY_ORDER.find((l) => l.id === domLums[0].id) : null;
  const dialRotateDeg = (!allPlain && primaryLumObj) ? Number((-primaryLumObj.angle).toFixed(2)) : 0;

  const mistA = isClash ? { cx: 126, cy: 132, r: 96 } : { cx: 155, cy: 155, r: 108 };
  const mistB = isClash ? { cx: 234, cy: 228, r: 96 } : { cx: 205, cy: 205, r: 102 };
  const mistOpacity = entries.length === 0 ? '0.12' : (allPlain ? '0.14' : (activeDepth >= 3 ? '0.28' : '0.22'));

  const pts = {
    p: hasSlots.p ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(pItems, 315, skyModel)) : null,
    s: hasSlots.s ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(sItems, 45, skyModel)) : null,
    m: hasSlots.m ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(mItems, 225, skyModel)) : null,
    c: hasSlots.c ? polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 98, getSlotLeadAngle(cItems, 135, skyModel)) : null
  };

  // Compute TriPrima Barycenter coordinates (smoothly transitioned via CSS transform on .aoc-bary-carrier)
  const tp = reaction && reaction.triPrima ? reaction.triPrima : null;
  const hasPrima = Boolean(tp && tp.total > 0);
  const ratios = tp && tp.ratios ? tp.ratios : null;
  const rawS = hasPrima && ratios && Number.isFinite(ratios.sulfur) ? ratios.sulfur : 0.333;
  const rawM = hasPrima && ratios && Number.isFinite(ratios.mercury) ? ratios.mercury : 0.334;
  const rawL = hasPrima && ratios && Number.isFinite(ratios.salt) ? ratios.salt : 0.333;
  const ratioSum = (rawS + rawM + rawL) || 1;
  const barycenter = {
    bx: Number((180 * (rawS / ratioSum) + 126.3 * (rawM / ratioSum) + 233.7 * (rawL / ratioSum)).toFixed(2)),
    by: Number((118 * (rawS / ratioSum) + 211 * (rawM / ratioSum) + 211 * (rawL / ratioSum)).toFixed(2))
  };

  const soulOptics = resolveSoulBackdropOptics(activeDepth, allPlain);

  const defsInnerHtml =
    '<clipPath id="aoc-astrolabe-clip"><circle cx="180" cy="180" r="148"/></clipPath>' +
    '<filter id="aoc-dof-1" x="-8%" y="-8%" width="116%" height="116%"><feGaussianBlur stdDeviation="0.35"/></filter>' +
    '<filter id="aoc-dof-2" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur stdDeviation="0.65"/></filter>' +
    '<filter id="aoc-dof-3" x="-12%" y="-12%" width="124%" height="124%"><feGaussianBlur stdDeviation="0.95"/></filter>' +
    '<filter id="aoc-dof-4" x="-14%" y="-14%" width="128%" height="128%"><feGaussianBlur stdDeviation="1.25"/></filter>' +
    '<filter id="aoc-focal-glow" x="-18%" y="-18%" width="136%" height="136%">' +
      '<feGaussianBlur stdDeviation="1.8" result="b"/>' +
      '<feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>' +
    '</filter>' +
    '<radialGradient id="aoc-veil-grad-a" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="' + primaryHue + '" stop-opacity="0.92"/>' +
      '<stop offset="62%" stop-color="' + primaryHue + '" stop-opacity="0.22"/>' +
      '<stop offset="100%" stop-color="' + primaryHue + '" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<radialGradient id="aoc-veil-grad-b" cx="50%" cy="50%" r="50%">' +
      '<stop offset="0%" stop-color="' + secondaryHue + '" stop-opacity="0.86"/>' +
      '<stop offset="62%" stop-color="' + secondaryHue + '" stop-opacity="0.2"/>' +
      '<stop offset="100%" stop-color="' + secondaryHue + '" stop-opacity="0"/>' +
    '</radialGradient>' +
    '<linearGradient id="aoc-tether-tl" x1="18" y1="18" x2="76" y2="76" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-tr" x1="342" y1="18" x2="284" y2="76" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-bl" x1="18" y1="342" x2="76" y2="284" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>' +
    '<linearGradient id="aoc-tether-br" x1="342" y1="342" x2="284" y2="284" gradientUnits="userSpaceOnUse">' +
      '<stop offset="0%" stop-color="' + chordStroke + '" stop-opacity="0"/>' +
      '<stop offset="48%" stop-color="' + chordStroke + '" stop-opacity="0.65"/>' +
      '<stop offset="100%" stop-color="' + chordStroke + '" stop-opacity="0.06"/>' +
    '</linearGradient>';

  const defsSig = primaryHue + '|' + secondaryHue + '|' + chordStroke;

  const mistBodyHtml =
    '<circle class="aoc-mist-orb-a" cx="' + mistA.cx + '" cy="' + mistA.cy + '" r="' + mistA.r + '" fill="url(#aoc-veil-grad-a)" stroke="none" pointer-events="none"/>' +
    '<circle class="aoc-mist-orb-b" cx="' + mistB.cx + '" cy="' + mistB.cy + '" r="' + mistB.r + '" fill="url(#aoc-veil-grad-b)" stroke="none" pointer-events="none"/>';
  const mistSig = isClash ? 'clash' : 'calm';

  const tethersBodyHtml = buildCornerTethersBody(hasSlots);
  const tethersSig = [
    hasSlots.p ? '1' : '0',
    hasSlots.s ? '1' : '0',
    hasSlots.m ? '1' : '0',
    hasSlots.c ? '1' : '0',
    chordStroke
  ].join('|');

  const lumGlyphs = allPlain
    ? ''
    : LUMINARY_ORDER.map((lum) => {
        const pt = polarToCartesian(ASTROLABE_CX, ASTROLABE_CY, 136, lum.angle);
        return renderMiniLuminaryGlyph(lum.id, pt.x, pt.y, activeLumSet.has(lum.id));
      }).join('');
  const activeLumSig = allPlain ? 'plain' : Array.from(activeLumSet).sort().join(',');

  // Circular disc hit sensor (r=158) strictly bounded inside the dial bezel so outer corner areas never steal pointer events from corner orbs
  const rank0BodyHtml =
    '<circle class="aoc-astro-disc-hit" cx="180" cy="180" r="158" fill="transparent" stroke="none"/>' +
    '<g class="aoc-astro-bezel" pointer-events="none">' +
      '<circle cx="180" cy="180" r="159" stroke="currentColor" stroke-width="0.7" opacity="0.30" fill="none"/>' +
      '<circle cx="180" cy="180" r="146" stroke="currentColor" stroke-width="0.9" opacity="0.48" fill="none"/>' +
      '<path d="M180 12v9M180 339v9M12 180h9M339 180h9" stroke="currentColor" stroke-width="1.1" opacity="0.56"/>' +
      CACHED_DIAL_TICKS +
    '</g>' +
    '<g class="aoc-astrolabe-dial" style="transform:rotate(' + dialRotateDeg + 'deg);">' +
      lumGlyphs +
    '</g>';
  const rank0Opacity = activeDepth === 0 ? 0.90 : 0.94;

  const rank1BodyHtml = buildStarFieldBody(activeStarSet, pts.p, chordStroke, allPlain, skyModel);
  const skySig = skyModel
    ? ('real:' + skyModel.dayIndex + ':' + (skyModel.sun ? skyModel.sun.lonDeg : ''))
    : 'deco';
  const rank1Sig = (allPlain ? 'plain' : Array.from(activeStarSet).sort().join(',')) + '|' + (pts.p ? (pts.p.x + ',' + pts.p.y) : 'none') + '|' + chordStroke + '|' + skySig;
  const rank1Opacity = allPlain ? 0.28 : (activeDepth >= 1 ? 0.98 : 0.48);

  const rank2BodyHtml = buildChordMatrixBody(pts, flags, visualState, chordStroke, allPlain);
  const rank2Sig = [
    allPlain ? 'P' : 'O',
    visualState,
    flags && flags.isDryStagnant ? 'D' : 'N',
    chordStroke,
    pts.p ? (pts.p.x + ',' + pts.p.y) : '-',
    pts.s ? (pts.s.x + ',' + pts.s.y) : '-'
  ].join('|');
  const rank2Opacity = allPlain ? 0.28 : (activeDepth >= 2 ? 0.98 : 0.30);

  const rank3BodyHtml = buildHarmonicClosureBody(pts, reaction, flags, visualState, chordStroke, allPlain, activeDepth, barycenter);
  const isGolden = Boolean(hasPrima && tp.inGoldenMercuryBand);
  const rank3Sig = [
    allPlain ? 'P' : 'O',
    hasPrima ? 'H' : '0',
    isGolden ? 'G' : 'n',
    visualState === 'inverted' ? 'I' : 'N',
    flags && flags.isThermalSublimated ? 'S' : 'n',
    isPolarized ? 'Z' : 'n',
    activeDepth >= 3 ? '3' : '0',
    pts.m ? (pts.m.x + ',' + pts.m.y) : '-',
    chordStroke
  ].join('|');
  const rank3Opacity = allPlain
    ? 0.30
    : (activeDepth >= 3 ? 0.96 : (hasPrima ? 0.72 : 0.26));

  const soulBodyHtml = buildDisciplineSoulBody(disc, tech.id);
  const soulSig = disc + '|' + tech.id;

  const rank4BodyHtml = buildFocalHeroBody(pts, chordStroke, visualState, allPlain, activeDepth);
  const rank4Sig = [
    allPlain ? 'P' : 'O',
    visualState,
    activeDepth,
    pts.c ? (pts.c.x + ',' + pts.c.y) : '-',
    chordStroke
  ].join('|');

  return {
    visualState,
    activeDepth,
    dialRotateDeg,
    barycenter,
    rootAttrs: {
      'data-aoc-stage-discipline': disc,
      'data-aoc-stage-state': visualState,
      'data-aoc-stage-depth': String(activeDepth),
      'data-aoc-technique': tech.id,
      'data-aoc-solvent': disc === 'alchemy' ? alchemySolvent : 'none',
      'data-aoc-volatility': String(Number(reaction && reaction.volatility) || 0),
      'data-aoc-slot-count': String(entries.length),
      'data-aoc-real-sky': skyModel ? 'true' : 'false',
      'data-aoc-real-sky-day': skyModel ? String(skyModel.dayIndex) : ''
    },
    defsInnerHtml,
    defsSig,
    layers: {
      mist: {
        rank: null,
        className: 'aoc-astro-mist',
        extraAttrs: ' clip-path="url(#aoc-astrolabe-clip)"',
        opacity: mistOpacity,
        filterUrl: '',
        dofDiff: 0,
        signature: mistSig,
        bodyHtml: mistBodyHtml
      },
      tethers: {
        rank: null,
        className: 'aoc-astro-tethers',
        extraAttrs: '',
        opacity: '1',
        filterUrl: '',
        dofDiff: 0,
        signature: tethersSig,
        bodyHtml: tethersBodyHtml
      },
      soul: {
        rank: 0,
        className: 'aoc-layer-shell aoc-astro-soul-base',
        extraAttrs: '',
        opacity: soulOptics.opacity.toFixed(2),
        filterUrl: soulOptics.filterUrl,
        dofDiff: soulOptics.dofDiff,
        signature: soulSig,
        bodyHtml: soulBodyHtml
      },
      rank0: {
        rank: 0,
        className: 'aoc-layer-shell aoc-astro-depth-0',
        extraAttrs: '',
        opacity: rank0Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: activeLumSig,
        dialInnerHtml: lumGlyphs,
        bodyHtml: rank0BodyHtml
      },
      rank1: {
        rank: 1,
        className: 'aoc-layer-shell aoc-astro-26stars',
        extraAttrs: '',
        opacity: rank1Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank1Sig,
        bodyHtml: rank1BodyHtml
      },
      rank2: {
        rank: 2,
        className: 'aoc-layer-shell aoc-astro-chords',
        extraAttrs: '',
        opacity: rank2Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank2Sig,
        bodyHtml: rank2BodyHtml
      },
      rank3: {
        rank: 3,
        className: 'aoc-layer-shell aoc-astro-barycenter',
        extraAttrs: '',
        opacity: rank3Opacity.toFixed(2),
        filterUrl: '',
        dofDiff: 0,
        signature: rank3Sig,
        bodyHtml: rank3BodyHtml
      },
      rank4: {
        rank: 4,
        className: 'aoc-layer-shell aoc-astro-focal-hero',
        extraAttrs: '',
        opacity: '1',
        filterUrl: '',
        dofDiff: 0,
        signature: rank4Sig,
        bodyHtml: rank4BodyHtml
      }
    }
  };
}

function renderLayerShellSvg(key, spec) {
  const filterAttr = spec.filterUrl ? ' filter="' + spec.filterUrl + '"' : '';
  return (
    '<g class="' + spec.className + '" data-aoc-layer="' + key + '" data-aoc-dof-diff="' + (spec.dofDiff || 0) + '"' +
      spec.extraAttrs + ' opacity="' + spec.opacity + '"' + filterAttr + '>' +
      '<g data-aoc-layer-body="' + key + '">' +
        spec.bodyHtml +
      '</g>' +
    '</g>'
  );
}

function renderDisciplineStageSvg(disciplineId, reaction, slots, options) {
  const model = buildDisciplineStageModel(disciplineId, reaction, slots, options);
  const attrs = Object.keys(model.rootAttrs)
    .map((k) => ' ' + k + '="' + model.rootAttrs[k] + '"')
    .join('');
  const layersHtml = AST_LAYER_ORDER.map((k) => renderLayerShellSvg(k, model.layers[k])).join('');
  return (
    '<svg class="aoc-stage-svg aoc-astrolabe-svg" viewBox="0 0 360 360" fill="none" stroke-linecap="round" stroke-linejoin="round"' +
      attrs + ' aria-hidden="true">' +
      '<defs>' + model.defsInnerHtml + '</defs>' +
      layersHtml +
    '</svg>'
  );
}

module.exports = {
  AST_LAYER_ORDER,
  resolveStageVisualState,
  buildDisciplineStageModel,
  renderStageArtSvg: renderDisciplineStageSvg,
  renderDisciplineStageSvg
};
