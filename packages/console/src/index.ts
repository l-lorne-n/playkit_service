// @playkit/console
// RSC + Server Actions + 表单 / 列表 / 弹窗 基础设施，供 admin / dashboard 等 Next.js 应用复用。
//
// 三个子入口避免客户端组件意外拉入 server-only 代码：
//   - @playkit/console/server   server actions 工具（Zod 校验、鉴权、审计）
//   - @playkit/console/hooks    客户端 hooks（useAction、useTableState）
//   - @playkit/console/components 客户端 UI primitives（FormDialog、DataTable、...）
//
// 根导出 `@playkit/console` 仅暴露类型与客户端安全常量，避免污染。

export type {
  ActionOk,
  ActionFail,
  ActionResult,
} from "./server/action-result"
export { ok, fail, isOk } from "./server/action-result"
