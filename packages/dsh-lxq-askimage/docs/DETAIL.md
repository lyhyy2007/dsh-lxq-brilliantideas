# 带图提问

问题卡片可以直接显示图片：`ask_user_question_image` 工具把 Markdown 详情（`detail`）原样交给 `ctx.userQuestions.ask`，用户问题卡片用 MarkdownText 渲染该字段，因此 `![描述](图片地址)` 会出现在需要用户回答的问题里。

内置的 `ask_user_question` 工具在转发前会丢弃 `detail`，本插件补上了这条通路。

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

- `detail` 支持 GFM Markdown，图片地址可以是 http(s) URL 或 data: URI。
- 返回结果与 `ask_user_question` 完全一致：每题 `id` + `selected`（+ 可选的 `custom`）。
- 图片能否显示取决于客户端 MarkdownText 的内容策略；不渲染时以纯文本给出链接。
