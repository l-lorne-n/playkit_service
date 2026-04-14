export type ActionOk<T> = { ok: true; data: T }
export type ActionFail = {
  ok: false
  code:
    | "UNAUTHORIZED"
    | "FORBIDDEN"
    | "VALIDATION"
    | "NOT_FOUND"
    | "CONFLICT"
    | "RATE_LIMIT"
    | "INTERNAL"
  message: string
  fieldErrors?: Record<string, string[]>
}
export type ActionResult<T = void> = ActionOk<T> | ActionFail

export const ok = <T>(data: T): ActionOk<T> => ({ ok: true, data })

export const fail = (
  code: ActionFail["code"],
  message: string,
  fieldErrors?: Record<string, string[]>,
): ActionFail => ({ ok: false, code, message, fieldErrors })

export const isOk = <T>(r: ActionResult<T>): r is ActionOk<T> => r.ok
