"use client"

import * as React from "react"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@playkit/ui"
import { toast } from "sonner"
import { FormDialog } from "@playkit/console/components"
import {
  CreateSDKVersionSchema,
  UpdateSDKVersionSchema,
  type CreateSDKVersionInput,
  type UpdateSDKVersionInput,
} from "../_schemas"
import {
  createSDKVersionAction,
  updateSDKVersionAction,
} from "../_actions"
import {
  SDK_CHANNEL_META,
  SDK_PLATFORMS,
  type SDKPlatform,
  type SDKVersionRow,
} from "../_types"

type CreateProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "create"
  channels: string[]
  defaultPlatform: SDKPlatform
}

type EditProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  mode: "edit"
  channels: string[]
  initial: SDKVersionRow
}

type Props = CreateProps | EditProps

export function SDKVersionFormDialog(props: Props) {
  if (props.mode === "create") {
    return <CreateDialog {...props} />
  }
  return <EditDialog {...props} />
}

function CreateDialog({
  open,
  onOpenChange,
  channels,
  defaultPlatform,
}: CreateProps) {
  const [skipBetaWarning, setSkipBetaWarning] = React.useState(false)

  // Reset skipBetaWarning every time dialog reopens.
  React.useEffect(() => {
    if (open) setSkipBetaWarning(false)
  }, [open])

  const boundAction = React.useCallback(
    async (input: CreateSDKVersionInput) => {
      const result = await createSDKVersionAction({
        ...input,
        skipBetaWarning,
      })
      if (
        !result.ok &&
        result.code === "VALIDATION" &&
        result.fieldErrors?._warning?.includes("stable_with_prerelease_keyword") &&
        !skipBetaWarning
      ) {
        // show toast asking to confirm again
        toast.warning("检测到预发布标识，请再次点击“创建”以确认添加到 Stable 通道")
        setSkipBetaWarning(true)
      }
      return result
    },
    [skipBetaWarning],
  )

  return (
    <FormDialog<CreateSDKVersionInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="添加 SDK 版本"
      description="创建新的 SDK 版本记录（草稿）"
      schema={CreateSDKVersionSchema}
      defaultValues={{
        platform: defaultPlatform,
        version: "",
        releaseTag: "",
        channel: "stable",
        downloadUrl: "",
        changelog: "",
        minEngineVersion: "",
        skipBetaWarning: false,
      }}
      action={boundAction}
      successToast="SDK 版本已创建"
      submitLabel="创建"
    >
      {(form) => (
        <>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="platform"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>平台</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {SDK_PLATFORMS.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="channel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>发布通道</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {channels.map((c) => (
                        <SelectItem key={c} value={c}>
                          {SDK_CHANNEL_META[c]?.label ?? c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="version"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>版本号</FormLabel>
                  <FormControl>
                    <Input placeholder="v1.0.0" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="releaseTag"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>GitHub Release Tag</FormLabel>
                  <FormControl>
                    <Input placeholder="v1.0.0" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="downloadUrl"
            render={({ field }) => (
              <FormItem>
                <FormLabel>下载链接（可选）</FormLabel>
                <FormControl>
                  <Input
                    placeholder="https://github.com/…；留空则自动构建"
                    {...field}
                  />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="minEngineVersion"
            render={({ field }) => (
              <FormItem>
                <FormLabel>最低引擎版本（可选）</FormLabel>
                <FormControl>
                  <Input placeholder="例如 Unity 2020.3+" {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="changelog"
            render={({ field }) => (
              <FormItem>
                <FormLabel>更新日志（可选）</FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} />
                </FormControl>
                <p className="text-xs text-muted-foreground">
                  可直接填写文本；如需多语言请使用 JSON 格式，如 {"{"}"zh":"…"{"}"}。
                </p>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}

function EditDialog({ open, onOpenChange, channels, initial }: EditProps) {
  const platformLabel =
    SDK_PLATFORMS.find((p) => p.id === initial.platform)?.name ?? initial.platform

  return (
    <FormDialog<UpdateSDKVersionInput, { id: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="编辑 SDK 版本"
      description={`${initial.platform} · ${initial.version}`}
      schema={UpdateSDKVersionSchema}
      defaultValues={{
        id: initial.id,
        version: initial.version,
        releaseTag: initial.releaseTag,
        channel: initial.channel,
        downloadUrl: initial.downloadUrl ?? "",
        changelog: initial.changelog ?? "",
        minEngineVersion: initial.minEngineVersion ?? "",
      }}
      action={updateSDKVersionAction}
      successToast="SDK 版本已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <div className="space-y-2">
            <Label>平台</Label>
            <Input value={platformLabel} readOnly disabled />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <FormField
              control={form.control}
              name="channel"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>发布通道</FormLabel>
                  <Select value={field.value} onValueChange={field.onChange}>
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {channels.map((c) => (
                        <SelectItem key={c} value={c}>
                          {SDK_CHANNEL_META[c]?.label ?? c}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="version"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>版本号</FormLabel>
                  <FormControl>
                    <Input {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="releaseTag"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Release Tag</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="downloadUrl"
            render={({ field }) => (
              <FormItem>
                <FormLabel>下载链接</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="minEngineVersion"
            render={({ field }) => (
              <FormItem>
                <FormLabel>最低引擎版本</FormLabel>
                <FormControl>
                  <Input {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="changelog"
            render={({ field }) => (
              <FormItem>
                <FormLabel>更新日志</FormLabel>
                <FormControl>
                  <Textarea rows={3} {...field} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}
