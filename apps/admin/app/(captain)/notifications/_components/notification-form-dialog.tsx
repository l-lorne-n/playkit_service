"use client"

import * as React from "react"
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
import { AlertTriangle, Bell, Info } from "lucide-react"
import {
  migrateToI18n,
  stringifyI18nValue,
  type I18nValue,
} from "@/lib/i18n-utils"
import { useAction } from "@playkit/console/hooks"
import {
  CreateNotificationSchema,
  UpdateNotificationSchema,
  type CreateNotificationInput,
  type UpdateNotificationInput,
} from "../_schemas"
import {
  createNotificationAction,
  updateNotificationAction,
} from "../_actions"
import type { NotificationRow, NotificationConditionsDTO, GameOption, ModelOption } from "../_types"
import { NotificationConditionsEditor } from "./notification-conditions-editor"

type FormValues = {
  titleI18n: I18nValue
  messageI18n: I18nValue
  type: "info" | "warning" | "error"
  isActive: boolean
  conditions: NotificationConditionsDTO
  startTime: string | null
  endTime: string | null
}

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  editing: NotificationRow | null
  games: GameOption[]
  models: ModelOption[]
}

const INTERNAL_SCHEMA = CreateNotificationSchema

export function NotificationFormDialog({ open, onOpenChange, editing, games, models }: Props) {
  const initialValues: FormValues = React.useMemo(() => {
    if (editing) {
      return {
        titleI18n: migrateToI18n(editing.title),
        messageI18n: migrateToI18n(editing.message),
        type: editing.type,
        isActive: editing.isActive,
        conditions: editing.conditions ?? {},
        startTime: editing.startTime ?? null,
        endTime: editing.endTime ?? null,
      }
    }
    return {
      titleI18n: {},
      messageI18n: {},
      type: "info",
      isActive: true,
      conditions: {},
      startTime: null,
      endTime: null,
    }
  }, [editing])

  const form = useForm<FormValues>({
    defaultValues: initialValues,
    resolver: zodResolver(
      // 表单内部以 I18nValue 编辑标题/正文，提交前手动转成字符串再走 schema 校验
      INTERNAL_SCHEMA.pick({
        type: true,
        isActive: true,
        conditions: true,
      }).passthrough() as never,
    ),
  })

  React.useEffect(() => {
    if (open) form.reset(initialValues)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, editing])

  const createAction = useAction(createNotificationAction, {
    successToast: "通知已创建",
    onSuccess: () => onOpenChange(false),
    errorToast: true,
  })
  const updateAction = useAction(updateNotificationAction, {
    successToast: "通知已更新",
    onSuccess: () => onOpenChange(false),
    errorToast: true,
  })

  const isPending = createAction.isPending || updateAction.isPending

  const submit = form.handleSubmit(async (values) => {
    const title = stringifyI18nValue(values.titleI18n)
    const message = stringifyI18nValue(values.messageI18n)
    if (!title || title === "{}") {
      form.setError("titleI18n" as never, { message: "请至少填写一种语言的标题" })
      return
    }
    if (!message || message === "{}") {
      form.setError("messageI18n" as never, {
        message: "请至少填写一种语言的内容",
      })
      return
    }

    if (editing) {
      const payload: UpdateNotificationInput = {
        id: editing.id,
        title,
        message,
        type: values.type,
        conditions: values.conditions,
        isActive: values.isActive,
        startTime: values.startTime || null,
        endTime: values.endTime || null,
      }
      const parsed = UpdateNotificationSchema.safeParse(payload)
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path.join(".") || "_"
          form.setError(key as never, { message: issue.message })
        }
        return
      }
      await updateAction.run(payload)
    } else {
      const payload: CreateNotificationInput = {
        title,
        message,
        type: values.type,
        conditions: values.conditions,
        isActive: values.isActive,
        startTime: values.startTime || null,
        endTime: values.endTime || null,
      }
      const parsed = CreateNotificationSchema.safeParse(payload)
      if (!parsed.success) {
        for (const issue of parsed.error.issues) {
          const key = issue.path.join(".") || "_"
          form.setError(key as never, { message: issue.message })
        }
        return
      }
      await createAction.run(payload)
    }
  })

  return (
    <Dialog open={open} onOpenChange={(o) => !isPending && onOpenChange(o)}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{editing ? "编辑通知" : "创建通知"}</DialogTitle>
          <DialogDescription>配置系统通知的内容、类型与展示条件。</DialogDescription>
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
                  name="titleI18n"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <I18nInput
                          label="标题"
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
                  name="messageI18n"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <I18nInput
                          label="内容"
                          value={field.value as I18nValue}
                          onChange={field.onChange}
                          multiline
                          rows={3}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />

                <div className="grid grid-cols-2 gap-4">
                  <FormField
                    control={form.control}
                    name="type"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>类型</FormLabel>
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
                            <SelectItem value="info">
                              <div className="flex items-center gap-2">
                                <Info className="w-4 h-4 text-blue-500" />
                                信息
                              </div>
                            </SelectItem>
                            <SelectItem value="warning">
                              <div className="flex items-center gap-2">
                                <Bell className="w-4 h-4 text-yellow-500" />
                                警告
                              </div>
                            </SelectItem>
                            <SelectItem value="error">
                              <div className="flex items-center gap-2">
                                <AlertTriangle className="w-4 h-4 text-red-500" />
                                错误
                              </div>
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
                        <FormLabel>激活状态</FormLabel>
                        <FormControl>
                          <div className="flex items-center gap-2 pt-2">
                            <Switch
                              checked={field.value}
                              onCheckedChange={field.onChange}
                            />
                            <span className="text-sm">
                              {field.value ? "已激活" : "未激活"}
                            </span>
                          </div>
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <FormField
                    control={form.control}
                    name="startTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>生效时间（可选）</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} value={field.value ?? ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                  <FormField
                    control={form.control}
                    name="endTime"
                    render={({ field }) => (
                      <FormItem>
                        <FormLabel>失效时间（可选）</FormLabel>
                        <FormControl>
                          <Input type="datetime-local" {...field} value={field.value ?? ""} />
                        </FormControl>
                        <FormMessage />
                      </FormItem>
                    )}
                  />
                </div>

                <FormField
                  control={form.control}
                  name="conditions"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <NotificationConditionsEditor
                          value={
                            (field.value as NotificationConditionsDTO) ?? {}
                          }
                          onChange={field.onChange}
                          games={games}
                          models={models}
                        />
                      </FormControl>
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
