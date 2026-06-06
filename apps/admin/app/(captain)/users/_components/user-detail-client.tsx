"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  ArrowLeft,
  Ban,
  DollarSign,
  Gamepad2,
  History,
  Pencil,
  Power,
  UserCheck,
  Wallet,
} from "lucide-react"
import {
  Avatar,
  AvatarFallback,
  AvatarImage,
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Separator,
  cn,
} from "@playkit/ui"
import type { Roles } from "@playkit/auth"
import {
  getRoleIcon,
  getRoleColor,
  getRoleLabel,
} from "@/utils/role-helpers"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { UserDetail, UserGameRow, WalletSnapshot } from "../_types"
import { UserRoleDialog } from "./user-role-dialog"
import { UserBanButton } from "./user-ban-button"
import { WalletAdjustDialog } from "./wallet-adjust-dialog"
import { WalletStatusButton } from "./wallet-status-button"

type Props = {
  user: UserDetail
  wallet: WalletSnapshot
  games: UserGameRow[]
  viewerRole: Roles
}

export function UserDetailClient({ user, wallet, games }: Props) {
  const router = useRouter()
  const [roleOpen, setRoleOpen] = React.useState(false)
  const [adjustOpen, setAdjustOpen] = React.useState(false)

  const formatUsd = (n: number) => `$${n.toFixed(4)}`

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" onClick={() => router.back()}>
          <ArrowLeft className="mr-1 h-4 w-4" />
          返回
        </Button>
      </div>

      <Card>
        <CardContent className="flex flex-col gap-4 pt-6 sm:flex-row sm:items-center">
          <Avatar className="h-16 w-16">
            <AvatarImage src={user.imageUrl ?? undefined} alt={user.fullName} />
            <AvatarFallback className="text-lg">
              {user.fullName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-semibold">{user.fullName}</h2>
              <Badge className={cn("gap-1", getRoleColor(user.role))}>
                {getRoleIcon(user.role)}
                <span>{getRoleLabel(user.role)}</span>
              </Badge>
              {user.banned ? <Badge variant="destructive">已封禁</Badge> : null}
              {user.emailVerified ? (
                <Badge variant="secondary">邮箱已验证</Badge>
              ) : (
                <Badge variant="outline">邮箱未验证</Badge>
              )}
            </div>
            <div className="text-sm text-muted-foreground">
              {user.email ?? "—"}
              {user.phoneNumber ? ` · ${user.phoneNumber}` : ""}
            </div>
            <div className="text-xs text-muted-foreground">
              用户 ID：<code className="rounded bg-muted px-1 py-0.5">{user.id}</code>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => setRoleOpen(true)}>
              <Pencil className="mr-1 h-4 w-4" />
              修改角色
            </Button>
            <UserBanButton user={user} />
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <UserCheck className="h-4 w-4" />
              基本信息
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">注册时间</span>
              <span>{formatDbTimestamp(user.createdAt)}</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">最近登录</span>
              <span>
                {user.lastSignInAt
                  ? formatDbTimestamp(user.lastSignInAt)
                  : "—"}
              </span>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground">当前角色</span>
              <span className="font-medium">{getRoleLabel(user.role)}</span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
            <CardTitle className="flex items-center gap-2">
              <Wallet className="h-4 w-4" />
              钱包
            </CardTitle>
            {wallet ? (
              <Badge variant={wallet.isActive ? "secondary" : "destructive"}>
                {wallet.isActive ? "活跃" : "已暂停"}
              </Badge>
            ) : null}
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            {wallet ? (
              <>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">当前余额</span>
                  <span className="text-lg font-semibold text-primary">
                    {formatUsd(wallet.balanceUsd)}
                  </span>
                </div>
                <Separator />
                <div className="grid grid-cols-2 gap-2 text-xs text-muted-foreground">
                  <div>
                    累计充值
                    <div className="mt-0.5 text-base font-medium text-foreground">
                      {formatUsd(wallet.totalRechargedUsd)}
                    </div>
                  </div>
                  <div>
                    累计消耗
                    <div className="mt-0.5 text-base font-medium text-foreground">
                      {formatUsd(wallet.totalConsumedUsd)}
                    </div>
                  </div>
                </div>
                <Separator />
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    size="sm"
                    onClick={() => setAdjustOpen(true)}
                    variant="default"
                  >
                    <DollarSign className="mr-1 h-4 w-4" />
                    调整余额
                  </Button>
                  <WalletStatusButton
                    userId={user.id}
                    isActive={wallet.isActive}
                  />
                  <Button variant="ghost" size="sm" asChild>
                    <Link href={`/users/${user.id}/transactions`}>
                      <History className="mr-1 h-4 w-4" />
                      交易记录
                    </Link>
                  </Button>
                </div>
              </>
            ) : (
              <div className="text-sm text-muted-foreground">
                该用户尚未开通钱包。
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between space-y-0">
          <CardTitle className="flex items-center gap-2">
            <Gamepad2 className="h-4 w-4" />
            游戏（{games.length}）
          </CardTitle>
        </CardHeader>
        <CardContent>
          {games.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              该用户名下暂无游戏
            </div>
          ) : (
            <ul className="divide-y">
              {games.map((g) => (
                <li
                  key={g.id}
                  className="flex items-center justify-between py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-medium">{g.name}</div>
                    <div className="font-mono text-xs text-muted-foreground">
                      {g.id.slice(0, 8)}…
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {g.isSuspended ? (
                      <Badge variant="destructive">已暂停</Badge>
                    ) : g.isHosted ? (
                      <Badge variant="secondary">已托管</Badge>
                    ) : (
                      <Badge variant="outline">正常</Badge>
                    )}
                    <span className="text-xs text-muted-foreground">
                      {g.createdAt ? formatDbTimestamp(g.createdAt) : "—"}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <UserRoleDialog
        open={roleOpen}
        onOpenChange={setRoleOpen}
        user={user}
      />
      {wallet ? (
        <WalletAdjustDialog
          open={adjustOpen}
          onOpenChange={setAdjustOpen}
          userId={user.id}
          balance={wallet.balanceUsd}
        />
      ) : null}
    </div>
  )
}
