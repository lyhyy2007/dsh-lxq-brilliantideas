import type { Context } from '@deepseek-ai/cordis';
import { Config, type RepeatGuardConfigSchema } from './config.js';
export { Config };
/**
 * 函数式插件入口。ctx 为 cordis 上下文，config 是 loader 解析后的配置，
 * 注册的监听随插件卸载自动释放。
 * @param ctx - 宿主 cordis 上下文。
 * @param config - 本插件的配置；volatile 字段是稳定引用，取值要 `.get()`。
 */
export declare function apply(ctx: Context, config: RepeatGuardConfigSchema): void;
