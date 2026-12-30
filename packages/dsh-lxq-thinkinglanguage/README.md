# dsh-lxq-thinkinglanguage · 思考语言

> 本包是组合包 `dsh-lxq-brilliantideas` 的组成部分「思考语言」；也可以单独作为 bundle 安装。

设置模型**思考过程（推理 / 链式思考）使用哪种语言**：跟随系统，或在简体中文、繁體中文、English、Русский、Français、Deutsch、Español、العربية、Português、日本語 十种语言中固定一种。只影响内部思考，不改变最终回答的语言。

## 功能

- **独立设置页** — 设置 → **思考语言** 是一个独立页面：左侧标题与说明，
  右侧一个下拉选择框，与内置「语言」行同款外观。
- **原生下拉框与主题** — 下拉弹层直接使用 Harness 的 `Menu` 原语，
  选中态、键盘操作、弹层配色及浅色 / 深色主题切换都由宿主提供；
  pill 复用内置行的 `--dsw-alias-*` token。
- **系统提示词注入** — 选择语言后，插件会向系统提示词注入一条指令，要求模型用该语言
  书写内部推理过程。选择「跟随系统（自动）」时，按以下顺序确定语言：
  设置 → 通用 → 语言里**明确选过**的界面语言 → 操作系统区域 → 英文。
  指令在每次组装提示词时求值，对新会话直接生效。
- **提醒注入** — 在每一步模型调用前追加 `app:thinking-language-reminder` 动态上下文，
  持续提醒模型使用所选语言思考；因此已存在的会话也会在下一步改用新选的语言。

设置存储于标准用户设置文档的 `dsh-lxq-thinkinglanguage` 命名空间，重启后仍保留。

> 注意：该设置只影响模型的内部思考/链式思考，**不会改变**给用户的最终回答语言。

> **DSH 兼容性**：已同步上游 2.2.0（`7152a0c`）的 DSH 0.4 客户端适配，声明 `engines.dsh: ^0.4.0-rc.1`，已在 `0.4.0-rc.1` 与 `0.4.0-rc.2` 验证；设置页样式由客户端模块的 `meta().stylesheets` 交给宿主统一安装与清理。

## 支持的语言

`auto`（跟随系统） · `zh-CN` 简体中文 · `zh-TW` 繁體中文 · `en` English ·
`ru` Русский · `fr` Français · `de` Deutsch · `es` Español · `ar` العربية ·
`pt` Português · `ja` 日本語

「自动」按语言标签逐级匹配：精确 id → 地区变体 → 语言代码。中文按地区判定：
`zh`、`zh-Hans`、`zh-CN` → 简体；`zh-Hant`、`zh-TW`、`zh-HK`、`zh-MO` → 繁体。
无法识别的语言才回退到英文（与界面语言插件的兜底一致）。

## 安装

推荐直接安装组合包 `dsh-lxq-brilliantideas`（本目录即其
`packages/dsh-lxq-thinkinglanguage`），然后在插件页面按需开关本行。

在 DeepSeek Harness 中安装组合包：侧栏「插件」→「添加插件」→ 输入
`github:lyhyy2007/dsh-lxq-brilliantideas`（与插件管理器的 `install_bundle` 等价）。
也可以把本目录作为独立 bundle 安装：使用应用内插件管理器安装本地目录，
或让 profile 的依赖指向本目录后执行 `pnpm install`。

> 本包基于上游 [qingmomo233/dsh-thinking-language](https://github.com/qingmomo233/dsh-thinking-language) 修改并改名：
> 包名、bundle 补丁中的行 id、
> 宿主与客户端入口 id、设置命名空间均为 `dsh-lxq-thinkinglanguage`。
> 若从旧版升级，请把旧的 `cordis.patch.yml` 覆盖项 id 改为 `dsh-lxq-thinkinglanguage`，
> 旧命名空间里的设置值不会自动迁移，需要在设置页重新选择一次。

## 使用方法

1. 打开**设置**（齿轮图标）→ 左侧导航中的**思考语言**。
2. 在该页选择语言（选择「跟随系统（自动）」即使用系统界面语言）。
3. 开启**新会话**——其思考过程将使用所选语言书写。

## 实现结构

| 部分 | 文件 | 作用 |
| --- | --- | --- |
| 纯逻辑核心 | `lib/languages.js` | 语言目录、系统语言标签匹配、指令与提醒文案 |
| 服务端入口 | `lib/index.js` | 注册 `dsh-lxq-thinkinglanguage` 设置命名空间、`app:thinking-language` 提示词小节（顺序 85）与 `app:thinking-language-reminder` 上下文（顺序 1000） |
| 浏览器端 | `lib/client.js` | 向 `settings.section` 槽注册独立的「思考语言」设置页；通过客户端设置作用域读写同一命名空间 |
| 插件元数据 | `locale/en.json`、`locale/zh.json` | 插件管理器的标题与说明（未启用插件时也会读取） |
| 插件图标 | `dshlatking.png` | 经 `exports["./icon"]` 暴露 |
| Bundle 补丁 | `cordis.patch.yml` | 把插件行插入组合后的配置树（行 id/name 均为 `dsh-lxq-thinkinglanguage`） |
| 冒烟与不变量测试 | `smoke-test.mjs` | 离线验证宿主提示注入、语言解析、设置读写、schema 与客户端包/样式的约定 |
| Cordis 集成测试 | `cordis-check.mjs` | 在真实 `@deepseek-ai/cordis` 容器中验证注入、写入即时生效与卸载清理 |
| 端到端检查（可选） | `e2e-check.mjs` | 对运行中的 `dsh web` 实例验证选中语言后模型思考语言切换；会真实调用模型 |

插件在缺少某个服务或依赖时**降级**而不是整体失效：没有 `systemPrompt` 时设置命名空间仍可用；
没有设置通道时跳过设置页并记录一次警告；没有 `locale` 服务时设置页使用内置文案；
设置文档被改坏时视为 `auto` 且不覆盖用户数据；无法识别的系统语言回退英文。

## 测试

离线测试需要先安装开发依赖（`@deepseek-ai/cordis` 与 `@deepseek-ai/schemastery`）：

```sh
npm install
node smoke-test.mjs
node cordis-check.mjs
# 或一次运行：npm test
```

这两套测试来自上游 2.2.0，已按本地包名、模块 id 与设置命名空间适配；当前版本在
DSH 0.4.0-rc.2 上全部通过。`e2e-check.mjs` 是可选的手动端到端检查，需要一个运行中的
`dsh web` 实例（默认 `http://127.0.0.1:3399`，可用环境变量 `DSH_E2E_URL` 指定），
会真实调用模型并消耗额度。

## 许可与来源

本包基于 [qingmomo233/dsh-thinking-language](https://github.com/qingmomo233/dsh-thinking-language) 修改，
沿用上游的 **Apache License 2.0**，许可全文见本目录 `LICENSE`；版权归上游作者 qingmomo233
及贡献者所有。本包的修改声明见 [`NOTICE`](NOTICE)，第三方声明汇总见组合包根目录的
`THIRD_PARTY_NOTICES.md`。

> **关于上游许可元数据**：上游仓库的 `LICENSE` 文件是 Apache License 2.0 全文（由
> qingmomo233 在 2026-08-16 的提交 `f65dc10` 中加入），但上游 `package.json` 中仍写着
> `"license": "MIT"`，两者不一致。本包以明确加入的 `LICENSE` 全文为准采用 Apache-2.0，
> 并在此如实说明该差异；若上游后续给出正式澄清，应以上游说明为准。

相对上游（核对最新版本 v2.2.0，提交 `7152a0c`）的修改：修改了包名、插件行 id/name、
设置命名空间与客户端入口标识，调整了版本、导出、打包文件列表与引擎兼容范围等元数据，
重写并新增了中文文档与 `NOTICE`，并在被修改的 `lib/client.js`、`lib/index.js`、
`lib/languages.js` 顶部添加了修改提示。v1.1.0 已包含上游 2.2.0 的 DSH 0.4.0-rc.1 兼容更新
（`meta().stylesheets`、`@deepseek-ai/dsh-client-ui-primitives/client` 与客户端 `inject`），
仅保留本组合包的重命名与打包/文档修改；1.4.4 又移植了上游 2.2.0 新增的
`smoke-test.mjs`、`cordis-check.mjs` 与 `e2e-check.mjs`（按本地命名适配）。
未收录只适用于 DSH ≤ 0.2.3 的 `scripts/patch-apiproxy.mjs`，以及上游专属的
`CHANGELOG.md`、`README.en.md`。详见 [`NOTICE`](NOTICE)。
