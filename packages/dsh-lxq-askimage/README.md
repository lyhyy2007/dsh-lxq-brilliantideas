# dsh-lxq-askimage（带图提问）

A DSH bundle that adds `ask_user_question_image`: the same structured question flow as `ask_user_question`,
but the question card renders the `detail` field as Markdown, so an image the user must see (captcha,
screenshot, chart) appears inside the question itself.

本包是组合包 `dsh-lxq-brilliantideas` 的组成部分「带图提问」。单独使用时，可用
`plugin_manager` 的 `install_bundle` 安装本目录。内置的 `ask_user_question` 保持可用；本工具是增量能力。

![icon](icon.svg)
