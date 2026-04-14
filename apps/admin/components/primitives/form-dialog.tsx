"use client"

import * as React from "react"
import {
  useForm,
  type DefaultValues,
  type FieldValues,
  type UseFormReturn,
} from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import type { z } from "zod"
import {
  Button,
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Form,
  InlineSpinner,
} from "@playkit/ui"
import type { ActionResult } from "@/lib/server/action-result"
import { useAction } from "@/hooks/use-action"

type FormDialogProps<TValues extends FieldValues, T> = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: React.ReactNode
  schema: z.ZodType<TValues, z.ZodTypeDef, TValues>
  defaultValues: DefaultValues<TValues>
  action: (input: TValues) => Promise<ActionResult<T>>
  submitLabel?: string
  cancelLabel?: string
  onSuccess?: (data: T) => void
  successToast?: string
  className?: string
  children: (form: UseFormReturn<TValues>) => React.ReactNode
}

export function FormDialog<TValues extends FieldValues, T>({
  open,
  onOpenChange,
  title,
  description,
  schema,
  defaultValues,
  action,
  submitLabel = "保存",
  cancelLabel = "取消",
  onSuccess,
  successToast,
  className,
  children,
}: FormDialogProps<TValues, T>) {
  const form = useForm<TValues>({
    resolver: zodResolver(schema) as never,
    defaultValues,
  })

  React.useEffect(() => {
    if (open) form.reset(defaultValues)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { run, isPending } = useAction(action, {
    successToast,
    errorToast: true,
    onSuccess: (data) => {
      onSuccess?.(data)
      onOpenChange(false)
    },
  })

  const onSubmit = form.handleSubmit(async (values) => {
    const r = await run(values as TValues)
    if (!r.ok && r.fieldErrors) {
      for (const [k, msgs] of Object.entries(r.fieldErrors)) {
        form.setError(k as never, { message: msgs.join("; ") })
      }
    }
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className={className}>
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description ? <DialogDescription>{description}</DialogDescription> : null}
        </DialogHeader>
        <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col gap-4">
            <DialogBody>
              <div className="space-y-4">{children(form)}</div>
            </DialogBody>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                {cancelLabel}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? <InlineSpinner size="sm" className="mr-2" /> : null}
                {submitLabel}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
