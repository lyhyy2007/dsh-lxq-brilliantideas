# dsh-lxq-gocom · 纯聊天

> 本包是组合包 `dsh-lxq-brilliantideas` 的组成部分「纯聊天」；也可以单独作为 bundle 安装。

给 DSH Go 加一个网页式的对话预设：**纯聊天**。选中它新建的对话只做两件事——聊天和联网搜索；没有终端、文件、计划、子代理等任何工具，不会执行命令，也不会改写任何文件。

## 装了什么

一个 Cordis bundle，补丁只有一行：插入 `@deepseek-ai/dsh-agent-preset` 声明（id `go-com`，显示名「纯聊天」，order 10）。预设里只挂：

| 行 | 作用 |
|---|---|
| `@deepseek-ai/dsh-persona` | 完整系统提示（`complete: true`），不注入工作区等运行时上下文 |
| `@deepseek-ai/dsh-time-context` | 让模型知道当前时间 |
| `@deepseek-ai/dsh-tool-web` | 联网搜索与网页抓取（唯一的工具） |
| `@deepseek-ai/dsh-compaction-basic` + `command-compact` | 长对话**自动**压缩、`/compact`（参数为本地模型调过，见下） |
| `@deepseek-ai/dsh-compaction-tool-result-pruner` | 超过 8k 字符的工具结果（网页抓取）只留头尾，省出上下文 |

刻意不挂：`tool-bash`、`tool-pwsh`、`tool-fs`、`tool-fs-search`、`tool-jobs`、`tool-schedule`、`tool-skill`、`skill-filesystem`、`tool-goal`、`plan-mode`、`delegation`、`tool-ask-user`、`tool-todo`、`present` 和插件管理工具。

## 压缩参数（为本地模型调过）

自动压缩和「标准」「PTC」模式跑的是同一个引擎，只是把参数调成适合本地小窗口模型的：

| 参数 | 值 | 原因 |
|---|---|---|
| `auto` | `true` | 显式打开两步式自动压缩（每次请求前的压力检查 + 溢出后的兜底恢复） |
| `thresholdRatio` | `0.45` | 上下文用到 45% 就开始压；默认 `0.8` 要八成满才动手 |
| `headroomTokens` | `8192` | 关键项。默认 `65536` 的余量等于整个 64k 窗口，32k/64k 的本地模型 `窗口 − 输出预留 − 余量` 算不出正数，该路由会**静默地永不压缩** |
| `retainRatio` | `0.16` | 压缩后保留最近 16% 的原文消息 |
| `maxTokens` | `4096` | 摘要请求的输出上限；默认值等于 `headroomTokens`，小模型会被撑爆 |

按 131k 窗口算，触发线约 5.9 万 token（默认配置约 5.7–6.1 万，取决于输出预留，所以大窗口体验基本不变）；64k 窗口约 2.9 万，32k 窗口约 1.5 万——后两种在默认配置下根本不会触发。

要让自动压缩真正生效，模型必须在适配器里声明 `contextWindow`（本地路由请确认该值等于模型真实窗口，别写虚高）。没声明时压缩引擎会警告一次 `no context capacity for <provider>/<model>` 然后跳过，不会报错中断对话。

## 怎么用

设置 → AI → Agent 预设，选「纯聊天」；或在空白对话里切换预设。已有对话保留创建时的预设，切换只影响之后新建的对话。

## 卸载

```sh
# 在 App 设置里移除，或：
# plugin_manager remove_bundle dsh-lxq-gocom
```

注意：profile 里装的是指向本目录的链接，删除本目录会让插件失效。
