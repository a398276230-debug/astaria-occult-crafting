# 版本号与热更新渠道

本项目的版本管理遵循《酒馆助手插件：版本号规范、红点提醒与热更新实战指南》。

## 版本规则

- `Major`：UI / 架构 / 配置不兼容升级。
- `Minor`：世界书、内置规则、提示词协议、变量结构或正则发生变化。
- `Patch`：仅前端脚本、样式、交互或 Bug 修复。
- `+dev`：开发快照；本项目按本地约定视为高于同号正式版、低于下一个 Patch。

当前构建：`v0.3.1`，规范基线：`v0.3`。

默认发布仓库：`a398276230-debug/astaria-occult-crafting`。

构建产物头部固定写入：

```js
// @version v0.3.1
```

## 设置页渠道

工作台 → 设置 → 版本与热更新，提供三种渠道：

1. **正式版**
   - 填写 GitHub `owner/repo`。
   - 优先读取 GitHub Tags API，失败时回退 `data.jsdelivr.com` 版本列表。
   - 只选择正式 Tag，排除预发布与 `+dev`。
2. **开发版**
   - 填写同一个 GitHub `owner/repo`。
   - 从 `fastly` / `cdn` / `testingcf` 依次读取 `@main/dist/astaria-occult-crafting.bundle.js`。
   - 不使用 `gcore` 拉取可变分支，避免脏缓存。
3. **自定义**
   - 填写 HTTPS JSON 清单地址，格式：

```json
{
  "version": "v0.3.2",
  "url": "https://your-host.example/astaria-occult-crafting.bundle.js",
  "notes": "本次更新说明"
}
```

仓库未配置时不会发起网络请求。成功检查缓存 5 分钟，失败缓存 15 秒；点击「检查更新」绕过缓存。

## 热更新安全边界

- 下载后必须通过：非 HTML、头部 `@version`、核心入口标记、版本与清单一致。
- 仅在同小版本安全更新时显示可更新状态；跨小版本仍可手动更新，但会提示兼容性风险。
- 本次会话热更新执行前会关闭工作台、销毁旧实例，并保留旧脚本正文用于失败回滚。
- 若宿主无法读取当前脚本正文，拒绝执行不可回滚的热更新。
- 离线内嵌 JSON 包**不会被自动改写**。会话热更新在刷新后恢复；永久更新需重新导入新版 JSON。
- URL 导入形态支持通过宿主脚本库 API 仅替换本仓库 `dist/*.bundle.js` 的不可变 Tag 地址；当前设置页以上述离线包安全提示为主。

## 发版清单

1. 按变更类型升级版本号。
2. 更新 `src/versioning.js` 与 `package.json`。
3. 运行 `npm run build && npm test && npm run test:e2e`。
4. 核对产物头部 `@version` 与内置 `AOC_VERSION` 一致。
5. 提交并创建同名 Git Tag（本项目默认禁止自动 push / tag，需作者明确执行）。
6. 若追踪 `@main`，推送后 purge jsDelivr 可变分支缓存。
