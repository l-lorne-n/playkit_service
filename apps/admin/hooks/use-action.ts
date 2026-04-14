"use client"

import { useCallback, useState, useTransition } from "react"
import { toast } from "sonner"
import type { ActionResult } from "@/lib/server/action-result"

type Options<T> = {
  onSuccess?: (data: T) => void
  onError?: (code: string, message: string) => void
  successToast?: string | ((data: T) => string)
  errorToast?: boolean
}

export function useAction<TArgs extends unknown[], T>(
  action: (...args: TArgs) => Promise<ActionResult<T>>,
  options: Options<T> = {},
) {
  const [isPending, startTransition] = useTransition()
  const [result, setResult] = useState<ActionResult<T> | null>(null)

  const run = useCallback(
    (...args: TArgs) =>
      new Promise<ActionResult<T>>((resolve) => {
        startTransition(async () => {
          const r = await action(...args)
          setResult(r)
          if (r.ok) {
            if (options.successToast) {
              const msg =
                typeof options.successToast === "function"
                  ? options.successToast(r.data)
                  : options.successToast
              toast.success(msg)
            }
            options.onSuccess?.(r.data)
          } else {
            if (options.errorToast !== false) {
              toast.error(r.message)
            }
            options.onError?.(r.code, r.message)
          }
          resolve(r)
        })
      }),
    [action, options],
  )

  return { run, isPending, result }
}
