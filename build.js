'use strict';

const fs = require('fs');
const path = require('path');

const ROOT = __dirname;
const DIST_DIR = path.join(ROOT, 'dist');

const MODULE_ORDER = [
  'src/versioning.js',
  'src/core/versionCompare.js',
  'src/core/occultLexicon.js',
  'src/core/itemMatcher.js',
  'src/core/preprocessEngine.js',
  'src/core/slotAllocation.js',
  'src/core/grimoireEngine.js',
  'src/core/reactionOperators.js',
  'src/core/skyEphemeris.js',
  'src/core/riddleComposer.js',
  'src/core/actionTextBuilder.js',
  'src/bridge/hostBridge.js',
  'src/bridge/updateService.js',
  'src/bridge/inventoryScanner.js',
  'src/bridge/astariaProvider.js',
  'src/bridge/chatInputWriter.js',
  'src/ui/icons.js',
  'src/ui/stageArt.js',
  'src/ui/styles.js',
  'src/ui/floatingLauncher.js',
  'src/ui/craftingWorkbench.js',
  'src/main.js'
];

function stripCommonJs(source, relPath) {
  let code = source.replace(/\r\n/g, '\n');

  // Remove top-level 'use strict'; (IIFE header sets it once)
  code = code.replace(/^\s*['"]use strict['"];\s*\n?/gm, '');

  // Strip local relative destructuring require(...)
  const imports = [];
  code = code.replace(
    /^[ \t]*const\s*\{([\s\S]*?)\}\s*=\s*require\(\s*['"](\.\.?\/[^'"]+)['"]\s*\)\s*;?[ \t]*\n?/gm,
    (_, inner, reqPath) => {
      const names = inner
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => {
          const parts = s.split(':').map((p) => p.trim());
          return { imported: parts[0], local: parts[1] || parts[0] };
        });
      imports.push({ reqPath, names });
      return '';
    }
  );

  // Strip trailing module.exports = { ... };
  const exportsList = [];
  code = code.replace(
    /^[ \t]*module\.exports\s*=\s*\{([\s\S]*?)\}\s*;?[ \t]*$/gm,
    (_, inner) => {
      const names = inner
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .map((s) => s.split(':')[0].trim());
      exportsList.push(...names);
      return '';
    }
  );

  if (/\brequire\s*\(/.test(code)) {
    throw new Error('Residual require() detected in ' + relPath);
  }
  if (/\bmodule\.exports\b|\bexports\./.test(code)) {
    throw new Error('Residual module.exports / exports. detected in ' + relPath);
  }

  return {
    code: code.trim(),
    imports,
    exportsList
  };
}

function scanTopLevelDeclarations(code) {
  const decls = [];
  const len = code.length;
  let i = 0;
  let depth = 0;

  const isIdentStart = (ch) => /[A-Za-z_$]/.test(ch);
  const isIdentPart = (ch) => /[A-Za-z0-9_$]/.test(ch);

  function skipLineComment() {
    while (i < len && code[i] !== '\n') i++;
  }

  function skipBlockComment() {
    i += 2;
    while (i < len - 1 && !(code[i] === '*' && code[i + 1] === '/')) i++;
    i += 2;
  }

  function skipString(quote) {
    i++;
    while (i < len) {
      if (code[i] === '\\') {
        i += 2;
        continue;
      }
      if (code[i] === quote) {
        i++;
        break;
      }
      i++;
    }
  }

  function skipTemplate() {
    i++;
    while (i < len) {
      if (code[i] === '\\') {
        i += 2;
        continue;
      }
      if (code[i] === '`') {
        i++;
        break;
      }
      if (code[i] === '$' && code[i + 1] === '{') {
        i += 2;
        let innerDepth = 1;
        while (i < len && innerDepth > 0) {
          if (code[i] === '"' || code[i] === "'") skipString(code[i]);
          else if (code[i] === '`') skipTemplate();
          else if (code[i] === '/' && code[i + 1] === '/') skipLineComment();
          else if (code[i] === '/' && code[i + 1] === '*') skipBlockComment();
          else if (code[i] === '{') { innerDepth++; i++; }
          else if (code[i] === '}') { innerDepth--; i++; }
          else i++;
        }
        continue;
      }
      i++;
    }
  }

  function readIdent() {
    const start = i;
    while (i < len && isIdentPart(code[i])) i++;
    return code.slice(start, i);
  }

  function skipWs() {
    while (i < len) {
      if (/\s/.test(code[i])) { i++; continue; }
      if (code[i] === '/' && code[i + 1] === '/') { skipLineComment(); continue; }
      if (code[i] === '/' && code[i + 1] === '*') { skipBlockComment(); continue; }
      break;
    }
  }

  while (i < len) {
    const ch = code[i];
    if (ch === '/' && code[i + 1] === '/') { skipLineComment(); continue; }
    if (ch === '/' && code[i + 1] === '*') { skipBlockComment(); continue; }
    if (ch === '"' || ch === "'") { skipString(ch); continue; }
    if (ch === '`') { skipTemplate(); continue; }
    if (ch === '{' || ch === '(' || ch === '[') { depth++; i++; continue; }
    if (ch === '}' || ch === ')' || ch === ']') { depth = Math.max(0, depth - 1); i++; continue; }

    if (depth === 0 && isIdentStart(ch)) {
      const word = readIdent();
      if (word === 'async') {
        skipWs();
        const nextPos = i;
        if (isIdentStart(code[i])) {
          const nextWord = readIdent();
          if (nextWord === 'function') {
            skipWs();
            if (isIdentStart(code[i])) decls.push(readIdent());
            continue;
          }
          i = nextPos;
        }
        continue;
      }
      if (word === 'function' || word === 'class') {
        skipWs();
        if (code[i] === '*') { i++; skipWs(); }
        if (isIdentStart(code[i])) {
          decls.push(readIdent());
        }
        continue;
      }
      if (word === 'const' || word === 'let' || word === 'var') {
        skipWs();
        if (isIdentStart(code[i])) {
          decls.push(readIdent());
        }
        continue;
      }
      continue;
    }

    i++;
  }

  return decls;
}

function assertCleanBundle(bundledJs) {
  // 1. Zero color Emoji check (Emoticons, Misc Symbols & Pictographs, Dingbats, Transport, Supplemental)
  const emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u;
  const emojiMatch = bundledJs.match(emojiRe);
  if (emojiMatch) {
    const idx = emojiMatch.index;
    const snippet = bundledJs.slice(Math.max(0, idx - 25), idx + 25);
    throw new Error('Emoji forbidden in bundle: found "' + emojiMatch[0] + '" near: ' + snippet);
  }

  // 2. Zero host variable write-back API calls
  const forbiddenWriteApis = [
    'insertOrAssignVariables',
    'replaceVariables',
    'updateVariablesWith',
    'deleteVariable'
  ];
  for (let i = 0; i < forbiddenWriteApis.length; i++) {
    const apiName = forbiddenWriteApis[i];
    if (bundledJs.indexOf(apiName) >= 0) {
      throw new Error('Forbidden host variable write API detected in bundle: ' + apiName);
    }
  }

  // 3. Zero chat floor / .TH-render DOM touches
  if (/\.mes_text\b|\.TH-render\b/.test(bundledJs)) {
    throw new Error('Forbidden chat floor (.mes_text / .TH-render) selector detected in bundle');
  }

  // 4. Zero optimizeLegibility (TauriTavern blur hazard)
  if (/optimizeLegibility/.test(bundledJs)) {
    throw new Error('Forbidden text-rendering: optimizeLegibility detected in bundle');
  }
}

function build() {
  const { AOC_VERSION, AOC_SCRIPT_NAME, AOC_SCRIPT_UUID } = require('./src/versioning.js');

  const seenExports = new Map(); // relPath -> Set(exportNames)
  const globalDecls = new Map(); // symbol -> relPath
  const chunks = [];

  for (let i = 0; i < MODULE_ORDER.length; i++) {
    const relPath = MODULE_ORDER[i];
    const absPath = path.join(ROOT, relPath);
    if (!fs.existsSync(absPath)) {
      throw new Error('Missing module in MODULE_ORDER: ' + relPath);
    }

    const raw = fs.readFileSync(absPath, 'utf8');
    const parsed = stripCommonJs(raw, relPath);

    // Validate every relative import resolves to a previously bundled module and exported symbol
    for (let j = 0; j < parsed.imports.length; j++) {
      const imp = parsed.imports[j];
      const resolved = path.posix.normalize(path.posix.join(path.posix.dirname(relPath), imp.reqPath));
      if (!seenExports.has(resolved)) {
        throw new Error('Module order violation: ' + relPath + ' imports ' + resolved + ' before it is bundled');
      }
      const targetExports = seenExports.get(resolved);
      for (let k = 0; k < imp.names.length; k++) {
        if (!targetExports.has(imp.names[k].imported)) {
          throw new Error('Missing export "' + imp.names[k].imported + '" from ' + resolved + ' required by ' + relPath);
        }
      }
    }

    // Check top-level symbol collisions across flattened modules
    const decls = scanTopLevelDeclarations(parsed.code);
    for (let j = 0; j < decls.length; j++) {
      const sym = decls[j];
      if (globalDecls.has(sym)) {
        throw new Error('Top-level symbol collision "' + sym + '" between ' + globalDecls.get(sym) + ' and ' + relPath);
      }
      globalDecls.set(sym, relPath);
    }

    // Validate individual module syntax
    try {
      new Function(parsed.code);
    } catch (err) {
      throw new Error('Syntax error in stripped module ' + relPath + ': ' + err.message);
    }

    seenExports.set(relPath, new Set(parsed.exportsList));
    chunks.push('// ---- ' + relPath + ' ----\n' + parsed.code);
  }

  const header = [
    '// @name ' + AOC_SCRIPT_NAME,
    '// @version v' + AOC_VERSION,
    '// @description 独立跨 Mod 可插拔纯前端神秘学生产调剂台（100% 只读 stat_data，点生产直填酒馆输入框）',
    '(() => {',
    "  'use strict';",
    ''
  ].join('\n');

  const footer = '\n})();\n';
  const bundledJs = header + chunks.join('\n\n') + footer;

  // Validate complete IIFE syntax
  new Function(bundledJs);

  // Run cleanliness guardrails
  assertCleanBundle(bundledJs);

  fs.mkdirSync(DIST_DIR, { recursive: true });
  const bundlePath = path.join(DIST_DIR, 'astaria-occult-crafting.bundle.js');
  fs.writeFileSync(bundlePath, bundledJs, 'utf8');

  // Generate SillyTavern / TavernHelper JS-Slash-Runner single-script JSON
  const tavernScriptJson = {
    type: 'script',
    enabled: true,
    name: AOC_SCRIPT_NAME,
    id: AOC_SCRIPT_UUID,
    content: bundledJs,
    info: AOC_SCRIPT_NAME + ' v' + AOC_VERSION + ' — 独立纯前端神秘学炼金与生产调剂台。100% 绝对只读 stat_data，支持热插拔联动《阿斯塔利亚 · 世界》或完全离线独立降级运行，点【生产】直填聊天输入框由原版 MVU 全权结算。',
    button: {
      enabled: false,
      buttons: []
    },
    data: {},
    export_with: {
      data: true,
      button: true
    }
  };

  const jsonPath = path.join(DIST_DIR, AOC_SCRIPT_NAME + '.json');
  fs.writeFileSync(jsonPath, JSON.stringify(tavernScriptJson, null, 2), 'utf8');

  const kb = (Buffer.byteLength(bundledJs, 'utf8') / 1024).toFixed(1);
  console.log('[build] OK: ' + MODULE_ORDER.length + ' modules flattened, 0 collisions, 0 emoji, 0 stat_data writes.');
  console.log('[build] Bundle: ' + bundlePath + ' (' + kb + ' KB)');
  console.log('[build] Tavern JSON: ' + jsonPath);
}

build();
