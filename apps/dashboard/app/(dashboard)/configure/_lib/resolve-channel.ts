import "server-only"

/**
 * Configure 域与 monetize 域共用 channel 作用域解析逻辑。
 * 这里只是薄薄一层 re-export，避免跨目录相对路径在子页面里蔓延。
 */
export {
  resolveChannelScope,
  assertChannelOwnership,
  type ChannelScope,
  type ChannelSummary,
} from "../../monetize/_lib/resolve-channel"
