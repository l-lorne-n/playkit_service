"use client"

import * as React from "react"
import { Ban, UserCheck } from "lucide-react"
import { Button } from "@playkit/ui"
import { ConfirmDialog } from "@playkit/console/components"
import { setUserBan } from "../_actions"
import type { UserDetail } from "../_types"

export function UserBanButton({ user }: { user: UserDetail }) {
  const [open, setOpen] = React.useState(false)
  const targetBanned = !user.banned

  return (
    <>
      <Button
        variant={user.banned ? "default" : "destructive"}
        size="sm"
        onClick={() => setOpen(true)}
      >
        {user.banned ? (
          <>
            <UserCheck className="mr-1 h-4 w-4" />
            解封用户
          </>
        ) : (
          <>
            <Ban className="mr-1 h-4 w-4" />
            封禁用户
          </>
        )}
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={user.banned ? "解封用户" : "封禁用户"}
        variant={user.banned ? "default" : "destructive"}
        description={
          <div className="space-y-2 text-sm">
            <p>
              确定要{user.banned ? "解封" : "封禁"}用户{" "}
              <strong>{user.fullName}</strong> 吗？
            </p>
            <p
              className={
                user.banned ? "text-green-600" : "text-red-600"
              }
            >
              {user.banned
                ? "解封后用户将可以正常登录系统。"
                : "封禁后用户将无法登录，可随时撤销。"}
            </p>
          </div>
        }
        confirmLabel={user.banned ? "确认解封" : "确认封禁"}
        action={() => setUserBan({ userId: user.id, banned: targetBanned })}
        successToast={user.banned ? "用户已解封" : "用户已封禁"}
      />
    </>
  )
}
