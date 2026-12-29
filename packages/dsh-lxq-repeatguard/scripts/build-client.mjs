/**
 * 把客户端半打包成 dsh 客户端模块系统要求的单文件 bundle。
 *
 * 产物形态（契约见 @deepseek-ai/dsh-client-modules 的 ClientBundleRegistration）：
 *
 *   window.__ModuleLoader__.load({
 *     id: "<包名>",
 *     meta: () => ({ stylesheets: { ... } }),
 *     factory: function (require) { ... },
 *   });
 *
 * `id` 必须是包名；factory 的返回值就是该包的客户端模块导出，dsh 拿它当 cordis
 * 插件加载（认 name / inject / apply）。
 *
 * DSH 0.4 客户端模块由宿主统一管理样式生命周期：stylesheet 通过 `meta()` 暴露，
 * 不要由 factory 或插件 apply 直接插入 <style>。PANEL_CSS 由 tsc 从 src/panel.ts
 * 编译到 lib/panel.js，这里读取后内联进 meta() 的返回值。
 *
 * react 等平台基座模块由模块系统提供，必须外置——它们是运行时从 factory 的
 * require 参数里取的，不能打进 bundle。
 */

import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { PANEL_CSS } from '../lib/panel.js';

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));

await build({
  entryPoints: ['src/client.tsx'],
  outfile: 'lib/client.js',
  bundle: true,
  format: 'iife',
  globalName: '__dshClientBundle',
  platform: 'browser',
  target: 'es2022',
  jsx: 'automatic',
  external: ['react', 'react/jsx-runtime', 'react-dom', 'react-dom/client'],
  banner: {
    js: `window.__ModuleLoader__.load({ id: ${JSON.stringify(pkg.name)}, meta: () => ({ stylesheets: { 'lib/client.css': { text: () => ${JSON.stringify(PANEL_CSS)} } } }), factory: function (require) {`,
  },
  footer: { js: 'return __dshClientBundle; } });' },
});
