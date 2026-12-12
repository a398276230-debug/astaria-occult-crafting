'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');

const {
  parseAocSemVer,
  compareAocSemVer,
  normalizeAocVersionTag,
  extractAocBundleVersion
} = require('../src/core/versionCompare.js');
const {
  normalizeAocRepo,
  checkAocUpdates,
  validateAocBundle,
  downloadAocUpdate,
  persistAocUpdate,
  hotUpdateAocInSession
} = require('../src/bridge/updateService.js');

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (key) => map.has(key) ? map.get(key) : null,
    setItem: (key, value) => map.set(key, String(value)),
    removeItem: (key) => map.delete(key)
  };
}

function response(text, ok = true, status = 200) {
  return { ok, status, text: async () => text, headers: { get: () => null } };
}

const {
  loadAocPrefs,
  saveAocPrefs
} = require('../src/bridge/hostBridge.js');

test('legacy empty updateRepo migrates to the default release repository and windowRect round-trips', () => {
  const map = new Map();
  const win = { localStorage: { getItem: (k) => (map.has(k) ? map.get(k) : null), setItem: (k, v) => map.set(k, String(v)) } };
  assert.equal(loadAocPrefs(win).updateRepo, 'a398276230-debug/astaria-occult-crafting');

  map.set('aoc_prefs_v1', JSON.stringify({ updateRepo: '', fontScale: 1.05 }));
  assert.equal(loadAocPrefs(win).updateRepo, 'a398276230-debug/astaria-occult-crafting');

  saveAocPrefs({ windowRect: { x: 40, y: 24, w: 980, h: 640 } }, win);
  const loaded = loadAocPrefs(win);
  assert.deepEqual(loaded.windowRect, { x: 40, y: 24, w: 980, h: 640 });
  assert.equal(loaded.updateRepo, 'a398276230-debug/astaria-occult-crafting');

  map.set('aoc_prefs_v1', JSON.stringify({ windowRect: { x: 1, y: 2 } }));
  assert.equal(loadAocPrefs(win).windowRect, null);
});

test('SemVer parser tolerates v prefix, missing patch, numeric prerelease and +dev convention', () => {
  assert.equal(parseAocSemVer('v1.2').patch, 0);
  assert.equal(normalizeAocVersionTag('1.2'), 'v1.2.0');
  assert.ok(compareAocSemVer('v1.2.3-beta.10', 'v1.2.3-beta.2') > 0);
  assert.ok(compareAocSemVer('v1.2.3+dev', 'v1.2.3') > 0);
  assert.ok(compareAocSemVer('v1.2.3+dev', 'v1.2.4') < 0);
  assert.ok(compareAocSemVer('v1.10.0', 'v1.9.9') > 0);
});

test('bundle version is extracted only from the header banner or anchored constant', () => {
  assert.equal(extractAocBundleVersion('// noise\n// @version v1.2.3\n(() => {})();'), 'v1.2.3');
  assert.equal(extractAocBundleVersion("const AOC_VERSION = '1.2.3';\n"), 'v1.2.3');
  assert.equal(extractAocBundleVersion('// historical v9.9.9\nconst x = 1;'), null);
});

test('update channel normalization and missing-repository short circuit never fetch', async () => {
  assert.equal(normalizeAocRepo('https://github.com/Owner/Repo.git/'), 'Owner/Repo');
  assert.equal(normalizeAocRepo('not-a-repo'), '');
  let calls = 0;
  const result = await checkAocUpdates({
    currentVersion: '0.3.1',
    channel: 'stable',
    repo: '',
    fetchImpl: async () => { calls++; return response('[]'); },
    storage: memoryStorage()
  });
  assert.equal(calls, 0);
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'repo_missing');
});

test('stable channel uses GitHub tags and selects highest stable tag', async () => {
  const requested = [];
  const result = await checkAocUpdates({
    currentVersion: '0.3.1',
    channel: 'stable',
    repo: 'owner/repo',
    fetchImpl: async (url) => {
      requested.push(url);
      return response(JSON.stringify([{ name: 'v0.3.2' }, { name: 'v0.4.0-beta.1' }, { name: 'v0.3.10' }]));
    },
    storage: memoryStorage()
  });
  assert.equal(requested.length, 1);
  assert.match(requested[0], /api\.github\.com/);
  assert.equal(result.remoteVersion, 'v0.3.10');
  assert.equal(result.hasUpdate, true);
  assert.equal(result.sameLineSafe, true);
  assert.match(result.url, /@v0\.3\.10\/dist\//);
});

test('stable channel falls back to data.jsdelivr versions and preserves cache across failures', async () => {
  const storage = memoryStorage();
  let mode = 'ok';
  const result = await checkAocUpdates({
    currentVersion: '0.3.1',
    channel: 'stable',
    repo: 'owner/repo',
    fetchImpl: async (url) => {
      if (/api\.github/.test(url)) throw new Error('rate limited');
      if (mode === 'ok') return response(JSON.stringify({ versions: [{ version: '0.3.4' }, { version: '0.3.3-dev' }] }));
      throw new Error('offline');
    },
    storage,
    now: 1000
  });
  assert.equal(result.ok, true);
  assert.equal(result.remoteVersion, 'v0.3.4');
  mode = 'fail';
  const failed = await checkAocUpdates({
    currentVersion: '0.3.1', channel: 'stable', repo: 'owner/repo',
    fetchImpl: async (url) => { if (/api\.github/.test(url)) throw new Error('offline'); throw new Error('offline'); },
    storage, now: 2000, force: true
  });
  assert.equal(failed.ok, false);
  const cached = await checkAocUpdates({
    currentVersion: '0.3.1', channel: 'stable', repo: 'owner/repo',
    fetchImpl: async () => { throw new Error('should not fetch inside failure cooldown'); },
    storage, now: 3000
  });
  assert.equal(cached.coolingDown, true);
});

test('custom manifest validates shape and computes same-line safety', async () => {
  const result = await checkAocUpdates({
    currentVersion: '0.3.1',
    channel: 'custom',
    manifestUrl: 'https://example.com/update.json',
    fetchImpl: async () => response(JSON.stringify({ version: '0.4.0', url: 'https://example.com/bundle.js', notes: 'cross line' })),
    storage: memoryStorage()
  });
  assert.equal(result.ok, true);
  assert.equal(result.hasUpdate, true);
  assert.equal(result.sameLineSafe, false);
});

test('bundle validation rejects HTML, missing entry and version mismatch', () => {
  const code = '// @version v0.3.2\n' + 'x'.repeat(1100) + '\nfunction bootstrapAstariaOccultCrafting(){}';
  assert.equal(validateAocBundle(code, 'v0.3.2').ok, true);
  assert.equal(validateAocBundle('<html>proxy error</html>').reason, 'html_response');
  assert.equal(validateAocBundle(code, 'v0.3.3').reason, 'version_mismatch');
  assert.equal(validateAocBundle('// @version v0.3.2\n' + 'x'.repeat(1100)).reason, 'entry_missing');
});

test('download validates the exact advertised version before returning executable code', async () => {
  const good = '// @version v0.3.2\n' + 'x'.repeat(1100) + '\nfunction bootstrapAstariaOccultCrafting(){}';
  const downloaded = await downloadAocUpdate({ url: 'https://example.com/bundle.js', remoteVersion: 'v0.3.2' }, {
    fetchImpl: async () => response(good)
  });
  assert.equal(downloaded.ok, true);
  assert.equal(downloaded.version, 'v0.3.2');
});

test('offline embedded package is never overwritten by persistent updater', async () => {
  const body = '// @version v0.3.1\n' + 'x'.repeat(1100);
  const host = {
    getScriptId: () => 'script-1',
    getScriptTrees: () => [{ id: 'folder', type: 'folder', scripts: [{ id: 'script-1', content: body }] }],
    updateScriptTreesWith: async () => { throw new Error('must not write'); }
  };
  const result = await persistAocUpdate({ host, url: 'https://cdn.jsdelivr.net/gh/o/r@v0.3.2/dist/astaria-occult-crafting.bundle.js' });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'offline_package');
});

test('session hot update destroys old instance and restores previous code on execution failure', async () => {
  const previous = '// @version v0.3.1\n' + 'x'.repeat(1100);
  const next = '// @version v0.3.2\n' + 'x'.repeat(1100);
  const host = {
    getScriptId: () => 'script-1',
    getScriptTrees: () => [{ id: 'script-1', content: previous }]
  };
  let destroyed = 0;
  const topWin = { __AOC_INSTANCE__: { destroy: () => { destroyed++; } } };
  const executed = [];
  const failed = await hotUpdateAocInSession({
    host, topWin, code: next,
    evalCode: (code) => { executed.push(code); if (code === next) throw new Error('boom'); }
  });
  assert.equal(failed.ok, false);
  assert.equal(destroyed, 1);
  assert.deepEqual(executed, [next, previous]);
});

test('resolveTopWindow climbs same-origin parent chain to SillyTavern host when outer window.top is cross-origin', () => {
  const { resolveTopWindow } = require('../src/bridge/hostBridge.js');
  const crossOriginTop = {};
  Object.defineProperty(crossOriginTop, 'document', {
    get() { throw new Error('SecurityError: cross-origin frame'); }
  });
  const tavernParent = {
    parent: crossOriginTop,
    top: crossOriginTop,
    document: {
      body: {},
      querySelector: (sel) => (sel.includes('#send_textarea') ? {} : null)
    }
  };
  const hiddenScriptIframe = {
    parent: tavernParent,
    top: crossOriginTop,
    document: {
      body: {},
      querySelector: () => null
    }
  };
  assert.equal(resolveTopWindow(hiddenScriptIframe), tavernParent);
});