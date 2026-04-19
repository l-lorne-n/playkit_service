"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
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
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  InlineSpinner,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import type { TicketCategory } from "@playkit/db"
import { createTicketAction } from "../_actions"
import {
  CreateTicketSchema,
  type CreateTicketInput,
} from "../_schemas"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  categories: TicketCategory[]
}

export function CreateTicketDialog({
  open,
  onOpenChange,
  categories,
}: Props) {
  const t = useTranslations("dashboard.support")

  const form = useForm<CreateTicketInput>({
    resolver: zodResolver(CreateTicketSchema) as never,
    defaultValues: {
      title: "",
      description: "",
      categoryId: categories[0]?.id ?? "",
      priority: "medium",
    },
  })

  React.useEffect(() => {
    if (open) {
      form.reset({
        title: "",
        description: "",
        categoryId: categories[0]?.id ?? "",
        priority: "medium",
      })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const { run, isPending } = useAction(createTicketAction, {
    errorToast: true,
    successToast: t("dialog.createSuccess"),
    onSuccess: () => onOpenChange(false),
  })

  const onSubmit = form.handleSubmit(async (values) => {
    const r = await run(values)
    if (!r.ok && r.fieldErrors) {
      for (const [k, msgs] of Object.entries(r.fieldErrors)) {
        form.setError(k as never, { message: msgs.join("; ") })
      }
    }
  })

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!isPending) onOpenChange(next)
      }}
    >
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("dialog.createTitle")}</DialogTitle>
          <DialogDescription>
            {t("dialog.createDescription")}
          </DialogDescription>
        </DialogHeader>

        <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
          <form
            onSubmit={onSubmit}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            <DialogBody>
              <div className="space-y-4">
                {/* Title */}
                <FormField
                  control={form.control as never}
                  name="title"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.title")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder={t("field.titlePlaceholder")}
                          maxLength={200}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Description */}
                <FormField
                  control={form.control as never}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.description")}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          rows={4}
                          placeholder={t("field.descriptionPlaceholder")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Category */}
                <FormField
                  control={form.control as never}
                  name="categoryId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.category")}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue
                              placeholder={t("field.categoryPlaceholder")}
                            />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {categories.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                {/* Priority */}
                <FormField
                  control={form.control as never}
                  name="priority"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.priority")}</FormLabel>
                      <Select
                        value={field.value}
                        onValueChange={field.onChange}
                      >
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          {(
                            ["low", "medium", "high", "urgent"] as const
                          ).map((p) => (
                            <SelectItem key={p} value={p}>
                              {t(`priority.${p}`)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </DialogBody>

            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                {t("dialog.cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? (
                  <InlineSpinner size="sm" className="mr-2" />
                ) : null}
                {t("dialog.create")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
