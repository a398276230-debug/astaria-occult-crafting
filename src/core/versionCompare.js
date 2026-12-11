'use strict';

// SemVer comparison with the project's documented local +dev convention:
// v1.2.3+dev > v1.2.3 and v1.2.3+dev < v1.2.4.
function parseAocSemVer(raw) {
  const match = String(raw || '').trim().match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  const pre = match[4]
    ? match[4].split('.').map((part) => (/^\d+$/.test(part) ? Number(part) : part))
    : [];
  return {
    major: Number(match[1]),
    minor: Number(match[2] || 0),
    patch: Number(match[3] || 0),
    pre,
    build: match[5] || '',
    dev: (match[5] || '').split('.').includes('dev')
  };
}

function compareIdentifiers(a, b) {
  if (typeof a === 'number' && typeof b === 'number') return a === b ? 0 : (a < b ? -1 : 1);
  if (typeof a === 'number') return -1;
  if (typeof b === 'number') return 1;
  const as = String(a);
  const bs = String(b);
  return as === bs ? 0 : (as < bs ? -1 : 1);
}

function compareAocSemVer(a, b) {
  const pa = parseAocSemVer(a);
  const pb = parseAocSemVer(b);
  if (!pa || !pb) return 0;
  const core = [pa.major - pb.major, pa.minor - pb.minor, pa.patch - pb.patch];
  for (let i = 0; i < core.length; i++) if (core[i] !== 0) return core[i] < 0 ? -1 : 1;

  // Local convention: a build snapshot is immediately above its bare release.
  if (pa.dev !== pb.dev) return pa.dev ? 1 : -1;
  if (!pa.dev && !pb.dev) {
    // Different build metadata does not affect precedence.
    if (pa.pre.length === 0 && pb.pre.length === 0) return 0;
  }
  if (pa.pre.length === 0 && pb.pre.length > 0) return 1;
  if (pb.pre.length === 0 && pa.pre.length > 0) return -1;
  const len = Math.max(pa.pre.length, pb.pre.length);
  for (let i = 0; i < len; i++) {
    if (pa.pre[i] === undefined) return -1;
    if (pb.pre[i] === undefined) return 1;
    const cmp = compareIdentifiers(pa.pre[i], pb.pre[i]);
    if (cmp !== 0) return cmp;
  }
  return 0;
}

function normalizeAocVersionTag(raw) {
  const parsed = parseAocSemVer(raw);
  if (!parsed) return null;
  let tag = 'v' + parsed.major + '.' + parsed.minor + '.' + parsed.patch;
  if (parsed.pre.length) tag += '-' + parsed.pre.join('.');
  if (parsed.build) tag += '+' + parsed.build;
  return tag;
}

function extractAocBundleVersion(code) {
  const head = String(code || '').slice(0, 4096);
  const banner = head.match(/^[ \t]*\/\/[ \t]*@version[ \t]+(\S+)/im);
  const constant = head.match(/^[ \t]*const[ \t]+AOC_VERSION[ \t]*=[ \t]*['"]([^'"]+)['"]/im);
  return normalizeAocVersionTag(banner ? banner[1] : (constant ? constant[1] : ''));
}

module.exports = {
  parseAocSemVer,
  compareAocSemVer,
  normalizeAocVersionTag,
  extractAocBundleVersion
};
