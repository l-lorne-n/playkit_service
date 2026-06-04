"use client"

import Link from "next/link"
import {
  Badge,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@playkit/ui"
import {
  ArrowLeft,
  Gamepad2,
  PauseCircle,
  Server,
} from "lucide-react"
import { UserChip } from "@/components/shared/user-chip"
import { OrgChip } from "@/components/shared/org-chip"
import { formatDbTimestamp } from "@/lib/date-utils"
import type { GameDetailData } from "../_loaders"

const ROLE_LABELS: Record<string, string> = {
  owner: "所有者",
  admin: "管理员",
  developer: "开发者",
  member: "成员",
  viewer: "只读",
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1">
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="text-sm">{children}</div>
    </div>
  )
}

export function GameDetailClient({ data }: { data: GameDetailData }) {
  const { game, members, logs } = data

  return (
    <div className="mx-auto max-w-5xl space-y-4 p-4">
      <div className="flex items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href="/games"
            className="flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            返回
          </Link>
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10">
            <Gamepad2 className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-xl font-semibold">{game.name}</h1>
            <div className="truncate font-mono text-xs text-muted-foreground">
              {game.id}
            </div>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {game.isSuspended ? (
            <Badge variant="destructive" className="gap-1">
              <PauseCircle className="h-3 w-3" />
              已暂停
            </Badge>
          ) : null}
          {game.isHosted ? (
            <Badge variant="secondary" className="gap-1">
              <Server className="h-3 w-3" />
              已托管
            </Badge>
          ) : null}
          {!game.isSuspended && !game.isHosted ? (
            <Badge>正常</Badge>
          ) : null}
        </div>
      </div>

      {/* 概览 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">概览</CardTitle>
        </CardHeader>
        <CardContent className="grid grid-cols-2 gap-4 md:grid-cols-3">
          <Field label="所有者（计费/鉴权）">
            {game.ownerType === "org" ? (
              <OrgChip orgId={game.ownerId} />
            ) : (
              <UserChip userId={game.ownerId} />
            )}
          </Field>
          <Field label="创建人">
            <UserChip userId={game.initialCreatedBy} />
          </Field>
          <Field label="渠道">
            <Badge variant="outline">{game.channelType}</Badge>
          </Field>
          <Field label="短名">
            {game.shortName ? (
              <span className="font-mono text-xs">{game.shortName}</span>
            ) : (
              "—"
            )}
          </Field>
          <Field label="计费对象">
            <Badge variant="outline">
              {game.billingTo === "developer" ? "开发者付费" : "玩家付费"}
            </Badge>
          </Field>
          <Field label="计费模式 / 折扣">
            <span>
              {game.billingMode} · {(game.discountRate * 100).toFixed(0)}%
            </span>
          </Field>
          <Field label="输入审核">
            {game.inputModeration.enabled
              ? `开启（${game.inputModeration.strategy}）`
              : "关闭"}
          </Field>
          <Field label="输出审核">
            {game.outputModeration.enabled
              ? `开启（${game.outputModeration.strategy}）`
              : "关闭"}
          </Field>
          <Field label="Steam 集成">
            {game.steamEnabled
              ? `开启${game.steamAppId ? `（${game.steamAppId}）` : ""}`
              : "关闭"}
          </Field>
          <Field label="阻止玩家 AI 访问">
            {game.blockPlayerAiAccess ? "是" : "否"}
          </Field>
          <Field label="创建时间">
            {game.createdAt ? formatDbTimestamp(game.createdAt, "zh-CN") : "—"}
          </Field>
          <Field label="更新时间">
            {game.updatedAt ? formatDbTimestamp(game.updatedAt, "zh-CN") : "—"}
          </Field>
          {game.isSuspended && game.suspensionReason ? (
            <Field label="暂停原因">{game.suspensionReason}</Field>
          ) : null}
          {game.isHosted && game.hostingReason ? (
            <Field label="托管原因">{game.hostingReason}</Field>
          ) : null}
        </CardContent>
      </Card>

      {/* 成员 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">成员 ({members.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {members.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              暂无显式成员（所有者默认拥有全部权限）
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>成员</TableHead>
                  <TableHead>角色</TableHead>
                  <TableHead>邀请人</TableHead>
                  <TableHead>加入时间</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {members.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell>
                      <UserChip userId={m.userId} />
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary">
                        {ROLE_LABELS[m.role] ?? m.role}
                      </Badge>
                    </TableCell>
                    <TableCell>
                      <UserChip userId={m.invitedBy} />
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {formatDbTimestamp(m.invitedAt, "zh-CN")}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>

      {/* 近期日志 */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">近期游戏日志</CardTitle>
        </CardHeader>
        <CardContent>
          {logs.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              暂无日志（或 ClickHouse 未配置）
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[180px]">时间</TableHead>
                  <TableHead>操作</TableHead>
                  <TableHead className="w-[220px]">用户</TableHead>
                  <TableHead className="w-[100px]">计费</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {logs.map((l) => (
                  <TableRow key={l.id}>
                    <TableCell className="text-xs text-muted-foreground">
                      {formatDbTimestamp(l.createdAt, "zh-CN")}
                    </TableCell>
                    <TableCell className="text-sm font-medium">
                      {l.action}
                    </TableCell>
                    <TableCell>
                      <UserChip userId={l.userId} />
                    </TableCell>
                    <TableCell>
                      {l.billingMode ? (
                        <Badge variant="outline" className="text-xs">
                          {l.billingMode}
                        </Badge>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
