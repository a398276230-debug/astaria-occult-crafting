'use strict';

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

function buildAlchemyStageLayers() {
  const ring =
    '<g class="aoc-svg-ring">' +
      '<circle cx="120" cy="120" r="98" stroke="currentColor" stroke-width="1.1" stroke-dasharray="3 6" opacity="0.45"/>' +
      '<circle cx="120" cy="120" r="84" stroke="currentColor" stroke-width="1" opacity="0.32"/>' +
      '<path d="M120 18v8M120 214v8M18 120h8M214 120h8" stroke="currentColor" stroke-width="1.4" opacity="0.65"/>' +
      '<circle cx="120" cy="22" r="2.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="218" cy="120" r="2.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="120" cy="218" r="2.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="22" cy="120" r="2.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>' +
    '<g class="aoc-svg-ring-inner">' +
      '<circle cx="120" cy="120" r="71" stroke="var(--aoc-vessel-hue)" stroke-width="0.9" stroke-dasharray="14 10" opacity="0.42"/>' +
    '</g>';

  const core =
    '<g class="aoc-svg-core">' +
      '<path d="M77 126c14-7 28-8 43-3s29 4 43-3c-1 26-19 46-43 46s-42-20-43-40Z" fill="var(--aoc-vessel-hue)" opacity="0.28"/>' +
      '<ellipse cx="120" cy="121" rx="43" ry="9" fill="var(--aoc-vessel-hue)" opacity="0.48"/>' +
      '<path d="M90 121c10 4 21 5 30 0s20-4 30 0" stroke="var(--aoc-vessel-hue)" stroke-width="1.7" opacity="0.88"/>' +
      '<ellipse cx="120" cy="121" rx="22" ry="4" stroke="var(--aoc-vessel-hue)" stroke-width="1.1" opacity="0.72"/>' +
    '</g>';

  const vessel =
    '<g class="aoc-svg-vessel">' +
      '<path d="M73 116c-12 0-16 8-14 16 2 7 9 11 16 9" stroke="currentColor" stroke-width="2" opacity="0.85"/>' +
      '<path d="M167 116c12 0 16 8 14 16-2 7-9 11-16 9" stroke="currentColor" stroke-width="2" opacity="0.85"/>' +
      '<path d="M75 117c-4 28 11 56 45 56s49-28 45-56" stroke="currentColor" stroke-width="2.4"/>' +
      '<ellipse cx="120" cy="116" rx="47" ry="11" stroke="currentColor" stroke-width="2.3"/>' +
      '<path d="M92 169l-9 17M148 169l9 17M120 173v15" stroke="currentColor" stroke-width="2.4"/>' +
      '<path d="M74 188h92" stroke="currentColor" stroke-width="1.4" opacity="0.48"/>' +
    '</g>';

  const particles =
    '<g class="aoc-svg-particles">' +
      '<circle class="aoc-p-bubble aoc-p-d1" cx="101" cy="111" r="4.2" stroke="var(--aoc-vessel-hue)" stroke-width="1.5" fill="var(--aoc-vessel-hue)" fill-opacity="0.22"/>' +
      '<circle class="aoc-p-bubble aoc-p-d2" cx="121" cy="107" r="5.4" stroke="var(--aoc-vessel-hue)" stroke-width="1.6" fill="var(--aoc-vessel-hue)" fill-opacity="0.26"/>' +
      '<circle class="aoc-p-bubble aoc-p-d3" cx="139" cy="112" r="3.4" stroke="var(--aoc-vessel-hue)" stroke-width="1.4" fill="var(--aoc-vessel-hue)" fill-opacity="0.2"/>' +
      '<circle class="aoc-p-bubble aoc-p-d4" cx="111" cy="96" r="2.6" stroke="var(--aoc-vessel-hue)" stroke-width="1.3"/>' +
      '<circle class="aoc-p-bubble aoc-p-d5" cx="131" cy="98" r="2.9" stroke="var(--aoc-vessel-hue)" stroke-width="1.3"/>' +
      '<path class="aoc-p-wisp aoc-p-d2" d="M107 104c-6-10 6-16 0-27" stroke="var(--aoc-vessel-hue)" stroke-width="1.3" opacity="0.65"/>' +
      '<path class="aoc-p-wisp aoc-p-d4" d="M133 102c6-9-6-16 0-26" stroke="var(--aoc-vessel-hue)" stroke-width="1.3" opacity="0.65"/>' +
    '</g>';

  return ring + core + vessel + particles;
}

function buildForgingStageLayers() {
  const ring =
    '<g class="aoc-svg-ring">' +
      '<polygon points="120,22 189,51 218,120 189,189 120,218 51,189 22,120 51,51" stroke="currentColor" stroke-width="1.15" opacity="0.38"/>' +
      '<circle cx="120" cy="120" r="82" stroke="currentColor" stroke-width="1" stroke-dasharray="6 6" opacity="0.34"/>' +
      '<circle cx="120" cy="22" r="2.8" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="218" cy="120" r="2.8" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="120" cy="218" r="2.8" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle cx="22" cy="120" r="2.8" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>' +
    '<g class="aoc-svg-ring-inner">' +
      '<circle cx="120" cy="120" r="68" stroke="var(--aoc-vessel-hue)" stroke-width="0.95" stroke-dasharray="10 12" opacity="0.45"/>' +
    '</g>';

  const core =
    '<g class="aoc-svg-core">' +
      '<path d="M74 176c16-11 76-11 92 0" stroke="var(--aoc-vessel-hue)" stroke-width="3" opacity="0.48"/>' +
      '<ellipse cx="120" cy="176" rx="46" ry="8" fill="var(--aoc-vessel-hue)" opacity="0.22"/>' +
      '<rect x="92" y="106" width="58" height="8" rx="3" fill="var(--aoc-vessel-hue)" opacity="0.68"/>' +
      '<path d="M96 110h50" stroke="#fff7e6" stroke-width="1.2" opacity="0.7"/>' +
    '</g>';

  const vessel =
    '<g class="aoc-svg-vessel">' +
      // Poised hammer above anvil
      '<g class="aoc-svg-hammer">' +
        '<path d="M132 62l22 14-8 12-22-14 8-12Z" stroke="currentColor" stroke-width="2.1" fill="currentColor" fill-opacity="0.12"/>' +
        '<path d="M128 76l-28 20" stroke="currentColor" stroke-width="2.3"/>' +
      '</g>' +
      // Heavy European dual-horn anvil
      '<path d="M56 116h122c0 12-10 21-24 22h-12l11 26H87l11-26H84c-15 0-26-8-28-22Z" stroke="currentColor" stroke-width="2.4"/>' +
      '<path d="M178 116l18 4-18 11" stroke="currentColor" stroke-width="2.2"/>' +
      '<path d="M78 164h84l8 16H70l8-16Z" stroke="currentColor" stroke-width="2" opacity="0.82"/>' +
      '<path d="M88 126h64" stroke="currentColor" stroke-width="1.2" opacity="0.42"/>' +
    '</g>';

  const particles =
    '<g class="aoc-svg-particles">' +
      '<polygon class="aoc-p-spark aoc-p-s1" points="118,104 121,100 124,104 121,108" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<polygon class="aoc-p-spark aoc-p-s2" points="106,105 108.5,102 111,105 108.5,108" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<polygon class="aoc-p-spark aoc-p-s3" points="134,104 136.5,101 139,104 136.5,107" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<polygon class="aoc-p-spark aoc-p-s4" points="114,98 116,95 118,98 116,101" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<polygon class="aoc-p-spark aoc-p-s5" points="128,99 130,96 132,99 130,102" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<polygon class="aoc-p-spark aoc-p-s6" points="100,101 102,98.5 104,101 102,103.5" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>';

  return ring + core + vessel + particles;
}

function buildCookingStageLayers() {
  const ring =
    '<g class="aoc-svg-ring">' +
      '<circle cx="120" cy="120" r="97" stroke="currentColor" stroke-width="1.1" opacity="0.36"/>' +
      '<circle cx="120" cy="120" r="85" stroke="currentColor" stroke-width="1" stroke-dasharray="2 7" opacity="0.45"/>' +
      '<path d="M120 20c4 5 4 9 0 13-4-4-4-8 0-13ZM120 207c4 5 4 9 0 13-4-4-4-8 0-13ZM20 120c5-4 9-4 13 0-4 4-8 4-13 0ZM207 120c5-4 9-4 13 0-4 4-8 4-13 0Z" fill="var(--aoc-vessel-hue)" stroke="none" opacity="0.82"/>' +
    '</g>' +
    '<g class="aoc-svg-ring-inner">' +
      '<circle cx="120" cy="120" r="70" stroke="var(--aoc-vessel-hue)" stroke-width="0.9" stroke-dasharray="12 10" opacity="0.4"/>' +
    '</g>';

  const core =
    '<g class="aoc-svg-core">' +
      // Broth waves
      '<path d="M77 126c12-6 24-6 36 0s24 6 36 0c6-3 10-3 14-1-2 23-18 40-43 40s-41-17-43-39Z" fill="var(--aoc-vessel-hue)" opacity="0.32"/>' +
      '<path d="M81 124c11-4 22-4 33 0s22 4 33 0 9-3 13-1" stroke="var(--aoc-vessel-hue)" stroke-width="1.8" opacity="0.86"/>' +
      // Simmering hearth flames under pot
      '<path d="M101 182c-2-7 3-13 7-17 4 5 6 10 3 17Z" fill="var(--aoc-vessel-hue)" opacity="0.58"/>' +
      '<path d="M115 184c-3-9 4-16 8-22 5 6 7 13 3 22Z" fill="var(--aoc-vessel-hue)" opacity="0.78"/>' +
      '<path d="M131 182c-2-7 3-12 6-16 4 5 6 9 3 16Z" fill="var(--aoc-vessel-hue)" opacity="0.58"/>' +
    '</g>';

  const vessel =
    '<g class="aoc-svg-vessel">' +
      // Ladle resting on rim
      '<path d="M142 120l24-38" stroke="currentColor" stroke-width="2.1"/>' +
      '<circle cx="167" cy="80" r="2.2" fill="currentColor" stroke="none"/>' +
      // Wide copper pot with side ring handles
      '<path d="M74 120h92v18c0 19-16 32-46 32s-46-13-46-32v-18Z" stroke="currentColor" stroke-width="2.4"/>' +
      '<ellipse cx="120" cy="120" rx="46" ry="8" stroke="currentColor" stroke-width="2.1"/>' +
      '<circle cx="67" cy="130" r="6" stroke="currentColor" stroke-width="2"/>' +
      '<circle cx="173" cy="130" r="6" stroke="currentColor" stroke-width="2"/>' +
      // Crossed hearth logs
      '<path d="M84 185l72-6M84 179l72 6" stroke="currentColor" stroke-width="2" opacity="0.7"/>' +
    '</g>';

  const particles =
    '<g class="aoc-svg-particles">' +
      '<path class="aoc-p-wisp aoc-p-d1" d="M98 112c-8-10 8-19 0-30" stroke="var(--aoc-vessel-hue)" stroke-width="1.6" opacity="0.78"/>' +
      '<path class="aoc-p-wisp aoc-p-d2" d="M120 110c-8-11 8-21 0-33" stroke="var(--aoc-vessel-hue)" stroke-width="1.8" opacity="0.88"/>' +
      '<path class="aoc-p-wisp aoc-p-d3" d="M140 112c-7-10 7-18 0-28" stroke="var(--aoc-vessel-hue)" stroke-width="1.5" opacity="0.75"/>' +
      '<path class="aoc-p-bubble aoc-p-d2" d="M107 82l2 4 4 2-4 2-2 4-2-4-4-2 4-2Z" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<path class="aoc-p-bubble aoc-p-d4" d="M132 76l1.5 3 3 1.5-3 1.5-1.5 3-1.5-3-3-1.5 3-1.5Z" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>';

  return ring + core + vessel + particles;
}

function buildTailoringStageLayers() {
  const ring =
    '<g class="aoc-svg-ring">' +
      '<circle cx="120" cy="120" r="97" stroke="currentColor" stroke-width="1.2" stroke-dasharray="5 5" opacity="0.44"/>' +
      '<circle cx="120" cy="120" r="84" stroke="currentColor" stroke-width="0.9" opacity="0.3"/>' +
      '<rect x="117" y="19" width="6" height="6" rx="1" transform="rotate(45 120 22)" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<rect x="215" y="117" width="6" height="6" rx="1" transform="rotate(45 218 120)" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<rect x="117" y="215" width="6" height="6" rx="1" transform="rotate(45 120 218)" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<rect x="19" y="117" width="6" height="6" rx="1" transform="rotate(45 22 120)" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>' +
    '<g class="aoc-svg-ring-inner">' +
      '<circle cx="120" cy="120" r="70" stroke="var(--aoc-vessel-hue)" stroke-width="0.9" stroke-dasharray="8 8" opacity="0.44"/>' +
    '</g>';

  const core =
    '<g class="aoc-svg-core">' +
      // Star-woven textile lattice inside embroidery hoop
      '<circle cx="120" cy="122" r="46" fill="var(--aoc-vessel-hue)" opacity="0.16"/>' +
      '<path d="M84 106h72M78 122h84M84 138h72M104 82v80M120 76v92M136 82v80" stroke="var(--aoc-vessel-hue)" stroke-width="1" opacity="0.42"/>' +
      '<polygon points="120,90 148,122 120,154 92,122" stroke="var(--aoc-vessel-hue)" stroke-width="1.5" fill="var(--aoc-vessel-hue)" fill-opacity="0.16"/>' +
      // Gleaming needle across hoop
      '<path d="M88 150L156 90" stroke="currentColor" stroke-width="2.1"/>' +
      '<ellipse cx="152" cy="93.5" rx="3.2" ry="1.6" transform="rotate(-42 152 93.5)" stroke="var(--aoc-vessel-hue)" stroke-width="1.3"/>' +
    '</g>';

  const vessel =
    '<g class="aoc-svg-vessel">' +
      // Top brass hoop screw clasp
      '<rect x="111" y="61" width="18" height="10" rx="2" stroke="currentColor" stroke-width="2"/>' +
      '<path d="M104 66h32" stroke="currentColor" stroke-width="1.8"/>' +
      // Circular embroidery loom hoop
      '<circle cx="120" cy="122" r="52" stroke="currentColor" stroke-width="2.5"/>' +
      '<circle cx="120" cy="122" r="46" stroke="currentColor" stroke-width="1.2" opacity="0.55"/>' +
      // Flowing draped silk tail beneath hoop
      '<path d="M90 166c8 12 18 17 30 17s22-5 30-17" stroke="currentColor" stroke-width="1.8" opacity="0.72"/>' +
    '</g>';

  const particles =
    '<g class="aoc-svg-particles">' +
      '<path class="aoc-p-stitch" d="M74 148c16-20 34 10 48-22s32-20 46-36" stroke="var(--aoc-vessel-hue)" stroke-width="2" stroke-dasharray="16 8" opacity="0.9"/>' +
      '<circle class="aoc-p-bubble aoc-p-d1" cx="96" cy="134" r="2.2" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle class="aoc-p-bubble aoc-p-d2" cx="120" cy="122" r="2.6" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle class="aoc-p-bubble aoc-p-d3" cx="144" cy="108" r="2.2" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
      '<circle class="aoc-p-bubble aoc-p-d4" cx="158" cy="96" r="1.9" fill="var(--aoc-vessel-hue)" stroke="none"/>' +
    '</g>';

  return ring + core + vessel + particles;
}

function renderDisciplineStageSvg(disciplineId, stageState, slots) {
  let inner = '';
  if (disciplineId === 'forging') inner = buildForgingStageLayers();
  else if (disciplineId === 'cooking') inner = buildCookingStageLayers();
  else if (disciplineId === 'tailoring') inner = buildTailoringStageLayers();
  else inner = buildAlchemyStageLayers();

  const hasP = Boolean(slots && slots.primary);
  const hasS = Boolean(slots && slots.secondary);
  const hasM = Boolean(slots && slots.medium);
  const hasC = Boolean(slots && slots.catalyst);

  // Four subtle energy conduits radiating from center stage toward surrounding crystal slots
  const tethers =
    '<g class="aoc-svg-tethers">' +
      '<line class="aoc-tether' + (hasP ? ' aoc-tether-active' : '') + '" data-aoc-tether="primary" x1="56" y1="56" x2="12" y2="12"/>' +
      '<line class="aoc-tether' + (hasS ? ' aoc-tether-active' : '') + '" data-aoc-tether="secondary" x1="184" y1="56" x2="228" y2="12"/>' +
      '<line class="aoc-tether' + (hasM ? ' aoc-tether-active' : '') + '" data-aoc-tether="medium" x1="56" y1="184" x2="12" y2="228"/>' +
      '<line class="aoc-tether' + (hasC ? ' aoc-tether-active' : '') + '" data-aoc-tether="catalyst" x1="184" y1="184" x2="228" y2="228"/>' +
    '</g>';

  return '<svg class="aoc-stage-svg" data-aoc-stage-discipline="' + disciplineId + '" data-aoc-stage-state="' + stageState + '" viewBox="0 0 240 240" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    tethers + inner +
  '</svg>';
}

module.exports = {
  resolveStageVisualState,
  renderDisciplineStageSvg
};
