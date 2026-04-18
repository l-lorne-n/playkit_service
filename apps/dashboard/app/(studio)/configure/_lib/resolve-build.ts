import "server-only"

/**
 * Configure 域与 monetize 域共用 build 作用域解析逻辑。
 * 这里只是薄薄一层 re-export，避免跨目录相对路径在子页面里蔓延。
 */
export {
  resolveBuildScope,
  assertBuildOwnership,
  type BuildScope,
  type BuildSummary,
} from "../../monetize/_lib/resolve-build"
