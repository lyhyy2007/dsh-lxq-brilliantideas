# dsh-lxq-gocom · 纯聊天

> 本包是组合包 `dsh-lxq-brilliantideas` 的组成部分「纯聊天」；也可以单独作为 bundle 安装。

给 DSH Go 加一个网页式的对话预设：**纯聊天**。选中它新建的对话只做两件事——聊天和联网搜索；没有终端、文件、计划、子代理等任何工具，不会执行命令，也不会改写任何文件。

## 装了什么

一个 Cordis bundle，补丁只有一行：插入 `@deepseek-ai/dsh-agent-preset` 声明（id `go-com`，显示名「纯聊天」，order 10）。预设里挂载：

| 行 | 作用 |
|---|---|
| `@deepseek-ai/dsh-persona` | 完整系统提示（`complete: true`），不注入工作区等运行时上下文 |
| `@deepseek-ai/dsh-working-directory-context` | `required: false`，配合人设的 `includeRuntimeContext: false` 省略工作目录行 |
| `@deepseek-ai/dsh-time-context` | 让模型知道当前时间 |
| `@deepseek-ai/dsh-tool-registry-native` | 原生工具白名单，只放行 `web_search`、`web_fetch` |
| `@deepseek-ai/dsh-tool-web` | 联网搜索与网页抓取（仅有的工具） |
| `@deepseek-ai/dsh-compaction-basic` + `command-compact` | 长对话**自动**压缩、`/compact`（参数为本地模型调过，见下） |
| `@deepseek-ai/dsh-compaction-tool-result-pruner` | 超过 8k 字符的工具结果（网页抓取）只留头尾，省出上下文 |

刻意不挂：`tool-bash`、`tool-pwsh`、`tool-fs`、`tool-fs-search`、`tool-jobs`、`tool-schedule`、`tool-skill`、`skill-filesystem`、`tool-goal`、`plan-mode`、`delegation`、`tool-ask-user`、`tool-todo`、`present` 和插件管理工具。即便外层组合启用了这些插件，预设自己的原生工具注册表白名单也只暴露两个 Web 工具。

## 压缩参数（为本地模型调过，适配 DSH 0.4）

自动压缩和「标准」「PTC」模式跑的是同一个引擎，只是把参数调成适合本地小窗口模型的：

| 参数 | 值 | 原因 |
|---|---|---|
| `auto` | `true` | 显式打开两步式自动压缩（每次请求前的压力检查 + 溢出后的兜底恢复） |
| `thresholdRatio` | `0.45` | 上下文用到 45% 就开始压；DSH 0.4 默认 `0.9`，要等到很晚才动手 |
| `headroomTokens` | `8192` | DSH 0.4 的压力线为 `floor(min(W × thresholdRatio, W − headroomTokens))`，不再额外扣请求输出上限。默认余量 `32768` 在 32k 窗口上根本算不出正阈值；这里保留 8k，模型窗口须大于 8192 |
| `retainTail` | `true` | DSH 0.4 默认把近期对话引用进摘要；显式设为 `true` 才保留旧行为——把原文尾部消息留在检查点之后 |
| `retainRatio` | `0.16` | 开启 `retainTail` 时，压缩后保留最近 16% 的原文消息 |
| `maxTokens` | `4096` | 摘要请求的输出上限；默认跟随 `headroomTokens`，小模型会被撑爆。DSH 0.4 默认 `minSummaryTokens = min(16384, maxTokens)`，即 4096；8k 余量在触发线之上留出的输出空间不少于 4096，满足校验 |

按 131k 窗口算，触发线约 5.9 万 token；64k 窗口约 2.9 万，32k 窗口约 1.5 万。DSH 0.4 默认配置（`0.9` / `32768`）下，32k 窗口余量等于整个窗口而无法启用自动压缩，64k 窗口也要到约 3.3 万 token 才开始，所以仍保留这组小窗口参数。

要让自动压缩真正生效，模型必须在适配器里声明 `contextWindow`（本地路由请确认该值等于模型真实窗口，别写虚高）。没声明时压缩引擎会警告一次 `no context capacity for <provider>/<model>` 然后跳过，不会报错中断对话。

## 怎么用

设置 → AI → Agent 预设，选「纯聊天」；或在空白对话里切换预设。已有对话保留创建时的预设，切换只影响之后新建的对话。

## 卸载

```sh
# 在 App 设置里移除，或：
# plugin_manager remove_bundle dsh-lxq-gocom
```

注意：profile 里装的是指向本目录的链接，删除本目录会让插件失效。
