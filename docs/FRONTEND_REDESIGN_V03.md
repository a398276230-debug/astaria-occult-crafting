# 《阿斯塔利亚 · 神秘学炼金与生产调剂台》v0.3 现代神秘学互动工坊前端与四行业差异化设计规范

- **文档版本**：`v0.3`（面向 `4a` 前端实现棒的零歧义工程设计基线）
- **任务标识**：`design-frontend-v03`
- **权威机制基线**：继承并严守 `AGENTS.md` 与 `docs/DESIGN_DRAFT.md`（`v0.2`）全部底层数学算子、只读红线与输出协议；**本规范专注彻底重塑前端视觉质感、交互空间律动、四大行业差异化表现壳层、图鉴原画/三原素溯源图标体系及常规可制作原料全显机制**。

---

## 零、实机痛点根因诊断与不可违背宪法不变量

### 0.1 `v0.1.1` 实机截图（`1280×800`）暴露的四大根因（精确到 `file:line`）

1. **后台表单感与满屏字海（呼吸感缺失）**：
   - **现状根因**：`src/ui/styles.js:245-273` 采用 `296px | minmax(0,1fr) | 338px` 满铺三栏实心色块；`src/ui/craftingWorkbench.js:116-163` 与 `349-534` 在首屏常驻平铺了大段说明文案（前道引导语 54 字、黑箱说明语 78 字、每张背包卡 5 个文字按钮 `前道/主材/副材/中和/催化`、顶栏超长地点天象绿条 60+ 字），导致首屏常驻汉字超过 **650 字**，视觉焦点被表单吞没。
   - **`v0.3` 量化目标**：首屏常驻可见汉字压降至 **≤ 160 字（削减 > 75%）**；确立**「左常驻精简素材格 + 中央高存在感动效器具舞台 + 右竖向三原素玻璃液位柱 + 底轻量感官微语条」**的互动网页主舞台结构，次级明细全部收进按需呼出的浮现层（Popover / Drawer）。

2. **四大行业表现层完全同质化**：
   - **现状根因**：`src/ui/craftingWorkbench.js:34-39` 硬编码全局单一 `SLOT_DEFS`（四行业全叫 `槽位 A · 主材 / 槽位 B · 副材 / 槽位 C · 辅料中和 / 槽位 D · 引星催化`）；`src/core/reactionOperators.js:17-22` 与 `src/core/actionTextBuilder.js:41,94` 同样写死“主材/副材/入釜/釜中征兆”。
   - **`v0.3` 解决策略**：实施**「一底四壳（One Engine, Four Craft Shells）」**——底层复用统一的 `primary / secondary / medium / catalyst` 四槽结构、`S/M/L` 三原素与 `checkBonus [-6, +5]` 算子；表现层按**炼金 / 锻造 / 烹饪 / 裁缝**彻底拆分**中央动效器具 SVG、顶部四阶工艺进度条、四槽工艺命名、前道工位称谓、目标占位词与行动文本措辞**。

3. **实机“背包已滤 22 杂物、只剩 1 种素材”空包隐患**：
   - **现状根因 A（无星曜普通原料被一刀切丢弃）**：`src/bridge/inventoryScanner.js:244-275` 与 `src/core/itemMatcher.js:211-263` 仅放行「轨道一（世界书名录）」与「轨道二（描述含 24 星名/七曜名）」。玩家背包中大量未标神秘学星曜的普通铁矿、木材、生肉、亚麻布、香料全部在 `itemMatcher.js:262` 返回 `null` 被当成“杂物”静默过滤。
   - **现状根因 B（跨 Mod 在线目录漏读植物与魔物图鉴及配图）**：`src/bridge/astariaProvider.js:207` 的 `readLiveCatalog` 仅调用了 `astariaApi.domains.getCatalog('material')`，漏读了《阿斯塔利亚 · 世界》中挂载在 `getCatalog('creature')`（含 `plants` / `subkind === 'plant'` 及魔物本体）与可选 `getCatalog('plant')` 下的条目；且 `convertLiveCatalogEntry`（`astariaProvider.js:187-203`）未提取 `rawEntry.imageUrl` / `rawEntry.imageUrls` / `rawEntry.sourceCreature`。

4. **文字信息未图形化**：
   - 行业切换仍是文字胶囊按钮；三原素仍是横向后台进度条；素材列表全靠文字辨认，缺少《阿斯塔利亚 · 世界》已有的图鉴原画缩略图与三原素视觉徽章锚点。

---

### 0.2 绝对不可违背的六大宪法红线（`4a` 实现必守）

1. **`stat_data` 100% 绝对只读**：严禁调用 `insertOrAssignVariables`、`replaceVariables`、`updateVariablesWith`、`deleteVariable` 或修改原对象引用；UI 偏好仅写 `localStorage`（键名 `aoc_prefs_v1`）。
2. **零上下文暗注入 · `#send_textarea` 防覆盖直填**：写入前必查非空草稿（触发 `[追加到末尾] / [替换现有内容] / [仅复制到剪贴板]`），写入后必依次派发冒泡的 `input` 与 `change` 事件。
3. **原版 6 档基准 DC 原封不动 + `checkBonus [-6, +5]` 与低阶正加值保底封顶**：`普通(6) / 优良(10) / 稀有(16) / 史诗(22) / 传说(30) / 神话(40)` 绝不增减；`maxPositive = Math.min(5, Math.max(0, baseDC - Math.max(4, Math.ceil(baseDC * 0.5))))`；谜语严禁出现 `+15%`、`1d20` 等越权数值。
4. **黑箱默认 ↔ 明牌一键切换**：默认 `blackbox` 绝不泄露任何 `checkBonus`、`DC`、`S/M/L` 精确数字；切至 `open` 才浮现刻度读数、黄金汞桥线与算子加减明细。
5. **100% 零彩色 Emoji & 单文件零重依赖 IIFE**：全界面图标与中央动效舞台 100% 采用内联单色/双色调纯矢量 SVG；`npm run build` 必须通过 `build.js` 的零 Emoji、零写回 API、零顶层符号冲突校验。
6. **Top-Portal 挂载 & tt 酒馆（TauriTavern WebView2）防发糊**：挂载 `window.top.document.body`，严禁触碰 `.mes_text` / `.TH-render`；严禁 `text-rendering: optimizeLegibility`；严禁在含文字容器上使用半像素 `transform: translate(-50%, -50%)` 或 `filter: blur()`。

---

## 一、视觉美学系统与暗色朦胧玻璃质感（CSS Token & 舞台动效规范）

### 1.1 设计语言定位：「暗雾曜石秘仪台（Hazy Obsidian Atelier）」

- **默认主题调整**：`DEFAULT_AOC_PREFS.theme` 默认设为 `'obsidian'`（**曜石暗雾玻璃**，契合现代神秘学微朦胧沉浸感），同时完整保留 `'parchment'`（**秘卷暖雾玻璃**）一键切换能力。
- **层次法则（三层景深分离）**：
  1. **底层氛围光晕层（Ambient Aura Layer）**：纯装饰径向渐变与柔化光斑（仅此层允许 `filter: blur(28px)`，`pointer-events: none; z-index: 0`，不含任何文字）；光色随当前主曜或反应态实时平滑过渡（`transition: background 480ms ease, opacity 480ms ease`）。
  2. **中层磨砂玻璃架构层（Frosted Glass Architecture）**：主壳体、常驻精简素材栏、环绕晶格槽位、三原素玻璃液位管，采用 `backdrop-filter: blur(16px) saturate(125%)` + `1px` 微光内缘线（`inset 0 1px 0`），营造通透而不杂乱的现代秘仪质感。
  3. **顶层浮现抽屉与气泡卡（Popover & Slide-Over Drawer Layer）**：天时星历卡、前道工位抽屉、算子与行动文本抽屉，采用更高不透明度磨砂玻璃（`0.92` alpha）保证阅读零串色。

### 1.2 CSS Token 规范表（`src/ui/styles.js`）

```css
:root {
  --aoc-font-scale: 1;
  /* 三原素与凡尘四系标志色（低饱和神秘学金属/矿彩调，非刺眼霓虹色） */
  --aoc-prima-s: #d97a46;          /* 硫 Sulfur · 灼焰绯金 */
  --aoc-prima-s-glow: rgba(217, 122, 70, 0.28);
  --aoc-prima-m: #6eb5c0;          /* 汞 Mercury · 流银澄青 */
  --aoc-prima-m-glow: rgba(110, 181, 192, 0.28);
  --aoc-prima-l: #a599c4;          /* 盐 Salt · 霜棱紫银 */
  --aoc-prima-l-glow: rgba(165, 153, 196, 0.28);
  --aoc-prima-p: #8e887f;          /* 素 Plain · 凡尘原石 */
  --aoc-prima-p-glow: rgba(142, 136, 127, 0.18);

  /* 动态炉况光色（由 JS 根据 dominantLuminary / flags 注入 style 变量） */
  --aoc-vessel-hue: #6eb5c0;
  --aoc-vessel-glow: rgba(110, 181, 192, 0.24);
}

/* 默认主题：曜石暗雾玻璃（Obsidian Mist Glass） */
.aoc-theme-obsidian {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(28, 25, 38, 0.58), rgba(7, 6, 11, 0.78));
  --aoc-shell-bg: rgba(18, 17, 24, 0.84);
  --aoc-shell-fallback-bg: #15141c;
  --aoc-panel-bg: rgba(26, 24, 35, 0.62);
  --aoc-card-bg: rgba(34, 31, 46, 0.56);
  --aoc-card-hover-bg: rgba(46, 42, 62, 0.74);
  --aoc-popover-bg: rgba(22, 20, 30, 0.94);
  --aoc-slot-bg: rgba(25, 23, 34, 0.68);
  --aoc-border: rgba(186, 174, 214, 0.14);
  --aoc-border-strong: rgba(214, 184, 132, 0.34);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.07);
  --aoc-ink: #efe9dc;
  --aoc-ink-secondary: #bdb4c7;
  --aoc-ink-muted: #887f96;
  --aoc-accent: #d8ad6a;
  --aoc-accent-contrast: #17130e;
  --aoc-accent-soft: rgba(216, 173, 106, 0.16);
  --aoc-accent-glow: 0 0 18px rgba(216, 173, 106, 0.22);
  --aoc-good: #6ec490;
  --aoc-good-soft: rgba(110, 196, 144, 0.15);
  --aoc-warn: #e2a057;
  --aoc-warn-soft: rgba(226, 160, 87, 0.16);
  --aoc-danger: #e26e67;
  --aoc-danger-soft: rgba(226, 110, 103, 0.18);
  --aoc-shadow-shell: 0 22px 56px rgba(0, 0, 0, 0.66), 0 0 0 1px rgba(255, 255, 255, 0.04);
  --aoc-shadow-float: 0 12px 32px rgba(0, 0, 0, 0.54);
}

/* 可选副主题：秘卷暖雾玻璃（Parchment Vellichor Glass） */
.aoc-theme-parchment {
  --aoc-backdrop: radial-gradient(circle at 50% 42%, rgba(54, 42, 28, 0.36), rgba(22, 16, 10, 0.60));
  --aoc-shell-bg: rgba(246, 239, 227, 0.88);
  --aoc-shell-fallback-bg: #f4ece0;
  --aoc-panel-bg: rgba(252, 248, 240, 0.68);
  --aoc-card-bg: rgba(255, 252, 246, 0.72);
  --aoc-card-hover-bg: rgba(255, 254, 250, 0.92);
  --aoc-popover-bg: rgba(251, 246, 237, 0.96);
  --aoc-slot-bg: rgba(244, 236, 222, 0.74);
  --aoc-border: rgba(122, 98, 68, 0.18);
  --aoc-border-strong: rgba(138, 96, 50, 0.42);
  --aoc-rim-highlight: inset 0 1px 0 rgba(255, 255, 255, 0.65);
  --aoc-ink: #281f16;
  --aoc-ink-secondary: #574838;
  --aoc-ink-muted: #7d6d5c;
  --aoc-accent: #864f24;
  --aoc-accent-contrast: #fffaf2;
  --aoc-accent-soft: rgba(134, 79, 36, 0.12);
  --aoc-accent-glow: 0 0 16px rgba(134, 79, 36, 0.16);
  --aoc-good: #2d6b43;
  --aoc-good-soft: rgba(45, 107, 67, 0.12);
  --aoc-warn: #944d15;
  --aoc-warn-soft: rgba(148, 77, 21, 0.13);
  --aoc-danger: #992d25;
  --aoc-danger-soft: rgba(153, 45, 37, 0.13);
  --aoc-shadow-shell: 0 18px 46px rgba(36, 26, 16, 0.30);
  --aoc-shadow-float: 0 10px 26px rgba(36, 26, 16, 0.20);
}
```

### 1.3 tt 酒馆（TauriTavern Windows WebView2）防发糊硬性规则

1. **毛玻璃安全渐进增强**：
   - `.aoc-shell` 与 `.aoc-popover` 默认带 `background: var(--aoc-shell-fallback-bg);`，仅在 `@supports ((backdrop-filter: blur(1px)) or (-webkit-backdrop-filter: blur(1px)))` 下启用 `background: var(--aoc-shell-bg); -webkit-backdrop-filter: blur(16px) saturate(125%); backdrop-filter: blur(16px) saturate(125%);`。
2. **严禁文字层半像素位移与滤镜污染**：
   - 弹窗居中继续采用 `.aoc-overlay { display: flex; align-items: center; justify-content: center; }` + 偶数像素宽高 `width: min(1120px, calc(100vw - 32px)); height: min(720px, calc(100vh - 32px));`；
   - 所有含文字的 Popover / Drawer 律用整数像素定位（`top / right / bottom / left`），进出场动画仅在动画过程中使用整数位移 `translateY(6px) -> translateY(0)` 且终点为 `transform: none`；
   - `text-rendering: auto;` 全局锁死，数字刻度统一加 `font-variant-numeric: tabular-nums;`，字号基线正文 `13px`、辅助标签 `11px`、紧凑角标最小 `10px`（均乘 `var(--aoc-font-scale, 1)`）。

---

### 1.4 四行业中央互动 SVG 舞台与五态纯 CSS 动效规范

中央舞台 `.aoc-stage-canvas` 尺寸为桌面端 `220×220px`（窄屏 `176×176px`），采用统一 `viewBox="0 0 240 240"` 的分层内联矢量 SVG（新增独立视图模块 `src/ui/stageArt.js` 维护 4 套精细矢量路径，保持 `icons.js` 专注 24×24 小图标）。

#### 1.4.1 四大行业中央器具 SVG 分层解剖（100% 纯矢量单/双色调，0 Emoji）

| 行业 ID | 舞台器具主题 | `<g class="aoc-svg-ring">`（外层星轨环） | `<g class="aoc-svg-vessel">`（主器皿实线层） | `<g class="aoc-svg-core">`（动态介质层，吃 `--aoc-vessel-hue`） | `<g class="aoc-svg-particles">`（微粒子动效层） |
|---|---|---|---|---|---|
| `alchemy` | **秘仪冒泡坩埚** | 双层同心炼金刻度细环 + 4 象限星芒刻度节点 | 三足弯耳圆腹坩埚轮廓、炉座托架与锅口椭圆折边 | 锅腹弯月形流转药液面 + 液面双圈旋涡涟漪弧线 | 5 枚大小错落的空心/半透微光气泡（自液面向上浮动消散）+ 两缕轻柔蒸汽丝线 |
| `forging` | **余烬火星铁砧** | 八角几何锻纹轨环 + 4 方位铆钉节点 | 双角欧式重型铁砧本体、梯形木石砧座 + 悬于砧面上方微倾蓄势的锻锤轮廓 | 砧底炉床赤红余烬光弧 + 平置砧面上的炽热器胚条影 | 6 粒斜向迸射的菱形几何火星碎屑（自砧面中心向两侧斜上方弹射衰减） |
| `cooking` | **文火炊烟铜釜** | 圆润食盘花边细环 + 4 节气草叶微纹节点 | 双环耳宽腹圆底秘法铜釜、锅沿斜倚长柄汤勺 + 釜底交叉薪柴轮廓 | 釜内金润浓汤翻滚双波浪层 + 釜底跳跃三簇文火苗 | 3 缕 S 形袅袅升腾的细炊烟（`stroke-dasharray` 流线动画）+ 3 颗四芒微香星点 |
| `tailoring` | **星纹流光织机** | 细密缝纫虚线针脚外环 + 4 方位银梭星扣节点 | 立式雕花圆绣绷外框（带顶部旋紧螺扣）+ 垂落弧形绸缎尾摆 | 绷面内部交织的几何星纹经纬网格 + 斜穿绷面的修长流光银针 | 1 条贯穿银针针眼的流光走线轨迹（`stroke-dashoffset` 穿梭游走）+ 4 颗沿丝线闪烁的微芒 |

#### 1.4.2 五大确定性反应动效态（`data-aoc-stage-state`）

舞台状态由 `evaluateCraftingReaction()` 的纯函数输出零歧义映射，所有动画仅操作 SVG 子层 `<g>` 的 `transform` 与 `opacity`（GPU 合成层 60fps，零重排）：

```js
function resolveStageVisualState(reaction) {
  if (!reaction || !reaction.ready) return 'idle';
  const f = reaction.flags || {};
  if (f.isInverted) return 'inverted';
  if (f.isThermalClash || f.hasOverload || f.isCookingTaboo || f.isDryStagnant || reaction.checkBonus <= -2) {
    return 'clash';
  }
  if (reaction.canProduce && (reaction.triPrima.inGoldenMercuryBand || f.isThermalSublimated || reaction.checkBonus >= 2)) {
    return 'harmonic';
  }
  return 'charging';
}
```

| 状态值 | 触发条件 | 背景光晕 `.aoc-stage-aura` | 星轨外环 `.aoc-svg-ring` | 介质与粒子动效（`@keyframes`） |
|---|---|---|---|---|
| `idle`（静态待料态） | 四槽全空（`!reaction.ready`） | 极微弱雾灰呼吸（`opacity: 0.16 ~ 0.28`, `5.2s`） | 静止半透明细线（`opacity: 0.25`） | 介质层低亮静止，`.aoc-svg-particles` 隐藏（`opacity: 0`） |
| `charging`（充能试探态） | 已投 1 槽或常规平衡（`checkBonus` 为 `-1 ~ +1` 且无极端 flag） | 染上当前主曜色 `--aoc-vessel-glow`（`opacity: 0.35 ~ 0.52`, `3.6s`） | 顺时针极慢匀速旋转（`aocSpinSlow 42s linear infinite`） | 气泡/火星/炊烟/走线以标准慢速运行（周期 `3.0s ~ 3.6s`） |
| `harmonic`（顺遂共鸣态） | 双主材齐备且达成【三原素圆融】/【调和升华】或 `checkBonus >= +2` | 主曜色与澄青/暖金双层柔光交融呼吸（`opacity: 0.48 ~ 0.72`, `2.8s`） | 内外双环正逆向平稳对旋（`32s` / `-24s`），节点星芒点亮 | 介质层高亮丰盈，粒子匀称连贯升腾（周期 `2.2s`），环绕槽连线亮起柔和金青流光 |
| `clash`（极性激突态） | 触发【寒热激突】/【偏亢过载】/【禁忌入膳】/【干涸滞涩】或 `checkBonus <= -2` | 警示赤绯/暗紫急促脉冲（`opacity: 0.35 ~ 0.75`, `1.2s`） | 切换断续虚线环，卡顿抖动旋转 | **仅 SVG `<g class="aoc-svg-vessel">` 执行微幅高频震颤**（`aocVesselTremor 1.6s infinite`，峰谷仅 `±1.5px`，绝不震动任何文字 DOM），粒子急促飞溅（`1.1s`） |
| `inverted`（镜像反转态） | 槽位 D 触发【镜像翻转】（`flags.isInverted === true`） | 寒铅暗银与幽紫双相内缩光晕 | **逆时针倒转**（`aocSpinReverse 26s linear infinite`），叠加双月镜影虚环 | **粒子时间轴反向**（`animation-direction: reverse`：气泡/炊烟自上向下倒卷沉入器底，走线逆向抽回） |

- **落槽瞬态微反馈**：任一槽位新填入材料时，为 `.aoc-stage-wrap` 添加 `320ms` 的瞬态类 `.aoc-stage-drop-pulse`（中心光环轻微扩散一圈波纹 `scale(0.94) -> scale(1.04) -> scale(1)`），并点亮该卫星槽位指向中心器具的 SVG 能量导管细线 `<line class="aoc-tether aoc-tether-active">`。
- **无障碍降级**：在 `@media (prefers-reduced-motion: reduce)` 下关闭所有 `infinite` 旋转与震颤，仅保留颜色与不透明度静态区分。

#### 1.4.3 核心舞台与竖向三原素液柱基准 CSS（供 `4a` 直接合入 `src/ui/styles.js`）

```css
@keyframes aocSpinSlow {
  from { transform: rotate(0deg); }
  to   { transform: rotate(360deg); }
}
@keyframes aocSpinReverse {
  from { transform: rotate(360deg); }
  to   { transform: rotate(0deg); }
}
@keyframes aocBubbleRise {
  0%   { transform: translateY(10px) scale(0.75); opacity: 0; }
  25%  { opacity: 0.85; }
  100% { transform: translateY(-26px) scale(1.12); opacity: 0; }
}
@keyframes aocSparkFly {
  0%   { transform: translate(0, 0) scale(1); opacity: 0.95; }
  100% { transform: translate(var(--aoc-dx, 18px), -22px) scale(0.35); opacity: 0; }
}
@keyframes aocStitchFlow {
  from { stroke-dashoffset: 48; }
  to   { stroke-dashoffset: 0; }
}
@keyframes aocVesselTremor {
  0%, 76%, 100% { transform: translate(0, 0); }
  80% { transform: translate(-1.5px, 0.5px); }
  84% { transform: translate(1.5px, -0.5px); }
  88% { transform: translate(-1px, -1px); }
  92% { transform: translate(1px, 0.5px); }
}

/* 竖向三原素玻璃刻度管（黑箱朦胧液位 / 明牌浮现 25%-50% 黄金汞桥刻线） */
.aoc-gauges-rail {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  align-items: end;
}
.aoc-gauge-col {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
}
.aoc-gauge-tube {
  position: relative;
  width: 24px;
  height: 148px;
  border-radius: 999px;
  border: 1px solid var(--aoc-border-strong);
  background: rgba(12, 11, 18, 0.42);
  box-shadow: inset 0 2px 8px rgba(0, 0, 0, 0.45), var(--aoc-rim-highlight);
  overflow: hidden;
}
.aoc-gauge-liquid {
  position: absolute;
  left: 2px;
  right: 2px;
  bottom: 2px;
  border-radius: 999px;
  transition: height 360ms cubic-bezier(0.22, 1, 0.36, 1), filter 360ms ease;
}
/* 黑箱态下液面顶缘柔化朦胧，不显死板刻度感 */
[data-aoc-preview-mode="blackbox"] .aoc-gauge-liquid {
  filter: blur(1.5px);
  opacity: 0.82;
}
/* 明牌态专属：[25%, 50%] 黄金汞桥区间刻线带（仅在汞 M 管且 revealMode === 'open' 时显示） */
.aoc-gauge-golden-band {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 25%;
  height: 25%;
  border-top: 1px dashed var(--aoc-good);
  border-bottom: 1px dashed var(--aoc-good);
  background: rgba(110, 196, 144, 0.14);
  pointer-events: none;
}
```

---

## 二、四大行业「一底四壳」信息架构与槽位映射表

### 2.1 核心架构原则

- **底层算子零分叉**（`evaluateCraftingReaction` 保持统一）：
  - 槽位键名固定为：`primary`（槽 A，必填） / `secondary`（槽 B，必填） / `medium`（槽 C，选填） / `catalyst`（槽 D，选填）；
  - 同品质双材校验、史诗+管制提示、无图纸单件限制、五大反应算子、三月潮汐与 `checkBonus [-6, +5]` 裁剪逻辑 100% 共用。
- **表现壳层彻底分家**（新增 `DISCIPLINE_WORKSHOP_SHELLS` 权威字典，置于 `src/core/occultLexicon.js` 并导出供 `ui/` 与 `actionTextBuilder.js` 共用）：

### 2.2 四大行业全维度差异化映射总表（`4a` 须逐字严格对齐）

| 维度 | 炼金（`alchemy` · 智力） | 锻造（`forging` · 力量） | 烹饪（`cooking` · 精神） | 裁缝（`tailoring` · 敏捷） |
|---|---|---|---|---|
| **顶部图形徽标按钮** | 坩埚图标 `alchemy`（悬停气泡：`炼金 · 智力检定`） | 铁砧图标 `forging`（悬停气泡：`锻造 · 力量检定`） | 铜釜图标 `cooking`（悬停气泡：`烹饪 · 精神检定`） | 织机图标 `tailoring`（悬停气泡：`裁缝 · 敏捷检定`） |
| **中央舞台主视觉** | 发光流转、冒微光气泡的**炼金坩埚** | 余烬火星迸射、悬锻锤的**锻造铁砧** | 文火微光、飘缕缕炊烟的**秘法铜釜** | 绷着星纹绸缎、银针流光的**绣绷织机** |
| **炉况状态称谓** | `釜象`（例：`釜象 · 皎银霜辉`） | `砧火`（例：`砧火 · 绯红赤焰`） | `锅气`（例：`锅气 · 苍翠生辉`） | `梭韵`（例：`梭韵 · 琥珀暮霞`） |
| **四阶进度条 · 阶段 Ⅰ**（点开前道工位） | **`黑化`**（副标：`前道研炼` · 研钵图标） | **`熔坯`**（副标：`熔锭碎矿` · 熔炉图标） | **`备料`**（副标：`切配腌渍` · 厨刀图标） | **`理线`**（副标：`纺线熟制` · 纺锤图标） |
| **四阶进度条 · 阶段 Ⅱ**（聚焦主材槽 A） | **`白化`**（副标：`主材基液`） | **`锻打`**（副标：`定骨咬合` · 联动 A/B） | **`文火`**（副标：`主材入锅`） | **`剪裁`**（副标：`衣料立型` · 联动 A/B） |
| **四阶进度条 · 阶段 Ⅲ**（聚焦调和槽 B/C） | **`中化`**（副标：`辅材调和`） | **`淬火`**（副标：`冷却敛锋` · 聚焦 C） | **`融味`**（副标：`高汤调和`） | **`缀饰`**（副标：`丝线染合` · 聚焦 C） |
| **四阶进度条 · 阶段 Ⅳ**（聚焦催化槽 D） | **`黄化`**（副标：`引星结晶`） | **`铭纹`**（副标：`嵌晶点化`） | **`收汁`**（副标：`秘辛点睛`） | **`封边`**（副标：`绣饰赋纹`） |
| **前道工位抽屉标题** | `黑化研炼台（基础加工）` | `熔坯除杂炉（基础加工）` | `切配腌渍案（基础加工）` | `纺线熟制架（基础加工）` |
| **前道手法动词组**（复用 `PREPROCESS_METHODS`） | `研磨成粉` / `冷浸提露` / `煅烧取灰` | `熔炼粗锭` / `粉碎矿砂` | `切配出汁` / `慢熬高汤` | `刮皮熟制` / `纺线抽丝` |
| **槽位 A (`primary` · 必填)** | **主材基液**（定药体与基准品阶） | **器胚 / 刃身**（主材定骨与品阶） | **主食材**（菜肴主体与品阶） | **主布匹 / 魔皮**（衣料主体与品阶） |
| **槽位 B (`secondary` · 必填)** | **辅材药魂**（合炼配伍保品阶） | **护手 / 柄材骨架**（辅件咬合保品阶） | **配膳辅材**（风味衬底保品阶） | **里衬与骨撑**（辅材定型保品阶） |
| **槽位 C (`medium` · 选填)** | **中和灵媒**（柔汞桥接化冲突） | **淬火油 / 冷却液**（中和炉温防脆裂） | **提鲜高汤 / 佐料**（味觉调和融寒热） | **秘法丝线 / 染剂**（缝合调和顺气机） |
| **槽位 D (`catalyst` · 选填)** | **引星药引**（借星潮或镜像翻转） | **铭文 / 嵌晶**（引星点化赋器魂） | **星露秘辛**（引星调味点睛） | **星纹纽扣 / 封印绣饰**（引星点缀锁灵韵） |
| **目标造物输入框占位词** | `例：镜霜隐息露 / 赤月爆燃瓶` | `例：白极寒铁短刃 / 守望重盾` | `例：青月安神浓汤 / 祝圣金麦饼` | `例：银月敛息斗篷 / 暮光丝绒手套` |
| **主行动按钮文案** | `凝炼成器`（副注：填入输入框） | `锻打成器`（副注：填入输入框） | `起锅成肴`（副注：填入输入框） | `封针成衣`（副注：填入输入框） |
| **行动文本前道衔接词** | `，再入釜配伍` | `，再上砧锻合` | `，再入锅烹调` | `，再上绷织造` |
| **行动文本槽位前缀**（兼顾沉浸与协议识别） | `主材` / `副材` / `辅料中和` / `引星催化` | `器胚主材` / `骨架副材` / `淬火中和` / `铭文催化` | `主食材(主材)` / `配膳副材` / `高汤调和` / `秘辛点睛` | `主料(主材)` / `里衬副材` / `丝染调和` / `绣饰点缀` |
| **行动文本叙事行标题** | `釜中征兆与成器叙事方向` | `砧火征兆与成器叙事方向` | `锅气征兆与成肴叙事方向` | `梭影征兆与成衣叙事方向` |

> **关键兼容保障**：
> 1. 炼金（`alchemy`）的行动文本保持 `主材[...] + 副材[...] + 辅料中和[...]`、`，再入釜配伍` 与 `釜中征兆与成器叙事方向` 一字不改，确保现有 `tests/action_text_and_input.test.js` 与 `tests/e2e_workbench.spec.js` 正则断言 **100% 原样全绿**；
> 2. 锻造 / 烹饪 / 裁缝在行动文本槽位前缀中均显式保留 `主材` / `副材` 字样（如 `器胚主材[秘银(史诗)]×1 + 骨架副材[熔岩火岩(史诗)]×1`），确保原版角色卡 MVU 与正文 AI 在执行 `<生产制作协议>` 同品质双材核验与扣料结算时零歧义识别！

### 2.3 顶部「四阶工艺进度条（4-Stage Craft Stepper）」点亮与交互状态机

每个节点具备 3 种视觉态（单色 SVG 节点圆环 + 阶段双字短名）：
1. **点亮完成态（`.aoc-step-done`）**：
   - 阶段 Ⅰ（黑化/熔坯/备料/理线）：当任一槽位含 `preprocessMeta.applied === true` 时实心金色点亮；若玩家跳过可选前道直接投满主材，则显示为**虚线微光已越过态（`.aoc-step-skipped`）**，不阻塞后续进度连线；
   - 阶段 Ⅱ：当 `slots.primary` 已填入（锻造/裁缝为 `primary` 或 `secondary` 已填入）时点亮；
   - 阶段 Ⅲ：当 `slots.secondary` 已填入（且若有 `medium` 则双环满亮）时点亮；
   - 阶段 Ⅳ：当 `reaction.canProduce === true` 时点亮外圈可成器辉光，若同时填入了 `slots.catalyst` 则中心星芒满亮。
2. **当前聚焦态（`.aoc-step-active`）**：
   - 点击阶段 Ⅰ -> 平滑弹出/收起 **【前道工位浮现抽屉（Preprocess Popover/Drawer）】**；
   - 点击阶段 Ⅱ / Ⅲ / Ⅳ -> 自动将对应槽位设为 `state.pendingTargetSlot`（阶段 Ⅱ→`primary`，阶段 Ⅲ→若 `secondary` 空则 `secondary` 否则 `medium`，阶段 Ⅳ→`catalyst`），对应环绕晶格槽位高亮呼吸脉冲，此时**单击左侧背包任意素材格即刻飞入该槽**！

---

## 三、空间布局与抽屉/浮现交互图（桌面 `1280×800` + 手机 `390×844`）

### 3.1 常驻层 vs 浮现层（Popover / Drawer）切分清单（砍掉 >70% 常驻文字）

| 模块 | `v0.1.1` 旧态 | `v0.3` 新态归属 | 文字削减策略 |
|---|---|---|---|
| **行业切换** | 4 个带括号属性的长文字按钮 + 角色属性长串 | **常驻顶栏左侧**：4 枚 `36×36px` 精致图形徽标按钮 | 行业名、绑定属性与角色当前属性值/优势骰池建议统一移入**悬停/聚焦气泡 Tooltip**（及顶栏右侧一枚极简 `智力 16 · 优势` 胶囊） |
| **天时星历状态** | 顶栏 60+ 字超长地点与节气绿条 | **常驻顶栏中部**：1 枚紧凑星象胶囊（例：`星联在线 · 银月潮` 或离线紧凑下拉） | 点击胶囊弹出 **【天幕星历浮现卡（Sky Popover）】**，内含完整大陆海区路径、日期时段、三月月相潮汐强度与活跃天象星位 |
| **背包素材栏** | 296px 宽大文字卡（每张 3 行字 + 5 个操作按钮） | **桌面常驻左侧 `224px` 双列高颜值方形素材格**（手机端为底部上拉抽屉） | 每格仅展示 **44×44 原画缩略图/三原素徽章 + 素材名 + 右上品质色点/数量 `×N`**；星曜定性长句移至悬停浮卡；点选直接落入当前聚焦槽（悬停底部浮现单字微雕快捷栏 `研/Ⅰ/Ⅱ/Ⅲ/Ⅳ`） |
| **前道基础加工位** | 中栏顶部常驻大卡片 + 54 字教学文案 | **默认收起**，点击四阶进度条第 Ⅰ 阶或素材格 `研` 字图标呼出 **【前道工位浮现卡】** | 彻底删除 54 字教学段落；抽屉内仅保留原材→产物转换预览、手法芯片与 `[入主槽] [入副槽] [直发基础加工]` |
| **四槽反应釜** | 2×2 虚线表单框 + 每框 24 字说明语 | **环绕中央动效舞台四角排布的 4 枚半透明晶格槽（Satellite Crystal Slots）** | 空槽仅显示 `+ 器胚/刃身`（行业专属名）与 `必填/选填` 微标；满槽展示 36×36 缩略图/徽章 + 名称品质 + 一键清除 `×` |
| **黑箱/明牌与三原素** | 右栏 338px 满铺 4 张说明大卡片 | **常驻舞台右侧 `116px`（明牌态可扩展或配合抽屉）竖向三原素玻璃液位柱（S / M / L）** | 黑箱态仅显三根朦胧流动液柱 + 炉温细环 + 2~3 枚飘浮意象残片（**0 数字、0 教学长文**）；切明牌态后液柱浮现 `25%-50%` 黄金汞桥刻线、精确数值与顶部 `检定 +n` 徽章 |
| **炉况贴士、算子明细与行动文本预览** | 右栏底部常驻大段算子列表 + `<pre>` 代码框 | **底部单行半透明天象式微语贴士条（Bottom Whisper Bar）** + 按需上拉的 **【算子与行动文本抽屉（Inspector Drawer）】** | 底部常驻仅 1 句凝练炉况感官微语（如 *“银月垂照，釜中霜纹浑圆顺服”*）+ `[明细/文本 ▲]` 按钮 + `[凝炼成器]` 主按钮 |

---

### 3.2 桌面端 `1280×800` 空间线框图（弹窗尺寸 `1120×720` 偶数像素居中）

```text
+----------------------------------------------------------------------------------------------------------+
| [坩埚*][铁砧][铜釜][织机]  (< moon > 星联在线·银月潮 v)      [智力16·优势]  [闭眼 黑箱 | 睁眼 明牌] [曜] [×] |
+----------------------+--------------------------------------------------------------+--------------------+
| 常驻精简素材匣 (224) |                 中央神秘学互动工坊主舞台                      |  三原素液位柱(128) |
| [<search> 搜名/星曜] |                                                              |                    |
| [全部原料|仅星曜定性]|     (Ⅰ 黑化·研) ─── (Ⅱ 白化) ─── (Ⅲ 中化) ─── (Ⅳ 黄化)       |   [釜象: 皎银霜辉] |
| [全][材][植][野][凡] |                                                              |   ( 温润 · o─── )  |
| +--------+ +-------+ |   +------------------+                +------------------+   |                    |
| |  [图]  | | [汞徽]| |   | Ⅰ 主材基液 [必填]|                | Ⅱ 辅材药魂 [必填]|   |    硫S   汞M   盐L |
| | 稀有×2 | | 优良×4| |   | [图] 六角霜花    |       ..       | [图] 望他莲提露  |   |   +---+ +---+ +---+|
| |六角霜花| |山泉活水| |   |      优良 ×1 [×] |    .~    ~.    |      优良 ×1 [×] |   |   |   | |   | |   ||
| |[研ⅠⅡⅢⅣ]| |[研...]| |   +------------------+   /  (泡)  \   +------------------+   |   |   | |===| |   ||
| +--------+ +-------+ |                           | 秘仪坩埚|  <-- SVG+CSS 五态动效   |   |###| |@@@| |%%%|
| +--------+ +-------+ |        (能量导流细线) ---> \  ~~~~  /   (背景柔和主曜光晕层)  |   |###| |@@@| |%%%|
| |  [图]  | | [素徽]| |                            `~.__.~'                          |   +---+ +---+ +---+|
| | 优良×2 | | 普通×5| |   +------------------+                +------------------+   |   (明牌时浮现25-50%|
| | 望他莲 | | 精铁矿| |   | Ⅲ 中和灵媒 [选填]|                | Ⅳ 引星药引 [选填]|   |    汞桥刻线与读数) |
| +--------+ +-------+ |   | [汞] 山泉活水    |                |   + 点击择材引星 |   |                    |
| +--------+ +-------+ |   |      普通 ×1 [×] |                |                  |   |   [倒影]  [霜花]   |
| | [盐徽] | | [硫徽]| |   +------------------+                +------------------+   |   [宁静]           |
| | 稀有×2 | | 史诗×1| |                                                              |                    |
| |霜语兽骨| | 秘银  | |   [造物名: 镜霜隐息露        ] [优良 DC10 v] [×1] [ ]持图纸  |  (明牌态底部显:    |
| +--------+ +-------+ |   (若有降级/史诗管制，此处单行浮现琥珀/绯红微光警示胶囊)     |   检定加成 +4 /DC10)|
+----------------------+--------------------------------------------------------------+--------------------+
| <moon> 炉况微语：「釜中清液凝出薄如蝉翼的镜面霜纹，银月潮汐顺服」  [^ 算子与文本预览] [复制] [<spark> 凝炼成器] |
+----------------------------------------------------------------------------------------------------------+
  * 点击 (Ⅰ 黑化·研) 浮出【前道研炼浮现卡】；点击 (<moon> 星联在线) 浮出【天幕星历浮现卡】；
  * 点击 [^ 算子与文本预览] 自底部平滑滑出半高毛玻璃抽屉（展示触发算子明细 + 三段谜语全文 + <pre>行动文本）；
  * 若 #send_textarea 非空，点 [<spark> 凝炼成器] 在底栏上方原位展开【非空草稿防覆盖确认条（追加/替换/仅复制/取消）】。
```

---

### 3.3 手机窄屏 `390×844` 空间线框图（全屏零溢出，`transform: none`）

```text
+-----------------------------------------------+
| [坩][砧][釜][织]  (<moon>银月潮v) [黑箱|明牌][×]|  <-- 紧凑单行顶栏 (44px)
+-----------------------------------------------+
|  (Ⅰ黑化) ── (Ⅱ白化) ── (Ⅲ中化) ── (Ⅳ黄化)     |  <-- 四阶工艺横条 (38px，点Ⅰ开前道浮层)
+-----------------------------------------------+
|                                      硫 汞 盐 |
|            .~ ~ ~.                  +--+--+--+|
|          /  (泡泡) \                |  |==|  ||
|         |  秘仪坩埚 |  [皎银霜辉]   |##|@@|%%||  <-- 舞台(176px) + 右侧迷你三原素液柱(66px)同屏并排！
|          \  ~~~~~  /   [倒影][霜花] +--+--+--+|
|           `~.___.~'                 (明牌:+4) |
+-----------------------------------------------+
| +--------------------+ +--------------------+ |
| | Ⅰ 主材基液   [必填]| | Ⅱ 辅材药魂   [必填]| |  <-- 2×2 紧凑晶格槽（不再是 v0.1 单列超长滚屏！）
| | [图] 六角霜花 优×1 | | [图] 望他莲露 优×1 | |      每槽宽 ~180px、高 64px，零横向溢出
| +--------------------+ +--------------------+ |
| +--------------------+ +--------------------+ |
| | Ⅲ 中和灵媒   [选填]| | Ⅳ 引星药引   [选填]| |
| | [汞] 山泉活水 普×1 | |   + 点此从背包择材 | |
| +--------------------+ +--------------------+ |
+-----------------------------------------------+
| [镜霜隐息露         ] [优良DC10v] [×1] [ ]图纸|  <-- 单行紧凑目标条 (36px)
| (按需浮现单行品质降级 / 管制许可微光胶囊)     |
+-----------------------------------------------+
| <moon> 釜中清液凝出薄如蝉翼的镜面霜纹… [^明细]|  <-- 轻量微语条 (32px)
+-----------------------------------------------+
| [<drawer> 素材匣(14)]   [复制] [<spark>凝炼成器]|  <-- 底部常驻拇指操作栏 (48px)
+-----------------------------------------------+
  * 点槽位空位或点 [<drawer> 素材匣(14)] -> 自底部滑出 68vh 毛玻璃双列方形素材抽屉（选材后自动收起并落槽飞入）！
```

> **手机窄屏效率飞跃**：`v0.1.1` 在 `390×844` 下将 4 槽退化为单列长卡片 + 下方拼接整块预览区，玩家必须上下反复滚动近 `1400px`；`v0.3` 通过 `176px 舞台 + 右侧迷你液柱` 与 `2×2 紧凑晶格槽`，让手机首屏在 **`844px` 高度内一屏完整看清舞台、四阶、三原素液柱、四槽与生产按钮**，零纵向迷失、零横向溢出！

---

## 四、素材图鉴立绘联动 + 四系溯源矢量兜底 + 背包全显切换机制

### 4.1 跨 Mod 只读汲取《阿斯塔利亚 · 世界》图鉴原画 `imageUrl`

经核查兄弟仓公开运行时契约（只读探测 `window.top.AstariaWeather?.api?.domains?.getCatalog`）：
- 材料条目位于 `getCatalog('material')`（含 `.all` / `.materials` / `.plants`），字段带 `imageUrl: string`、`imageUrls: string[]`、`sourceCreature: string`；
- 植物与魔物条目位于 `getCatalog('creature')`（含 `.all` / `.plants`，植物带 `subkind === 'plant' || domain === 'plant' || Boolean(fields?.['植物分类'])`，魔物带 `domain === 'creature'`）及前向兼容 `getCatalog('plant')`。

#### `src/bridge/astariaProvider.js` 升级规则：
1. **三域合并只读提取（`readLiveCatalog(astariaApi)`）**：
   - 先以 `BUILTIN_OCCULT_CATALOG`（110 条基准档案）打底；
   - 依次只读拉取 `getCatalog('material')`、`getCatalog('plant')`、`getCatalog('creature')`：
     - 魔物条目（`domain === 'creature' && subkind !== 'plant'`）提取 `creatureImageMap.set(normalizeName(entry.name), cleanUrl)`；
     - 材料与植物条目调用 `convertLiveCatalogEntry(entry, creatureImageMap)` 合并覆盖同名内置条目（保留世界书最新定性与 `imageUrl`）；
   - 对内置 `creature_drop`（30 种魔物衍生素材，如 `蛇妖深海鳞`、`大雪熊冬绒`、`镜蝶彩鳞粉`），若其自身无独立材料配图，按 `sourceCreature` 或名称前缀匹配 `creatureImageMap`，安全继承对应魔物图鉴立绘作为缩略图！
2. **URL 白名单清洗（`sanitizeCatalogImageUrl(rawUrl)`）**：
   - 剥离首尾空白、引号与尖括号后，**必须严格匹配 `/^https?:\/\/[^\s"'<>]+$/i`**；拒绝任何 `javascript:`、`data:`、相对残缺路径，不合法一律置 `null`。
3. **`OccultMaterialProfileDTO` 扩展可选字段**：
   - `imageUrl: string | null`（默认 `null`，深度冻结兼容）。

---

### 4.2 零破图渲染架构与「硫 / 汞 / 盐 / 凡尘」四系矢量溯源徽章兜底

无论《阿斯塔利亚 · 世界》是否安装、图床外链是否超时失效、或玩家在剧情中脑洞出任何野生素材/常规铁矿，**100% 每一个素材格与晶格槽都拥有高辨识度图形锚点，绝不出现浏览器裂图图标**！

#### 4.2.1 四系溯源徽章判定纯函数（`resolveMaterialVisualEmblem(profile)`）

```js
function resolveMaterialVisualEmblem(profile) {
  if (!profile || profile.domain === 'plain') {
    return { key: 'emblemPlain', prima: 'plain', label: '素·凡尘原料', cssVar: '--aoc-prima-p' };
  }
  const tp = profile.triPrima || { sulfur: 0, mercury: 0, salt: 0 };
  const s = Number(tp.sulfur) || 0;
  const m = Number(tp.mercury) || 0;
  const l = Number(tp.salt) || 0;
  if (s + m + l <= 0.01) {
    return { key: 'emblemPlain', prima: 'plain', label: '素·凡尘原料', cssVar: '--aoc-prima-p' };
  }
  const heat = (profile.polarity && Number(profile.polarity.heat)) || 0;
  // 最高主原素优先；平局时按寒热极性决断（偏热归硫，偏寒归盐，中性归汞）
  if (s > m && s > l) {
    return { key: 'emblemSulfur', prima: 'sulfur', label: '硫·灼焰星晶', cssVar: '--aoc-prima-s' };
  }
  if (l > s && l > m) {
    return { key: 'emblemSalt', prima: 'salt', label: '盐·霜棱星砂', cssVar: '--aoc-prima-l' };
  }
  if (m > s && m > l) {
    return { key: 'emblemMercury', prima: 'mercury', label: '汞·流银液滴', cssVar: '--aoc-prima-m' };
  }
  if (s === l && s > m) {
    return heat >= 0
      ? { key: 'emblemSulfur', prima: 'sulfur', label: '硫·灼焰星晶', cssVar: '--aoc-prima-s' }
      : { key: 'emblemSalt', prima: 'salt', label: '盐·霜棱星砂', cssVar: '--aoc-prima-l' };
  }
  return { key: 'emblemMercury', prima: 'mercury', label: '汞·流银液滴', cssVar: '--aoc-prima-m' };
}
```

#### 4.2.2 四系专属内联 SVG 徽章造型规范（写入 `src/ui/icons.js`，`24×24` 视口）

1. **`emblemSulfur`（硫 · 灼焰星晶）**：外层八角星芒微框 + 内层锐利双棱火焰晶石与底部炼金硫十字横杠（配色吃 `--aoc-prima-s` 灼焰绯金 + 微光底衬）；
2. **`emblemMercury`（汞 · 流银液滴）**：饱满悬垂流银水滴主体 + 顶部新月冠弧与底部双层同心涟漪（配色吃 `--aoc-prima-m` 流银澄青）；
3. **`emblemSalt`（盐 · 霜棱星砂）**：精密六方对称冰棱晶簇 + 贯穿晶心的水平封存弦线（配色吃 `--aoc-prima-l` 霜棱紫银）；
4. **`emblemPlain`（素 · 凡尘原料）**：切角方胚原石与斜倚麦穗/粗麻纹理组合（配色吃 `--aoc-prima-p` 雾灰原石色）。

#### 4.2.3 双层静默降级缩略图 DOM 与捕获期事件委托（严禁内联 `onerror=`）

```html
<span class="aoc-thumb" data-aoc-prima="mercury">
  <!-- 底层永远渲染溯源 SVG 徽章作为即刻底图与破图兜底 -->
  <span class="aoc-thumb-emblem">{renderAocIcon(emblem.key, 20)}</span>
  <!-- 仅当 profile.imageUrl 合法时渲染上层原画 img；默认 opacity:0，加载成功淡入，失败彻底隐藏 -->
  <img class="aoc-thumb-img" src="https://..." alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" />
</span>
```
- **零 CSP 报错实现铁律**：绝不在 HTML 字符串中拼接 `onload="..."` 或 `onerror="..."` 内联脚本！在工作台根容器 `overlay` 上通过 **捕获阶段（`useCapture = true`）** 统一监听：
  - `overlay.addEventListener('load', (ev) => { if (ev.target.classList?.contains('aoc-thumb-img')) ev.target.classList.add('aoc-img-ready'); }, true);`
  - `overlay.addEventListener('error', (ev) => { if (ev.target.classList?.contains('aoc-thumb-img')) ev.target.classList.add('aoc-img-broken'); }, true);`
  （`.aoc-img-ready { opacity: 1; }`，`.aoc-img-broken { display: none !important; }`，外链超时或 404 时无缝显露底层的硫/汞/盐/凡尘矢量徽章，**0 Console Error、0 裂图框**）。

---

### 4.3 解决“背包已滤 22 杂物只剩 1 种”：轨道三（凡尘可制作原料）与双范围开关

#### 4.3.1 三轨识别漏斗升级（`src/core/itemMatcher.js`）

在保留「硬性杂物黑名单过滤」与「轨道一（名录）+ 轨道二（蓝灯星曜自解析）」完全不变的前提下，新增受控的 **轨道三（`matchSource: 'plain-material'`，`domain: 'plain'`）**：

1. **第一步：扩充非制作杂物硬过滤黑名单（无论开启何种模式一律拦截）**：
   - `DISQUALIFIED_TYPE_KEYWORDS` 保留现有武器/防具/饰品/货币/钥匙/信物/任务物品/证件/图纸/成品药水餐食，并补充：`地图|书信|信件|日记|笔记|书籍|古籍|杂物|垃圾|损坏|腐烂|发霉`；
   - `DISQUALIFIED_NAME_SUFFIXES` 补充：`地图|海图|信件|手札|日记|账本|徽章|勋章|戒指|项链|耳环|手镯|法袍|长袍|斗篷|披风|皮靴|布鞋|护手`（注：仅当 `type` 未显式声明为 `材料/素材/原料` 时按后缀拦截成品装备，且在前缀上拦截 `发霉的|腐烂的|破损的|废弃的`）。
2. **第二步：轨道一（世界书名录）与轨道二（蓝灯星曜描述自解）优先匹配**（逻辑 100% 保持现状）。
3. **第三步：轨道三——凡尘常规可制作原料正向分类器（仅当 `options?.includePlainMaterials === true` 时启用）**：
   - **命中条件 A（显式分类/类型字段命中）**：`rawItem.type` 或 `rawItem.category` 匹配 `/材料|素材|原料|原材|半成品|矿|金属|锭|石|晶|木|草|花|植|药|食|食材|肉|鱼|蔬|果|谷|麦|米|调料|香料|皮|革|毛|绒|羽|布|丝|线|纤维|骨|角|鳞|壳|液|水|油|粉|灰/`；
   - **命中条件 B（无类型字段的纯字典/文本背包词根命中）**：当 `type` 与 `category` 均为空时，`cleaned.baseName` 匹配常见生产原料词尾/词根：`/矿|矿石|铁|铜|锡|铅|银|金|钢|炭|煤|粗锭|木|木材|原木|木板|树枝|藤|竹|草|叶|花|根|果|籽|菇|菌|麦|米|面粉|豆|肉|鱼|虾|蟹|蛋|奶|油|盐|糖|蜜|香料|胡椒|薄荷|水|泉|露|冰|皮|毛皮|兽皮|皮革|毛|绒|羽|丝|线|麻|棉|布|绸|缎|骨|牙|角|鳞|壳|爪|筋|血|脂|蜡|粉|砂|灰|泥|黏土$/`；
   - **生成的凡尘档案 DTO（数学防伪造护栏）**：
     ```js
     {
       id: 'plain:' + baseName,
       domain: 'plain',
       name: baseName,
       aliases: [],
       category: String(rawItem.category || rawItem.type || '常规制作原料').trim(),
       requiresPreprocess: /原矿|矿石|原木|生皮|兽皮|草|花|麦|谷/.test(baseName + (rawItem.category || '')),
       preprocessForm: '精制' + baseName,
       gradeText: quality,
       gradeTiers: [quality],
       occultRaw: '素朴 · 凡尘常规胚料（未具星曜定性，供基础加工与常规配伍）',
       essenceHead: '凡尘',
       aspectKeywords: ['素朴成器'],
       stars: [],
       imageUrl: null,
       // 【核心数学护栏】：三原素严格置 0！
       // 杜绝 2~4 件纯普通铁矿/木材相加突破 S/M/L >= 0.5 而凭空伪造【三原素圆融】(+2) 神秘学加值！
       triPrima: { sulfur: 0, mercury: 0, salt: 0 },
       polarity: { heat: 0, order: 0 }
     }
     ```
   - **前道加工协同护栏（`src/core/preprocessEngine.js`）**：当 `itemEntry.profile.domain === 'plain'` 执行前道加工（如普通 `铁矿` → `铁矿粗锭`）时，正常生成转换后名称与 `preprocessMeta` 基础加工行动文本声明，但**保持 `triPrima: { sulfur: 0, mercury: 0, salt: 0 }` 与 `polarity: { heat: 0, order: 0 }` 不注入神秘学原素**，保证纯凡尘原料组合的 `checkBonus` 恒为客观的 `±0`（同时完全支持「1 件凡尘铁胚 + 2~3 件真正神秘学辅材/淬火液/嵌晶」进行混合附魔锻造！）。

#### 4.3.2 前端背包「全显 / 仅神秘学」轻量切换开关

- 左侧素材匣顶部搜索框下方设有一组极简双态拨片（持久化于 `aoc_prefs_v1.invScope`，**UI 默认值：`'all'` 显示全部可制作原料**）：
  - **`[全部原料 (N)]`**（调用 `scanInventoryForCrafting(statData, catalog, { includePlainMaterials: true })`）：展示名录 + 蓝灯野生 + 凡尘原料；
  - **`[仅星曜定性]`**（调用 `scanInventoryForCrafting(statData, catalog, { includePlainMaterials: false })`）：仅展示具有神秘学星曜定性的超凡素材；
- 下方分类微筛芯片同步支持：`全` / `材` / `植` / `野`（蓝灯野生） / `凡`（凡尘胚料，仅在 `全部原料` 态出现）。

---

## 五、交互数据流、模块改动清单与向后兼容契约

### 5.1 分文件职责与改动边界清单（供 `4a` 按图施工）

| 文件路径 | 改动性质 | 具体职责与接口要求 |
|---|---|---|
| `src/versioning.js` | 小幅更新 | `AOC_VERSION` 升至 `'0.3.0'`，`AOC_BUILD_META.specVersion` 升至 `'v0.3'`。 |
| `src/core/occultLexicon.js` | 扩展导出 | 1. `buildCatalogProfile` 支持透传可选 `imageUrl: raw.imageUrl \|\| null`；<br>2. 新增并导出 `DISCIPLINE_WORKSHOP_SHELLS`（完整承载第二章 2.2 表的四大行业四阶段名、四槽标题/提示、前道台名、炉况称谓、占位示例、按钮文案、行动文本槽位标签与叙事标题）；<br>3. 新增并导出 `resolveMaterialVisualEmblem(profile)` 四系溯源徽章纯函数。 |
| `src/core/itemMatcher.js` | 向后兼容扩展 | 1. `matchInventoryItem(rawItem, matcherIndex, options)`：当 `options` 未传或 `options.includePlainMaterials !== true` 时，行为与 `v0.1` **100% 字节级一致**（确保现有 `tests/inventory_and_matcher.test.js` 零修改全绿！）；当 `options.includePlainMaterials === true` 时启用轨道三 `buildPlainMaterialProfile`；<br>2. 导出 `isPlainCraftableMaterial`、`buildPlainMaterialProfile` 供新增单测直接覆盖。 |
| `src/core/preprocessEngine.js` | 2 行护栏微调 | `applyPreprocessTransform` 中若 `origProfile.domain === 'plain'`，保持 `triPrima: { sulfur: 0, mercury: 0, salt: 0 }` 与 `polarity: { heat: 0, order: 0 }`，其余名称转换与 `preprocessMeta` 完全不变。 |
| `src/core/reactionOperators.js` | 向后兼容扩展 | `collectSlotEntries(slots, disciplineId)` 根据 `DISCIPLINE_WORKSHOP_SHELLS[disciplineId]` 填充 `slotLabel`（炼金保持 `主材 / 副材 / 辅料中和 / 引星催化` 不变；锻造/烹饪/裁缝使用第二章 2.2 表对应行业标签）。算子与 `checkBonus` 数学逻辑**零改动**。 |
| `src/core/actionTextBuilder.js` | 行业措辞对齐 | `buildReactionActionText` 从 `DISCIPLINE_WORKSHOP_SHELLS[disc.id]` 读取前道衔接词（炼金：`，再入釜配伍`；锻造：`，再上砧锻合`；烹饪：`，再入锅烹调`；裁缝：`，再上绷织造`）与叙事行标题（炼金保持 `釜中征兆与成器叙事方向` 不变）。 |
| `src/bridge/hostBridge.js` | 默认偏好扩展 | `DEFAULT_AOC_PREFS` 默认 `theme: 'obsidian'`，新增 `invScope: 'all'`（`'all' \| 'occult'`），`loadAocPrefs` 做安全枚举校验。 |
| `src/bridge/astariaProvider.js` | 图鉴三域联动 | 新增 `sanitizeCatalogImageUrl`；升级 `readLiveCatalog` 同时只读扫描 `getCatalog('material')`、`getCatalog('plant')`、`getCatalog('creature')`，提取材料/植物 `imageUrl` 并为无独立配图的 `creature_drop` 关联 `sourceCreature` 立绘。 |
| `src/bridge/inventoryScanner.js` | 透传扫描选项 | `scanInventoryForCrafting(statData, catalog, options)` 将 `options` 透传给 `matchInventoryItem(raw, index, options)`，默认不传时保持原行为兼容旧单测；返回结构新增 `plainCount` 统计字段。 |
| `src/ui/icons.js` | 扩充单色 SVG | 新增四系溯源徽章（`emblemSulfur` / `emblemMercury` / `emblemSalt` / `emblemPlain`）、四阶节点与抽屉控制图标（`anvilHammer` / `ladle` / `needle` / `sliders` / `chevronUp` / `info`）。**高危防坑提醒**：`build.js:230` 的 `emojiRe = /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE0F}]/u` 同时拦截 `U+2600..U+27BF` 杂项符号（如星号符、月牙符、勾号符、警告符），`src/` 源码字符串中**严禁手敲任何此类 Unicode 装饰符**，一律调用 `renderAocIcon(...)` 渲染 `<svg>`！ |
| `src/ui/stageArt.js`（新增模块） | **新增纯矢量舞台** | 导出 `renderDisciplineStageSvg(disciplineId, stageState, reaction, composed)` 与 `resolveStageVisualState(reaction)`，渲染 4 行业 `240×240` 分层动态器具 SVG 与 4 条槽位能量导流线（需同步登记进 `build.js` 的 `MODULE_ORDER`，置于 `src/ui/icons.js` 之后）。 |
| `src/ui/styles.js` | **全面重构** | 落地第一章毛玻璃 Token、中央舞台与环绕四槽布局、竖向三原素玻璃液位管（含明牌 `[25%, 50%]` 黄金汞桥虚线带）、5 态 `@keyframes`、Popover/Drawer 动画、双列方形素材格与 `1280×800` / `390×844` 双视口响应式。 |
| `src/ui/craftingWorkbench.js` | **全面重构** | 落地主舞台 + 顶部图形行业徽标 + 四阶进度条 + 精简方形素材匣（点击选槽落料 + HTML5 Drag & Drop 拖放落槽 + 悬停微雕快捷栏）+ 竖向三原素液位柱 + 底部炉况微语条 + 三大按需浮现层（天幕星历卡 / 前道工位卡 / 算子与行动文本抽屉）+ 捕获期图片静默降级委托。 |

---

### 5.2 既有自动化测试与 E2E 选择器 100% 兼容契约（严禁破坏既有测试）

`4a` 重构 DOM 结构时，**必须在对应新组件上完整保留以下 `data-aoc-*` 语义钩子与关键可访问文本**，确保现有 `tests/*.test.js` 与 `tests/e2e_workbench.spec.js` 在不删改断言的前提下直接通过，并在此基础上新增 `v0.3` 专项测试：

1. **顶栏与悬浮入口**：
   - `#aoc-floating-launcher`、`#aoc-workbench-overlay.aoc-open`、`[data-aoc-role="workbench"]`；
   - `[data-aoc-role="sky-status"]`（在线态紧凑胶囊文本仍含 `星联在线` 与活跃月潮名如 `银月潮`；离线态含 `独立离线模式`）；
   - `[data-aoc-input="manual-sky"]`（离线态保持可直接 `.selectOption()`）；
   - 4 枚图形行业徽标按钮保持 `[data-aoc-action="set-discipline"][data-aoc-value="alchemy|forging|cooking|tailoring"]`；
   - 黑箱/明牌拨片保持 `[data-aoc-action="set-reveal"][data-aoc-value="blackbox|open"]`；
   - 窄屏打开素材匣按钮保持 `[data-aoc-action="open-drawer"]`，素材匣容器保持 `[data-aoc-section="inventory"]`（展开态 `.aoc-drawer-open`）。
2. **方形素材格（`.aoc-inv-card[data-aoc-item="<displayName>"]`）**：
   - 格内保留单字微雕快捷动作条（`[data-aoc-action="to-preprocess"]` 与 `[data-aoc-action="assign-slot"][data-aoc-slot="primary|secondary|medium|catalyst"]`），注意：**桌面端未悬停时仅可用 `opacity` 弱化（如 `opacity: 0.72 -> 1` 或常驻极简 18px 符文底条），严禁设为 `display: none` 或 `visibility: hidden`**，确保触屏点击与 Playwright 直接 `.click()` 100% 可点可达；
   - 蓝灯野生素材格内保留紧凑角标或辅助文本 `蓝灯自解`。
3. **前道工位浮现卡（`[data-aoc-section="preprocess"]`）**：
   - 当用户点击素材格的 `[data-aoc-action="to-preprocess"]` 或四阶进度条第 Ⅰ 阶时，自动设 `state.preprocessOpen = true` 浮现该卡片；
   - 内部保留 `[data-aoc-action="set-prep-method"][data-aoc-value="<id>"]`、`[data-aoc-action="commit-preprocess"][data-aoc-slot="primary|secondary"]`（提交后自动入槽并自动收起前道浮卡 `state.preprocessOpen = false`，保持舞台清爽！）与 `[data-aoc-action="produce-preprocess-only"]`。
4. **环绕四槽、目标栏与警示胶囊**：
   - 槽位容器 `[data-aoc-slot="primary|secondary|medium|catalyst"]`；
   - 目标名称输入框 `[data-aoc-input="target-name"]`、品质 `[data-aoc-input="target-quality"]`、数量 `[data-aoc-input="target-qty"]`、图纸复选框 `[data-aoc-input="blueprint"]`；
   - 警示胶囊 `[data-aoc-warning="same-quality"]`、`[data-aoc-warning="controlled"]`、`[data-aoc-warning="blueprint"]`。
5. **右侧竖向三原素液位区（`[data-aoc-section="preview"]`）**：
   - `blackbox` 态：包含无障碍微标题 `炉内黑箱感官视窗`、三根无数字液柱（标 `硫` / `汞` / `盐` 符号）与闪烁意象残片，**DOM 内严禁渲染任何 `DC ±n` 或 `检定 +n` 文本节点**；
   - `open` 态：包含微标题 `明牌算子与检定加值解析`、三根带刻度的竖向液柱（标 `硫 S` / `汞 M` / `盐 L` 与百分比读数 + `25%-50%` 黄金汞桥刻度带），以及高亮检定结果徽章（含 `原版基准 DC 保持不变` 与 `检定加成 +n / 检定减值 -n / 检定 ±0`）；冗长的逐条算子解释文字与 `<pre>` 行动文本收进底部 `[data-aoc-action="toggle-inspector"]` 呼出的 **【算子与行动文本抽屉】**。
6. **底栏生产出口与防覆盖确认条**：
   - 主生产按钮 `[data-aoc-action="produce"]`（显示行业专属文案如 `凝炼成器` / `锻打成器` / `起锅成肴` / `封针成衣`）；
   - 非空草稿确认条 `[data-aoc-role="overwrite-confirm"]` 及 `[data-aoc-action="confirm-append|confirm-replace|confirm-copy|confirm-cancel"]`。

---

### 5.3 `4a` 交付验收必过门禁清单

1. **`npm run build` 洁净通过**：`MODULE_ORDER` 纳入 `src/ui/stageArt.js`，打包 `0` 顶层符号冲突、`0` 彩色 Emoji、`0` 宿主写回 API、`0` `optimizeLegibility`。
2. **`npm test` 单元测试全绿（既有用例零删改 + 新增 `v0.3` 用例）**：
   - 新增断言覆盖：① 四大行业 `DISCIPLINE_WORKSHOP_SHELLS` 四阶段、四槽名与行动文本差异化输出；② `includePlainMaterials: true` 下普通铁矿/木材/布匹/食材被识别为 `domain: 'plain'` 且 `triPrima` 全 `0`（绝不伪造 `+2` 三原素圆融加值），而武器/货币/通行证/发霉杂物仍被精准拦截；③ `readLiveCatalog` 对 `material / plant / creature` 的 `imageUrl` 提取、非法 URL 清洗与 `resolveMaterialVisualEmblem` 四系徽章映射。
3. **Playwright 双视口（`1280×800` & `390×844`）无头 Chromium 实机验收全绿**：
   - 验证行业切换时中央 SVG 舞台、四阶进度条与四槽标题实时切换；
   - 验证有合法 `imageUrl` 时展示缩略图、传入失效 `https://invalid.invalid/404.png` 时静默回退至硫/汞/盐/凡尘 SVG 徽章且 **`0 Page Error` / `0 Console Error`**；
   - 验证桌面与手机窄屏均 **`scrollWidth <= clientWidth`（零横向溢出）**，且全流程前后 `stat_data` 深度严格相等（Deep-Equal 零篡改）。

---

### 5.4 窗口可拖拽 / 可缩放与设置面板补充规范（`v0.3.2`）

1. **桌面端（`innerWidth > 959`）窗口为自由浮窗**：
   - 标题栏 `.aoc-header` 整条可拖拽（`cursor: move`、`touch-action: none`、`user-select: none`）；指针位移超过 `4px` 阈值才进入拖拽态，因此**按钮上的单击语义完全不变**；
   - 拖拽结束后在标题栏捕获期吞掉紧随其后的 `click`（`stopPropagation + preventDefault`），杜绝「拖窗顺手切了行业 / 开了天幕浮卡」；
   - `select / input / textarea / [data-aoc-input]` 不参与拖拽，保留原生下拉与文本选择手势；
   - 右下角 `.aoc-resize-handle[data-aoc-role="resize-handle"]`（`26×26`，单色斜纹 SVG，`z-index: 12`）负责缩放，`cursor: nwse-resize`。
2. **几何与持久化**：
   - 浮窗态 `.aoc-shell.aoc-shell-floating` 使用 `position: absolute` + 整数像素 `left / top / width / height`（全部 `Math.round`），杜绝 WebView2 半像素发糊；
   - 最小尺寸 `860×560`，并按视口实时 `clamp`（`0 <= x <= vw - w`、`0 <= y <= vh - h`），永不溢出视口；
   - 位置与尺寸仅写入本机 `localStorage` 的 `aoc_prefs_v1.windowRect`（**零 `stat_data` 污染**），窗口 `resize` 时重新 `clamp`；设置面板「重置窗口」清空 `windowRect` 回到居中默认。
3. **手机窄屏（`<= 959px`）一律不浮窗**：拖拽与缩放整体禁用，`.aoc-resize-handle` 隐藏，保持全屏零溢出布局。
4. **设置面板新增项**：界面字号 `90%–130%`（`--aoc-font-scale`，存 `aoc_prefs_v1.fontScale`）、窗口重置入口、版本号卡与热更新渠道（详见 `docs/VERSIONING.md`）。
