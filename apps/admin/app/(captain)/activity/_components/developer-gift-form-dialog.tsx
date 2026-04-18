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
  FormField,
  FormItem,
  FormLabel,
  FormDescription,
  FormMessage,
  I18nInput,
  InlineSpinner,
  Input,
  Label,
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
  CreateDeveloperGiftTypeInput,
  UpdateDeveloperGiftTypeInput,
} from "../_schemas"
import {
  createDeveloperGiftTypeAction,
  updateDeveloperGiftTypeAction,
} from "../_actions"
import type {
  DeveloperGiftTypeRow,
  GiftClaimCondition,
  GiftType,
} from "../_types"

type FormValues = {
  name: string
  displayNameI18n: I18nValue
  descriptionI18n: I18nValue
  giftType: GiftType
  amount: string
  autoClaim: boolean
  isActive: boolean
  min_account_age: string
  valid_from: string
  valid_until: string
  targeted_user_id: string
  maximum_claims: string
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: DeveloperGiftTypeRow | null
}

function initialFrom(editing: DeveloperGiftTypeRow | null): FormValues {
  if (!editing) {
    return {
      name: "",
      displayNameI18n: {},
      descriptionI18n: {},
      giftType: "balance",
      amount: "",
      autoClaim: false,
      isActive: true,
      min_account_age: "",
      valid_from: "",
      valid_until: "",
      targeted_user_id: "",
      maximum_claims: "",
    }
  }
  const c = editing.claimCondition ?? {}
  return {
    name: editing.name,
    displayNameI18n: migrateToI18n(editing.displayName),
    descriptionI18n: migrateToI18n(editing.description),
    giftType: editing.giftType,
    amount: editing.amount.toString(),
    autoClaim: editing.autoClaim,
    isActive: editing.isActive,
    min_account_age: c.min_account_age?.toString() ?? "",
    valid_from: c.valid_from ?? "",
    valid_until: c.valid_until ?? "",
    targeted_user_id: c.targeted_user_id ?? "",
    maximum_claims: c.maximum_claims?.toString() ?? "",
  }
}

export function DeveloperGiftFormDialog({
  open,
  onOpenChange,
  editing,
}: Props) {
  const form = useForm<FormValues>({ defaultValues: initialFrom(editing) })

  React.useEffect(() => {
    if (open) form.reset(initialFrom(editing))
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const createAction = useAction(createDeveloperGiftTypeAction, {
    successToast: "礼物类型已创建",
    onSuccess: () => onOpenChange(false),
  })
  const updateAction = useAction(updateDeveloperGiftTypeAction, {
    successToast: "礼物类型已更新",
    onSuccess: () => onOpenChange(false),
  })

  const isPending = createAction.isPending || updateAction.isPending

  const watchedGiftType = form.watch("giftType")
  const amountMeta = React.useMemo(() => {
    switch (watchedGiftType) {
      case "features":
        return { label: "功能数量", step: "1", placeholder: "1" }
      case "credits":
        return { label: "积分数量", step: "1", placeholder: "100" }
      case "balance":
      default:
        return { label: "金额 (¥)", step: "0.01", placeholder: "20.00" }
    }
  }, [watchedGiftType])

  const submit = form.handleSubmit(async (values) => {
    const displayName = stringifyI18nValue(values.displayNameI18n)
    const descriptionText = values.descriptionI18n
    const description = stringifyI18nValue(descriptionText)
    const displayText = getLocalizedText(values.displayNameI18n, "zh-CN")
    if (!values.name.trim()) {
      form.setError("name", { message: "内部名称不能为空" })
      return
    }
    if (!displayText) {
      form.setError("displayNameI18n" as never, { message: "请至少填写一种语言的显示名称" })
      return
    }

    const claimCondition: GiftClaimCondition = {}
    if (values.min_account_age)
      claimCondition.min_account_age = Number(values.min_account_age)
    if (values.valid_from) claimCondition.valid_from = values.valid_from
    if (values.valid_until) claimCondition.valid_until = values.valid_until
    if (values.targeted_user_id)
      claimCondition.targeted_user_id = values.targeted_user_id
    if (values.maximum_claims)
      claimCondition.maximum_claims = Number(values.maximum_claims)

    if (editing) {
      const payload: UpdateDeveloperGiftTypeInput = {
        id: editing.id,
        name: values.name.trim(),
        displayName,
        description: description === "{}" ? null : description,
        giftType: values.giftType,
        amount: Number(values.amount) || 0,
        autoClaim: values.autoClaim,
        isActive: values.isActive,
        claimCondition,
      }
      await updateAction.run(payload)
    } else {
      const payload: CreateDeveloperGiftTypeInput = {
        name: values.name.trim(),
        displayName,
        description: description === "{}" ? null : description,
        giftType: values.giftType,
        amount: Number(values.amount) || 0,
        autoClaim: values.autoClaim,
        isActive: values.isActive,
        claimCondition,
      }
      await createAction.run(payload)
    }
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>
            {editing ? "编辑礼物类型" : "创建礼物类型"}
          </DialogTitle>
          <DialogDescription>
            配置开发者礼物的基础信息、领取条件与状态。
          </DialogDescription>
        </DialogHeader>
        <Form {...(form as unknown as React.ComponentProps<typeof Form>)}>
          <form
            onSubmit={submit}
            className="flex min-h-0 flex-1 flex-col gap-4"
          >
            <DialogBody>
              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>内部名称</FormLabel>
                      <FormControl>
                        <Input placeholder="welcome_gift" {...field} />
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

                <div className="grid grid-cols-3 gap-3">
                  <FormField
                    control={form.control}
                    name="giftType"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>礼物类型</FormLabel>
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
                            <SelectItem value="balance">余额</SelectItem>
                            <SelectItem value="credits">积分</SelectItem>
                            <SelectItem value="features">功能</SelectItem>
                          </SelectContent>
                        </Select>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="amount"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>{amountMeta.label}</FormLabel>
                        <FormControl>
                          <Input
                            type="number"
                            step={amountMeta.step}
                            min="0"
                            placeholder={amountMeta.placeholder}
                            {...field}
                          />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <div className="space-y-2">
                    <Label>选项</Label>
                    <div className="flex items-center gap-4 pt-1">
                      <FormField
                        control={form.control}
                        name="autoClaim"
                        render={({ field }) => (
                          <label className="flex items-center gap-2 text-sm">
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                            自动领取
                          </label>
                        )}
                      />
                      <FormField
                        control={form.control}
                        name="isActive"
                        render={({ field }) => (
                          <label className="flex items-center gap-2 text-sm">
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                            启用
                          </label>
                        )}
                      />
                    </div>
                  </div>
                </div>

                <div className="border-t pt-4">
                  <div className="mb-3 text-sm font-medium">
                    领取条件（可选）
                  </div>
                  <div className="grid grid-cols-3 gap-3">
                    <FormField
                      control={form.control}
                      name="min_account_age"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>最小账户年龄（天）</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="0"
                              placeholder="7"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="valid_from"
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
                      name="valid_until"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>过期时间</FormLabel>
                          <FormControl>
                            <Input type="datetime-local" {...field} />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <FormField
                      control={form.control}
                      name="targeted_user_id"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>指定用户 ID（个人专享）</FormLabel>
                          <FormControl>
                            <Input placeholder="user_xxx" {...field} />
                          </FormControl>
                          <FormDescription>
                            输入 Clerk 用户 ID。留空则所有符合条件的角色均可领取。
                          </FormDescription>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                    <FormField
                      control={form.control}
                      name="maximum_claims"
                      render={({ field }) => (
                        <FormItem>
                          <FormLabel>总领取上限</FormLabel>
                          <FormControl>
                            <Input
                              type="number"
                              min="1"
                              placeholder="100"
                              {...field}
                            />
                          </FormControl>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>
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
