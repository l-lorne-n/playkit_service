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
  Form,
  InlineSpinner,
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  cn,
} from "@playkit/ui"
import type { ActionResult } from "@playkit/console/server"
import { useAction } from "@playkit/console/hooks"

type FormSheetProps<TValues extends FieldValues, T> = {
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
  width?: string
  children: (form: UseFormReturn<TValues>) => React.ReactNode
}

export function FormSheet<TValues extends FieldValues, T>({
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
  width = "w-[min(840px,90vw)]",
  children,
}: FormSheetProps<TValues, T>) {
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
    <Sheet open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <SheetContent
        side="right"
        className={cn("flex flex-col gap-0 p-0 sm:max-w-none", width, className)}
      >
        <SheetHeader className="px-5 py-3 border-b shrink-0 space-y-0.5">
          <SheetTitle>{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <SheetBody className="px-5 py-4 space-y-5">
              {children(form)}
            </SheetBody>
            <SheetFooter className="shrink-0 px-5 py-3 border-t gap-2 sm:gap-2 sm:justify-end">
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
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  )
}
