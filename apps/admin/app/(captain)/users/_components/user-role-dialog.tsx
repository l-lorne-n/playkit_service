"use client"

import * as React from "react"
import {
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  UpdateUserRoleSchema,
  type UpdateUserRoleInput,
} from "../_schemas"
import { updateUserRole } from "../_actions"
import type { UserDetail } from "../_types"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  user: UserDetail
}

export function UserRoleDialog({ open, onOpenChange, user }: Props) {
  return (
    <FormDialog<UpdateUserRoleInput, { userId: string; role: string }>
      open={open}
      onOpenChange={onOpenChange}
      title="修改用户角色"
      description={`调整 ${user.fullName} 的平台角色。`}
      schema={UpdateUserRoleSchema}
      defaultValues={{ userId: user.id, role: user.role }}
      action={updateUserRole}
      successToast="角色已更新"
      submitLabel="保存"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="role"
            render={({ field }) => (
              <FormItem>
                <FormLabel>角色</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue placeholder="选择角色" />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="player">玩家</SelectItem>
                    <SelectItem value="developer">开发者</SelectItem>
                    <SelectItem value="maintainer">维护者</SelectItem>
                    <SelectItem value="administrator">管理员</SelectItem>
                    <SelectItem value="super_admin">超级管理员</SelectItem>
                    <SelectItem value="creator">创始人</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950 dark:text-amber-200">
            ⚠️ 角色变更会立即影响用户的平台访问权限。请确认目标角色与用户实际职责相符。
          </div>
        </>
      )}
    </FormDialog>
  )
}
