"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
import { useTranslations } from "next-intl"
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
  Switch,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import type { RechargePromotionRow, PromotionType } from "../_types"
import type { CreatePromotionInput, UpdatePromotionInput } from "../_schemas"
import { createPromotionAction, updatePromotionAction } from "../_actions"

type FormValues = {
  name: string
  displayName: string
  description: string
  promotionType: PromotionType
  discountRate: string
  discountAmount: string
  maxDiscount: string
  minAmount: string
  isActive: boolean
  validFrom: string
  validUntil: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: RechargePromotionRow | null
}

function initialFrom(editing: RechargePromotionRow | null): FormValues {
  if (!editing) {
    return {
      name: "",
      displayName: "",
      description: "",
      promotionType: "first_recharge",
      discountRate: "",
      discountAmount: "",
      maxDiscount: "",
      minAmount: "",
      isActive: true,
      validFrom: "",
      validUntil: "",
    }
  }
  return {
    name: editing.name,
    displayName: editing.displayName,
    description: editing.description ?? "",
    promotionType: editing.promotionType,
    discountRate: editing.discountRate?.toString() ?? "",
    discountAmount: editing.discountAmount?.toString() ?? "",
    maxDiscount: editing.maxDiscount?.toString() ?? "",
    minAmount: editing.minAmount?.toString() ?? "",
    isActive: editing.isActive,
    validFrom: editing.validFrom ?? "",
    validUntil: editing.validUntil ?? "",
  }
}

export function PromotionFormDialog({ open, onOpenChange, editing }: Props) {
  const t = useTranslations("studio.monetize.gifts.promos")
  const form = useForm<FormValues>({ defaultValues: initialFrom(editing) })

  React.useEffect(() => {
    if (open) form.reset(initialFrom(editing))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const createAction = useAction(createPromotionAction, {
    successToast: t("toast.created"),
    onSuccess: () => onOpenChange(false),
  })
  const updateAction = useAction(updatePromotionAction, {
    successToast: t("toast.updated"),
    onSuccess: () => onOpenChange(false),
  })

  const isPending = createAction.isPending || updateAction.isPending

  const submit = form.handleSubmit(async (values) => {
    if (!values.name.trim()) {
      form.setError("name", { message: t("field.name") })
      return
    }
    if (!values.displayName.trim()) {
      form.setError("displayName", { message: t("field.displayName") })
      return
    }

    const discountRate = values.discountRate ? Number(values.discountRate) : null
    const discountAmount = values.discountAmount
      ? Number(values.discountAmount)
      : null
    if (discountRate == null && discountAmount == null) {
      form.setError("discountRate", {
        message: t("validation.needDiscount"),
      })
      return
    }

    if (editing) {
      const payload: UpdatePromotionInput = {
        id: editing.id,
        name: values.name.trim(),
        displayName: values.displayName.trim(),
        description: values.description.trim() || null,
        promotionType: values.promotionType,
        discountRate,
        discountAmount,
        maxDiscount: values.maxDiscount ? Number(values.maxDiscount) : null,
        minAmount: values.minAmount ? Number(values.minAmount) : null,
        isActive: values.isActive,
        validFrom: values.validFrom || null,
        validUntil: values.validUntil || null,
      }
      await updateAction.run(payload)
    } else {
      const payload: CreatePromotionInput = {
        name: values.name.trim(),
        displayName: values.displayName.trim(),
        description: values.description.trim() || null,
        promotionType: values.promotionType,
        discountRate,
        discountAmount,
        maxDiscount: values.maxDiscount ? Number(values.maxDiscount) : null,
        minAmount: values.minAmount ? Number(values.minAmount) : null,
        isActive: values.isActive,
        validFrom: values.validFrom || null,
        validUntil: values.validUntil || null,
      }
      await createAction.run(payload)
    }
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {editing ? t("editTitle") : t("createTitle")}
          </DialogTitle>
          <DialogDescription>
            {editing ? t("editDesc") : t("createDesc")}
          </DialogDescription>
        </DialogHeader>
        <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col gap-4">
            <DialogBody>
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.name")}</FormLabel>
                      <FormControl>
                        <Input
                          placeholder={t("field.namePlaceholder")}
                          {...field}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="displayName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.displayName")}</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("field.description")}</FormLabel>
                      <FormControl>
                        <Input {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="promotionType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.promotionType")}</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="first_recharge">
                              {t("type.first_recharge")}
                            </SelectItem>
                            <SelectItem value="cumulative">
                              {t("type.cumulative")}
                            </SelectItem>
                            <SelectItem value="time_limited">
                              {t("type.time_limited")}
                            </SelectItem>
                            <SelectItem value="special">
                              {t("type.special")}
                            </SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />

                  <FormField
                    control={form.control}
                    name="isActive"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.isActive")}</FormLabel>
                        <FormControl>
                          <div className="flex items-center gap-2 pt-2">
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                            <span className="text-sm">
                              {field.value
                                ? t("field.activeOn")
                                : t("field.activeOff")}
                            </span>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-4 gap-3">
                  <FormField
                    control={form.control}
                    name="discountRate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.discountRate")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            max="1"
                            placeholder="0.8"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="discountAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.discountAmount")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            placeholder="10"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="maxDiscount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.maxDiscount")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="minAmount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.minAmount")}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step="0.01"
                            min="0"
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="validFrom"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.validFrom")}</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="validUntil"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{t("field.validUntil")}</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>
              </div>
            </DialogBody>
            <DialogFooter className="gap-2 sm:gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={isPending}
                onClick={() => onOpenChange(false)}
              >
                {t("cancel")}
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? <InlineSpinner size="sm" className="mr-2" /> : null}
                {editing ? t("submitEdit") : t("submit")}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
