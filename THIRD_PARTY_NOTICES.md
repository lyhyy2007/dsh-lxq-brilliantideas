# 第三方声明

根目录的 [MIT License](LICENSE) 仅覆盖 `dsh-lxq-brilliantideas` 组合包本身及其原创集成代码。
以下子包包含第三方开源代码，其版权仍归各自原作者，并按各自的许可分发。

## dsh-lxq-repeatguard（废话打断）

- **上游项目**：[xiaozhuyuqing/dsh-repeat-guard](https://github.com/xiaozhuyuqing/dsh-repeat-guard)
- **上游作者 / 版权**：yuqing，`Copyright (c) 2026 yuqing`
- **核对的上游版本**：`package.json` v0.3.3，提交 [`dd485c4`](https://github.com/xiaozhuyuqing/dsh-repeat-guard/commit/dd485c4b3d65e2a50a48209b6eab2c7a711d5362)（2026-10-26）
- **许可**：MIT License。上游仓库的 `LICENSE` 与 `package.json` 均声明 MIT，二者一致。本组合包的子包 `LICENSE` 保留上游 MIT 许可全文及 `Copyright (c) 2026 yuqing` 版权行（仅将换行符统一为 LF）；子包 `package.json` 保留 `"license": "MIT"` 与 `"author": "yuqing"`。
- **修改说明**：`packages/dsh-lxq-repeatguard` 是上游的修改版。为并入本组合包，修改了包名与版本、插件行 id/name、设置命名空间及界面显示名称（“复读打断”→“废话打断”），调整了 DSH 版本兼容范围、依赖与打包元数据，将 LLM 类型声明迁移到 `@deepseek-ai/dsh-llm/types`，并改为通过 `meta().stylesheets` 管理客户端样式；新增中英文本地化文件，重新构建 `lib/`、重写文档。原始版权与许可声明保持不变。修改版的入口说明另见 [子包 README](packages/dsh-lxq-repeatguard/README.md)。

## dsh-lxq-thinkinglanguage（思考语言）

- **上游项目**：[qingmomo233/dsh-thinking-language](https://github.com/qingmomo233/dsh-thinking-language)
- **上游作者 / 版权**：qingmomo233 及上游贡献者；上游 `LICENSE` 文件未列出具体版权人。
- **核对的上游版本**：`package.json` v2.2.0，提交 [`7152a0c`](https://github.com/qingmomo233/dsh-thinking-language/commit/7152a0c06b32d60dda069eda6f1f86952e4c7575)（2026-12-29）
- **许可**：Apache License 2.0。本组合包的子包 `LICENSE` 与上游仓库的 `LICENSE` 逐字节一致，为带 BOM 的 UTF-16LE 编码完整 Apache License 2.0 文本。
- **许可元数据不一致的说明**：上游仓库的 `LICENSE` 文件是 Apache License 2.0 全文，由 qingmomo233 在提交 [`f65dc10`](https://github.com/qingmomo233/dsh-thinking-language/commit/f65dc10014933bf0874449a55ef27485cee13c79)（2026-08-16，提交信息为 `Add Apache-2.0 LICENSE`）中加入；但同一仓库的 `package.json` 自初始提交起一直写 `"license": "MIT"`，从未随之更新，上游仓库也没有 `NOTICE` 文件。本包以明确加入的 `LICENSE` 文件全文为准，沿用 Apache-2.0 分发，并在此如实披露上游元数据的冲突。若上游后续更新其许可声明，应以上游的正式说明为准。
- **修改说明**：`packages/dsh-lxq-thinkinglanguage` 是上游的修改版。为并入本组合包，修改了包名、插件行 id/name、设置命名空间及客户端模块标识，调整了版本、导出、打包文件列表、引擎兼容范围等元数据，重写并新增了中文文档与 `NOTICE`，并在被修改的 `lib/client.js`、`lib/index.js`、`lib/languages.js` 顶部添加了修改提示。1.1.0 已同步上游 2.2.0 针对 DSH 0.4.0-rc.1 的客户端兼容更新（`meta().stylesheets`、`@deepseek-ai/dsh-client-ui-primitives/client` 与客户端 `inject` 声明），保留本组合包的重命名与打包/文档修改；1.4.4 又移植了上游 2.2.0 新增的 `smoke-test.mjs`、`cordis-check.mjs` 与 `e2e-check.mjs`（按本地包名、模块 id 与设置命名空间适配，随子包发布），未收录只适用于 DSH ≤ 0.2.3 的 `scripts/patch-apiproxy.mjs`。其它功能逻辑与上游一致。完整修改声明见子包 [`NOTICE`](packages/dsh-lxq-thinkinglanguage/NOTICE)。

## dsh-lxq-askimage（带图提问）

该子包的代码权利归原作者所有；本组合包未对其附加其他开源许可。

## 再分发

再分发本组合包时，请将各子包的 `LICENSE`（以及 `packages/dsh-lxq-thinkinglanguage/NOTICE`）与对应子包一并保留，不要移除其中的版权、许可与修改声明。
