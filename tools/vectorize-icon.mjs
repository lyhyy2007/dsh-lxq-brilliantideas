#!/usr/bin/env node
/**
 * 把一张位图图标自动描摹成矢量 SVG（基于 VTracer 的 @neplex/vectorizer）。
 *
 * 用法：
 *   npm install --no-save @neplex/vectorizer
 *   node tools/vectorize-icon.mjs <输入.png> <输出.svg>
 *
 * 当前仓库根目录的 icon.svg（1.4.2 起）就是用本脚本和下面的参数，从项目作者提供的
 * 195×195 透明底角色头像 PNG 生成的；脚本不把位图嵌进 SVG，而是重新绘制为路径。
 * 依赖只在执行本脚本时需要，不会进入插件运行时。
 */
import { readFile, writeFile } from 'node:fs/promises'
import { vectorize, ColorMode, Hierarchical, PathSimplifyMode } from '@neplex/vectorizer'

const ICON_TITLE = '奇思妙想'
const [input, output] = process.argv.slice(2)
if (!input || !output) {
  console.error('用法: node tools/vectorize-icon.mjs <输入.png> <输出.svg>')
  process.exit(1)
}

const png = await readFile(input)
if (png.length < 24 || png.readUInt32BE(0) !== 0x89504e47) {
  console.error('输入必须是 PNG 图片（透明底效果最佳）')
  process.exit(1)
}
// PNG 的 IHDR：宽、高分别是偏移 16、20 处的大端 uint32。
const width = png.readUInt32BE(16)
const height = png.readUInt32BE(20)

/** 描摹参数：保留透明底，颜色精度 7，斑点过滤 2，色阶差 8，样条平滑。 */
const svg = await vectorize(png, {
  colorMode: ColorMode.Color,
  hierarchical: Hierarchical.Stacked,
  mode: PathSimplifyMode.Spline,
  colorPrecision: 7,
  filterSpeckle: 2,
  layerDifference: 8,
  cornerThreshold: 60,
  lengthThreshold: 4,
  maxIterations: 10,
  spliceThreshold: 45,
  pathPrecision: 2,
})

const withMeta = svg
  .replace('<svg version="1.1"', `<svg version="1.1" viewBox="0 0 ${width} ${height}" role="img" aria-label="${ICON_TITLE}"`)
  .replace(/(<svg[^>]*>)/, `$1\n  <title>${ICON_TITLE}</title>`)
if (!withMeta.includes(`viewBox="0 0 ${width} ${height}"`) || !withMeta.includes('<title>')) {
  throw new Error('vectorizer 的输出格式不符合预期，未能补上 viewBox/title')
}
await writeFile(output, withMeta, 'utf8')
const paths = (withMeta.match(/<path/g) || []).length
console.log(`已生成 ${output}（${Buffer.byteLength(withMeta)} 字节，${width}×${height}，${paths} 条路径）`)
