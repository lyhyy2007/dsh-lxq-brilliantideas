/**
 * dsh-lxq-aigirlemoji —— 客户端半部（只负责一条样式）。
 *
 * 聊天区里的 AI娘表情图片，alt 由 lib/markers.js 的 emojiMarkdown 生成为
 * 「AI娘表情包·…」开头。这里通过模块的 meta().stylesheets 向宿主登记一条全局样式
 * （DSH 客户端模块系统统一管理样式的安装与卸载，不在 factory/apply 里直接插 <style>）：
 * - 只限制聊天消息内联表情的宽度：最大 200px，高度按原比例自动缩放（小图不放大）；
 * - 取消 DSH 默认给可预览图片加的高度上限，避免超高图被高度上限反过来压窄；
 * - 点击表情打开的原图灯箱带 role="dialog"，用 :not(...) 排除，灯箱仍按原图查看；
 * - 选择器特异性（两个属性选择器 + 两个类型选择器）高于 DSH 的
 *   `.imageButton .image`（两个类），不需要 !important，也不影响其它图片、附件或头像。
 *
 * 本文件不依赖任何客户端服务或其它子插件，也不读写 DOM。
 */
window.__ModuleLoader__.load({
  id: 'dsh-lxq-aigirlemoji',
  meta: () => ({
    stylesheets: {
      'lib/client.css': {
        text: () => `
/* AI娘表情包：聊天里的表情图最大宽度 200px，高度按原比例缩放；灯箱原图不受限制。 */
img[alt^="AI娘表情包"]:not([role="dialog"] img) {
  max-width: 200px;
  max-height: none;
  width: auto;
  height: auto;
}
`,
      },
    },
  }),
  factory() {
    return {
      name: 'dsh-lxq-aigirlemoji',
      apply() {},
    };
  },
});
