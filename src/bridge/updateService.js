'use strict';

const { compareAocSemVer, normalizeAocVersionTag, extractAocBundleVersion } = require('../core/versionCompare.js');

const AOC_UPDATE_BUNDLE_PATH = 'dist/astaria-occult-crafting.bundle.js';
const AOC_UPDATE_CACHE_KEY = 'aoc_update_cache_v1';
const AOC_UPDATE_COOLDOWN_MS = 5 * 60 * 1000;
const AOC_UPDATE_FAILURE_COOLDOWN_MS = 15 * 1000;

function normalizeAocRepo(raw) {
  const value = String(raw || '').trim()
    .replace(/^https?:\/\/github\.com\//i, '')
    .replace(/^git@github\.com:/i, '')
    .replace(/\/+$/, '')
    .replace(/\.git$/i, '');
  const match = value.match(/^([A-Za-z0-9_.-]+)\/([A-Za-z0-9_.-]+)$/);
  return match ? match[1] + '/' + match[2] : '';
}

function normalizeAocManifestUrl(raw) {
  const value = String(raw || '').trim();
  if (!value) return '';
  try {
    const url = new URL(value);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return '';
    return url.href;
  } catch (_) {
    return '';
  }
}

function buildAocBundleUrl(repo, ref, node) {
  const hosts = node === 'gcore'
    ? ['gcore.jsdelivr.net']
    : (node === 'testingcf' ? ['testingcf.jsdelivr.net'] : (node === 'cdn' ? ['cdn.jsdelivr.net'] : ['fastly.jsdelivr.net', 'cdn.jsdelivr.net', 'testingcf.jsdelivr.net']));
  return hosts.map((host) => 'https://' + host + '/gh/' + repo + '@' + ref + '/' + AOC_UPDATE_BUNDLE_PATH);
}

async function fetchAocText(url, options) {
  const opts = options || {};
  const fetchImpl = opts.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (!fetchImpl) throw new Error('fetch_unavailable');
  const controller = typeof AbortController === 'function' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), opts.timeoutMs || 2500) : null;
  try {
    const response = await fetchImpl(url, {
      method: 'GET',
      cache: 'no-store',
      redirect: 'follow',
      ...(controller ? { signal: controller.signal } : {})
    });
    if (!response || response.ok === false) {
      const error = new Error('http_' + (response && response.status));
      error.status = response && response.status;
      error.retryAfter = response && response.headers && response.headers.get ? response.headers.get('retry-after') : null;
      throw error;
    }
    return await response.text();
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function parseAocTagsPayload(text) {
  let data;
  try { data = JSON.parse(text); } catch (_) { return []; }
  if (!Array.isArray(data)) return [];
  return data.map((entry) => normalizeAocVersionTag(entry && (entry.name || entry.version || entry.tag_name))).filter(Boolean);
}

function parseAocJsdelivrVersions(text) {
  let data;
  try { data = JSON.parse(text); } catch (_) { return []; }
  if (!data || !Array.isArray(data.versions)) return [];
  return data.versions.map((entry) => normalizeAocVersionTag(entry && entry.version)).filter(Boolean);
}

function selectAocRemoteVersion(tags, currentVersion, channel) {
  const candidates = tags.filter((tag) => {
    const parsed = parseAocSemVerForUpdate(tag);
    if (!parsed) return false;
    if (channel === 'dev') return true;
    return parsed.pre.length === 0 && !parsed.dev;
  });
  candidates.sort((a, b) => compareAocSemVer(b, a));
  return candidates[0] || null;
}

function parseAocSemVerForUpdate(raw) {
  // Kept local to avoid exporting a second parser through the flattened bundle namespace.
  const match = String(raw || '').match(/^v?(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  return { pre: match[4] ? match[4].split('.') : [], dev: (match[5] || '').split('.').includes('dev') };
}

function readAocUpdateCache(storage) {
  try {
    const raw = storage && storage.getItem(AOC_UPDATE_CACHE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (_) { return null; }
}

function writeAocUpdateCache(storage, value) {
  try {
    if (storage) storage.setItem(AOC_UPDATE_CACHE_KEY, JSON.stringify(value));
  } catch (_) { /* Storage is optional in sandboxed/Tauri contexts. */ }
}

async function checkAocUpdates(options) {
  const opts = options || {};
  const channel = ['stable', 'dev', 'custom'].includes(opts.channel) ? opts.channel : 'stable';
  const repo = normalizeAocRepo(opts.repo);
  const manifestUrl = normalizeAocManifestUrl(opts.manifestUrl);
  const currentVersion = normalizeAocVersionTag(opts.currentVersion) || 'v0.0.0';
  const now = Number.isFinite(opts.now) ? opts.now : Date.now();
  const storage = opts.storage;
  const cached = readAocUpdateCache(storage);
  const cacheKey = channel + '|' + (channel === 'custom' ? manifestUrl : repo);
  if (!opts.force && cached && cached.key === cacheKey && cached.ok && now - cached.at < AOC_UPDATE_COOLDOWN_MS) {
    return { ...cached.result, cached: true, checkedAt: cached.at };
  }
  if (!opts.force && cached && cached.key === cacheKey && !cached.ok && now - cached.at < AOC_UPDATE_FAILURE_COOLDOWN_MS) {
    return { ok: false, reason: cached.result.reason || 'check_failed', coolingDown: true, cached: true };
  }

  let result;
  if (channel === 'custom') {
    if (!manifestUrl) {
      result = { ok: false, reason: 'manifest_missing', message: '请先填写自定义更新清单地址。' };
    } else {
      try {
        const text = await fetchAocText(manifestUrl, opts);
        if (/^\s*</.test(text)) throw new Error('invalid_manifest');
        const manifest = JSON.parse(text);
        const version = normalizeAocVersionTag(manifest.version);
        const url = normalizeAocManifestUrl(manifest.url);
        if (!version || !url) throw new Error('invalid_manifest');
        result = {
          ok: true,
          channel,
          currentVersion,
          remoteVersion: version,
          hasUpdate: compareAocSemVer(version, currentVersion) > 0,
          sameLineSafe: compareMajorMinor(version, currentVersion) === 0,
          url,
          notes: typeof manifest.notes === 'string' ? manifest.notes.slice(0, 500) : '',
          source: manifestUrl
        };
      } catch (error) {
        result = { ok: false, reason: 'manifest_failed', message: '更新清单读取失败：' + (error.message || '网络错误') };
      }
    }
  } else {
    if (!repo) {
      result = { ok: false, reason: 'repo_missing', message: '尚未配置发布仓库，请填写 GitHub owner/repo。' };
    } else if (channel === 'dev') {
      result = await checkAocDevChannel(repo, currentVersion, opts);
    } else {
      result = await checkAocStableChannel(repo, currentVersion, opts);
    }
  }

  const wrapped = { key: cacheKey, ok: result.ok, at: now, result };
  writeAocUpdateCache(storage, wrapped);
  return { ...result, cached: false, checkedAt: now };
}

function compareMajorMinor(a, b) {
  const pa = parseAocSemVerForUpdate(a);
  const pb = parseAocSemVerForUpdate(b);
  if (!pa || !pb) return 1;
  const na = String(a).match(/^v?(\d+)\.(\d+)/);
  const nb = String(b).match(/^v?(\d+)\.(\d+)/);
  return na && nb && na[1] === nb[1] && na[2] === nb[2] ? 0 : 1;
}

async function checkAocStableChannel(repo, currentVersion, opts) {
  const tagsApi = 'https://api.github.com/repos/' + repo + '/tags?per_page=100';
  const versionsApi = 'https://data.jsdelivr.com/v1/packages/gh/' + repo;
  let tags = [];
  let source = tagsApi;
  try {
    tags = parseAocTagsPayload(await fetchAocText(tagsApi, opts));
    if (!tags.length) throw new Error('empty_tags');
  } catch (_) {
    source = versionsApi;
    try {
      tags = parseAocJsdelivrVersions(await fetchAocText(versionsApi, opts));
    } catch (error) {
      return { ok: false, reason: 'remote_failed', message: '正式渠道暂时不可达：' + (error.message || '网络错误') };
    }
  }
  const remoteVersion = selectAocRemoteVersion(tags, currentVersion, 'stable');
  if (!remoteVersion) return { ok: false, reason: 'no_stable_version', message: '发布仓库中未找到正式版本。' };
  return {
    ok: true,
    channel: 'stable',
    currentVersion,
    remoteVersion,
    hasUpdate: compareAocSemVer(remoteVersion, currentVersion) > 0,
    sameLineSafe: compareMajorMinor(remoteVersion, currentVersion) === 0,
    url: buildAocBundleUrl(repo, remoteVersion, 'cdn')[0],
    notes: '',
    source
  };
}

async function checkAocDevChannel(repo, currentVersion, opts) {
  const urls = buildAocBundleUrl(repo, 'main', 'fastly');
  for (let i = 0; i < urls.length; i++) {
    try {
      const code = await fetchAocText(urls[i], { ...opts, timeoutMs: opts.timeoutMs || 2500 });
      const validation = validateAocBundle(code);
      if (!validation.ok) continue;
      return {
        ok: true,
        channel: 'dev',
        currentVersion,
        remoteVersion: validation.version,
        hasUpdate: compareAocSemVer(validation.version, currentVersion) > 0,
        sameLineSafe: compareMajorMinor(validation.version, currentVersion) === 0,
        url: urls[i],
        notes: '',
        source: urls[i]
      };
    } catch (_) { /* try next non-gcore node */ }
  }
  return { ok: false, reason: 'remote_failed', message: '开发渠道节点均不可达。' };
}

function validateAocBundle(code, expectedVersion) {
  const text = String(code || '');
  if (/^\s*</.test(text) || /text\/html/i.test(text.slice(0, 200))) return { ok: false, reason: 'html_response' };
  if (!text || text.length < 1000) return { ok: false, reason: 'empty_bundle' };
  const version = extractAocBundleVersion(text);
  if (!version) return { ok: false, reason: 'version_missing' };
  if (expectedVersion && version !== normalizeAocVersionTag(expectedVersion)) {
    return { ok: false, reason: 'version_mismatch', expectedVersion, actualVersion: version };
  }
  if (!/__AOC_API__/.test(text.slice(0, 4096)) && !/bootstrapAstariaOccultCrafting/.test(text)) {
    return { ok: false, reason: 'entry_missing' };
  }
  return { ok: true, version, bytes: text.length };
}

async function downloadAocUpdate(result, options) {
  const opts = options || {};
  if (!result || !result.url) return { ok: false, reason: 'update_missing' };
  try {
    const code = await fetchAocText(result.url, { ...opts, timeoutMs: opts.timeoutMs || 6000 });
    const validation = validateAocBundle(code, result.remoteVersion);
    if (!validation.ok) return validation;
    return { ok: true, code, version: validation.version, url: result.url };
  } catch (error) {
    return { ok: false, reason: 'download_failed', message: '新版下载失败：' + (error.message || '网络错误') };
  }
}

function getAocScriptId(host) {
  let id = '';
  try { id = typeof host.getScriptId === 'function' ? String(host.getScriptId() || '') : ''; } catch (_) {}
  if (!id) {
    try { id = String(host.getIframeName && host.getIframeName() || '').match(/TH-script--[^-]+--(.+)$/)?.[1] || ''; } catch (_) {}
  }
  return id;
}

function walkAocScriptNodes(node, visit, seen) {
  if (!node || typeof node !== 'object') return;
  if (seen.has(node)) return;
  seen.add(node);
  if (Array.isArray(node)) {
    for (let i = 0; i < node.length; i++) walkAocScriptNodes(node[i], visit, seen);
    return;
  }
  visit(node);
  if (Array.isArray(node.scripts)) walkAocScriptNodes(node.scripts, visit, seen);
  if (Array.isArray(node.folders)) walkAocScriptNodes(node.folders, visit, seen);
}

function scanAocHostScript(host) {
  const scriptId = getAocScriptId(host);
  if (!scriptId) return { scriptId: '', scope: null, node: null, trees: null };
  for (const scope of ['global', 'character', 'preset']) {
    try {
      const trees = host.getScriptTrees({ type: scope });
      let found = null;
      walkAocScriptNodes(trees, (node) => {
        if (found) return;
        if (String(node.id ?? node.scriptId ?? '') === scriptId) found = node;
      }, new Set());
      if (found) return { scriptId, scope, node: found, trees };
    } catch (_) { /* unopened character scope etc. */ }
  }
  return { scriptId, scope: null, node: null, trees: null };
}

function getAocScriptBody(node) {
  const field = ['content', 'script', 'code'].find((key) => typeof node[key] === 'string');
  return { field: field || 'content', body: field ? node[field] : '' };
}

async function persistAocUpdate(options) {
  const opts = options || {};
  const host = opts.host;
  if (!host || typeof host.updateScriptTreesWith !== 'function') return { ok: false, reason: 'update_api_missing' };
  const scan = scanAocHostScript(host);
  if (!scan.node) return { ok: false, reason: 'script_not_found' };
  const current = getAocScriptBody(scan.node);
  const importMatch = current.body.match(/import\s*\(\s*['"](https?:\/\/[^'"]*\/dist\/astaria-occult-crafting\.bundle\.js(?:\?[^'"]*)?)['"]\s*\)/i)
    || current.body.match(/import\s+[^;\n]*?\s+from\s+['"](https?:\/\/[^'"]*\/dist\/astaria-occult-crafting\.bundle\.js(?:\?[^'"]*)?)['"]/i);
  if (!importMatch) return { ok: false, reason: 'offline_package', message: '当前是离线内嵌包，不能安全改写正文；请下载新版 JSON 重新导入。' };
  if (!opts.url || !/^https?:\/\//.test(opts.url) || /raw\.githubusercontent\.com/i.test(opts.url)) {
    return { ok: false, reason: 'invalid_persist_url' };
  }
  const cleanUrl = String(opts.url).replace(/[?#].*$/, '');
  let replaced = false;
  const replace = (node) => {
    if (Array.isArray(node)) return node.map(replace);
    if (!node || typeof node !== 'object') return node;
    if (String(node.id ?? node.scriptId ?? '') === scan.scriptId) {
      replaced = true;
      return { ...node, [current.field]: current.body.replace(importMatch[1], cleanUrl), url: cleanUrl };
    }
    return {
      ...node,
      ...(Array.isArray(node.scripts) ? { scripts: node.scripts.map(replace) } : {}),
      ...(Array.isArray(node.folders) ? { folders: node.folders.map(replace) } : {})
    };
  };
  let timer;
  try {
    await Promise.race([
      Promise.resolve(host.updateScriptTreesWith(replace, { type: scan.scope })),
      new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 3500); })
    ]);
    if (!replaced) return { ok: false, reason: 'script_not_found' };
    return { ok: true, scope: scan.scope, url: cleanUrl };
  } catch (error) {
    return { ok: false, reason: error && error.message === 'timeout' ? 'timeout' : 'update_failed', message: error.message || '写库失败' };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

async function hotUpdateAocInSession(options) {
  const opts = options || {};
  const host = opts.host;
  const topWin = opts.topWin;
  if (!host || !topWin || typeof opts.evalCode !== 'function') return { ok: false, reason: 'hot_update_unavailable' };
  const scan = scanAocHostScript(host);
  if (!scan.node) return { ok: false, reason: 'rollback_unavailable', message: '无法读取当前脚本正文，拒绝执行不可回滚的热更新。' };
  const previous = getAocScriptBody(scan.node).body;
  if (!previous || extractAocBundleVersion(previous) == null) return { ok: false, reason: 'rollback_unavailable' };
  if (opts.isDestroyed && opts.isDestroyed()) return { ok: false, reason: 'destroyed' };
  if (typeof opts.closePanel === 'function') opts.closePanel();
  const oldInstance = topWin.__AOC_INSTANCE__;
  if (oldInstance && typeof oldInstance.destroy === 'function') oldInstance.destroy();
  try {
    opts.evalCode(opts.code);
    const nextInstance = topWin.__AOC_INSTANCE__;
    const expectedVersion = extractAocBundleVersion(opts.code);
    if (!nextInstance || nextInstance === oldInstance || normalizeAocVersionTag(nextInstance.version) !== expectedVersion) {
      throw new Error('new_instance_missing:' + (nextInstance ? String(nextInstance.version) : 'none') + ':' + expectedVersion);
    }
    return { ok: true, version: expectedVersion, persisted: false };
  } catch (error) {
    try { opts.evalCode(previous); } catch (_) { /* preserve original error */ }
    return { ok: false, reason: 'execution_failed', message: error.message || '新版执行失败，已尝试恢复旧版。' };
  }
}

module.exports = {
  AOC_UPDATE_BUNDLE_PATH,
  AOC_UPDATE_CACHE_KEY,
  normalizeAocRepo,
  normalizeAocManifestUrl,
  buildAocBundleUrl,
  checkAocUpdates,
  validateAocBundle,
  downloadAocUpdate,
  scanAocHostScript,
  persistAocUpdate,
  hotUpdateAocInSession
};
