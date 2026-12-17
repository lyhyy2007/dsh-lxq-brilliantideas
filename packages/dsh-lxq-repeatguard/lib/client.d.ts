/**
 * 客户端设置页：在设置窗口左侧加一项"废话打断"。
 *
 * 版式照着官方设置页来：顶部一行"左标题 + 右保存"，下面每项是一行
 * （左标题与描述、右控件），样式全部用 dsh 的设计令牌 `--dsw-*`，
 * 由本模块自己注入 `<style>`，与官方 feature（如 theme 的字号行）同款做法。
 *
 * 本文件由 scripts/build-client.mjs 用 esbuild 单独打包成单文件 bundle
 * （`lib/client.js`），不走 tsc 的 lib 输出。
 */
import type { Context } from '@deepseek-ai/cordis';
/** 注册设置页需要的服务；这两个是 cordis 服务名，不是包名。 */
export declare const inject: string[];
/**
 * 客户端插件入口。
 * @param ctx - 浏览器侧 cordis 上下文。
 */
export declare function apply(ctx: Context): void;
