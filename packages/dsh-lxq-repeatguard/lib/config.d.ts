/**
 * 插件配置：拦截短句表、连续命中阈值、行内重复检测、续跑注入的正文与摘要，
 * 外加一个运行时计数。
 *
 * dsh 0.1.7 起，配置就是插件自己的 entry Config——标记 `.volatile()` 的字段由宿主
 * 的设置表单读写，写回的是 profile 的 cordis patch。宿主侧不再注册命名空间，
 * 而是持有这些稳定引用，需要时 `.get()` 现取，所以改完立即生效，不用重启。
 *
 * 计数也寄在同一份配置里：宿主侧每次掐断写一次，客户端读同一个值、清零就是把它
 * 写成 0。插件加载时先把它归零，所以口径是"自本次启动或上次清零以来"。
 */
import type { Context } from '@deepseek-ai/cordis';
import z from '@deepseek-ai/schemastery';
/**
 * profile 里本插件的条目 id。设置表单按它定位配置，宿主写回也要用它，
 * 所以必须与 cordis.patch.yml 里的 `id` 逐字一致。
 */
export declare const ENTRY_ID = "dsh-lxq-repeatguard";
/** 默认的拦截短句表，标点照原样写。 */
export declare const DEFAULT_FRAGMENTS: readonly string[];
/** 默认阈值：1 表示发现即拦。 */
export declare const DEFAULT_THRESHOLD = 1;
/** 默认关闭行内重复检测：只认独占一行的整句。 */
export declare const DEFAULT_INLINE_REPEAT = false;
/** 默认的续跑指令正文，截断后推给模型。 */
export declare const DEFAULT_RESUME_TEXT = "\u4E0A\u4E00\u6BB5\u601D\u8003\u56E0\u8F93\u51FA\u77ED\u53E5\u5DF2\u88AB\u622A\u65AD\uFF0C\u8BF7\u8FDB\u884C\u5DE5\u5177\u8C03\u7528\u6216\u76F4\u63A5\u56DE\u7B54\u3002";
/** 默认的折叠行摘要；客户端拿它渲染折叠的 context 行，不是用户气泡。 */
export declare const DEFAULT_RESUME_SUMMARY = "\u5DF2\u5835\u4F4F\u5927\u80A5\u9C7C\u7684\u5634";
/**
 * 插件 Config schema。只有标了 `.volatile()` 的字段会进设置表单并支持编辑，
 * 其余字段仍是普通配置（只由 cordis 配置文件决定）。
 */
export declare const Config: z<Schemastery.ObjectS<NoInfer<{
    fragments: z<NoInfer<string[]>, NoInfer<string[]>, "volatile-defined">;
    threshold: z<number, number, "volatile-defined">;
    inlineRepeat: z<boolean, boolean, "volatile-defined">;
    resumeText: z<string, string, "volatile-defined">;
    resumeSummary: z<string, string, "volatile-defined">;
    count: z<number, number, "volatile-defined">;
}>>, Schemastery.ObjectT<NoInfer<{
    fragments: z<NoInfer<string[]>, NoInfer<string[]>, "volatile-defined">;
    threshold: z<number, number, "volatile-defined">;
    inlineRepeat: z<boolean, boolean, "volatile-defined">;
    resumeText: z<string, string, "volatile-defined">;
    resumeSummary: z<string, string, "volatile-defined">;
    count: z<number, number, "volatile-defined">;
}>>, "plain">;
/** loader 解析后交给插件的配置：volatile 字段是稳定引用，取值要 `.get()`。 */
export type RepeatGuardConfigSchema = Schemastery.TypeT<typeof Config>;
/** 判定与续跑用得上的一份配置。 */
export interface RepeatGuardConfig {
    /** 短句表，已全部小写化。 */
    readonly fragments: ReadonlySet<string>;
    /** 连续命中多少次才拦。 */
    readonly threshold: number;
    /** 是否把"整行由多个表项拼成"也算命中。 */
    readonly inlineRepeat: boolean;
    /** 截断后推给模型的指令正文。 */
    readonly resumeText: string;
    /** 注入消息的折叠行摘要。 */
    readonly resumeSummary: string;
}
/** 取当前配置。 */
export type ConfigSource = () => RepeatGuardConfig;
/** 宿主侧要用到的两件事：取配置、记一次拦截。 */
export interface GuardRuntime {
    /** 取当前配置。 */
    readonly read: ConfigSource;
    /** 记一次拦截，把计数写回配置。 */
    readonly countHit: () => void;
}
/**
 * 把 volatile 引用折叠成一份快照，返回宿主侧要用的运行时句柄。
 * @param ctx - 宿主 cordis 上下文。
 * @param config - loader 解析后的本插件配置。
 * @returns 取配置与记数两个入口。
 */
export declare function createRuntime(ctx: Context, config: RepeatGuardConfigSchema): GuardRuntime;
