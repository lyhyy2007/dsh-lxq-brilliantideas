---
name: lxq-novelpull-source-analyze
description: 大肥鱼的小说库 · 书源规则分析：分析一个小说站点的列表、搜索、详情、目录与正文页面结构，按插件 DSL 生成书源规则 JSON，写入任务指定的 pending 文件等待用户预览保存。
---

# 大肥鱼的小说库 · 书源规则分析

当用户在书源管理里点击“AI 分析生成规则”时，插件会新建一个任务会话，给出：站点名称、站点网址、**规则必须写入的 pending 文件绝对路径**。你的任务是分析站点并写出一个符合下面 DSL 的 JSON 规则文件，插件会读取该文件并让用户确认保存。

## 工作流程

1. 访问站点网址，观察首页：`<title>`、书籍卡片、导航里的分类与排行入口、搜索表单（`<form action>` 与 `<input name>`）。
2. 打开一本示例书的三类页面：书籍详情页、章节目录页（若目录在详情页里则共用）、第一章正文页。确认编码（UTF-8/GBK 等）。
3. 选定 CSS 选择器（见 DSL），写好规则 JSON。
4. **用真实页面验证**：可以用 `node`/`pwsh` 脚本抓页面并测试选择器能命中；至少确认：
   - `search.url` 的查询 URL 能打开搜索结果页（若站点没有搜索表单，`search` 写 `null`）；
   - `list.item` 在首页/分类/搜索页能命中书籍卡片，`title`/`link` 有值；
   - `detail` 能取到书名、作者（可取时）、简介（可取时）与目录链接；
   - `catalog.item` 在目录页能命中章节、`title`/`link` 正确；
   - `chapter.content` 能取到正文段落。
5. 把最终规则写入任务给定的 **pending 文件绝对路径**（UTF-8、无 BOM 的 JSON）。写入成功后，最终答复简述规则要点和验证情况。
6. 若站点需要 JS 渲染正文、正文被加密脚本混淆、或遇到验证码/登录墙，请说明“该站点暂不支持自动规则”以及原因，并仍然把能确认的规则（或 `{"unsupported":true,"reason":"..."}`）写入 pending 文件。

## 编辑 / 完善规则模式（任务里给了“当前已有规则”时）

如果在任务消息里看到「当前已有规则」（JSON），说明用户在“编辑书源”或自动探测后要求用 AI 完善规则。这份规则可能来自自动探测，可能不完整或部分选择器已失效。

- 先在真实页面上逐项验证现有规则：列表卡片、详情页、目录、正文能否命中并取到内容。
- 在原有规则基础上修改：保留验证正确的字段，修正失效的选择器，补齐能获取到的字段（见下面“完整性检查清单”），生成一份新的完整规则写入 pending 文件（覆盖原有内容）。
- 不要编造站点没有的功能；确实取不到的字段留空，并在最终答复里列出“仍无法补全的字段”。
- 最终答复写清：改了哪些字段、验证结果、仍缺哪些字段。

## 完整性检查清单（规则要尽量与内置书源一样完整）

**格式与能力参考内置书源「无错书吧」**：书城首页（推荐/分类/排行/最新入库）、搜索书名与作者、书籍详情（书名/作者/简介/分类/状态/封面/最新章节）、完整章节目录、章节正文。自定义书源规则要用下面的 DSL 字段尽量提供同等能力（站点确实没有的功能留空并在答复中说明）。

无论新建还是编辑完善，都按下面清单检查并尽量填写；站点确实没有的保持空/null 并在答复中说明：

- `search.url`：站点有搜索时填写（含 `{{keyword}}`）。
- `categories`：首页/导航中的分类入口。
- `ranks`：首页/导航中的排行入口。
- `list`：`item`/`title`/`link` 必填；`cover`、`author`、`intro`、`category`、`status`、`nextPage` 能取到就填。
- `detail`：`title` 必填；`cover`、`author`、`intro`、`status`、`category`、`catalogLink` 能取到就填。
- `catalog`：`item`/`title`/`link`；有分页时填 `nextPage`。
- `chapter`：`title`、`content`。

插件会在规则预览和编辑界面自动列出这些缺失项，作为待补全提示。

## 规则 JSON DSL（version 1）

```json
{
  "name": "站点名称",
  "baseUrl": "https://www.example.com",
  "search": { "url": "https://www.example.com/search/?q={{keyword}}" },
  "categories": [
    { "name": "玄幻", "url": "/sort/1/1.html" },
    { "name": "仙侠", "url": "/sort/2/1.html" }
  ],
  "ranks": [
    { "name": "总点击榜", "url": "/rank/allvisit" }
  ],
  "list": {
    "item": "article.book-item",
    "title": "h2 a",
    "link": "h2 a@href",
    "cover": "img@src",
    "author": ".book-foot a",
    "intro": ".book-desc",
    "category": ".badge-accent",
    "status": ".book-foot .badge:last-child",
    "nextPage": "a[title=\"下一页\"]@href"
  },
  "detail": {
    "title": "h1.hero-title",
    "cover": "meta[property=\"og:image\"]@content",
    "author": ".hero-sub span:first-child",
    "intro": ".intro-box",
    "status": "",
    "category": "",
    "catalogLink": "a[href*=\"chapterlist\"]@href"
  },
  "catalog": {
    "item": "ul.chap-grid li",
    "title": "a",
    "link": "a@href",
    "nextPage": "a[title=\"下一页\"]@href"
  },
  "chapter": {
    "title": "h1",
    "content": "#booktxt"
  }
}
```

### 字段说明

- `baseUrl`：站点源（scheme + host），相对链接都相对它（以及当前页面 URL）解析。分类/排行 URL 可写相对路径。
- `search.url`：搜索地址模板，`{{keyword}}` 会被替换成 URL 编码后的关键词；没有搜索写 `null`。
- `categories` / `ranks`：书城页的分类标签与榜单入口，最多各 8 / 6 个；`url` 可为相对路径。可留空数组。
- `list.*`：用于首页推荐、分类页、榜单页、搜索页的**书籍卡片**解析。
  - `item`：每本书卡片的 CSS 选择器。
  - 各字段是“选择器表达式”，以 item 节点为根：
    - `"选择器"` → 取该节点（第一个匹配）的**文本**（折叠空白）。
    - `"选择器@属性"` → 取属性，如 `@href`、`@title`。
    - `"@属性"` → 取 item 节点自身的属性。
  - `title` / `link` 必填；`author` / `intro` / `category` / `status` 可为空字符串。
  - `cover`（可选）：封面图地址（表达式取 `@src` 或 `@data-src` 等）；没有封面可留空。
  - `nextPage`：取“下一页”链接（表达式要带 `@href`）；没有分页写 `""`。
- `detail.*`：书籍详情页（以整页为根）。
  - `title` 必填；`catalogLink` 取完整目录页链接（表达式带 `@href`；留空则把详情页当目录页）。
  - `author` / `intro` / `status` / `category` 取不到写空字符串。
  - `cover`（可选）：封面图地址；留空时插件会尝试页面的 `og:image` 元标签。
- `catalog.*`：章节目录（以整页为根）。
  - `item`：每个章节条目（`li`、`dd`、`div》 等容器；或本身是 `a` 的集合）。
  - `title` / `link` 是在 item 内的表达式；`item` 本身就是 `a` 时 `title` 写 `""`、`link` 写 `"@href"`。
  - `nextPage` 同上（分页目录）。
- `chapter.*`：章节正文页（以整页为根）。
  - `title`：章节标题选择器；`content`：正文容器选择器（正文的段落/换行会被拆成逐段文本）。

### CSS 选择器支持范围（插件内置引擎）

支持：标签、`#id`、`.class`、`[attr]`、`[attr=value]`、`[attr^=value]`、`[attr$=value]`、`[attr*=value]`、后代（空格）与子代（`>`）组合、逗号分组、`:first-child`、`:last-child`、`:nth-child(n)`、`:not(.x)`。
不支持：`:contains()`、JavaScript 渲染、XPath、`@media` 之类的复杂语法。

### 重要限制

- 插件只解析**服务端返回的明文 HTML**；正文靠 JS 动态渲染或加密脚本解密的站点（如无错书吧的目录/正文）不适用本 DSL，应明确说明不支持。
- 规则文件必须写到任务给出的 pending 路径；不要改插件的数据文件、不要写其他位置。
- 若某字段无法确定，宁可留空并在最终答复说明，也不要编造选择器。
