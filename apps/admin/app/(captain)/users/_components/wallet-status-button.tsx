"use client"

import * as React from "react"
import { Power } from "lucide-react"
import { Button } from "@playkit/ui"
import { ConfirmDialog } from "@playkit/console/components"
import { setUserWalletStatus } from "../_actions"

type Props = {
  userId: string
  isActive: boolean
}

export function WalletStatusButton({ userId, isActive }: Props) {
  const [open, setOpen] = React.useState(false)
  const target = !isActive

  return (
    <>
      <Button
        size="sm"
        variant={isActive ? "outline" : "secondary"}
        onClick={() => setOpen(true)}
      >
        <Power className="mr-1 h-4 w-4" />
        {isActive ? "暂停钱包" : "激活钱包"}
      </Button>

      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={isActive ? "暂停钱包" : "激活钱包"}
        variant={isActive ? "destructive" : "default"}
        description={
          isActive
            ? "暂停后该用户将无法进行任何 API 调用。是否继续？"
            : "激活后该用户可以正常使用平台服务。是否继续？"
        }
        confirmLabel={isActive ? "确认暂停" : "确认激活"}
        action={() => setUserWalletStatus({ userId, active: target })}
        successToast={isActive ? "钱包已暂停" : "钱包已激活"}
      />
    </>
  )
}
