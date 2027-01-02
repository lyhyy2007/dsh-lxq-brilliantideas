/** 插件配置默认值与归一化。 */

export const DEFAULT_CONFIG = Object.freeze({
  /** 表情图片所在目录（支持正斜杠或反斜杠）。 */
  emojiDir: 'C:/LxqAppData/Dsh Work/大肥鱼表情包',
  /** 场景说明 Markdown；留空则只使用随包内置的索引。 */
  scenesFile: 'C:/LxqAppData/Dsh Work/大肥鱼表情包场景说明.md',
  /** 每轮最终回答（不再调用工具的那一步）结束时，发一张表情。 */
  endOfTurn: true,
  /** 模型没有给出有效标记时，按语境自动补一张。 */
  fallback: true,
  /** 把表情清单与使用规则注入系统提示，让模型自己选择最贴切的表情。 */
  prompt: true,
})

const STRING_KEYS = ['emojiDir', 'scenesFile']
const BOOLEAN_KEYS = ['endOfTurn', 'fallback', 'prompt']

/**
 * 只接受已知字段与正确类型，其余保持默认值，避免一条坏配置让整个插件无法加载。
 * 已知字段之外的键（例如旧版本遗留的字段）会被直接忽略。
 * @param {unknown} raw - cordis.patch.yml 中该行 config 的原始值。
 */
export function normalizeConfig(raw) {
  const input = raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw : {}
  const config = { ...DEFAULT_CONFIG }
  for (const key of STRING_KEYS) {
    if (typeof input[key] !== 'string') continue
    const value = input[key].trim()
    if (key === 'emojiDir' && value === '') continue
    // scenesFile 允许显式写成空字符串：表示只用内置索引。
    config[key] = value
  }
  for (const key of BOOLEAN_KEYS) {
    if (typeof input[key] === 'boolean') config[key] = input[key]
  }
  return config
}
