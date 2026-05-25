"use client"

import * as React from "react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Textarea,
} from "@playkit/ui"
import { toast } from "sonner"
import type { DisplayScope } from "../_types"
import type { ModelRowVM } from "../_types"
import { upsertModelDisplayAction } from "../_actions"

type Props = { models: ModelRowVM[] }

/**
 * Section C — `model_display` editor.
 *
 * Two flat lists: one row per model (scope='model'), one row per binding
 * (scope='binding'). Each row exposes the editable knobs. Updates are upserts
 * keyed by code; missing fields are preserved (the action treats `undefined`
 * as "keep existing value").
 *
 * Lossy: `description_override` here is plain text — the catalog's
 * `description` is JSON i18n. Use sparingly and prefer editing catalog source
 * for permanent copy changes.
 */
export function DisplayKnobsSection({ models }: Props) {
  const modelRows = models
  const bindingRows = models.flatMap((m) => m.bindings)

  return (
    <div className="space-y-6">
      <div className="rounded-lg border bg-muted/30 p-3 text-sm text-muted-foreground">
        营销/展示配置写入 <code className="rounded bg-background px-1">model_display</code>
        表。覆盖文本会丢失目录的 i18n JSON 结构，请谨慎使用。
      </div>

      <Card>
        <CardHeader>
          <CardTitle>模型级（scope=model）</CardTitle>
        </CardHeader>
        <CardContent>
          <DisplayTable
            scope="model"
            rows={modelRows.map((m) => ({
              code: m.modelName,
              displayLabel: m.modelName,
              isRecommended: m.display?.is_recommended ?? false,
              displayOrder: m.display?.display_order ?? 0,
              badgeText: m.display?.badge_text ?? null,
              descriptionOverride: m.display?.description_override ?? null,
              iconOverride: m.display?.icon_override ?? null,
              hasRow: m.display != null,
            }))}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Binding 级（scope=binding）</CardTitle>
        </CardHeader>
        <CardContent>
          <DisplayTable
            scope="binding"
            rows={bindingRows.map((b) => ({
              code: b.code,
              displayLabel: b.code,
              isRecommended: b.display?.is_recommended ?? false,
              displayOrder: b.display?.display_order ?? 0,
              badgeText: b.display?.badge_text ?? null,
              descriptionOverride: b.display?.description_override ?? null,
              iconOverride: b.display?.icon_override ?? null,
              hasRow: b.display != null,
            }))}
          />
        </CardContent>
      </Card>
    </div>
  )
}

type DisplayRowProjection = {
  code: string
  displayLabel: string
  isRecommended: boolean
  displayOrder: number
  badgeText: string | null
  descriptionOverride: string | null
  iconOverride: string | null
  hasRow: boolean
}

function DisplayTable({
  scope,
  rows,
}: {
  scope: DisplayScope
  rows: DisplayRowProjection[]
}) {
  const [editing, setEditing] = React.useState<DisplayRowProjection | null>(
    null,
  )

  return (
    <>
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Code</TableHead>
            <TableHead className="w-20">推荐</TableHead>
            <TableHead className="w-20">order</TableHead>
            <TableHead>Badge</TableHead>
            <TableHead>状态</TableHead>
            <TableHead className="w-24" />
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.code}>
              <TableCell>
                <code className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {r.displayLabel}
                </code>
              </TableCell>
              <TableCell>
                {r.isRecommended ? (
                  <Badge variant="default" className="text-xs">
                    是
                  </Badge>
                ) : (
                  <span className="text-xs text-muted-foreground">否</span>
                )}
              </TableCell>
              <TableCell className="tabular-nums text-sm">
                {r.displayOrder}
              </TableCell>
              <TableCell className="text-sm">
                {r.badgeText ?? <span className="text-muted-foreground">—</span>}
              </TableCell>
              <TableCell>
                {r.hasRow ? (
                  <Badge variant="outline" className="text-xs">
                    已配置
                  </Badge>
                ) : (
                  <Badge variant="secondary" className="text-xs">
                    默认
                  </Badge>
                )}
              </TableCell>
              <TableCell>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setEditing(r)}
                >
                  编辑
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>

      {editing && (
        <EditDisplayDialog
          scope={scope}
          row={editing}
          onClose={() => setEditing(null)}
        />
      )}
    </>
  )
}

function EditDisplayDialog({
  scope,
  row,
  onClose,
}: {
  scope: DisplayScope
  row: DisplayRowProjection
  onClose: () => void
}) {
  const [isRecommended, setIsRecommended] = React.useState(row.isRecommended)
  const [displayOrder, setDisplayOrder] = React.useState(row.displayOrder)
  const [badgeText, setBadgeText] = React.useState(row.badgeText ?? "")
  const [descriptionOverride, setDescriptionOverride] = React.useState(
    row.descriptionOverride ?? "",
  )
  const [iconOverride, setIconOverride] = React.useState(row.iconOverride ?? "")
  const [pending, startTransition] = React.useTransition()

  const save = () => {
    startTransition(async () => {
      const r = await upsertModelDisplayAction({
        code: row.code,
        scope,
        is_recommended: isRecommended,
        display_order: displayOrder,
        badge_text: badgeText.trim().length > 0 ? badgeText.trim() : null,
        description_override:
          descriptionOverride.trim().length > 0
            ? descriptionOverride.trim()
            : null,
        icon_override:
          iconOverride.trim().length > 0 ? iconOverride.trim() : null,
      })
      if (r.ok) {
        toast.success(`${row.code} 展示配置已保存`)
        onClose()
      } else {
        toast.error(r.message ||"保存失败")
      }
    })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>编辑展示配置 · {row.displayLabel}</DialogTitle>
          <DialogDescription>
            scope = <code>{scope}</code> · code = <code>{row.code}</code>
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <Label>推荐徽章</Label>
            <Switch
              checked={isRecommended}
              onCheckedChange={setIsRecommended}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="display-order">展示顺序</Label>
            <Input
              id="display-order"
              type="number"
              min={0}
              max={10000}
              value={displayOrder}
              onChange={(e) => setDisplayOrder(Number(e.target.value) || 0)}
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="badge-text">Badge 文案</Label>
            <Input
              id="badge-text"
              maxLength={64}
              value={badgeText}
              onChange={(e) => setBadgeText(e.target.value)}
              placeholder="（留空清除）"
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="desc-override">说明覆盖（plain text）</Label>
            <Textarea
              id="desc-override"
              rows={3}
              maxLength={2000}
              value={descriptionOverride}
              onChange={(e) => setDescriptionOverride(e.target.value)}
              placeholder="（留空清除；会丢失 i18n 结构）"
              disabled={pending}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="icon-override">图标覆盖</Label>
            <Input
              id="icon-override"
              maxLength={500}
              value={iconOverride}
              onChange={(e) => setIconOverride(e.target.value)}
              placeholder="（留空清除）"
              disabled={pending}
            />
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={pending}>
            取消
          </Button>
          <Button onClick={save} disabled={pending}>
            保存
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
