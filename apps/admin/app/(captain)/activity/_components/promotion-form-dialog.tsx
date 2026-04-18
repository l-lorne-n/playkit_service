"use client"

import * as React from "react"
import { useForm } from "react-hook-form"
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
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  I18nInput,
  InlineSpinner,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@playkit/ui"
import {
  getLocalizedText,
  migrateToI18n,
  stringifyI18nValue,
  type I18nValue,
} from "@/lib/i18n-utils"
import { useAction } from "@playkit/console/hooks"
import type {
  CreateRechargePromotionInput,
  UpdateRechargePromotionInput,
} from "../_schemas"
import {
  createRechargePromotionAction,
  updateRechargePromotionAction,
} from "../_actions"
import type { PromotionType, RechargePromotionRow } from "../_types"

type FormValues = {
  name: string
  displayNameI18n: I18nValue
  descriptionI18n: I18nValue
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
      displayNameI18n: {},
      descriptionI18n: {},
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
    displayNameI18n: migrateToI18n(editing.displayName),
    descriptionI18n: migrateToI18n(editing.description),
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

export function PromotionFormDialog({
  open,
  onOpenChange,
  editing,
}: Props) {
  const form = useForm<FormValues>({ defaultValues: initialFrom(editing) })

  React.useEffect(() => {
    if (open) form.reset(initialFrom(editing))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const createAction = useAction(createRechargePromotionAction, {
    successToast: "活动已创建",
    onSuccess: () => onOpenChange(false),
  })
  const updateAction = useAction(updateRechargePromotionAction, {
    successToast: "活动已更新",
    onSuccess: () => onOpenChange(false),
  })

  const isPending = createAction.isPending || updateAction.isPending

  const submit = form.handleSubmit(async (values) => {
    const displayName = stringifyI18nValue(values.displayNameI18n)
    const description = stringifyI18nValue(values.descriptionI18n)
    const displayText = getLocalizedText(values.displayNameI18n, "zh-CN")
    if (!values.name.trim()) {
      form.setError("name", { message: "活动名称不能为空" })
      return
    }
    if (!displayText) {
      form.setError("displayNameI18n" as never, {
        message: "请至少填写一种语言的显示名称",
      })
      return
    }

    const discountRate = values.discountRate
      ? Number(values.discountRate)
      : null
    const discountAmount = values.discountAmount
      ? Number(values.discountAmount)
      : null
    if (discountRate == null && discountAmount == null) {
      form.setError("discountRate", {
        message: "折扣率和固定优惠金额至少需要设置一个",
      })
      return
    }

    if (editing) {
      const payload: UpdateRechargePromotionInput = {
        id: editing.id,
        name: values.name.trim(),
        displayName,
        description: description === "{}" ? null : description,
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
      const payload: CreateRechargePromotionInput = {
        name: values.name.trim(),
        displayName,
        description: description === "{}" ? null : description,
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
          <DialogTitle>{editing ? "编辑充值活动" : "创建充值活动"}</DialogTitle>
          <DialogDescription>
            配置折扣规则、生效时间与最低充值金额。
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
                      <FormLabel>内部名称</FormLabel>
                      <FormControl>
                        <Input placeholder="first_recharge_2025" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="displayNameI18n"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <I18nInput
                          label="显示名称"
                          value={field.value as I18nValue}
                          onChange={field.onChange}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="descriptionI18n"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <I18nInput
                          label="描述"
                          value={field.value as I18nValue}
                          onChange={field.onChange}
                          multiline
                          rows={2}
                        />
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
                        <FormLabel>活动类型</FormLabel>
                        <Select value={field.value} onValueChange={field.onChange}>
                          <FormControl>
                            <SelectTrigger>
                              <SelectValue />
                            </SelectTrigger>
                          </FormControl>
                          <SelectContent>
                            <SelectItem value="first_recharge">
                              首充活动
                            </SelectItem>
                            <SelectItem value="cumulative">累计优惠</SelectItem>
                            <SelectItem value="time_limited">限时活动</SelectItem>
                            <SelectItem value="special">特别活动</SelectItem>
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
                        <FormLabel>启用状态</FormLabel>
                        <FormControl>
                          <div className="flex items-center gap-2 pt-2">
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                            <span className="text-sm">
                              {field.value ? "已启用" : "已停用"}
                            </span>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <p className="text-xs text-muted-foreground">
                  折扣率和固定优惠金额至少需要设置一个。
                </p>
                <div className="grid grid-cols-4 gap-3">
                  <FormField
                    control={form.control}
                    name="discountRate"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>折扣率 (0-1)</FormLabel>
                        <FormDescription>输入 0.8 表示打八折（用户支付 80%）</FormDescription>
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
                        <FormLabel>固定优惠金额</FormLabel>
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
                        <FormLabel>最大优惠</FormLabel>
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
                        <FormLabel>最低充值金额</FormLabel>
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
                        <FormLabel>生效时间</FormLabel>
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
                        <FormLabel>截止时间</FormLabel>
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
                取消
              </Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? <InlineSpinner size="sm" className="mr-2" /> : null}
                {editing ? "更新" : "创建"}
              </Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  )
}
