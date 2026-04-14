import { z } from "zod"
import { fail, type ActionFail } from "./action-result"

export function validate<S extends z.ZodTypeAny>(
  schema: S,
  input: unknown,
): { ok: true; data: z.infer<S> } | ActionFail {
  const parsed = schema.safeParse(input)
  if (!parsed.success) {
    const fieldErrors: Record<string, string[]> = {}
    for (const issue of parsed.error.issues) {
      const key = issue.path.join(".") || "_"
      ;(fieldErrors[key] ??= []).push(issue.message)
    }
    return fail("VALIDATION", "输入有误", fieldErrors)
  }
  return { ok: true, data: parsed.data }
}
