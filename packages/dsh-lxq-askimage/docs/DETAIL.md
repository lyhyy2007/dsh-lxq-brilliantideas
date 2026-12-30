# 带图提问

问题卡片可以直接显示图片：`ask_user_question_image` 工具把 Markdown 详情（`detail`）交给 `ctx.userQuestions.ask`，
用户问题卡片用 MarkdownText 渲染该字段，因此 `![描述](图片地址)` 会出现在需要用户回答的问题里。

内置的 `ask_user_question` 工具在转发前会丢弃 `detail`，本插件补上了这条通路。

## 除了验证码，还能用来干什么

这个工具的本质是「带视觉上下文的微型表单」：凡是答案取决于用户眼前这张图的问题，都能用它一次问清。
验证码只是「看图填一行字」，下面这些更常见：

| 场景 | 怎么用 |
| --- | --- |
| 截图确认 | 把当前界面、排版或渲染结果截下来放进题目，让用户选「就这样 / 哪里不对」。 |
| 报错与现场排查 | 弹窗报错、终端红字、桌面截图嵌进卡片，让用户确认是哪一个报错、是否授权继续。 |
| 设计稿与候选图挑选 | 一次嵌多张候选图，配单选或多选让用户挑定稿；适合角色立绘、UI 图标、光影预览图。 |
| 图表与数据核对 | 把生成的统计图、对比图放进卡片，问口径、趋势或要保留哪些指标。 |
| 模糊内容辨认 | 手写、反光照片、名片、单据、残缺文字，连同原图一起问，用户可直接在 `custom` 里补全。 |
| 带图决策卡 | `detail` 放图 + Markdown 表格列权衡，`options` 给备选方案并带一句话说明，一次完成「看图 → 选方案」。 |
| 多题一组 | 例如三张图各自选一个配色：三题各带一张图，一次提交。 |
| 看图审批 | 生成的海报、PPT 页、改完的文档截图先让用户过目，再决定继续或返工。 |
| 看图指认/标注问答 | 图片配逐项列表（「①字体 ②间距 ③颜色 哪项要改」），用户逐项回答。 |
| 需要看图的交互题 | 点选文字、滑块拼图、九宫格选图这类需要用户看图的题目也能塞进同一张问题卡。 |

## 用法

```json
{
  "questions": [
    {
      "id": "captcha",
      "question": "请输入验证码",
      "detail": "![验证码](https://example.com/captcha.png)",
      "options": [{ "label": "看不清，换一张" }]
    }
  ]
}
```

带图决策卡示例（图片 + 选项 + 多选）：

```json
{
  "questions": [
    {
      "id": "style",
      "header": "配色定稿",
      "question": "这两版里选哪一版？",
      "detail": "![版本A](C:/temp/a.png)\n\n| 版本 | 优点 | 代价 |\n| --- | --- | --- |\n| A | 对比强 | 偏艳 |\n| B | 柔和 | 层次弱 |",
      "multi_select": false,
      "options": [
        { "label": "版本 A（Recommended）", "description": "对比强，更适合深色主题。" },
        { "label": "版本 B", "description": "更柔和，但层次感偏弱。" },
        { "label": "都不满意，我再描述" }
      ]
    }
  ]
}
```

本地图片请用 `{{image:<绝对路径>}}` 内联：

```json
{
  "questions": [
    {
      "id": "shot",
      "question": "这张截图里是哪一项出了问题？",
      "detail": "![截图]({{image:C:/temp/shot.png}})\n\n- ① 顶部标题\n- ② 表格列宽\n- ③ 底部按钮",
      "options": [
        { "label": "① 顶部标题" },
        { "label": "② 表格列宽" },
        { "label": "③ 底部按钮" }
      ]
    }
  ]
}
```

### 字段

- `detail` 支持 GFM Markdown（表格、列表、链接、代码块），图片地址可以是 `http(s)` URL、`data:` URI，或用 `{{image:<绝对路径>}}` 让插件把本地图片读成内联 data URI。
- 每题可带 `header`、`options`（`label` + 一句话 `description`，推荐项排第一并标注 Recommended）、`multi_select`；不填 `options` 时用户可自由输入。
- 一次可问多题，每题的 `detail` 各自带图。
- 返回结果与 `ask_user_question` 一致：每题 `id` + `selected`（+ 可选的 `custom`）。

### 注意

- 本地图片只有 `.jpg/.jpeg` 会按 `image/jpeg` 内联，其余一律按 `image/png` 处理；webp、gif 可能因 MIME 标错而显示异常，建议用 PNG/JPEG。
- `{{image:...}}` 读不到文件时会静默替换为空字符串、不报错；请用绝对路径并确保有读取权限。
- 图片能否显示取决于客户端 MarkdownText 的内容策略；不渲染时以纯文本给出链接。
