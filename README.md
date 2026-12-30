# dsh-lxq-brilliantideas · 奇思妙想

把四个 DSH 插件合并成一个组合包，并在插件页面为每个功能保留独立的开关。

GitHub 仓库：<https://github.com/lyhyy2007/dsh-lxq-brilliantideas>

> **DSH 兼容性**：当前 1.4.4 适配 DSH 0.4.x，已在 `0.4.0-rc.2` 实测；
> `engines.dsh` 为 `^0.4.0-rc.1`，同时接受 `0.4.0` 正式版。仍在使用 DSH 0.3.x 时请保留旧版 1.0.0。

### 1.4.4 更新（思考语言同步上游测试与文档）

- **思考语言**：对照上游 `dsh-thinking-language` 2.2.0（`7152a0c`）逐文件审查，运行时 `lib/` 与上游一致（仅保留本组合包的重命名与修改提示）；补入上游 2.2.0 新增的 `smoke-test.mjs`、`cordis-check.mjs` 与 `e2e-check.mjs`，按本地包名、模块 id 与设置命名空间适配后随子包发布，并在 `package.json` 增加 `test`、`test:smoke`、`test:cordis`、`test:e2e` 脚本。两套离线测试在 DSH `0.4.0-rc.2` 上全部通过。
- **思考语言文档**：修正生效说明——系统提示词在会话首次组装时求值，而逐步骤提醒会让已有会话也在下一步改用新选的语言（与实现一致）；补充应用内「添加插件」安装方式与测试运行说明；`dsh.compatibility.dshReleases` 补充 `0.4.0-rc.2: compatible`。
- 组合包与四个子包统一升至 **1.4.4**。

### 1.4.3 更新（简介完善与移除纯聊天）

- **带图提问**：简介不再只写验证码，补充了除验证码外的用途（截图确认、报错排查、设计稿与候选图挑选、图表与数据核对、模糊内容辨认、带图决策卡、多题一组、看图审批、看图指认等），并说明 `detail` 支持 GFM Markdown、本地图片可用 `{{image:...}}` 内联、支持选项与多选；工具描述同步更新。
- **其余子插件**：废话打断、插件关停、思考语言的简介（README 开头、插件页描述、`package.json` description）改为更简洁明了的表述；详细操作说明不变。
- **移除「纯聊天」**（`dsh-lxq-gocom`）：DSH 官方更新后已内置纯聊天预设，组合包不再提供该子包，剩余四个子插件。
- 组合包与四个子包统一升至 **1.4.3**。

### 1.4.2 更新（版本号规则与新图标）

- 新增 [VERSIONING.md](VERSIONING.md)：第二位数字与 DSH 大版本号一致（DSH `0.4.x` → `1.4.x`）；
  修复、完善或新增功能/插件只顺延最后一位；第一位由作者决定，一般只在重大改动时顺延。
- 按规则统一组合包与五个子包的版本为 **1.4.2**（更早的 1.1.x / 1.2.x 发布记录保留原编号）。
- 更换「奇思妙想」主图标：由提供的角色头像 PNG 自动描摹为透明底矢量 SVG（195×195、490 条路径，无嵌入位图）；
  生成脚本与描摹参数见 [tools/vectorize-icon.mjs](tools/vectorize-icon.mjs)。`packages/` 下子插件的图标不变。

### 1.2.1 更新（修复壁纸主题设置被改写）

- 修复点击「停用插件」后，壁纸引擎（`dsh-plugin-wallpaper-engine`）的「主题模式」可能被它自己保存成
  深色/浅色，重新启用后侧边栏与上栏的液态玻璃壁纸丢失的问题：停用前若壁纸引擎处于「液态玻璃」，
  停用后若该设置被改写，会自动恢复为液态玻璃；该保护只在原值为液态玻璃时生效，不会改变你主动选择的
  深色/浅色模式。
- 组合包与 `dsh-lxq-stopallplugin` 升至 1.2.1；其余子包版本保持 1.2.0。

### 1.2.0 更新（新增「插件关停」）

- 组合包与五个子包统一升至 1.2.0。
- 新增附属插件 **插件关停**（`dsh-lxq-stopallplugin`）：在「插件」页面（「我的」标签）
  工具栏「刷新」按钮左侧添加 **停用插件** 按钮。点击后停用当前 profile 中所有
  **已安装、已启用、非官方** 的插件，随后弹出 **6 秒倒计时** 的重启提示，提供
  **取消** 和 **确认**：
  - **确认** 或倒计时结束：连同「奇思妙想」组合包自身一起停用并重启 DeepSeek Harness
    （桌面端重新启动应用，Web 端按启动当前 profile 的命令行重新拉起）。
  - **取消**（或按 `Esc`）：停止倒计时，停用「奇思妙想」组合包自身，但不重启。
- 重启后所有第三方插件（包括「奇思妙想」自身）都处于停用状态，官方内置与官方可选插件
  不受影响；需要恢复时在「插件」页重新打开对应开关即可。
- 其余四个子包只同步版本号，不再有功能改动。

### 1.1.0 更新（DSH 0.4）

- 组合包与四个子包升至 1.1.0，统一声明 `engines.dsh: ^0.4.0-rc.1`。
- **纯聊天**：按新版内置 Chat 预设补齐 `tool-registry-native` 白名单（只允许 `web_search`、`web_fetch`）
  与可选目录上下文；压缩配置显式设置 `retainTail: true`，保留“最近原文消息留在摘要之后”的原有行为。
- **废话打断**：LLM 类型声明迁移到 `@deepseek-ai/dsh-llm/types`，客户端样式改由模块的
  `meta().stylesheets` 交给宿主管理，并按 DSH 0.4.0-rc.1 的类型重新构建。
- **思考语言**：同步上游 2.2.0 的 DSH 0.4 客户端适配（`meta().stylesheets`、
  `@deepseek-ai/dsh-client-ui-primitives/client` 与客户端 `inject` 声明），保留本组合包的重命名。

| 功能 | 子包（新包名） | 原名 | 说明 |
| --- | --- | --- | --- |
| 带图提问 | `dsh-lxq-askimage` | `@local/ask-with-image` | 新增 `ask_user_question_image` 工具：在问题卡片里直接显示图片，用于截图确认、报错排查、设计稿挑选、图表核对、模糊内容辨认、带图决策卡、多题一组、看图审批等，验证码只是其中一种。 |
| 废话打断 | `dsh-lxq-repeatguard` | [`dsh-repeat-guard`](https://github.com/xiaozhuyuqing/dsh-repeat-guard) | 模型思考时陷入碎片复读（“唱歌”）就自动打断，并提醒它直接调用工具或继续正事。 |
| 思考语言 | `dsh-lxq-thinkinglanguage` | [`dsh-thinking-language`](https://github.com/qingmomo233/dsh-thinking-language) | 设置模型思考过程使用的语言：跟随系统，或固定为十种语言之一。 |
| 插件关停 | `dsh-lxq-stopallplugin` | 新增 | 在「插件」页加一个「停用插件」按钮：一键停用全部第三方插件，并提示重启（6 秒倒计时，可取消）。 |

## 结构

这是一个标准的 DSH 组合包（bundle）：

```text
dsh-lxq-brilliantideas/
├─ package.json          # 主包，声明 dsh.bundle.patch 与四个子包依赖
├─ cordis.patch.yml      # 插入四行独立的宿主入口
├─ locale/               # 主包在插件页的标题、描述与详情
├─ docs/DETAIL.md        # 插件详情页
├─ icon.svg              # 主图标：角色头像的矢量描摹（生成脚本见 tools/vectorize-icon.mjs）
├─ VERSIONING.md         # 版本号规则
├─ tools/vectorize-icon.mjs # 把位图图标自动描摹成 SVG 的脚本
└─ packages/
   ├─ dsh-lxq-askimage/           # 带图提问（宿主工具）
   ├─ dsh-lxq-repeatguard/        # 废话打断（宿主 + 客户端设置页）
   ├─ dsh-lxq-stopallplugin/      # 插件关停（宿主接口 + 重启助手 + 客户端工具栏按钮与重启提示）
   └─ dsh-lxq-thinkinglanguage/   # 思考语言（宿主 + 客户端设置页）
```

## 版本号规则

版本号形如 `主.适.修订`（当前 `1.4.4`）：第二位与 DSH 的大版本号保持一致（DSH `0.4.x` → `1.4.x`），
只有适配 DSH 版本更新时才顺延第二位；修复、完善当前插件或新增功能/插件时只顺延最后一位（如
`1.1.1` → `1.1.2`）；第一位由作者决定，一般只在重大改动时顺延。完整规则、示例与历史编号说明见
[VERSIONING.md](VERSIONING.md)。

四个子包保留各自的 `package.json` 与 `cordis.patch.yml`，也可以单独安装；
主包通过 `file:` 依赖把它们囊括进来，由主包的 `cordis.patch.yml` 一次性
插入四个独立条目：带图提问、废话打断、插件关停、思考语言，都是可直接导入的宿主插件入口。
废话打断与思考语言各自带客户端设置页，插件关停带工具栏按钮与重启提示弹窗，
它们的客户端界面随对应宿主行一起停用或恢复；因此四个功能在插件页各有独立的开关。

## 分别开关四个插件

安装并启用 `dsh-lxq-brilliantideas` 后，打开 DSH 的「插件」页面。在列表里
可以看到来自本组合包的四行：

- `dsh-lxq-askimage` —— 带图提问
- `dsh-lxq-repeatguard` —— 废话打断
- `dsh-lxq-stopallplugin` —— 插件关停
- `dsh-lxq-thinkinglanguage` —— 思考语言

每一行都有自己的启用开关，互不影响：关掉其中任意一行，只是卸载这四行中
对应的宿主入口与（若有）它的客户端界面，其余三个照常工作；重新打开即可
恢复。也可以只留其中一个启用，其余三个关闭。

各功能的设置位置：

- **带图提问**：无需设置，启用后模型即可使用 `ask_user_question_image` 工具。
- **废话打断**：在「设置 → 废话打断」页面调整复读次数阈值（默认 3）。
- **思考语言**：在「设置 → 思考语言」页面选择语言（跟随系统或十种固定语言）。
- **插件关停**：无需设置；在「插件」页（「我的」标签）工具栏点击「停用插件」即可。
  点击后会停用所有已安装、已启用、非官方的插件并弹出重启提示（6 秒倒计时，取消／确认）。
  重启后「奇思妙想」自身也会停用，按钮随之消失，需要时在「插件」页重新启用即可。

## 安装

### 从 GitHub 安装（推荐）

在 DSH 中让 Agent 调用插件管理器，直接从 GitHub 仓库安装并启用：

```text
plugin_manager action=install_bundle target=github:lyhyy2007/dsh-lxq-brilliantideas
```

等价的完整 Git 地址是
`git+https://github.com/lyhyy2007/dsh-lxq-brilliantideas.git`。
安装由 pnpm 从 GitHub 拉取仓库，然后在「插件」页面确认
`dsh-lxq-brilliantideas` 组合包及其四行入口。

### 从本地目录安装（开发调试）

使用 DSH 的插件管理器安装本目录（`plugin_manager` 的 `install_bundle`，
target 写成 `file:<本目录绝对路径>`）。主包在 `package.json` 的
`dependencies` 中通过 `file:` 声明四个子包，安装时会一并装入。

也可以直接让 profile 的 `package.json` 依赖指向本目录后执行
`pnpm install`。若使用 `link:` 形式的依赖（pnpm 对本地目录的默认形式），
被链接包自身的依赖不会被 pnpm 安装，此时需要确保 profile 的
`node_modules` 顶层已能解析四个子包；推荐使用 `file:` 形式或让插件管理器
安装。

### 作为独立插件使用某个子包

四个子包也可以单独使用。在本地开发检出中，可以把 target 指向 `packages/`
下对应目录；GitHub 仓库按根组合包安装，不支持直接指定仓库内的子目录。
单独安装子包时，不要在 profile 中同时启用它和本组合包，否则同名入口会重复。

## 从旧插件迁移

旧的四个插件目录（`ask-with-image`、`dsh-go-com`、`dsh-repeat-guard`、
`dsh-thinking-language`）没有被改动。迁移到本组合包时：

1. 在 profile 的 `dsh.profile.bundles` 中移除旧的
   `@local/ask-with-image`、`@local/dsh-go-com`、`dsh-thinking-language`
   三项，加入 `dsh-lxq-brilliantideas`。其中 `@local/dsh-go-com`（纯聊天）已不再并入本组合包——
   DSH 官方更新后已内置纯聊天预设，停用这个旧插件即可。
2. 停用旧的独立插件，改用插件管理器从 GitHub 安装本组合包。
   仍需手工整理 profile 时，在 `dependencies` 中移除旧的三条 `link:` 依赖。
3. 若旧 profile 的 `cordis.patch.yml` 里有针对旧入口 id 的配置覆盖，
   把 id 与新包名对齐：`dsh-repeat-guard` → `dsh-lxq-repeatguard`，
   `thinking-language` → `dsh-lxq-thinkinglanguage`。例如：

   ```yaml
   - id: dsh-lxq-repeatguard
     name: dsh-lxq-repeatguard
     config:
       count: 3
   - id: dsh-lxq-thinkinglanguage
     name: dsh-lxq-thinkinglanguage
     config:
       language: zh-CN
   ```

## 许可

主包的组合与集成代码采用 MIT 许可（见 `LICENSE`），第三方来源、许可与修改声明汇总在
`THIRD_PARTY_NOTICES.md`。

- **带图提问**：代码权利归各自原作者。
- **废话打断**：基于 [xiaozhuyuqing/dsh-repeat-guard](https://github.com/xiaozhuyuqing/dsh-repeat-guard)
  修改，沿用上游 MIT 许可（Copyright (c) 2026 yuqing，见子包 `LICENSE`）。
- **思考语言**：基于 [qingmomo233/dsh-thinking-language](https://github.com/qingmomo233/dsh-thinking-language)
  修改。上游仓库的 `LICENSE` 文件是 Apache License 2.0 全文，本包据此沿用 Apache-2.0
  （见子包 `LICENSE` 与 `NOTICE`）；上游 `package.json` 中仍写 `"license": "MIT"`，与许可文件不一致，
  详见 `THIRD_PARTY_NOTICES.md`。
- **插件关停**：本组合包新增的附属插件，采用 MIT 许可，代码位于 `packages/dsh-lxq-stopallplugin/`。
