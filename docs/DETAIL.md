# dsh-lxq-brilliantideas · 奇思妙想

一个组合包，囊括四个各自独立、可在插件页面自由开关的插件。

当前版本 1.1.0 适配 DSH 0.4.x（已在 DSH 0.4.0-rc.1 验证；要求 `^0.4.0-rc.1`）。

## 包含的四个插件

| 功能 | 新包名 | 作用 |
| --- | --- | --- |
| 带图提问 | `dsh-lxq-askimage` | 新增 `ask_user_question_image` 工具：问题卡片渲染 Markdown 详情，验证码或截图直接显示在问题里。 |
| 纯聊天 | `dsh-lxq-gocom` | 给新对话加一个网页式预设「纯聊天」：只对话和联网搜索，不执行命令、不改文件。 |
| 废话打断 | `dsh-lxq-repeatguard` | 拦截模型思考过程中的碎句复读（“唱歌”）：命中重复短句时打断本次生成并重新回答。 |
| 思考语言 | `dsh-lxq-thinkinglanguage` | 在设置页选择模型思考过程使用的语言：跟随系统，或固定为十种语言之一。 |

## 如何分别开关

打开 DSH 的「插件」页面，可以在列表里看到本组合包下的四行：
`dsh-lxq-askimage`、`dsh-lxq-gocom`、`dsh-lxq-repeatguard`、`dsh-lxq-thinkinglanguage`。

每一行都有独立开关，关闭其中一行只会停用该功能，另外三个继续工作；
也可以只启用其中一个。纯聊天在对话的预设选择器里显示为「纯聊天」；
思考语言的设置在「设置 → 思考语言」页面里；废话打断的复读计数在
「设置 → 废话打断」页面里调整。

## 目录结构

- `cordis.patch.yml`：组合包补丁，插入上述四个独立条目（其中「纯聊天」是内联的 Agent 预设行）。
- `packages/dsh-lxq-askimage/`：带图提问（宿主工具）。
- `packages/dsh-lxq-gocom/`：纯聊天（纯配置的预设行）。
- `packages/dsh-lxq-repeatguard/`：废话打断（宿主拦截逻辑 + 客户端设置页）。
- `packages/dsh-lxq-thinkinglanguage/`：思考语言（宿主提示注入 + 客户端设置页）。
