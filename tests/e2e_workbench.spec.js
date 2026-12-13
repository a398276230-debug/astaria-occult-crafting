'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');

function loadPlaywright() {
  const candidates = [
    process.env.AW_PLAYWRIGHT,
    'C:/Users/39827/.cache/codex-runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright',
    'playwright'
  ].filter(Boolean);
  for (const c of candidates) {
    try {
      return require(c);
    } catch (_) {}
  }
  throw new Error('Playwright not found. Set AW_PLAYWRIGHT env var.');
}

const BUNDLE_PATH = path.resolve(__dirname, '../dist/astaria-occult-crafting.bundle.js');
const { version: currentVersion } = require('../package.json');

function buildHarnessHtml() {
  return [
    '<!DOCTYPE html>',
    '<html lang="zh-CN">',
    '<head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">',
    '<title>Astaria Occult Crafting v0.3 E2E Harness</title>',
    '<style>html,body{margin:0;padding:12px;box-sizing:border-box;width:100%;max-width:100vw;overflow-x:hidden;font-family:sans-serif;background:#111018;color:#eee;}select{margin-top:6px;margin-bottom:10px;line-height:24px;}#send_textarea{width:100%;box-sizing:border-box;min-height:90px;}</style>',
    '</head>',
    '<body>',
    '<div id="chat_shell"><textarea id="send_textarea" placeholder="SillyTavern Chat Input"></textarea></div>',
    '</body></html>'
  ].join('');
}

async function runScenario(browser, config) {
  const { name, viewport, withAstariaLive } = config;
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setContent(buildHarnessHtml(), { waitUntil: 'domcontentloaded' });

  // Read-only mock host: occult catalog + alias + blue-lamp wild drop + plain material + clutter
  const initialStatData = await page.evaluate((useLive) => {
    window.__INPUT_EVENTS__ = [];
    const ta = document.getElementById('send_textarea');
    ta.addEventListener('input', (e) => window.__INPUT_EVENTS__.push({ type: 'input', bubbles: e.bubbles }));
    ta.addEventListener('change', (e) => window.__INPUT_EVENTS__.push({ type: 'change', bubbles: e.bubbles }));

    const statData = {
      主角: {
        姓名: '赛琳娜',
        生命层级: '第三层级',
        属性: { 力量: 12, 智力: 16, 精神: 14, 敏捷: 13 },
        背包: {
          '六角霜花': { 数量: 2, 品质: '优良', 类型: '元素材料' },
          '望他莲': { 数量: 2, 品质: '优良', 类型: '魔法植物' },
          '山泉水': 4,
          '秘银': { 数量: 1, 品质: '史诗', 类型: '矿物' },
          '霜语兽骨': {
            数量: 2,
            品质: '稀有',
            类型: '材料',
            描述: '孤寂 · 封冻与骨鸣（对应土曜·白极星与土曜次级·银月）'
          },
          '虹冠羽': {
            品质: '传说',
            类型: '生物材料',
            数量: 1,
            标签: ['生物材料', '传说', '虹冠圣鸟'],
            效果: {
              性质与神秘学定性: '温润 · 圣火与复苏（对应日曜·太阳与木曜·苍冕星）',
              圣虹辉光: '随光线流转七彩的传说级尾羽，传说能引导圣火净化与生命复苏之兆'
            },
            描述: '虹冠圣鸟掠过虹桥时飘落的七色尾羽，触之温润如初阳，永不褪色',
            _隐藏: false
          },
          '晨露白银草': {
            品质: '优良',
            类型: '材料',
            数量: 4,
            标签: ['草药', '炼金主材'],
            效果: {
              性质与神秘学定性: '芬芳 · 晨露、初绽与苏醒（对应金曜·潜日星·梅亨与金曜次级·破晓星·格尼尔科）',
              晨曦灵汞: '材料DC修正+1；富含清冽的柔润之汞，适宜作为恢复法力与提神药剂的主材。'
            },
            描述: '产自瓦伦蒂亚城外迎光坡地的银边草本植物，唯有在破晓星尚亮、晨露未干时连根采收，叶脉才会留存淡淡的白银光泽。',
            _隐藏: false
          },
          '赤月硫晶粉': {
            品质: '优良',
            类型: '材料',
            数量: 4,
            标签: ['矿物', '炼金副材'],
            效果: {
              性质与神秘学定性: '暴烈 · 燥热、炉火与炽运（对应火曜·炽炬星·诺瑞基尔与火曜次级·赤月）',
              赤火活性: '材料DC修正+2；蕴含高纯度的狂暴之硫，可在黑化阶段迅速烧穿药草的死寂之盐。'
            },
            描述: '由赤月满月之夜开采的浅层火脉硫矿研磨而成，粉末呈砖红琥珀色，遇热后会散发出微辛的矿物焦香。',
            _隐藏: false
          },
          '钟摆调和泉水': {
            品质: '普通',
            类型: '材料',
            数量: 6,
            标签: ['液体', '炼金辅料'],
            效果: {
              性质与神秘学定性: '精准 · 节律、潮信与药性调和（对应水曜·时钟星·克洛妮亚与伊奥妮亚与水曜次级·钟摆星·凯莉娅）',
              恒律澄澈: '材料DC修正+0；性质温和的调和之汞载体，常用于中和药性冲突与稀释基底。'
            },
            描述: '西部学者区炼金公会统一供应的过滤深井泉水，在双星汇合的零点时分封瓶，水质清冽甘甜。',
            _隐藏: false
          },
          '霜辉凝血花': {
            品质: '稀有',
            类型: '材料',
            数量: 2,
            标签: ['草药', '高阶主材'],
            效果: {
              性质与神秘学定性: '沉静 · 霜辉、封冻与归途（对应土曜·守望星·提尔露因与土曜次级·银月）',
              霜盐固血: '材料DC修正+4；蕴含恒定之盐，具备收敛创口与凝固狂暴魔力的特性。'
            },
            描述: '仅在银月绽放弓与翼奇观时于高寒山麓盛开的冰蓝色花朵，花蕊间常年覆着细霜，是调配稀有止血与定神灵药的紧俏主材。',
            _隐藏: false
          },
          '翠玉澄明药剂图纸': {
            品质: '优良',
            类型: '消耗品',
            数量: 1,
            标签: ['图纸', '炼金'],
            效果: {
              标准仪轨: '记录了以晨露白银草为主材、赤月硫晶粉为副材、钟摆调和泉水为辅料炼制优良品质翠玉澄明药剂的完整四步大秘仪次序，持有该图纸允许进行批量炼制。'
            },
            描述: '加盖了艾瑟嘉德炼金公会注册印章的羊皮卷轴，边缘留有前任工坊主瑞吉用鹅毛笔写下的控温批注。',
            _隐藏: false
          },
          '精铁锭': { 数量: 3, 品质: '普通', 类型: '矿石材料' },
          '制式铁剑': { 数量: 1, 类型: '武器', 描述: '普通长剑' },
          '银币': { 数量: 120, 类型: '货币' }
        }
      }
    };
    window.__INITIAL_STAT_DATA_REF__ = statData;
    window.TavernHelper = {
      getVariables() {
        return { stat_data: statData };
      }
    };

    if (useLive) {
      window.__REGISTERED_HUD_APPLETS__ = [];
      window.AstariaWeather = {
        isReady: true,
        apiVersion: '1.1.0',
        api: {
          store: {
            getSnapshot() {
              return {
                environment: {
                  time: { month: 11, day: 15, periodId: 'night' },
                  location: { raw: '霜语要塞', isOutdoor: true },
                  weather: { label: '微雪清夜' },
                  axes: { celsius: -4 },
                  ecology: { gateMode: 'wild' },
                  celestial: {
                    silverMoon: { label: '银月满辉', illum: 96 },
                    redMoon: { label: '残月', illum: 18 },
                    blueMoon: { label: '弦月', illum: 48 }
                  }
                },
                globalPhenomena: []
              };
            },
            subscribe() { return () => {}; }
          },
          environment: {
            getCurrentView() { return null; },
            getCurrentEphemeris() {
              return {
                active: true,
                items: [{ name: '银月', detail: '土曜次级银月清辉满盈' }]
              };
            }
          },
          domains: {
            getCatalog(id) {
              if (id === 'material') {
                return {
                  all: [
                    // Sanitized non-http url should be ignored cleanly
                    { name: '六角霜花', imageUrl: 'javascript:void(0)' }
                  ]
                };
              }
              if (id === 'creature') {
                return { all: [] };
              }
              if (id === 'weather') return { byName: {} };
              return null;
            }
          }
        },
        ui: {
          registerHudApplet(def) {
            window.__REGISTERED_HUD_APPLETS__.push(def.id);
            return true;
          },
          unregisterHudApplet(id) {
            window.__REGISTERED_HUD_APPLETS__ = window.__REGISTERED_HUD_APPLETS__.filter((x) => x !== id);
            return true;
          }
        }
      };
    }

    return JSON.parse(JSON.stringify(statData));
  }, withAstariaLive);

  // Inject real built bundle twice to verify single-instance clean teardown
  const bundleCode = fs.readFileSync(BUNDLE_PATH, 'utf8');
  await page.evaluate((source) => {
    window.__AOC_E2E_BUNDLE_SOURCE__ = source;
    window.getScriptId = () => 'aoc-e2e-script';
    window.getScriptTrees = () => [{ id: 'aoc-e2e-script', type: 'script', content: window.__AOC_E2E_BUNDLE_SOURCE__ }];
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('api.github.com/repos/') && url.includes('/tags')) return new Response('[]', { status: 200 });
      if (url.includes('data.jsdelivr.com/v1/packages/gh/')) return new Response(JSON.stringify({ versions: [] }), { status: 200 });
      return originalFetch(input, init);
    };
  }, bundleCode);
  await page.addScriptTag({ content: bundleCode });
  await page.addScriptTag({ content: bundleCode });

  assert.equal(await page.locator('#aoc-floating-launcher').count(), 1, name + ': expected 1 launcher');

  // Floating launcher must be the wordless Veiled Astrolabe orb (monochrome SVG only, zero text)
  const launcherMeta = await page.evaluate(() => {
    const el = document.getElementById('aoc-floating-launcher');
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    return {
      tag: el.tagName,
      text: (el.textContent || '').trim(),
      hasRing: Boolean(el.querySelector('.aoc-launcher-ring-svg')),
      hasDial: Boolean(el.querySelector('.aoc-launcher-dial')),
      hasSoulSvg: Boolean(el.querySelector('[data-aoc-role="launcher-soul"] svg')),
      hasLinkDot: Boolean(el.querySelector('[data-aoc-role="launcher-badge"]')),
      mode: el.getAttribute('data-aoc-mode'),
      discipline: el.getAttribute('data-aoc-discipline'),
      isOpen: el.classList.contains('is-open'),
      width: Math.round(rect.width),
      height: Math.round(rect.height)
    };
  });
  assert.ok(launcherMeta, name + ': launcher metadata missing');
  assert.equal(launcherMeta.tag, 'BUTTON', name + ': launcher must be a button');
  assert.equal(launcherMeta.text, '', name + ': launcher must stay wordless');
  assert.equal(launcherMeta.hasRing && launcherMeta.hasDial && launcherMeta.hasSoulSvg && launcherMeta.hasLinkDot, true, name + ': launcher astrolabe layers missing');
  assert.equal(launcherMeta.mode, withAstariaLive ? 'astaria-live' : 'standalone-fallback', name + ': launcher mode attr mismatch');
  assert.equal(launcherMeta.discipline, 'alchemy', name + ': launcher initial discipline must be alchemy');
  const expectedLauncherSize = viewport.width <= 959 ? 40 : 44;
  assert.equal(launcherMeta.width, expectedLauncherSize, name + ': launcher width must be even-pixel ' + expectedLauncherSize);
  assert.equal(launcherMeta.height, expectedLauncherSize, name + ': launcher height must be even-pixel ' + expectedLauncherSize);
  const mode = await page.evaluate(() => window.__AOC_API__.getMode());
  assert.equal(mode, withAstariaLive ? 'astaria-live' : 'standalone-fallback', name + ': mode mismatch');

  // Open workbench via floating launcher (on mobile, simulate mobile-browser touch tap with 7px thumb roll + suppressed/delayed synthetic click)
  if (viewport.width <= 959) {
    await page.evaluate(() => {
      const btn = document.getElementById('aoc-floating-launcher');
      const r = btn.getBoundingClientRect();
      const cx = Math.round(r.left + r.width / 2);
      const cy = Math.round(r.top + r.height / 2);
      btn.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx, clientY: cy }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx + 6, clientY: cy + 4 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, pointerId: 7, pointerType: 'touch', isPrimary: true, clientX: cx + 6, clientY: cy + 4 }));
    });
    await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
    // Verify trailing synthetic click within dedupe window does NOT accidentally close it right back
    await page.evaluate(() => document.getElementById('aoc-floating-launcher').click());
    assert.equal(await page.locator('#aoc-workbench-overlay.aoc-open').count(), 1, name + ': trailing synthetic click must be deduped');
  } else {
    await page.locator('#aoc-floating-launcher').click();
    await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
  }
  // Verify default Obsidian theme, zero inline onerror handlers, and zero legacy checkboxes
  const shellMeta = await page.evaluate(() => {
    const ov = document.getElementById('aoc-workbench-overlay');
    const inlineOnErr = ov ? ov.querySelectorAll('[onerror]').length : -1;
    const legacyCheckboxes = ov ? ov.querySelectorAll('input[type="checkbox"]').length : -1;
    return {
      isObsidian: ov ? ov.classList.contains('aoc-theme-obsidian') : false,
      inlineOnErr,
      legacyCheckboxes
    };
  });
  assert.equal(shellMeta.isObsidian, true, name + ': default theme must be obsidian');
  assert.equal(shellMeta.inlineOnErr, 0, name + ': inline onerror attribute is forbidden');
  assert.equal(shellMeta.legacyCheckboxes, 0, name + ': legacy checkbox inputs are forbidden');

  // Verify sky status capsule & popover
  const skyText = await page.locator('[data-aoc-role="sky-status"]').textContent();
  if (withAstariaLive) {
    assert.match(skyText, /星联在线/);
    assert.match(skyText, /银月潮/);
  } else {
    assert.match(skyText, /独立离线模式/);
    await page.locator('[data-aoc-input="manual-sky"]').selectOption('silver-moon');
  }

  // Verify The Veiled Astrolabe SVG, modern Alchemy Water/Oil Switch, and Target-Bar Horizontal Alignment (despite hostile host select margin)
  assert.equal(await page.locator('.aoc-astrolabe-svg').count(), 1, name + ': Veiled Astrolabe SVG must render');

  // Real-sky must stay OFF unless the host ephemeris entry is fully rendered (>= 2 items)
  assert.equal(
    await page.locator('.aoc-astrolabe-svg').getAttribute('data-aoc-real-sky'),
    'false',
    name + ': real sky must not activate without a fully rendered ephemeris entry'
  );
  assert.equal(await page.locator('[data-aoc-role="real-sky-badge"]').count(), 0, name + ': real-sky badge must be absent');
  assert.equal(await page.locator('.aoc-star-extra').count(), 0, name + ': decorative mode must not render extra satellites');
  const solventSwitch = page.locator('[data-aoc-input="alchemy-solvent"]');
  assert.equal(await solventSwitch.getAttribute('role'), 'switch', name + ': solvent control must use role="switch"');
  assert.equal(await solventSwitch.getAttribute('aria-checked'), 'false', name + ': default solvent must be water (false)');
  await solventSwitch.click();
  assert.equal(await solventSwitch.getAttribute('aria-checked'), 'true', name + ': clicking solvent switch toggles to oil (true)');
  assert.equal(await page.locator('.aoc-astrolabe-svg').getAttribute('data-aoc-solvent'), 'oil');
  const solventGlyphs = await page.locator('[data-aoc-input="alchemy-solvent"] svg').evaluateAll((svgs) => svgs.map((svg) => ({ polygons: svg.querySelectorAll('polygon').length, circles: svg.querySelectorAll('circle').length })));
  assert.deepEqual(solventGlyphs, [{ polygons: 1, circles: 0 }, { polygons: 1, circles: 1 }], name + ': water/oil must use opposite triangle glyphs');

  const barAlign = await page.evaluate(() => {
    const nameRect = document.getElementById('aoc-target-name').getBoundingClientRect();
    const qualRect = document.getElementById('aoc-target-quality').getBoundingClientRect();
    const qtyRect = document.getElementById('aoc-target-qty').getBoundingClientRect();
    return {
      nameCy: nameRect.top + nameRect.height / 2,
      qualCy: qualRect.top + qualRect.height / 2,
      qtyCy: qtyRect.top + qtyRect.height / 2,
      nameH: nameRect.height,
      qualH: qualRect.height,
      sameRowNameQual: Math.abs(nameRect.top - qualRect.top) < 20,
      sameRowQualQty: Math.abs(qualRect.top - qtyRect.top) < 20
    };
  });
  assert.ok(Math.abs(barAlign.nameH - barAlign.qualH) <= 1.5, name + ': target quality select height must match input height (' + JSON.stringify(barAlign) + ')');
  if (barAlign.sameRowNameQual) {
    assert.ok(Math.abs(barAlign.nameCy - barAlign.qualCy) <= 1.5, name + ': target quality select misaligned vertically with name input (' + JSON.stringify(barAlign) + ')');
  }
  if (barAlign.sameRowQualQty) {
    assert.ok(Math.abs(barAlign.qualCy - barAlign.qtyCy) <= 1.5, name + ': target quality select misaligned vertically with qty input (' + JSON.stringify(barAlign) + ')');
  }

  // Verify stage-tray NEVER overlaps arena slots, target-bar, or footer, and mobile preview starts collapsed in drawer
  const stackNoOverlap = await page.evaluate(() => {
    const arenaR = document.querySelector('[data-aoc-role="arena"]').getBoundingClientRect();
    const trayR = document.querySelector('[data-aoc-role="stage-tray"]').getBoundingClientRect();
    const targetR = document.querySelector('[data-aoc-role="target-bar"]').getBoundingClientRect();
    const previewR = document.querySelector('[data-aoc-section="preview"]').getBoundingClientRect();
    const footerR = document.querySelector('[data-aoc-section="footer"]').getBoundingClientRect();
    return {
      arenaBottom: arenaR.bottom,
      trayTop: trayR.top,
      trayBottom: trayR.bottom,
      targetTop: targetR.top,
      targetBottom: targetR.bottom,
      previewHeight: previewR.height,
      footerTop: footerR.top
    };
  });
  assert.ok(stackNoOverlap.arenaBottom <= stackNoOverlap.trayTop + 4, name + ': arena overlapped stage-tray (' + JSON.stringify(stackNoOverlap) + ')');
  assert.ok(stackNoOverlap.trayBottom <= stackNoOverlap.targetTop + 2, name + ': stage-tray overlapped target-bar (' + JSON.stringify(stackNoOverlap) + ')');
  if (viewport.width <= 959) {
    assert.equal(stackNoOverlap.previewHeight, 0, name + ': mobile preview must be collapsed into drawer by default (' + JSON.stringify(stackNoOverlap) + ')');
    assert.ok(stackNoOverlap.targetBottom <= stackNoOverlap.footerTop + 2, name + ': mobile target-bar overlapped footer (' + JSON.stringify(stackNoOverlap) + ')');
  }
  // Test 4-discipline graphical switch, animated stage SVG swap & updated produce labels
  await page.locator('[data-aoc-action="set-discipline"][data-aoc-value="forging"]').click();
  assert.equal(
    await page.locator('.aoc-stage-svg').getAttribute('data-aoc-stage-discipline'),
    'forging',
    name + ': expected forging stage SVG'
  );
  assert.equal(await solventSwitch.isVisible(), false, name + ': alchemy solvent switch must hide in forging');
  assert.match(await page.locator('[data-aoc-role="stepper"]').textContent(), /熔坯/);
  assert.match(await page.locator('[data-aoc-action="produce"]').textContent(), /锻打造成器/);

  // Forging must own its own technique switch, slot labels, prep micro label and blackbox vocabulary
  const forgingSwitch = page.locator('[data-aoc-input="forging-technique"]');
  assert.equal(await forgingSwitch.isVisible(), true, name + ': forging technique switch must be visible');
  assert.equal(await forgingSwitch.getAttribute('role'), 'switch', name + ': forging technique control must use role="switch"');
  assert.equal(await forgingSwitch.getAttribute('aria-checked'), 'false', name + ': forging default technique must be quench_water');
  await forgingSwitch.click();
  assert.equal(await forgingSwitch.getAttribute('aria-checked'), 'true', name + ': clicking forging technique switch must toggle to quench_oil');
  assert.equal(await page.locator('.aoc-astrolabe-svg').getAttribute('data-aoc-technique'), 'quench_oil', name + ': astrolabe must expose forging technique');
  assert.deepEqual(
    await page.locator('.aoc-orb-label').allTextContents(),
    ['器胚', '骨架', '淬火媒', '铭晶'],
    name + ': forging orb labels must be forging-flavored'
  );
  assert.equal(
    (await page.locator('.aoc-inv-card [data-aoc-action="to-preprocess"]').first().textContent()).trim(),
    '熔',
    name + ': forging prep micro button must read 熔'
  );
  const forgingUiText = (
    (await page.locator('[data-aoc-section="preview"]').textContent()) + ' ' +
    (await page.locator('[data-aoc-role="stage-tray"]').textContent()) + ' ' +
    (await page.locator('[data-aoc-role="stepper"]').textContent())
  );
  for (const alchemyWord of ['釜', '炉压', '药性', '溶媒', '黄金汞桥', '炉内黑箱']) {
    assert.equal(forgingUiText.includes(alchemyWord), false, name + ': forging UI must not leak alchemy word ' + alchemyWord);
  }
  await forgingSwitch.click();
  assert.equal(await forgingSwitch.getAttribute('aria-checked'), 'false', name + ': forging technique switch must toggle back');
  assert.equal(await page.locator('#aoc-floating-launcher').getAttribute('data-aoc-discipline'), 'forging', name + ': launcher soul must follow discipline switch');
  await page.locator('[data-aoc-action="set-discipline"][data-aoc-value="alchemy"]').click();
  assert.equal(
    await page.locator('.aoc-stage-svg').getAttribute('data-aoc-stage-discipline'),
    'alchemy',
    name + ': expected alchemy stage SVG'
  );
  assert.equal(await solventSwitch.isVisible(), true, name + ': alchemy solvent switch must reappear in alchemy');
  assert.match(await page.locator('[data-aoc-action="produce"]').textContent(), /炼制成器/);
  assert.equal(await page.locator('#aoc-floating-launcher').getAttribute('data-aoc-discipline'), 'alchemy', name + ': launcher soul must return to alchemy');

  // On mobile narrow viewport, open the slide-up inventory drawer first
  const isMobile = viewport.width < 960;
  // Mobile uses the fused 配料素材匣 (dock tabs + tray); desktop keeps the stage overlay panel.
  const openDrawer = async () => {
    if (!isMobile) return;
    if (await page.locator('[data-aoc-section="inventory"].aoc-drawer-open').count()) return;
    await page.locator('[data-aoc-action="open-drawer"]:visible').first().click();
    await page.locator('[data-aoc-section="inventory"].aoc-drawer-open').waitFor({ state: 'visible' });
  };
  const closeDrawer = async () => {
    if (!isMobile) return;
    if (!(await page.locator('[data-aoc-section="inventory"].aoc-drawer-open').count())) return;
    await page.locator('[data-aoc-section="inventory"] [data-aoc-action="close-drawer"]').click();
  };
  const clearSlot = async (slotKey) => {
    if (isMobile) {
      await openDrawer();
      await page.locator(`[data-aoc-action="select-drawer-slot"][data-aoc-slot="${slotKey}"]`).click();
      const btn = page.locator(`.aoc-mobile-slot-dock [data-aoc-action="clear-slot"][data-aoc-slot="${slotKey}"]`);
      if (await btn.count()) await btn.click();
    } else {
      await page.locator(`.aoc-slot-orb[data-aoc-slot="${slotKey}"]`).click();
      await page.locator(`[data-aoc-role="slot-stage-panel"] [data-aoc-action="clear-slot"][data-aoc-slot="${slotKey}"]`).click();
      await page.locator('[data-aoc-role="slot-stage-panel"] [data-aoc-action="collapse-slot"]').first().click();
    }
  };
  await openDrawer();

  // Verify inventory scope switch: default 'all' shows 11 (10 occult + 1 plain 精铁锭, blueprint excluded); 'occult' shows 10
  assert.equal(await page.locator('.aoc-inv-card').count(), 11, name + ': expected 11 craft items in default all scope');
  await page.locator('[data-aoc-action="set-inv-scope"][data-aoc-value="occult"]').click();
  assert.equal(await page.locator('.aoc-inv-card').count(), 10, name + ': expected 10 occult items in occult scope');
  const rainbowCardInOccult = page.locator('.aoc-inv-card[data-aoc-item="虹冠羽"]');
  assert.equal(await rainbowCardInOccult.count(), 1, name + ': 虹冠羽 must appear in occult scope');
  assert.match(await rainbowCardInOccult.textContent(), /蓝灯自解/);
  // Material cards MUST NOT carry native HTML title="" (prevents ugly browser tooltip overlapping custom flyout)
  assert.equal(await rainbowCardInOccult.getAttribute('title'), null, name + ': material card must not have native title tooltip');
  assert.equal(await rainbowCardInOccult.locator('.aoc-thumb').getAttribute('title'), null, name + ': card thumb must not have native title tooltip');
  assert.equal(await rainbowCardInOccult.locator('[data-aoc-action="peek-item"]').getAttribute('title'), null, name + ': peek button must not have native title tooltip');
  await page.locator('[data-aoc-action="set-inv-scope"][data-aoc-value="all"]').click();
  assert.equal(await page.locator('.aoc-inv-card').count(), 11, name + ': expected 11 craft items restored');

  const hasWildBadge = await page.locator('.aoc-inv-card[data-aoc-item="霜语兽骨"]').textContent();
  assert.match(hasWildBadge, /蓝灯自解/);

  // Verify 虹冠羽 (from MVU 效果 object dict) can actually enter a slot and drive occult reaction calculation
  await page.locator('.aoc-inv-card[data-aoc-item="虹冠羽"] [data-aoc-action="assign-slot"][data-aoc-slot="catalyst"]').click();
  const featherDiag = await page.evaluate(() => window.__AOC_API__.getDiagnostics().state);
  const featherEntry = featherDiag.reaction.entries.find((e) => e.item.displayName === '虹冠羽');
  assert.ok(featherEntry, name + ': 虹冠羽 must enter reaction entries');
  assert.equal(featherEntry.item.profile.essenceHead, '温润', name + ': 虹冠羽 essenceHead mismatch');
  assert.deepEqual(
    featherEntry.item.profile.stars.map((s) => s.starName),
    ['太阳', '苍冕星'],
    name + ': 虹冠羽 parsed stars mismatch'
  );
  assert.ok(featherDiag.reaction.triPrima.sulfur > 0, name + ': 虹冠羽 must contribute sulfur triPrima');
  await clearSlot('catalyst');

  // Step 0: Real-time slot allocation test on count=1 item (秘银)
  // Put 秘银(count=1) into primary -> remaining drops to 0, exhausted/disabled/draggable=false
  await page.locator('.aoc-inv-card[data-aoc-item="秘银"] [data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  await openDrawer();
  const mithrilCard = page.locator('.aoc-inv-card[data-aoc-item="秘银"]');
  assert.equal(await mithrilCard.getAttribute('data-aoc-remaining'), '0', name + ': mithril remaining must be 0');
  assert.equal(await mithrilCard.getAttribute('data-aoc-exhausted'), 'true', name + ': mithril must be marked exhausted');
  assert.equal(await mithrilCard.getAttribute('draggable'), 'false', name + ': exhausted item must have draggable=false');
  assert.match(await mithrilCard.textContent(), /余0\/1/);
  assert.match(await mithrilCard.textContent(), /已耗尽/);
  assert.equal(
    await mithrilCard.locator('[data-aoc-action="assign-slot"][data-aoc-slot="secondary"]').getAttribute('aria-disabled'),
    'true',
    name + ': secondary micro button must be aria-disabled when exhausted'
  );

  // Attempt cross-slot reuse into secondary (forced click on disabled micro-btn + synthetic drop) -> must be blocked and secondary stays empty
  await mithrilCard.locator('[data-aoc-action="assign-slot"][data-aoc-slot="secondary"]').click({ force: true });
  assert.match(
    await page.locator('[data-aoc-role="status-msg"]').textContent(),
    /可用余量不足/,
    name + ': expected exhaustion notice on blocked click'
  );
  const mithrilStackId = await mithrilCard.getAttribute('data-aoc-stack');
  await page.evaluate((sid) => {
    const slotEl = document.querySelector('.aoc-slot[data-aoc-slot="secondary"]');
    const dt = new DataTransfer();
    dt.setData('text/plain', sid);
    slotEl.dispatchEvent(new DragEvent('drop', { bubbles: true, cancelable: true, dataTransfer: dt }));
  }, mithrilStackId);
  assert.equal(
    await page.locator('.aoc-slot-orb[data-aoc-slot="secondary"]').getAttribute('data-aoc-slot-item'),
    null,
    name + ': secondary slot must remain empty after blocked click & drop'
  );

  // Clear primary slot -> mithril must immediately restore to remaining=1, draggable=true, and can enter secondary
  await clearSlot('primary');
  assert.equal(await mithrilCard.getAttribute('data-aoc-remaining'), '1', name + ': mithril remaining must restore to 1');
  assert.equal(await mithrilCard.getAttribute('data-aoc-exhausted'), 'false', name + ': mithril exhausted flag must clear');
  assert.equal(await mithrilCard.getAttribute('draggable'), 'true', name + ': mithril draggable must restore to true');
  await mithrilCard.locator('[data-aoc-action="assign-slot"][data-aoc-slot="secondary"]').click();
  assert.equal(
    await page.locator('.aoc-slot-orb[data-aoc-slot="secondary"]').getAttribute('data-aoc-slot-item'),
    '秘银',
    name + ': mithril must be assignable to secondary after primary is cleared'
  );
  // Clear secondary to proceed with main crafting scenario
  await clearSlot('secondary');

  // Step 0.2: Verify blueprint separation + inline floating tag chips + Top-Portal flyout (desktop hover vs mobile peek)
  assert.equal(
    await page.locator('.aoc-inv-card[data-aoc-item="翠玉澄明药剂图纸"]').count(),
    0,
    name + ': blueprint must NEVER appear inside craftable material list'
  );
  const herbCard = page.locator('.aoc-inv-card[data-aoc-item="晨露白银草"]');
  assert.equal(await herbCard.count(), 1, name + ': 晨露白银草 must be present in inventory');
  const herbTagText = await herbCard.locator('[data-aoc-role="card-tags"]').textContent();
  assert.match(herbTagText, /草药/, name + ': inline mini tag must include 草药');
  assert.match(herbTagText, /DC\+1/, name + ': inline mini tag must include DC+1');

  // Veiled Big Sigil + Living 5-Layer In-Place Patch: SVG/bezel/dial must stay persistent (zero timeline reset)
  await page.waitForTimeout(320);
  await page.evaluate(() => {
    window.__aocInitialSvg = document.querySelector('.aoc-astrolabe-svg');
    window.__aocInitialBezel = document.querySelector('.aoc-astro-bezel');
    window.__aocInitialDial = document.querySelector('.aoc-astrolabe-dial');
    const soulEl = document.querySelector('[data-aoc-layer="soul"]');
    window.__aocInitialSoulOp = soulEl ? Number(soulEl.getAttribute('opacity')) : NaN;
  });
  const astrolabeRectBefore = await page.locator('.aoc-stage-wrap').boundingBox();
  await herbCard.locator('[data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  const livingCheck = await page.evaluate(() => {
    const layers = Array.from(document.querySelectorAll('.aoc-astrolabe-svg > g[data-aoc-layer]'))
      .map((el) => el.getAttribute('data-aoc-layer'));
    const soulEl = document.querySelector('[data-aoc-layer="soul"]');
    return {
      sameSvg: document.querySelector('.aoc-astrolabe-svg') === window.__aocInitialSvg,
      sameBezel: document.querySelector('.aoc-astro-bezel') === window.__aocInitialBezel,
      sameDial: document.querySelector('.aoc-astrolabe-dial') === window.__aocInitialDial,
      r0Diff: document.querySelector('[data-aoc-layer="rank0"]').getAttribute('data-aoc-dof-diff'),
      r1Awakening: document.querySelector('[data-aoc-layer="rank1"]').classList.contains('is-awakening'),
      soulBeforeRank0: layers.indexOf('soul') >= 0 && layers.indexOf('soul') < layers.indexOf('rank0'),
      soulDiff: soulEl ? soulEl.getAttribute('data-aoc-dof-diff') : '',
      soulOpAfter: soulEl ? Number(soulEl.getAttribute('opacity')) : NaN,
      soulOpBefore: window.__aocInitialSoulOp
    };
  });
  assert.equal(livingCheck.sameSvg, true, name + ': astrolabe SVG root must persist in-place across drops');
  assert.equal(livingCheck.sameBezel, true, name + ': Rank 0 bezel must persist without resetting precession timeline');
  assert.equal(livingCheck.sameDial, true, name + ': Rank 0 dial must persist so CSS rotation transition plays smoothly');
  assert.equal(livingCheck.r0Diff, '0', name + ': C+ astrolabe Rank 0 must stay razor-sharp (dof-diff=0)');
  assert.equal(livingCheck.r1Awakening, true, name + ': Rank 1 must trigger awakening animation on 0->1 ascent');
  assert.equal(livingCheck.soulBeforeRank0, true, name + ': discipline soul layer must sit as backdrop before rank0');
  assert.equal(livingCheck.soulDiff, '1', name + ': discipline soul backdrop must step back to dof-diff=1 when depth=1');
  assert.ok(livingCheck.soulOpAfter < livingCheck.soulOpBefore, name + ': discipline soul opacity must recede on material drop');

  // C+ Astrolabe Optics Check: zero DOF blur filter on rank0..rank4 & isolated tethers layer
  const crispOpticsCheck = await page.evaluate(() => {
    const rankKeys = ['rank0', 'rank1', 'rank2', 'rank3', 'rank4'];
    const anyRankBlurred = rankKeys.some((k) => {
      const el = document.querySelector('[data-aoc-layer="' + k + '"]');
      return !el || el.getAttribute('data-aoc-dof-diff') !== '0' || Boolean(el.getAttribute('filter'));
    });
    return {
      anyRankBlurred,
      hasTethersLayer: Boolean(document.querySelector('[data-aoc-layer="tethers"]')),
      starCount: document.querySelectorAll('.aoc-astrolabe-svg [data-aoc-astro-kind="star"]').length,
      lumCount: document.querySelectorAll('.aoc-astrolabe-svg [data-aoc-astro-kind="luminary"]').length
    };
  });
  assert.equal(crispOpticsCheck.anyRankBlurred, false, name + ': rank0..rank4 must never have DOF blur filter');
  assert.equal(crispOpticsCheck.hasTethersLayer, true, name + ': corner tethers must sit in dedicated unscaled layer');
  assert.equal(crispOpticsCheck.starCount, 26, name + ': all 26 stars must have interactive targets');
  assert.equal(crispOpticsCheck.lumCount, 7, name + ': all 7 luminary glyphs must have interactive targets');

  const phantom = page.locator('.aoc-sigil-phantom-main');
  await phantom.waitFor({ state: 'attached' });
  const sigilMetrics = await page.evaluate(() => {
    const wrap = document.querySelector('.aoc-stage-wrap');
    const glyph = document.querySelector('.aoc-sigil-phantom-main');
    const wr = wrap.getBoundingClientRect();
    const gr = glyph.getBoundingClientRect();
    const cs = getComputedStyle(glyph);
    return {
      position: cs.position,
      width: gr.width,
      centerDx: Math.abs((gr.left + gr.width / 2) - (wr.left + wr.width / 2)),
      centerDy: Math.abs((gr.top + gr.height / 2) - (wr.top + wr.height / 2)),
      animation: cs.animationName
    };
  });
  assert.equal(sigilMetrics.position, 'absolute', name + ': sigil phantom must be out-of-flow');
  assert.ok(sigilMetrics.width >= 120, name + ': sigil phantom must be large and legible');
  assert.ok(sigilMetrics.centerDx <= 1 && sigilMetrics.centerDy <= 1, name + ': sigil must be centered on astrolabe');
  assert.equal(sigilMetrics.animation, 'aocSigilPhantomMain', name + ': sigil must use fade/blur phantom lifecycle');
  const astrolabeRectAfter = await page.locator('.aoc-stage-wrap').boundingBox();
  assert.deepEqual(astrolabeRectAfter, astrolabeRectBefore, name + ': material drop must not displace the astrolabe');
  await page.waitForTimeout(1000);
  assert.equal(await page.locator('.aoc-sigil-phantom').count(), 0, name + ': phantom must clean itself up');

  // C+ Micro-Zoom & Star / Luminary Tooltip Verification (Desktop Hover vs Mobile Tap, Zero Corner-Orb Collision)
  const astroTipEl = page.locator('[data-aoc-role="astro-tip"]');
  const activeStarEl = page.locator('.aoc-astrolabe-svg .aoc-star-active[data-aoc-star="潜日星"]');
  assert.equal(await activeStarEl.count(), 1, name + ': 晨露白银草 must light up 潜日星 on astrolabe');
  if (!isMobile) {
    await activeStarEl.hover();
    await astroTipEl.waitFor({ state: 'visible', timeout: 2000 });
    await page.waitForTimeout(330);
    const desktopAstroCheck = await page.evaluate(() => {
      const wrap = document.querySelector('.aoc-stage-wrap');
      const tip = document.querySelector('[data-aoc-role="astro-tip"]');
      const bezel = document.querySelector('.aoc-astro-bezel');
      const tr = tip.getBoundingClientRect();
      const br = bezel.getBoundingClientRect();
      const cx = br.left + br.width / 2;
      const cy = br.top + br.height / 2;
      const bezelRadius = br.width / 2;
      const orbs = Array.from(document.querySelectorAll('.aoc-slot-orb'));
      const orbChecks = orbs.map((orb) => {
        const sphere = orb.querySelector('.aoc-orb-sphere') || orb;
        const sr = sphere.getBoundingClientRect();
        const ocx = sr.left + sr.width / 2;
        const ocy = sr.top + sr.height / 2;
        const dist = Math.hypot(ocx - cx, ocy - cy);
        const centerHit = document.elementFromPoint(Math.round(ocx), Math.round(ocy));
        return {
          slot: orb.getAttribute('data-aoc-slot'),
          clearancePx: dist - (bezelRadius + sr.width / 2),
          clickable: Boolean(centerHit && orb.contains(centerHit))
        };
      });
      return {
        zoomed: wrap.classList.contains('is-astro-zoomed'),
        text: tip.textContent,
        styleLeft: tip.style.left,
        styleTop: tip.style.top,
        left: tr.left,
        right: tr.right,
        top: tr.top,
        bottom: tr.bottom,
        vw: window.innerWidth,
        vh: window.innerHeight,
        orbChecks
      };
    });
    assert.equal(desktopAstroCheck.zoomed, true, name + ': hovering astrolabe star must activate micro-zoom');
    assert.match(desktopAstroCheck.text, /潜日星/);
    assert.match(desktopAstroCheck.text, /金曜主星/);
    assert.match(desktopAstroCheck.text, /金丝芳泽/);
    assert.match(desktopAstroCheck.text, /晨露白银草/);
    assert.doesNotMatch(desktopAstroCheck.text, /寒热/, name + ': blackbox star tooltip must not leak numeric polarity');
    assert.match(desktopAstroCheck.styleLeft, /^\d+px$/, name + ': astro-tip left must be integer px for WebView2 sharpness');
    assert.match(desktopAstroCheck.styleTop, /^\d+px$/, name + ': astro-tip top must be integer px for WebView2 sharpness');
    assert.ok(desktopAstroCheck.left >= 0 && desktopAstroCheck.right <= desktopAstroCheck.vw + 1, name + ': astro-tip overflowed horizontally');
    assert.ok(desktopAstroCheck.top >= 0 && desktopAstroCheck.bottom <= desktopAstroCheck.vh + 1, name + ': astro-tip overflowed vertically');
    for (const oc of desktopAstroCheck.orbChecks) {
      assert.ok(oc.clearancePx > 4, name + ': zoomed astrolabe must not collide with corner orb ' + oc.slot + ' (clearance=' + oc.clearancePx.toFixed(1) + 'px)');
      assert.equal(oc.clickable, true, name + ': corner orb ' + oc.slot + ' must remain unobstructed while astrolabe is zoomed');
    }

    // Hover luminary glyph -> seamless swap to luminary name & active star resonance
    await page.locator('.aoc-astrolabe-svg .aoc-astro-glyph[data-aoc-luminary="venus"]').hover();
    const lumTipText = await astroTipEl.textContent();
    assert.match(lumTipText, /金曜/);
    assert.match(lumTipText, /芬芳之硫与柔润之汞/);
    assert.match(lumTipText, /潜日星/);
  } else {
    // Mobile 390x844: tap star -> shows crisp bounded tooltip; tap same star again -> dismisses cleanly
    await closeDrawer();
    await activeStarEl.click();
    await astroTipEl.waitFor({ state: 'visible', timeout: 2000 });
    const mobileAstroCheck = await page.evaluate(() => {
      const tip = document.querySelector('[data-aoc-role="astro-tip"]');
      const tr = tip.getBoundingClientRect();
      return {
        text: tip.textContent,
        styleLeft: tip.style.left,
        styleTop: tip.style.top,
        left: tr.left,
        right: tr.right,
        vw: window.innerWidth
      };
    });
    assert.match(mobileAstroCheck.text, /潜日星/);
    assert.match(mobileAstroCheck.text, /晨露白银草/);
    assert.match(mobileAstroCheck.styleLeft, /^\d+px$/);
    assert.match(mobileAstroCheck.styleTop, /^\d+px$/);
    assert.ok(mobileAstroCheck.left >= 0 && mobileAstroCheck.right <= mobileAstroCheck.vw + 1, name + ': mobile astro-tip overflowed 390px viewport');
    await activeStarEl.click();
    assert.equal(await page.locator('[data-aoc-role="astro-tip"].aoc-tip-visible').count(), 0, name + ': tapping focused star again on mobile must dismiss tooltip');
  }

  const flyoutEl = page.locator('[data-aoc-role="item-flyout"]');
  if (!isMobile) {
    // Desktop: hover material card triggers integer-pixel bounded flyout
    await herbCard.hover();
    await flyoutEl.waitFor({ state: 'visible', timeout: 2000 });
    const flyoutTextBlackbox = await flyoutEl.textContent();
    assert.match(flyoutTextBlackbox, /晨露白银草/);
    assert.match(flyoutTextBlackbox, /草药/);
    assert.match(flyoutTextBlackbox, /炼金主材/);
    assert.match(flyoutTextBlackbox, /金曜/);
    assert.match(flyoutTextBlackbox, /晨曦灵汞/);
    assert.match(flyoutTextBlackbox, /材料DC修正\+1/);
    assert.match(flyoutTextBlackbox, /瓦伦蒂亚城外迎光坡地/);
    assert.match(flyoutTextBlackbox, /翠玉澄明药剂图纸/);
    // Blackbox mode MUST NOT leak S/M/L numeric readouts in flyout
    assert.doesNotMatch(flyoutTextBlackbox, /S\s*0\.85/, name + ': blackbox flyout must not leak numeric TriPrima');

    const flyoutGeom = await page.evaluate(() => {
      const el = document.querySelector('[data-aoc-role="item-flyout"]');
      const r = el.getBoundingClientRect();
      return {
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
        styleLeft: el.style.left,
        styleTop: el.style.top,
        vw: window.innerWidth,
        vh: window.innerHeight
      };
    });
    assert.ok(flyoutGeom.left >= 0 && flyoutGeom.right <= flyoutGeom.vw + 1, name + ': desktop flyout overflowed horizontally');
    assert.ok(flyoutGeom.top >= 0 && flyoutGeom.bottom <= flyoutGeom.vh + 1, name + ': desktop flyout overflowed vertically');
    assert.match(flyoutGeom.styleLeft, /^\d+px$/, name + ': desktop flyout left must be integer px');
    assert.match(flyoutGeom.styleTop, /^\d+px$/, name + ': desktop flyout top must be integer px');

    // Pin flyout via peek button, switch to open mode and verify v0.4 numeric TriPrima becomes visible, then switch back to blackbox
    await herbCard.locator('[data-aoc-action="peek-item"]').click();
    await page.locator('[data-aoc-action="set-reveal"][data-aoc-value="open"]').click();
    const flyoutTextOpen = await flyoutEl.textContent();
    assert.match(flyoutTextOpen, /S\s*0\.98/, name + ': open-mode flyout should show v0.4 numeric TriPrima');
    await page.locator('[data-aoc-action="set-reveal"][data-aoc-value="blackbox"]').click();
    await flyoutEl.locator('[data-aoc-action="close-flyout"]').click();
  } else {
    // Mobile: tap peek icon inside bottom drawer -> flyout appears ABOVE drawer (z-index > 2147483265) without horizontal overflow
    await openDrawer();
    const invLayerOk = await page.evaluate(() => {
      const invEl = document.querySelector('[data-aoc-section="inventory"]');
      const footEl = document.querySelector('[data-aoc-section="footer"]');
      const fr = footEl.getBoundingClientRect();
      const hit = document.elementFromPoint(Math.round(fr.left + fr.width / 2), Math.round(fr.top + 12));
      return Boolean(hit && invEl.contains(hit) && !footEl.contains(hit));
    });
    assert.equal(invLayerOk, true, name + ': mobile inventory drawer must paint IN FRONT OF footer');
    await herbCard.locator('[data-aoc-action="peek-item"]').click();
    await flyoutEl.waitFor({ state: 'visible', timeout: 2000 });
    const mobFlyoutInfo = await page.evaluate(() => {
      const el = document.querySelector('[data-aoc-role="item-flyout"]');
      const cs = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      return {
        zIndex: parseInt(cs.zIndex, 10),
        left: r.left,
        right: r.right,
        vw: window.innerWidth,
        text: el.textContent
      };
    });
    assert.ok(mobFlyoutInfo.zIndex > 2147483265, name + ': mobile flyout must sit above bottom drawer');
    assert.ok(mobFlyoutInfo.left >= 0 && mobFlyoutInfo.right <= mobFlyoutInfo.vw + 1, name + ': mobile flyout overflowed 390px viewport');
    assert.match(mobFlyoutInfo.text, /晨曦灵汞/);
    assert.match(mobFlyoutInfo.text, /翠玉澄明药剂图纸/);
    await flyoutEl.locator('[data-aoc-action="close-flyout"]').click();
  }

  // Regression Gate: Parchment light theme on Material Detail Flyout (虹冠羽 & 晨露白银草) + astro-tip + drawers (zero dark-only surface leak)
  await closeDrawer();
  await page.locator('[data-aoc-action="toggle-theme"]').click();
  await openDrawer();
  await page.locator('.aoc-inv-card[data-aoc-item="虹冠羽"] [data-aoc-action="peek-item"]').click();
  await flyoutEl.waitFor({ state: 'visible', timeout: 2000 });
  const parchmentAudit = await page.evaluate(() => {
    function parseRgb(str) {
      const m = String(str || '').match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/);
      return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
    }
    function relLum(rgb) {
      const chan = rgb.map((v) => {
        const s = v / 255;
        return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
      });
      return 0.2126 * chan[0] + 0.7152 * chan[1] + 0.0722 * chan[2];
    }
    function contrast(a, b) {
      const l1 = relLum(a);
      const l2 = relLum(b);
      return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
    }
    const ov = document.getElementById('aoc-workbench-overlay');
    const launcher = document.getElementById('aoc-floating-launcher');
    const fly = document.querySelector('[data-aoc-role="item-flyout"]');
    const flyName = fly.querySelector('.aoc-flyout-name');
    const flyEffectBox = fly.querySelector('.aoc-flyout-effect-item');
    const flyEffectKey = fly.querySelector('.aoc-flyout-effect-key');
    const astroTip = document.querySelector('[data-aoc-role="astro-tip"]');
    const invEl = document.querySelector('[data-aoc-section="inventory"]');
    const herbRoleChip = document.querySelector('.aoc-inv-card[data-aoc-item="晨露白银草"] .aoc-thumb');

    const flyBg = parseRgb(getComputedStyle(fly).backgroundColor);
    const nameFg = parseRgb(getComputedStyle(flyName).color);
    const effKeyFg = parseRgb(getComputedStyle(flyEffectKey).color);
    const effBoxBg = parseRgb(getComputedStyle(flyEffectBox).backgroundColor);
    const tipBg = parseRgb(getComputedStyle(astroTip).backgroundColor);
    const invBg = parseRgb(getComputedStyle(invEl).backgroundColor);
    const thumbFg = herbRoleChip ? parseRgb(getComputedStyle(herbRoleChip).color) : [0, 0, 0];

    return {
      overlayDataTheme: ov.getAttribute('data-aoc-theme'),
      launcherDataTheme: launcher.getAttribute('data-aoc-theme'),
      flyoutBgLum: relLum(flyBg),
      astroTipBgLum: relLum(tipBg),
      invBgLum: relLum(invBg),
      effBoxBgLum: relLum(effBoxBg),
      nameContrast: contrast(flyBg, nameFg),
      effKeyContrastOnFlyout: contrast(flyBg, effKeyFg),
      thumbFgLum: relLum(thumbFg)
    };
  });
  assert.equal(parchmentAudit.overlayDataTheme, 'parchment', name + ': overlay must sync data-aoc-theme="parchment"');
  assert.equal(parchmentAudit.launcherDataTheme, 'parchment', name + ': launcher must sync data-aoc-theme="parchment"');
  assert.ok(parchmentAudit.flyoutBgLum > 0.85, name + ': parchment flyout background must be light, got lum=' + parchmentAudit.flyoutBgLum);
  assert.ok(parchmentAudit.astroTipBgLum > 0.85, name + ': parchment astro-tip background must be light, got lum=' + parchmentAudit.astroTipBgLum);
  assert.ok(parchmentAudit.invBgLum > 0.85, name + ': parchment inventory surface must be light, got lum=' + parchmentAudit.invBgLum);
  assert.ok(parchmentAudit.effBoxBgLum > 0.75, name + ': parchment flyout effect card must be light, got lum=' + parchmentAudit.effBoxBgLum);
  assert.ok(parchmentAudit.nameContrast >= 10, name + ': parchment flyout title contrast too low: ' + parchmentAudit.nameContrast);
  assert.ok(parchmentAudit.effKeyContrastOnFlyout >= 10, name + ': parchment flyout effect key contrast too low: ' + parchmentAudit.effKeyContrastOnFlyout);
  assert.ok(parchmentAudit.thumbFgLum < 0.25, name + ': parchment thumb icon ink must be dark-legible, got lum=' + parchmentAudit.thumbFgLum);
  await flyoutEl.locator('[data-aoc-action="close-flyout"]').click();
  await closeDrawer();
  // Switch back to default Obsidian theme for downstream baseline assertions
  await page.locator('[data-aoc-action="toggle-theme"]').click();
  await openDrawer();

  // Step 1: Send 望他莲 to preprocess floating popover, pick 冷浸提露, commit to secondary slot
  await page.locator('.aoc-inv-card[data-aoc-item="望他莲"] [data-aoc-action="to-preprocess"]').click();
  await page.locator('[data-aoc-section="preprocess"].aoc-visible').waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="set-prep-method"][data-aoc-value="distill"]').click();
  await page.locator('[data-aoc-action="commit-preprocess"][data-aoc-slot="secondary"]').click();

  // Step 2: Put 秘银(史诗) into primary first to verify same-quality mismatch & [史诗]+ controlled warning
  await openDrawer();
  await page.locator('.aoc-inv-card[data-aoc-item="秘银"] [data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  assert.equal(await page.locator('[data-aoc-warning="same-quality"]').count(), 1, name + ': expected same-quality warning');
  assert.equal(await page.locator('[data-aoc-warning="controlled"]').count(), 1, name + ': expected controlled license warning');

  // Step 3: Clear primary, then add 六角霜花(优良) and 山泉活水(普通)
  await clearSlot('primary');
  await page.locator('.aoc-inv-card[data-aoc-item="六角霜花"] [data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  await openDrawer();
  await page.locator('.aoc-inv-card[data-aoc-item="山泉活水"] [data-aoc-action="assign-slot"][data-aoc-slot="medium"]').click();

  // v0.4.0 Floating Orb -> Expanded Glass Stage Panel multi-item check
  await openDrawer();
  await page.locator('.aoc-inv-card[data-aoc-item="晨露白银草"] [data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  if (isMobile) {
    // Mobile never renders the dead desktop overlay; the dock tray shows and edits the same-slot mix in place.
    assert.equal(await page.locator('[data-aoc-role="slot-stage-panel"]').count(), 0, name + ': mobile must not render the desktop stage overlay');
    await page.locator('[data-aoc-action="select-drawer-slot"][data-aoc-slot="primary"]').click();
    assert.equal(
      await page.locator('[data-aoc-role="mobile-slot-tray"] .aoc-slot-chip[data-aoc-slot="primary"]').count(),
      2,
      name + ': mobile dock tray must display 2 mixed rows for primary'
    );
    await page.locator('[data-aoc-role="mobile-slot-tray"] [data-aoc-action="remove-slot-item"][data-aoc-slot="primary"]').last().click();
    assert.equal(
      await page.locator('[data-aoc-role="mobile-slot-tray"] .aoc-slot-chip[data-aoc-slot="primary"]').count(),
      1,
      name + ': removing one row from the mobile dock tray must leave 1 item'
    );
    await closeDrawer();
  } else {
    await page.locator('.aoc-slot-orb[data-aoc-slot="primary"]').click();
    await page.locator('[data-aoc-role="slot-stage-panel"]').waitFor({ state: 'visible' });
    const panelAlpha = await page.locator('[data-aoc-role="slot-stage-panel"]').evaluate((el) => {
      const bg = getComputedStyle(el).backgroundColor || '';
      const m = bg.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([0-9.]+))?\)/);
      return m ? (m[1] != null ? parseFloat(m[1]) : 1) : 0;
    });
    assert.ok(panelAlpha >= 0.8, name + ': slot-stage-panel background opacity must be >= 0.8 for legibility, got ' + panelAlpha);
    assert.equal(
      await page.locator('[data-aoc-role="slot-stage-panel"] .aoc-slot-chip[data-aoc-slot="primary"]').count(),
      2,
      name + ': expanded primary panel must display 2 full material rows'
    );
    await page.locator('[data-aoc-role="slot-stage-panel"] [data-aoc-action="remove-slot-item"][data-aoc-slot="primary"]').last().click();
    assert.equal(
      await page.locator('[data-aoc-role="slot-stage-panel"] .aoc-slot-chip[data-aoc-slot="primary"]').count(),
      1,
      name + ': removing one row from primary panel must leave 1 item'
    );
    await page.locator('[data-aoc-role="slot-stage-panel"] [data-aoc-action="collapse-slot"]').first().click();
    assert.equal(
      await page.locator('[data-aoc-role="slot-stage-panel"]').count(),
      0,
      name + ': collapsing panel must return to floating orbs'
    );
  }

  // v0.4.0 Blueprint + Self-Recipe Grimoire tabs inside bp-popover
  await closeDrawer();
  await page.locator('[data-aoc-action="toggle-bp-popover"]').click();
  await page.locator('[data-aoc-section="bp-popover"].aoc-visible').waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="set-grimoire-tab"][data-aoc-value="recipes"]').click();
  await page.locator('[data-aoc-action="set-grimoire-tab"][data-aoc-value="blueprints"]').click();
  await page.locator('[data-aoc-section="bp-popover"] [data-aoc-action="close-popovers"]').click();

  // Verify blueprint library pill detects 翠玉澄明药剂图纸 and one-click applies target + blueprint switch
  const bpPill = page.locator('[data-aoc-action="toggle-bp-popover"]');
  assert.equal(await bpPill.count(), 1, name + ': blueprint pill must appear when backpack has blueprints');
  await bpPill.click();
  await page.locator('[data-aoc-section="bp-popover"].aoc-visible').waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="apply-blueprint"][data-aoc-value="0"]').click();
  assert.equal(await page.locator('[data-aoc-input="target-name"]').inputValue(), '翠玉澄明药剂');
  assert.equal(await page.locator('[data-aoc-input="blueprint"]').getAttribute('aria-checked'), 'true');
  // Toggle blueprint switch off and restore 镜霜隐息露 to continue existing switch & batch assertions
  await page.locator('[data-aoc-input="blueprint"]').click();

  // Fill product name & verify modern role="switch" blueprint pill toggle unlocks final batch quantity
  await page.locator('[data-aoc-input="target-name"]').fill('镜霜隐息露');
  const bpSwitch = page.locator('[data-aoc-input="blueprint"]');
  assert.equal(await bpSwitch.getAttribute('role'), 'switch', name + ': blueprint toggle must have role="switch"');
  assert.equal(await bpSwitch.getAttribute('aria-checked'), 'false', name + ': blueprint switch must start unchecked');

  await page.locator('[data-aoc-input="target-qty"]').fill('2');
  assert.equal(await page.locator('[data-aoc-warning="blueprint"]').count(), 1, name + ': expected no-blueprint single-unit warning for qty=2');
  await bpSwitch.click();
  assert.equal(await bpSwitch.getAttribute('aria-checked'), 'true', name + ': blueprint switch must become aria-checked="true"');
  assert.equal(await page.locator('[data-aoc-warning="blueprint"]').count(), 0, name + ': blueprint warning must clear once switch is enabled');
  const bpActionText = await page.evaluate(() => window.__AOC_API__.getDiagnostics().state.actionText);
  assert.match(bpActionText, /×2｜.*持图纸/, name + ': batch qty x2 + 持图纸 must take effect');
  // Reset back to single-unit non-blueprint before continuing
  await bpSwitch.click();
  assert.equal(await bpSwitch.getAttribute('aria-checked'), 'false', name + ': blueprint switch must toggle back to false');
  await page.locator('[data-aoc-input="target-qty"]').fill('1');

  // Verify default mode is Pure Blackbox (no dcMod, lossScore, masteryShift or floor numbers in preview rail)
  const previewBlackbox = await page.locator('[data-aoc-section="preview"]').textContent();
  assert.match(previewBlackbox, /炉内黑箱感官视窗/);
  assert.doesNotMatch(previewBlackbox, /(?:DC|检定|损耗)\s*[+-]\d+/);
  assert.doesNotMatch(previewBlackbox, /精益线|含材最终保底/);

  // Check zero horizontal overflow in both desktop and mobile viewports
  const overflowBlackbox = await page.evaluate(() => ({
    docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth,
    shellOverflow: (() => {
      const sh = document.querySelector('[data-aoc-role="workbench"]');
      return sh ? sh.scrollWidth > sh.clientWidth + 1 : false;
    })()
  }));
  assert.equal(overflowBlackbox.docOverflow, false, name + ': document horizontal overflow detected');
  assert.equal(overflowBlackbox.shellOverflow, false, name + ': workbench shell horizontal overflow detected');

  // Toggle to Open Mode and verify vertical TriPrima tubes + dcMod card + breakdown + polarization masteryShift + slide-over inspector drawer
  await page.locator('[data-aoc-action="set-reveal"][data-aoc-value="open"]').click();
  if (isMobile) {
    assert.equal(await page.locator('[data-aoc-section="preview"]').isVisible(), false, name + ': mobile preview drawer must start collapsed');
    await page.locator('[data-aoc-action="toggle-preview-drawer"]').click();
    await page.locator('[data-aoc-section="preview"].aoc-preview-drawer-open').waitFor({ state: 'visible' });
  }
  const previewOpen = await page.locator('[data-aoc-section="preview"]').textContent();
  assert.match(previewOpen, /明牌算子与\s*DC\s*修正解析/);
  assert.match(previewOpen, /硫 S/);
  assert.match(previewOpen, /汞 M/);
  assert.match(previewOpen, /盐 L/);
  assert.match(previewOpen, /DC\s*(?:[+-±]\d+|\d+)/);
  assert.match(previewOpen, /含材最终保底 ≥7/);
  assert.match(previewOpen, /精益线 -1/);
  assert.equal(await page.locator('[data-aoc-role="open-dc-breakdown"]').count(), 1, name + ': open-dc-breakdown subtitle must render');
  assert.match(await page.locator('[data-aoc-role="open-dc-breakdown"]').textContent(), /仪式\s*(?:[+-]\d+|±0)/);

  // Verify TriPrima gauge columns never collide/overlap horizontally or vertically
  const gaugeCollision = await page.evaluate(() => {
    const cols = Array.from(document.querySelectorAll('.aoc-gauges-rail .aoc-gauge-col')).map((el) => el.getBoundingClientRect());
    for (let i = 0; i < cols.length; i++) {
      for (let j = i + 1; j < cols.length; j++) {
        const a = cols[i];
        const b = cols[j];
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 1 && overlapY > 1) return { collided: true, a, b };
      }
    }
    const labels = Array.from(document.querySelectorAll('.aoc-gauges-rail .aoc-gauge-meta')).map((el) => el.getBoundingClientRect());
    for (let i = 0; i < labels.length; i++) {
      for (let j = i + 1; j < labels.length; j++) {
        const a = labels[i];
        const b = labels[j];
        const overlapX = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const overlapY = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (overlapX > 1 && overlapY > 1) return { collided: true, a, b };
      }
    }
    return { collided: false, count: cols.length };
  });
  assert.equal(gaugeCollision.collided, false, name + ': TriPrima gauges/labels collided (' + JSON.stringify(gaugeCollision) + ')');

  if (isMobile) {
    // Hit-test directly over the footer whisper strip ({说明}{三原素}{明细}) & action row to guarantee preview drawer paints ABOVE footer
    const previewLayerCheck = await page.evaluate(() => {
      const prevEl = document.querySelector('[data-aoc-section="preview"]');
      const footEl = document.querySelector('[data-aoc-section="footer"]');
      const whisperBtn = footEl.querySelector('[data-aoc-action="toggle-preview-drawer"]');
      const wr = whisperBtn.getBoundingClientRect();
      const hit1 = document.elementFromPoint(Math.round(wr.left + wr.width / 2), Math.round(wr.top + wr.height / 2));
      const fr = footEl.getBoundingClientRect();
      const hit2 = document.elementFromPoint(Math.round(fr.left + fr.width / 2), Math.round(fr.bottom - 14));
      const bg = getComputedStyle(prevEl).backgroundColor || '';
      const m = bg.match(/rgba?\([^,]+,[^,]+,[^,]+(?:,\s*([0-9.]+))?\)/);
      const alpha = m ? (m[1] != null ? parseFloat(m[1]) : 1) : 0;
      return {
        whisperCoveredByPreview: Boolean(hit1 && prevEl.contains(hit1) && !footEl.contains(hit1)),
        bottomCoveredByPreview: Boolean(hit2 && prevEl.contains(hit2) && !footEl.contains(hit2)),
        alpha
      };
    });
    assert.equal(previewLayerCheck.whisperCoveredByPreview, true, name + ': preview drawer must paint IN FRONT OF footer whisper bar');
    assert.equal(previewLayerCheck.bottomCoveredByPreview, true, name + ': preview drawer must paint IN FRONT OF footer action bar');
    assert.ok(previewLayerCheck.alpha >= 0.97, name + ': mobile preview drawer background must be near-opaque (>=0.97), got ' + previewLayerCheck.alpha);

    await page.locator('[data-aoc-action="close-preview-drawer"]').click();
    assert.equal(await page.locator('[data-aoc-section="preview"]').isVisible(), false, name + ': mobile preview drawer must close cleanly');
    assert.equal(await page.locator('[data-aoc-section="inventory"]').isVisible(), false, name + ': closing preview drawer must not open inventory drawer');
  }

  // Open slide-over inspector drawer and verify operators + ledger reconciliation + action preview render cleanly
  await page.locator('[data-aoc-section="footer"] [data-aoc-action="toggle-inspector"]').click();
  await page.locator('[data-aoc-section="inspector"].aoc-visible').waitFor({ state: 'visible' });
  if (isMobile) {
    const inspectorLayerOk = await page.evaluate(() => {
      const inspEl = document.querySelector('[data-aoc-section="inspector"]');
      const footEl = document.querySelector('[data-aoc-section="footer"]');
      const fr = footEl.getBoundingClientRect();
      const hit = document.elementFromPoint(Math.round(fr.left + fr.width / 2), Math.round(fr.top + 12));
      return Boolean(hit && inspEl.contains(hit) && !footEl.contains(hit));
    });
    assert.equal(inspectorLayerOk, true, name + ': mobile inspector drawer must paint IN FRONT OF footer');
  }
  const inspectorText = await page.locator('[data-aoc-section="inspector"]').textContent();
  assert.match(inspectorText, /镜霜隐息露/);
  assert.match(inspectorText, /原版品质基准DC/);
  assert.match(inspectorText, /阶位驯材与配伍总账/);
  assert.match(inspectorText, /高阶精益线迁移/);
  assert.equal(await page.locator('[data-aoc-ledger="dc-summary"]').count(), 1, name + ': dc-summary ledger card must render');
  assert.equal(await page.locator('[data-aoc-ledger="mastery-shift"]').count(), 1, name + ': mastery-shift ledger card must render');
  await page.locator('[data-aoc-section="inspector"] [data-aoc-action="toggle-inspector"]').click();
  // Verify gear icon on settings button + custom prompt settings popover (modern role="switch" + localStorage persistence)
  const settingsGearHtml = await page.locator('[data-aoc-action="toggle-settings-popover"]').innerHTML();
  assert.match(settingsGearHtml, /1\.65\s+1\.65/, name + ': settings button must use 8-tooth gear SVG icon');
  await page.locator('[data-aoc-action="toggle-settings-popover"]').click();
  await page.locator('[data-aoc-section="settings-popover"].aoc-visible').waitFor({ state: 'visible' });
  assert.equal(await page.locator('.aoc-version-number').textContent(), `v${currentVersion}`, name + ': version card must show current build version');
  assert.match(await page.locator('.aoc-version-meta').textContent(), /规范 v0\.4/, name + ': version card must show spec baseline');
  await page.locator('[data-aoc-action="adjust-font-scale"][data-aoc-value="1"]').click();
  assert.equal(await page.locator('[data-aoc-role="font-scale-value"]').textContent(), '105%');
  assert.equal(await page.locator('[data-aoc-role="workbench-overlay"]').evaluate((el) => el.style.getPropertyValue('--aoc-font-scale')), '1.05');
  for (let i = 0; i < 5; i++) await page.locator('[data-aoc-action="adjust-font-scale"][data-aoc-value="1"]').click();
  assert.equal(await page.locator('[data-aoc-role="font-scale-value"]').textContent(), '130%');
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, name + ': 130% scale must not cause horizontal overflow');
  await page.locator('[data-aoc-action="reset-font-scale"]').click();
  assert.equal(await page.locator('[data-aoc-role="font-scale-value"]').textContent(), '100%');
  await page.locator('[data-aoc-action="set-update-channel"][data-aoc-value="custom"]').click();
  assert.equal(await page.locator('[data-aoc-input="update-manifest"]').isVisible(), true);
  assert.equal(await page.locator('[data-aoc-input="update-repo"]').isVisible(), false);
  await page.locator('[data-aoc-action="set-update-channel"][data-aoc-value="stable"]').click();
  assert.equal(await page.locator('[data-aoc-input="update-repo"]').inputValue(), 'a398276230-debug/astaria-occult-crafting');
  await page.locator('[data-aoc-input="update-repo"]').fill('');
  await page.locator('[data-aoc-action="check-updates"]').click();
  await page.locator('[data-aoc-role="update-status"]').filter({ hasText: '尚未配置发布仓库' }).waitFor({ state: 'visible' });
  assert.match(
    await page.locator('[data-aoc-input="custom-prompt"]').inputValue(),
    /\{\{征兆\}\}/,
    name + ': custom prompt editor must be pre-filled with editable default'
  );
  assert.equal(
    await page.locator('[data-aoc-action="set-custom-prompt-mode"][data-aoc-value="replace"]').getAttribute('class').then((c) => c.includes('aoc-active')),
    true,
    name + ': custom prompt default mode must be replace'
  );
  const cpSwitch = page.locator('[data-aoc-input="custom-prompt-enabled"]');
  assert.equal(await cpSwitch.getAttribute('role'), 'switch', name + ': custom prompt toggle must use role="switch"');
  await cpSwitch.click();
  assert.equal(await cpSwitch.getAttribute('aria-checked'), 'true');
  await page.locator('[data-aoc-input="custom-prompt"]').fill('请保持克制隐喻风格（{{目标}}）');
  await page.locator('[data-aoc-action="clear-custom-prompt"]').click();
  assert.equal(await page.locator('[data-aoc-input="custom-prompt"]').inputValue(), '', name + ': clear action must empty editor');
  await page.locator('[data-aoc-action="reset-custom-prompt"]').click();
  assert.match(await page.locator('[data-aoc-input="custom-prompt"]').inputValue(), /\{\{征兆\}\}/, name + ': reset must restore editable default');
  await page.locator('[data-aoc-input="custom-prompt"]').fill('请保持克制隐喻风格（{{目标}}）');
  await page.locator('[data-aoc-section="settings-popover"] [data-aoc-action="close-popovers"]').click();

  // Draggable + resizable window (desktop only): the whole title bar drags (even over buttons, past a 4px threshold)
  if (viewport.width > 959) {
    const shellBefore = await page.locator('.aoc-shell').boundingBox();
    const skyPill = page.locator('[data-aoc-action="toggle-sky-popover"]');
    const pillBox = await skyPill.boundingBox();
    await page.mouse.move(pillBox.x + pillBox.width / 2, pillBox.y + pillBox.height / 2);
    await page.mouse.down();
    await page.mouse.move(pillBox.x + pillBox.width / 2 + 60, pillBox.y + pillBox.height / 2 + 36, { steps: 6 });
    await page.mouse.up();
    const shellMoved = await page.locator('.aoc-shell').boundingBox();
    assert.equal(await page.locator('.aoc-shell').evaluate((el) => el.classList.contains('aoc-shell-floating')), true, name + ': dragged window must become floating');
    assert.ok(Math.abs(shellMoved.x - shellBefore.x - 60) <= 2, name + ': drag must move window horizontally');
    assert.ok(Math.abs(shellMoved.y - shellBefore.y - 36) <= 2, name + ': drag must move window vertically');
    assert.equal(await page.locator('[data-aoc-section="sky-popover"].aoc-visible').count(), 0, name + ': dragging from a header button must not fire that button action');
    // a plain click on the very same button must still work
    await skyPill.click();
    await page.locator('[data-aoc-section="sky-popover"].aoc-visible').waitFor({ state: 'visible' });
    await skyPill.click();
    assert.equal(await page.locator('[data-aoc-section="sky-popover"].aoc-visible').count(), 0, name + ': sky popover must toggle closed again');

    const handleBox = await page.locator('[data-aoc-role="resize-handle"]').boundingBox();
    const gripX = handleBox.x + handleBox.width / 2;
    const gripY = handleBox.y + handleBox.height / 2;
    assert.equal(
      await page.evaluate(([x, y]) => {
        const el = document.elementFromPoint(x, y);
        return el && el.closest('[data-aoc-role="resize-handle"]') ? 'handle' : 'other';
      }, [gripX, gripY]),
      'handle',
      name + ': resize grip must be the topmost element at its center'
    );
    await page.mouse.move(gripX, gripY);
    await page.mouse.down();
    await page.mouse.move(gripX + 80, gripY + 40, { steps: 5 });
    await page.mouse.up();
    const shellResized = await page.locator('.aoc-shell').boundingBox();
    assert.ok(Math.abs(shellResized.width - shellMoved.width - 80) <= 3, name + ': resize must widen window');
    assert.ok(Math.abs(shellResized.height - shellMoved.height - 40) <= 3, name + ': resize must heighten window');
    const persistedSize = { w: shellResized.width, h: shellResized.height };
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, name + ': resized window must not overflow');
    await page.locator('[data-aoc-action="close"]').click();
    await page.locator('#aoc-floating-launcher').click();
    await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
    const shellReopened = await page.locator('.aoc-shell').boundingBox();
    assert.ok(Math.abs(shellReopened.width - persistedSize.w) <= 2 && Math.abs(shellReopened.height - persistedSize.h) <= 2, name + ': window size must survive close/reopen');

    await page.locator('[data-aoc-action="toggle-settings-popover"]').click();
    await page.locator('[data-aoc-action="reset-window-rect"]').click();
    await page.locator('[data-aoc-section="settings-popover"] [data-aoc-action="close-popovers"]').click();
    assert.equal(await page.locator('.aoc-shell').evaluate((el) => el.classList.contains('aoc-shell-floating')), false, name + ': reset must restore centered window');
  } else {
    assert.equal(await page.locator('[data-aoc-role="resize-handle"]').isVisible(), false, name + ': mobile must not show resize grip');
    await page.evaluate(() => {
      const header = document.querySelector('.aoc-header');
      header.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 120, clientY: 60, button: 0 }));
      window.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, clientX: 180, clientY: 96, button: 0 }));
      window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: 180, clientY: 96, button: 0 }));
    });
    assert.equal(await page.locator('.aoc-shell').evaluate((el) => el.classList.contains('aoc-shell-floating')), false, name + ': mobile window must never float');
  }

  // Pre-fill #send_textarea with user draft to test non-empty overwrite protection
  await page.evaluate(() => {
    const ta = document.getElementById('send_textarea');
    ta.value = '我轻拭坩埚沿口，开始调剂。';
    window.__INPUT_EVENTS__.length = 0;
  });

  // Click Produce -> must NOT overwrite silently, must show confirm strip
  await page.locator('[data-aoc-action="produce"]').click();
  await page.locator('[data-aoc-role="overwrite-confirm"]').waitFor({ state: 'visible' });
  const untouchedDraft = await page.locator('#send_textarea').inputValue();
  assert.equal(untouchedDraft, '我轻拭坩埚沿口，开始调剂。', name + ': draft was overwritten silently!');

  // Click Append -> must write, preserve draft, and fire bubbling input + change events
  await page.locator('[data-aoc-action="confirm-append"]').click();
  const finalTextareaVal = await page.locator('#send_textarea').inputValue();
  assert.match(finalTextareaVal, /^我轻拭坩埚沿口，开始调剂。\n\n【发起生产制作】/);
  assert.match(finalTextareaVal, /镜霜隐息露/);
  assert.match(finalTextareaVal, /前道处理：先将\[望他莲×1\]/);
  assert.match(finalTextareaVal, /原版品质基准DC：/);
  assert.match(finalTextareaVal, /炼金溶媒：油相（秘油 \/ 脂膏溶媒）/);
  assert.match(finalTextareaVal, /神秘学配伍DC修正：DC\s*(?:-\d+|±0|\+\d+)/);
  assert.equal(finalTextareaVal.split('[神秘学驯材与配伍]DC[').length, 2);
  assert.match(finalTextareaVal, /照常全额计入材料原有 DC\+X.*再一次性.*明细仅供核账、不得重复加减；.*最终DC保底不低于 7/);
  assert.match(finalTextareaVal, /釜中征兆与成器叙事方向：\n  请保持克制隐喻风格（镜霜隐息露）/);
  assert.doesNotMatch(finalTextareaVal, /秘仪演进脉络|感官与成器意象种子|lossScore/i);
  assert.doesNotMatch(finalTextareaVal, /<action_info>/i);

  const dispatchedEvents = await page.evaluate(() => window.__INPUT_EVENTS__);
  assert.deepEqual(dispatchedEvents, [
    { type: 'input', bubbles: true },
    { type: 'change', bubbles: true }
  ], name + ': input/change bubbling events mismatch');

  // Regression Gate: Fused Auto-Name Toggle Switch ({请按照所投材料自拟名字}), typography alignment, zero clipping, blueprint auto-reset & grimoire hygiene
  await page.waitForTimeout(420);
  if (!await page.locator('#aoc-workbench-overlay.aoc-open').count()) {
    await page.locator('#aoc-floating-launcher').click();
    await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
  }
  const autoSwitch = page.locator('[data-aoc-input="auto-target-name"]');
  const targetInput = page.locator('[data-aoc-input="target-name"]');
  assert.equal(await autoSwitch.getAttribute('role'), 'switch', name + ': auto-name toggle must use role="switch"');
  assert.equal(await autoSwitch.getAttribute('aria-checked'), 'false', name + ': auto-name toggle must start unchecked');

  await targetInput.fill('手写暂存药名');
  await autoSwitch.click();
  assert.equal(await autoSwitch.getAttribute('aria-checked'), 'true', name + ': auto-name toggle must check on click');
  assert.equal(await targetInput.inputValue(), '{请按照所投材料自拟名字}', name + ': auto-name toggle must display exact placeholder token');

  const autoLayout = await page.evaluate(() => {
    const inp = document.getElementById('aoc-target-name');
    const sw = document.querySelector('[data-aoc-input="auto-target-name"]');
    const ir = inp.getBoundingClientRect();
    const sr = sw.getBoundingClientRect();
    return {
      readOnly: inp.readOnly,
      inputH: ir.height,
      switchH: sr.height,
      cyDiff: Math.abs((ir.top + ir.height / 2) - (sr.top + sr.height / 2)),
      seamGap: Math.abs(sr.left - ir.right),
      clippedPx: inp.scrollWidth - inp.clientWidth,
      docOverflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
    };
  });
  assert.equal(autoLayout.readOnly, true, name + ': target input must be readOnly while auto-name is active');
  assert.ok(Math.abs(autoLayout.inputH - autoLayout.switchH) <= 1, name + ': auto-name switch height must match input height (' + JSON.stringify(autoLayout) + ')');
  assert.ok(autoLayout.cyDiff <= 1, name + ': auto-name switch vertically misaligned with input (' + JSON.stringify(autoLayout) + ')');
  assert.ok(autoLayout.seamGap <= 1.5, name + ': auto-name switch must fuse seamlessly to input (' + JSON.stringify(autoLayout) + ')');
  assert.ok(autoLayout.clippedPx <= 2, name + ': {请按照所投材料自拟名字} clipped inside target input (' + JSON.stringify(autoLayout) + ')');
  assert.equal(autoLayout.docOverflow, false, name + ': auto-name caused horizontal overflow');

  // Toggle OFF restores user's typed manual draft; toggle ON again and produce into #send_textarea
  await autoSwitch.click();
  assert.equal(await autoSwitch.getAttribute('aria-checked'), 'false');
  assert.equal(await targetInput.inputValue(), '手写暂存药名', name + ': toggling auto-name off must restore typed manual draft');
  await autoSwitch.click();
  assert.equal(await targetInput.inputValue(), '{请按照所投材料自拟名字}');

  const recipesBeforeAutoProduce = await page.evaluate(() => {
    const g = window.__AOC_API__.getDiagnostics().state.actorGrimoire;
    return (g && Array.isArray(g.recipes)) ? g.recipes.map((r) => r.targetName) : [];
  });
  await page.locator('[data-aoc-action="produce"]').click();
  await page.locator('[data-aoc-role="overwrite-confirm"]').waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="confirm-replace"]').click();
  const autoTextareaVal = await page.locator('#send_textarea').inputValue();
  assert.match(autoTextareaVal, /（目标：\{请按照所投材料自拟名字\} ×1｜目标品质：优良｜无图纸单件）/, name + ': #send_textarea must receive {请按照所投材料自拟名字}');
  assert.match(autoTextareaVal, /请保持克制隐喻风格（\{请按照所投材料自拟名字\}）/, name + ': custom prompt {{目标}} must also interpolate {请按照所投材料自拟名字}');
  assert.doesNotMatch(autoTextareaVal, /手写暂存药名/);

  const recipesAfterAutoProduce = await page.evaluate(() => {
    const g = window.__AOC_API__.getDiagnostics().state.actorGrimoire;
    return (g && Array.isArray(g.recipes)) ? g.recipes.map((r) => r.targetName) : [];
  });
  assert.equal(recipesAfterAutoProduce.includes('{请按照所投材料自拟名字}'), false, name + ': grimoire must never record {请按照所投材料自拟名字}');
  assert.deepEqual(recipesAfterAutoProduce, recipesBeforeAutoProduce, name + ': auto-name production must not pollute recipe list');

  // Reopen workbench, verify applying a blueprint automatically turns auto-name OFF and populates blueprint target
  await page.waitForTimeout(420);
  if (!await page.locator('#aoc-workbench-overlay.aoc-open').count()) {
    await page.locator('#aoc-floating-launcher').click();
    await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
  }
  assert.equal(await autoSwitch.getAttribute('aria-checked'), 'true', name + ': autoTargetName preference must stay active');
  await page.locator('[data-aoc-action="toggle-bp-popover"]').click();
  await page.locator('[data-aoc-section="bp-popover"].aoc-visible').waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="apply-blueprint"][data-aoc-value="0"]').click();
  assert.equal(await autoSwitch.getAttribute('aria-checked'), 'false', name + ': applying a named blueprint must turn auto-name switch off');
  assert.equal(await targetInput.inputValue(), '翠玉澄明药剂', name + ': applying blueprint must restore blueprint product name');

  // Real production hot-update wiring: custom manifest -> download -> validate -> destroy -> eval -> new API
  const [major, minor, patch] = currentVersion.split('.').map(Number);
  const updateVersion = `${major}.${minor}.${patch + 1}`;
  const updatedBundle = bundleCode
    .replace(`// @version v${currentVersion}`, `// @version v${updateVersion}`)
    .replace(`const AOC_VERSION = '${currentVersion}';`, `const AOC_VERSION = '${updateVersion}';`);
  assert.notEqual(updatedBundle, bundleCode, name + ': failed to create hot-update fixture');
  await page.waitForTimeout(420);
  if (!await page.locator('#aoc-workbench-overlay.aoc-open').count()) {
    await page.locator('#aoc-floating-launcher').click();
  }
  await page.evaluate(({ source, version }) => {
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url === 'https://updates.example/aoc.json') {
        return new Response(JSON.stringify({ version: `v${version}`, url: 'https://updates.example/aoc.js', notes: 'E2E hot update' }), { status: 200 });
      }
      if (url === 'https://updates.example/aoc.js') return new Response(source, { status: 200 });
      return originalFetch(input, init);
    };
  }, { source: updatedBundle, version: updateVersion });
  await page.locator('[data-aoc-action="toggle-settings-popover"]').click();
  await page.locator('[data-aoc-action="set-update-channel"][data-aoc-value="custom"]').click();
  await page.locator('[data-aoc-input="update-manifest"]').fill('https://updates.example/aoc.json');
  await page.locator('[data-aoc-action="check-updates"]').click();
  await page.locator('[data-aoc-role="update-badge"]').filter({ hasText: `可更新 v${updateVersion}` }).waitFor({ state: 'visible' });
  await page.locator('[data-aoc-action="apply-update"]').click();
  await page.waitForFunction(version => window.__AOC_API__ && window.__AOC_API__.version === version, updateVersion);
  assert.equal(await page.locator('#aoc-floating-launcher').count(), 1, name + ': hot update must leave exactly one launcher');
  assert.equal(await page.locator('#aoc-workbench-overlay').count(), 1, name + ': hot update must leave exactly one workbench overlay');

  // Verify host stat_data is 100% Deep-Equal untouched
  const finalStatData = await page.evaluate(() => JSON.parse(JSON.stringify(window.__INITIAL_STAT_DATA_REF__)));
  assert.deepEqual(finalStatData, initialStatData, name + ': host stat_data was mutated!');

  // Verify 0 Page Errors and 0 Console Errors
  assert.deepEqual(pageErrors, [], name + ': unexpected page errors');
  assert.deepEqual(consoleErrors, [], name + ': unexpected console errors');

  await context.close();
  console.log('[E2E] PASS: ' + name + ' (' + viewport.width + 'x' + viewport.height + ', mode=' + mode + ')');
}

async function runIframeTeardownScenario(browser) {
  const name = 'Iframe Teardown';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setContent(buildHarnessHtml(), { waitUntil: 'domcontentloaded' });

  const initialStatData = await page.evaluate(() => {
    window.__REGISTERED_HUD_APPLETS__ = [];
    const statData = {
      主角: {
        姓名: '赛琳娜',
        背包: {
          秘银: { 数量: 2, 品质: '优良', 类型: '材料', 描述: '银白矿锭，质地柔韧。' }
        }
      }
    };
    window.__INITIAL_STAT_DATA_REF__ = statData;
    window.TavernHelper = {
      getVariables() {
        return { stat_data: statData };
      }
    };
    window.AstariaWeather = {
      isReady: true,
      apiVersion: '1.1.0',
      api: {
        store: {
          getSnapshot() {
            return {
              environment: {
                time: { month: 11, day: 15, periodId: 'night' },
                location: { raw: '霜语要塞', isOutdoor: true },
                weather: { label: '微雪清夜' },
                axes: { celsius: -4 },
                ecology: { gateMode: 'wild' },
                celestial: {}
              },
              globalPhenomena: []
            };
          },
          subscribe() { return () => {}; }
        },
        environment: {
          getCurrentView() { return null; },
          getCurrentEphemeris() { return { active: true, items: [] }; }
        },
        domains: {
          getCatalog() { return null; }
        }
      },
      ui: {
        registerHudApplet(def) {
          window.__REGISTERED_HUD_APPLETS__.push(def.id);
          return true;
        },
        unregisterHudApplet(id) {
          window.__REGISTERED_HUD_APPLETS__ = window.__REGISTERED_HUD_APPLETS__.filter((x) => x !== id);
          return true;
        }
      }
    };
    return JSON.parse(JSON.stringify(statData));
  });

  const bundleCode = fs.readFileSync(BUNDLE_PATH, 'utf8');

  async function mountSandboxFrame(frameId) {
    await page.evaluate((id) => {
      const f = document.createElement('iframe');
      f.id = id;
      f.name = id;
      f.style.cssText = 'width:100%;height:120px;border:0;';
      document.body.appendChild(f);
    }, frameId);
    const frame = page.frames().find((f) => f.name() === frameId);
    assert.ok(frame, name + ': sandbox frame ' + frameId + ' not found');
    await frame.addScriptTag({ content: bundleCode });
    await page.waitForFunction(() => Boolean(window.__AOC_API__), null, { timeout: 8000 });
  }

  async function readResidue() {
    return page.evaluate(() => ({
      launcher: document.querySelectorAll('#aoc-floating-launcher').length,
      overlay: document.querySelectorAll('#aoc-workbench-overlay').length,
      style: document.querySelectorAll('#aoc-occult-crafting-styles').length,
      flyouts: document.querySelectorAll('.aoc-item-flyout').length,
      applets: window.__REGISTERED_HUD_APPLETS__.length,
      api: typeof window.__AOC_API__,
      instance: typeof window.__AOC_INSTANCE__,
      token: typeof window.__AOC_ACTIVE_TOKEN__
    }));
  }

  // 1. Instance A inside a sandbox iframe; open the workbench so every surface exists
  await mountSandboxFrame('aoc-sandbox-a');
  const tokenA = await page.evaluate(() => window.__AOC_API__.token);
  assert.equal(typeof tokenA, 'string', name + ': instance token must be a serializable string');
  await page.locator('#aoc-floating-launcher').click();
  await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });
  assert.ok((await page.evaluate(() => window.__REGISTERED_HUD_APPLETS__.length)) >= 1, name + ': HUD applet must be registered while alive');

  // 2. Simulate the host "close script" action: remove the iframe element outright
  await page.evaluate(() => {
    const el = document.getElementById('aoc-sandbox-a');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
  await page.waitForFunction(
    () => !document.getElementById('aoc-floating-launcher') && !window.__AOC_API__,
    null,
    { timeout: 8000 }
  );
  const residue = await readResidue();
  assert.deepEqual(
    residue,
    { launcher: 0, overlay: 0, style: 0, flyouts: 0, applets: 0, api: 'undefined', instance: 'undefined', token: 'undefined' },
    name + ': iframe removal must fully write off every surface (' + JSON.stringify(residue) + ')'
  );

  // 3. No false kill: a retired iframe teardown must not destroy a newer instance
  await mountSandboxFrame('aoc-sandbox-a2');
  const tokenA2 = await page.evaluate(() => window.__AOC_API__.token);
  await mountSandboxFrame('aoc-sandbox-b');
  const tokenB = await page.evaluate(() => window.__AOC_API__.token);
  assert.notEqual(tokenA2, tokenB, name + ': new instance must issue a fresh token');
  assert.equal(await page.locator('#aoc-floating-launcher').count(), 1, name + ': exactly one launcher after second mount');

  await page.evaluate(() => {
    const el = document.getElementById('aoc-sandbox-a2');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
  await page.waitForTimeout(1800);

  const survivor = await page.evaluate(() => ({
    launcher: document.querySelectorAll('#aoc-floating-launcher').length,
    overlay: document.querySelectorAll('#aoc-workbench-overlay').length,
    token: window.__AOC_API__ ? window.__AOC_API__.token : null
  }));
  assert.equal(survivor.launcher, 1, name + ': retired iframe teardown must not kill the newer launcher');
  assert.equal(survivor.overlay, 1, name + ': retired iframe teardown must not kill the newer workbench');
  assert.equal(survivor.token, tokenB, name + ': active instance token must remain the newest one');

  // 4. Final teardown of the surviving iframe must again leave zero residue
  await page.evaluate(() => {
    const el = document.getElementById('aoc-sandbox-b');
    if (el && el.parentNode) el.parentNode.removeChild(el);
  });
  await page.waitForFunction(
    () => !document.getElementById('aoc-floating-launcher') && !window.__AOC_API__,
    null,
    { timeout: 8000 }
  );
  const finalResidue = await readResidue();
  assert.deepEqual(
    finalResidue,
    { launcher: 0, overlay: 0, style: 0, flyouts: 0, applets: 0, api: 'undefined', instance: 'undefined', token: 'undefined' },
    name + ': final teardown must leave zero residue (' + JSON.stringify(finalResidue) + ')'
  );

  const finalStatData = await page.evaluate(() => JSON.parse(JSON.stringify(window.__INITIAL_STAT_DATA_REF__)));
  assert.deepEqual(finalStatData, initialStatData, name + ': host stat_data was mutated!');
  assert.deepEqual(pageErrors, [], name + ': unexpected page errors');
  assert.deepEqual(consoleErrors, [], name + ': unexpected console errors');

  await context.close();
  console.log('[E2E] PASS: ' + name + ' (1280x800, iframe removal teardown + no false kill)');
}

async function runRealSkyScenario(browser) {
  const name = 'Real Sky Ephemeris';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setContent(buildHarnessHtml(), { waitUntil: 'domcontentloaded' });

  const initialStatData = await page.evaluate(() => {
    window.__REGISTERED_HUD_APPLETS__ = [];
    const statData = {
      主角: {
        姓名: '赛琳娜',
        属性: { 力量: 12, 智力: 16, 精神: 14, 敏捷: 13 },
        背包: {
          赤月硫晶粉: {
            数量: 4,
            品质: '优良',
            类型: '材料',
            标签: ['矿物'],
            效果: { 性质与神秘学定性: '暴烈 · 燥热、炉火与炽运（对应火曜·炽炬星）' },
            描述: '由赤月满月之夜开采的浅层火脉硫矿研磨而成。'
          }
        }
      }
    };
    window.__INITIAL_STAT_DATA_REF__ = statData;
    window.TavernHelper = { getVariables() { return { stat_data: statData }; } };

    window.AstariaWeather = {
      isReady: true,
      apiVersion: '1.1.0',
      api: {
        store: {
          getSnapshot() {
            return {
              environment: {
                time: { year: 12, month: 11, day: 15, periodId: 'night' },
                location: { raw: '霜语要塞', isOutdoor: true },
                weather: { label: '微雪清夜' },
                axes: { celsius: -4 },
                ecology: { gateMode: 'wild' },
                celestial: {}
              },
              globalPhenomena: []
            };
          },
          subscribe() { return () => {}; }
        },
        environment: {
          getCurrentView() { return null; },
          getCurrentEphemeris() {
            return {
              active: true,
              variant: 'vernacular',
              title: '[俗名][阿斯塔利亚实时星历]',
              benchmark: { timeText: '阿斯塔利亚历 12 年 11 月 15 日 23:00', siteText: '霜语要塞', skyText: '微雪清夜' },
              note: '',
              nightGlow: '月色：银月满辉',
              meteorForecast: '',
              items: [
                { name: '银月', color: '雪白', detail: '满月', subLines: [] },
                { name: '炽炬星', color: '橙红', detail: '冲日附近', subLines: [] },
                { name: '苍帝星', color: '青蓝', detail: '方照', subLines: [] }
              ]
            };
          }
        },
        domains: { getCatalog() { return null; } }
      },
      ui: {
        registerHudApplet(def) { window.__REGISTERED_HUD_APPLETS__.push(def.id); return true; },
        unregisterHudApplet(id) { window.__REGISTERED_HUD_APPLETS__ = window.__REGISTERED_HUD_APPLETS__.filter((x) => x !== id); return true; }
      }
    };
    return JSON.parse(JSON.stringify(statData));
  });

  const bundleCode = fs.readFileSync(BUNDLE_PATH, 'utf8');
  await page.evaluate((source) => {
    window.__AOC_E2E_BUNDLE_SOURCE__ = source;
    window.getScriptId = () => 'aoc-e2e-script';
    window.getScriptTrees = () => [{ id: 'aoc-e2e-script', type: 'script', content: window.__AOC_E2E_BUNDLE_SOURCE__ }];
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('api.github.com/repos/')) return new Response('[]', { status: 200 });
      if (url.includes('data.jsdelivr.com')) return new Response(JSON.stringify({ versions: [] }), { status: 200 });
      return originalFetch(input, init);
    };
  }, bundleCode);
  await page.addScriptTag({ content: bundleCode });

  await page.locator('#aoc-floating-launcher').click();
  await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });

  // 1. Real sky activated by the detected ephemeris entry
  const svg = page.locator('.aoc-astrolabe-svg');
  assert.equal(await svg.getAttribute('data-aoc-real-sky'), 'true', name + ': real sky must activate when the entry renders');
  // year 12, 11/15, 23:00 -> (12-1)*360 + 10*30 + 14 + 23/24 = 4274.958...
  const dayAttr = Number(await svg.getAttribute('data-aoc-real-sky-day'));
  assert.ok(Math.abs(dayAttr - 4274.96) < 0.05, name + ': real-sky day index mismatch (' + dayAttr + ')');

  assert.equal(await page.locator('[data-aoc-role="real-sky-badge"]').count(), 1, name + ': real-sky badge must render');

  // 2. The four satellites missing from STAR_LEXICON appear only in real-sky mode
  const extras = await page.locator('.aoc-star-extra').evaluateAll((els) => els.map((e) => e.getAttribute('data-aoc-star-extra')));
  assert.deepEqual(extras.sort(), ['前丝星', '后丝星', '晓侍星', '暮侍星'].sort(), name + ': extra satellites mismatch (' + JSON.stringify(extras) + ')');

  // 3. Star points sit on the r=122 ring and are NOT at the decorative orbitAngle positions
  await page.locator('.aoc-inv-card[data-aoc-item="赤月硫晶粉"] [data-aoc-action="assign-slot"][data-aoc-slot="primary"]').click();
  const starPoint = await page.locator('[data-aoc-star="炽炬星"]').evaluate((el) => {
    const c = el.querySelector('circle');
    return { cx: Number(c.getAttribute('cx')), cy: Number(c.getAttribute('cy')) };
  });
  const radius = Math.sqrt(Math.pow(starPoint.cx - 180, 2) + Math.pow(starPoint.cy - 180, 2));
  assert.ok(Math.abs(radius - 122) < 0.6, name + ': star point must sit on the r=122 ring (' + radius + ')');
  const decoRad = ((92 - 90) * Math.PI) / 180; // 炽炬星 decorative orbitAngle = 92
  const decoX = 180 + 122 * Math.cos(decoRad);
  const decoY = 180 + 122 * Math.sin(decoRad);
  assert.ok(
    Math.abs(starPoint.cx - decoX) > 1 || Math.abs(starPoint.cy - decoY) > 1,
    name + ': real-sky position must differ from the decorative layout (' + JSON.stringify(starPoint) + ')'
  );
  await page.locator('[data-aoc-star="炽炬星"]').hover();
  const realSkyStarTip = page.locator('[data-aoc-role="astro-tip"]');
  await realSkyStarTip.waitFor({ state: 'visible', timeout: 2000 });
  const realSkyTipText = await realSkyStarTip.textContent();
  assert.match(realSkyTipText, /炽炬星/);
  assert.match(realSkyTipText, /天穹实测：黄经/);

  // 4. Sky popover exposes the real-sky summary
  await page.locator('[data-aoc-role="sky-status"]').click();
  const summary = page.locator('[data-aoc-role="real-sky-summary"]');
  await summary.waitFor({ state: 'visible' });
  const summaryText = await summary.textContent();
  assert.match(summaryText, /真实星象/);
  assert.match(summaryText, /12年11月15日/);
  assert.match(summaryText, /太阳黄经/);
  await page.locator('[data-aoc-action="close-popovers"]').first().click();

  const finalStatData = await page.evaluate(() => JSON.parse(JSON.stringify(window.__INITIAL_STAT_DATA_REF__)));
  assert.deepEqual(finalStatData, initialStatData, name + ': host stat_data was mutated!');
  assert.deepEqual(pageErrors, [], name + ': unexpected page errors');
  assert.deepEqual(consoleErrors, [], name + ': unexpected console errors');

  await context.close();
  console.log('[E2E] PASS: ' + name + ' (1280x800, ephemeris entry detected -> real sky)');
}

async function runMobileSillyTavernViewportScenario(browser) {
  const viewport = { width: 360, height: 704 };
  const context = await browser.newContext({ viewport, isMobile: true, hasTouch: true });
  try {
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', error => errors.push(String(error)));
    page.on('console', message => {
      if (message.type() === 'error') errors.push(message.text());
    });
    await page.setContent(buildHarnessHtml());
    await page.evaluate(() => {
      window.TavernHelper = {
        getVariables() {
          return {
            stat_data: {
              主角: {
                姓名: '赛琳娜',
                生命层级: '第三层级',
                属性: { 力量: 12, 智力: 16, 精神: 14, 敏捷: 13 },
                背包: {
                  '六角霜花': { 数量: 3, 品质: '优良', 类型: '元素材料' },
                  '望他莲': { 数量: 2, 品质: '优良', 类型: '魔法植物' },
                  '山泉水': { 数量: 4, 品质: '普通', 类型: '材料' }
                }
              }
            }
          };
        }
      };
    });
    // SillyTavern's root transform and mobile fixed body leave a zero-height
    // containing block for fixed descendants, despite a full-height viewport.
    await page.addStyleTag({ content: `
      html { -webkit-transform: translateZ(0); padding: 0; }
      body { position: fixed; width: 100%; height: 100dvh; padding: 0; overflow: hidden; }
    ` });
    const frame = await (await page.evaluateHandle(() => {
      const iframe = document.createElement('iframe');
      iframe.hidden = true;
      document.body.appendChild(iframe);
      return iframe;
    })).asElement().contentFrame();
    await frame.addScriptTag({ path: BUNDLE_PATH });
    await page.locator('#aoc-floating-launcher').tap();
    assert.equal(await page.locator('#aoc-floating-launcher').getAttribute('aria-expanded'), 'true');
    const layout = await page.locator('#aoc-workbench-overlay').evaluate(panel => {
      const bounds = el => {
        const { x, y, width, height } = el.getBoundingClientRect();
        return [x, y, width, height];
      };
      return {
        overlay: bounds(panel),
        shell: bounds(panel.querySelector('.aoc-shell')),
        hitsPanel: panel.contains(document.elementFromPoint(innerWidth / 2, innerHeight / 2))
      };
    });
    assert.deepEqual(layout, {
      overlay: [0, 0, viewport.width, viewport.height],
      shell: [0, 0, viewport.width, viewport.height],
      hitsPanel: true
    }, 'SillyTavern mobile: opening the workbench must paint the full viewport');

    const drawer = page.locator('[data-aoc-section="inventory"]');
    const drawerButton = page.locator('[data-aoc-action="open-drawer"]:visible').first();
    const drawerClose = drawer.locator('[data-aoc-action="close-drawer"]');
    await drawerButton.tap();
    const drawerLayout = await drawer.evaluate(el => {
      const rect = el.getBoundingClientRect();
      const close = el.querySelector('[data-aoc-action="close-drawer"]');
      const button = close.getBoundingClientRect();
      const stage = document.querySelector('.aoc-stage-wrap').getBoundingClientRect();
      const micro = el.querySelector('.aoc-micro-btn').getBoundingClientRect();
      return {
        left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom,
        closeHittable: close.contains(document.elementFromPoint(
          (button.left + button.right) / 2, (button.top + button.bottom) / 2)),
        bottomHitsDrawer: el.contains(document.elementFromPoint(innerWidth / 2, innerHeight - 12)),
        astrolabeBottom: stage.bottom,
        dockTabs: el.querySelectorAll('[data-aoc-action="select-drawer-slot"]').length,
        hasTray: Boolean(el.querySelector('[data-aoc-role="mobile-slot-tray"]')),
        stagePanelCount: document.querySelectorAll('[data-aoc-role="slot-stage-panel"]').length,
        microBtn: [Math.round(micro.width), Math.round(micro.height)]
      };
    });
    assert.ok(drawerLayout.top >= 0 && drawerLayout.top < viewport.height,
      'SillyTavern mobile: inventory drawer must start inside viewport: ' + JSON.stringify(drawerLayout));
    assert.deepEqual([drawerLayout.left, drawerLayout.right, drawerLayout.bottom],
      [0, viewport.width, viewport.height], 'SillyTavern mobile: inventory drawer must anchor to viewport bottom');
    assert.equal(drawerLayout.closeHittable, true, 'SillyTavern mobile: inventory close button must receive taps');
    assert.equal(drawerLayout.bottomHitsDrawer, true, 'SillyTavern mobile: inventory drawer must paint over footer');
    assert.equal(drawerLayout.dockTabs, 4, 'SillyTavern mobile: drawer must expose 4 slot tabs');
    assert.equal(drawerLayout.hasTray, true, 'SillyTavern mobile: drawer must expose the focused-slot tray');
    assert.equal(drawerLayout.stagePanelCount, 0, 'SillyTavern mobile: desktop stage overlay must never render');
    assert.ok(drawerLayout.astrolabeBottom <= drawerLayout.top + 1,
      'SillyTavern mobile: astrolabe must stay fully above the drawer: ' + JSON.stringify(drawerLayout));
    assert.ok(drawerLayout.microBtn[1] >= 26 && drawerLayout.microBtn[0] >= 52,
      'SillyTavern mobile: material micro buttons must be thumb-sized: ' + JSON.stringify(drawerLayout.microBtn));

    // Picking a material must NOT close the sheet (the original "one pick = one hide" defect).
    await drawer.locator('.aoc-inv-card').first().locator('.aoc-inv-name').tap();
    await drawer.locator('.aoc-inv-card').nth(1).locator('.aoc-inv-name').tap();
    assert.equal(await drawer.evaluate(el => el.classList.contains('aoc-drawer-open')), true,
      'SillyTavern mobile: picking materials must keep the drawer open');
    assert.equal(
      await drawer.locator('[data-aoc-role="mobile-slot-tray"] .aoc-orb-item-row').count(),
      2,
      'SillyTavern mobile: two taps must mix two materials into the focused slot'
    );
    const miniBtn = await drawer.locator('[data-aoc-role="mobile-slot-tray"] .aoc-slot-mini-btn').first().boundingBox();
    assert.ok(miniBtn && miniBtn.width >= 28 && miniBtn.height >= 28,
      'SillyTavern mobile: tray +/- buttons must be thumb-sized: ' + JSON.stringify(miniBtn));
    await drawerClose.tap();
    assert.equal(await drawer.isVisible(), false);

    const preview = page.locator('[data-aoc-section="preview"]');
    const previewButton = page.locator('[data-aoc-action="toggle-preview-drawer"]');
    const previewClose = preview.locator('[data-aoc-action="close-preview-drawer"]');
    await previewButton.tap();
    assert.equal(await preview.evaluate(el => el.classList.contains('aoc-preview-drawer-open')), true);
    const previewLayout = await preview.evaluate(el => {
      const { left, right, top, bottom } = el.getBoundingClientRect();
      const footerButton = document.querySelector('[data-aoc-action="toggle-preview-drawer"]');
      const anchor = footerButton.getBoundingClientRect();
      return { left, right, top, bottom, paintsOverFooter: el.contains(document.elementFromPoint(
        (anchor.left + anchor.right) / 2, (anchor.top + anchor.bottom) / 2)) };
    });
    assert.ok(previewLayout.top >= 0 && previewLayout.top < viewport.height,
      'SillyTavern mobile: TriPrima drawer must start inside viewport: ' + JSON.stringify(previewLayout));
    assert.deepEqual([previewLayout.left, previewLayout.right, previewLayout.bottom],
      [0, viewport.width, viewport.height], 'SillyTavern mobile: TriPrima drawer must anchor to viewport bottom');
    assert.equal(previewLayout.paintsOverFooter, true, 'SillyTavern mobile: TriPrima drawer must paint over footer');
    await previewClose.tap({ timeout: 2000 });
    assert.equal(await preview.isVisible(), false);

    await page.getByRole('button', { name: '关闭调剂台' }).tap();
    assert.equal(await page.locator('#aoc-workbench-overlay').isVisible(), false);
    assert.deepEqual(errors, [], 'SillyTavern mobile: unexpected page or console errors');
  } finally {
    await context.close();
  }
  console.log('[E2E] PASS: Mobile SillyTavern (360x704, real touch tap and viewport coverage)');
}

async function runCelestialLorebookScenario(browser) {
  const name = 'Real Sky Celestial Lorebook';
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  const page = await context.newPage();

  const pageErrors = [];
  const consoleErrors = [];
  page.on('pageerror', (err) => pageErrors.push(String(err)));
  page.on('console', (msg) => {
    if (msg.type() === 'error') consoleErrors.push(msg.text());
  });

  await page.setContent(buildHarnessHtml(), { waitUntil: 'domcontentloaded' });

  const initialStatData = await page.evaluate(() => {
    window.__REGISTERED_HUD_APPLETS__ = [];
    window.__LORE_ENABLED__ = true;
    const statData = {
      世界: {
        时间: '复兴纪元488年-03月-15日-星期一-13:15',
        地点: '阿斯塔利亚大陆中南部-瓦伦蒂亚公国-诺瓦·瓦伦蒂亚城-中城区-西部学者区-灰羽炼金工坊'
      },
      主角: {
        姓名: '赛琳娜',
        属性: { 力量: 7, 智力: 9, 精神: 7, 敏捷: 7 },
        背包: {
          赤月硫晶粉: {
            数量: 4,
            品质: '优良',
            类型: '材料',
            标签: ['矿物'],
            效果: { 性质与神秘学定性: '暴烈 · 燥热、炉火与炽运（对应火曜·炽炬星）' },
            描述: '由赤月满月之夜开采的浅层火脉硫矿研磨而成。'
          }
        }
      }
    };
    window.__INITIAL_STAT_DATA_REF__ = statData;
    window.TavernHelper = {
      getVariables() { return { stat_data: statData }; },
      async getCharWorldbookNames() {
        return {
          primary: '主世界书',
          additional: ['阿斯塔利亚天穹概览与所在星系环境设定v5.280.23.3', '沙盘战斗世界书', '世界的世界书']
        };
      },
      async getWorldbook(bookName) {
        if (bookName === '阿斯塔利亚天穹概览与所在星系环境设定v5.280.23.3') {
          return [
            { comment: '[世界主设定]', enabled: true, content: '<世界主设定> 宇宙架构' },
            { comment: '[天穹概览]', enabled: window.__LORE_ENABLED__, content: '<天穹概览> 白昼呈极深的蓝宝石色' },
            { comment: '[星体系统]', enabled: window.__LORE_ENABLED__, content: '<星体系统> - BH-ASTER, 渊瞳星, 1000M☉' },
            { comment: '[本体][变量][mvu_update]变量更新规则', enabled: false, content: 'variables_update_rules:' }
          ];
        }
        return [];
      }
    };

    // Reproduce real user setup: AstariaWeather live, but getCurrentEphemeris() is null and time lacks year/hour
    window.AstariaWeather = {
      isReady: true,
      apiVersion: '1.1.0',
      api: {
        store: {
          getSnapshot() {
            return {
              environment: {
                time: { month: 3, day: 15, hour: null, minute: null, weekday: null, periodId: 'noon' },
                location: { raw: statData.世界.地点, isOutdoor: false },
                weather: { label: '起风' },
                axes: { celsius: 14 },
                ecology: { gateMode: 'sanctuary' },
                celestial: {
                  redMoon: { label: '半辉', illum: 50 },
                  silverMoon: { label: '新月隐辉', illum: 4 },
                  blueMoon: { label: '满月(望)', illum: 100, manaTide: true }
                }
              },
              globalPhenomena: []
            };
          },
          subscribe() { return () => {}; }
        },
        environment: {
          getCurrentView() { return null; },
          getCurrentEphemeris() { return null; }
        },
        domains: { getCatalog() { return null; } }
      },
      ui: {
        registerHudApplet(def) { window.__REGISTERED_HUD_APPLETS__.push(def.id); return true; },
        unregisterHudApplet(id) { window.__REGISTERED_HUD_APPLETS__ = window.__REGISTERED_HUD_APPLETS__.filter((x) => x !== id); return true; }
      }
    };
    return JSON.parse(JSON.stringify(statData));
  });

  const bundleCode = fs.readFileSync(BUNDLE_PATH, 'utf8');
  await page.evaluate((source) => {
    window.__AOC_E2E_BUNDLE_SOURCE__ = source;
    window.getScriptId = () => 'aoc-e2e-script';
    window.getScriptTrees = () => [{ id: 'aoc-e2e-script', type: 'script', content: window.__AOC_E2E_BUNDLE_SOURCE__ }];
    const originalFetch = window.fetch.bind(window);
    window.fetch = async (input, init) => {
      const url = String(input);
      if (url.includes('api.github.com/repos/')) return new Response('[]', { status: 200 });
      if (url.includes('data.jsdelivr.com')) return new Response(JSON.stringify({ versions: [] }), { status: 200 });
      return originalFetch(input, init);
    };
  }, bundleCode);
  await page.addScriptTag({ content: bundleCode });

  await page.locator('#aoc-floating-launcher').click();
  await page.locator('#aoc-workbench-overlay.aoc-open').waitFor({ state: 'visible' });

  // Wait for async read-only worldbook scan to activate real sky
  const svg = page.locator('.aoc-astrolabe-svg');
  await page.waitForFunction(() => {
    const el = document.querySelector('.aoc-astrolabe-svg');
    return el && el.getAttribute('data-aoc-real-sky') === 'true';
  }, null, { timeout: 5000 });

  // Expected dayIndex for 488y-03m-15d 13:15 = (488-1)*360 + 2*30 + 14 + 13.25/24 = 175394.552...
  const dayAttr = Number(await svg.getAttribute('data-aoc-real-sky-day'));
  assert.ok(Math.abs(dayAttr - 175394.55) < 0.05, name + ': dayIndex mismatch (' + dayAttr + ')');

  const badge = page.locator('[data-aoc-role="real-sky-badge"]');
  assert.equal(await badge.count(), 1, name + ': real-sky badge must render');
  assert.equal(await badge.getAttribute('title'), null, name + ': real-sky badge must not carry native title tooltip');

  // Sky popover shows celestial lorebook activation and exact world timestamp
  await page.locator('[data-aoc-role="sky-status"]').click();
  const summary = page.locator('[data-aoc-role="real-sky-summary"]');
  await summary.waitFor({ state: 'visible' });
  const summaryText = await summary.textContent();
  assert.match(summaryText, /真实星象（天穹世界书已接入）/);
  assert.match(summaryText, /阿斯塔利亚天穹概览与所在星系环境设定v5\.280\.23\.3/);
  assert.match(summaryText, /\[天穹概览\]/);
  assert.match(summaryText, /488年3月15日 13:15 · 午/);
  await page.locator('[data-aoc-action="close-popovers"]').first().click();

  // Disable both celestial entries and refresh -> must cleanly fall back to decorative layout
  await page.evaluate(() => { window.__LORE_ENABLED__ = false; });
  await page.locator('[data-aoc-action="refresh-inv"]').click();
  await page.waitForFunction(() => {
    const el = document.querySelector('.aoc-astrolabe-svg');
    return el && el.getAttribute('data-aoc-real-sky') === 'false';
  }, null, { timeout: 5000 });
  assert.equal(await page.locator('[data-aoc-role="real-sky-badge"]').count(), 0, name + ': badge must vanish after disabling entries');

  const finalStatData = await page.evaluate(() => JSON.parse(JSON.stringify(window.__INITIAL_STAT_DATA_REF__)));
  assert.deepEqual(finalStatData, initialStatData, name + ': host stat_data was mutated!');
  assert.deepEqual(pageErrors, [], name + ': unexpected page errors');
  assert.deepEqual(consoleErrors, [], name + ': unexpected console errors');

  await context.close();
  console.log('[E2E] PASS: ' + name + ' (1280x800, attached celestial lorebook activate & disable fallback)');
}

async function main() {
  if (!fs.existsSync(BUNDLE_PATH)) {
    throw new Error('Bundle missing at ' + BUNDLE_PATH + '. Run npm run build first.');
  }
  const { chromium } = loadPlaywright();
  const browser = await chromium.launch({ headless: true });
  try {
    await runMobileSillyTavernViewportScenario(browser);
    await runScenario(browser, {
      name: 'Desktop Live AstariaWeather',
      viewport: { width: 1280, height: 800 },
      withAstariaLive: true
    });
    await runScenario(browser, {
      name: 'Desktop Standalone Fallback',
      viewport: { width: 1280, height: 800 },
      withAstariaLive: false
    });
    await runScenario(browser, {
      name: 'Mobile Live AstariaWeather',
      viewport: { width: 390, height: 844 },
      withAstariaLive: true
    });
    await runScenario(browser, {
      name: 'Mobile Standalone Fallback',
      viewport: { width: 390, height: 844 },
      withAstariaLive: false
    });
    await runIframeTeardownScenario(browser);
    await runRealSkyScenario(browser);
    await runCelestialLorebookScenario(browser);
  } finally {
    await browser.close();
  }
  console.log('[E2E] ALL 8 SCENARIOS PASSED (0 page errors, 0 console errors, 0 horizontal overflow, stat_data deep-equal).');
}

main().catch((err) => {
  console.error('[E2E] FAILED:', err);
  process.exit(1);
});
