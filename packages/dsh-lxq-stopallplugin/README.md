# dsh-lxq-stopallplugin · 插件关停

「奇思妙想」组合包（`dsh-lxq-brilliantideas`）的附属插件：在「插件」页面（「我的」标签）工具栏的
「刷新」按钮左侧加一个 **停用插件** 按钮，一键关掉所有自己安装的第三方插件。

版本 1.4.3，适用 DSH `^0.4.0-rc.1`（已在 `0.4.0-rc.2` 验证）。版本号规则见仓库根目录的 `VERSIONING.md`。

## 功能

- 点击 **停用插件**：停用当前 profile 中所有**已安装、已启用、非官方**的插件
  （bundle）。官方内置与官方可选插件不受影响。
- 随后弹出 **重启提示**：显示已停用数量，开始 **6 秒倒计时**，提供
  **取消** 与 **确认** 按钮。
  - **确认** / 倒计时结束：停用「奇思妙想」组合包自身并重启 DeepSeek Harness。
  - **取消**（或 `Esc`）：停止倒计时，停用「奇思妙想」组合包自身，但不重启。
- 重启后所有第三方插件（包括本插件）都已停用；在「插件」页面重新打开开关即可恢复。
- 与壁纸引擎（`dsh-plugin-wallpaper-engine`）兼容：若停用前它的主题模式是「液态玻璃」，停用期间它把自己的
  `themeMode` 改写成深色/浅色时，会自动恢复为 `glass`，不会让重新启用后的侧边栏与上栏玻璃壁纸丢失。

更完整的使用说明见 [docs/DETAIL.md](docs/DETAIL.md)。

## 安装

本子包随 `dsh-lxq-brilliantideas`（奇思妙想）一起安装和启用，一般不需要单独安装。
在主包中它是 `cordis.patch.yml` 插入的独立条目 `dsh-lxq-stopallplugin` 之一。

在本地开发检出里，也可以把插件管理器（`plugin_manager` 的 `install_bundle`）
的 target 指向这个子包目录单独安装。单独安装时它作为一个独立的 bundle，
同样具备完整的停用与重启流程。

## 包内容

| 文件 | 说明 |
| --- | --- |
| `index.js` | Host 半部：在 `webServer` 上注册 `/lxq-stopall/*` 的 JSON 接口，调用 `pluginManager` 停用 bundle，并启动重启助手。 |
| `client.js` | Client 半部：单文件浏览器 bundle（`window.__ModuleLoader__.load`），注册 `shell.overlay`，把按钮插入 `[data-plugin-toolbar]` 并在弹窗中显示倒计时、取消与确认。 |
| `restart-helper.cjs` | 独立的 CommonJS 重启助手：等待宿主放行后结束旧进程并用原来的方式启动新的 DSH。 |
| `cordis.patch.yml` | 把 `dsh-lxq-stopallplugin` 插入 profile 的补丁。 |
| `locale/`、`icon.svg`、`docs/` | 插件管理页的标题、描述、图标与详情文档。 |

## Host 接口

三条接口都注册在 `dsh-host-webserver` 上，`kind: exact`，默认需要浏览器登录认证，
并且只接受同源 `POST`（桌面端由 `dsh-app://app` 同源转发层代理，会带上登录 cookie）。

| 路径 | 作用 |
| --- | --- |
| `POST /lxq-stopall/stop` | 停用除本插件所在 bundle 之外所有已启用、已安装的非官方 bundle，返回 `{ ok, stopped, failed, self }`。停用前后会保护壁纸引擎的 `settings.themeMode`（仅当原值为 `glass` 时，若被改写为 `light`/`dark` 则恢复为 `glass`）。 |
| `POST /lxq-stopall/stop-self` | 停用本插件所在的 bundle，返回 `{ ok, name, changed, application }`。 |
| `POST /lxq-stopall/restart` | 启动重启助手并返回 `202`；随后停用本插件所在的 bundle，再放行重启助手结束旧进程并重新启动 DSH。 |

停用逻辑与插件管理页的 bundle 开关一致：调用宿主 `pluginManager.setBundleEnabled(name, false)`，
即把该 bundle 从 profile 的 `dsh.profile.bundles` 中移除（插件依赖仍保留在
`dependencies` 里，只是不再启用）。

## 工作方式

1. 宿主「插件」页的工具栏没有为额外按钮提供插槽，因此 `client.js` 注册到
   `shell.overlay`，通过 `MutationObserver` 找到宿主标记的
   `[data-plugin-toolbar]`，在其第一个子节点前插入按钮容器（`order: -1`），
   视觉上位于「刷新」左侧；切到没有工具栏的标签时按钮随工具栏一起隐藏。
2. 为了在停用「奇思妙想」自身之后仍能完成弹窗流程，点击按钮时先停用其他
   全部第三方 bundle，把本插件所在的 bundle 留到「取消」或「确认／倒计时结束」
   时再停用。此时弹窗已经完成使命，客户端随 bundle 停用而卸载是预期行为。
3. 「确认」或倒计时结束时调用 `/lxq-stopall/restart`：Host 先拉起独立的
   `restart-helper.cjs` 并立刻响应 `202`，随后停用自身，再用一个 gate 文件
   放行助手。助手结束旧进程、等待端口释放，然后用原来的可执行文件与参数
   重新启动 DSH。
4. 壁纸引擎的玻璃主题在停用过程中可能触发它自己的「主题让路」逻辑，把
   `~/.dsh-wallpaper-engine/config.json` 的 `settings.themeMode` 从 `glass` 持久化为
   `light`/`dark`。`/lxq-stopall/stop` 会在停用前记住原值（仅当原值为 `glass`），停用后
   发现该字段被改写时恢复为 `glass`（保留其余内容；如果原值本来就是深色/浅色则不干预）。

## 开发自检

- 在本地开发用的是隔离 profile（从 web 模板复制），不影响用户当前的桌面 profile。
- `node --check index.js`、`node --check restart-helper.cjs`、`node --check client.js`
  可以检查语法。

## 许可

MIT，作者 lxq。属于 [dsh-lxq-brilliantideas](https://github.com/lyhyy2007/dsh-lxq-brilliantideas)
组合包的一部分。
