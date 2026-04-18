"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Ban, Gift, Pencil, Plus, Trash2 } from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Switch,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import { formatDbTimestamp } from "@/lib/date-utils"
import type {
  DeveloperGiftClaimRow,
  GiftCodeRow,
  GiftsBundle,
  RechargePromotionRow,
} from "../_types"
import {
  deleteGiftCodeAction,
  deletePromotionAction,
  disableGiftCodeAction,
  togglePromotionAction,
} from "../_actions"
import { CreateGiftCodeDialog } from "./create-gift-code-dialog"
import { PromotionFormDialog } from "./promotion-form-dialog"

type Props = {
  bundle: GiftsBundle
}

export function GiftsPageClient({ bundle }: Props) {
  const t = useTranslations("studio.monetize.gifts")
  return (
    <Tabs defaultValue="codes" className="space-y-4">
      <TabsList>
        <TabsTrigger value="codes">{t("tab.codes")}</TabsTrigger>
        <TabsTrigger value="dev">{t("tab.dev")}</TabsTrigger>
        <TabsTrigger value="promos">{t("tab.promos")}</TabsTrigger>
      </TabsList>

      <TabsContent value="codes">
        <GiftCodesTab bundle={bundle} />
      </TabsContent>

      <TabsContent value="dev">
        <DeveloperGiftsTab bundle={bundle} />
      </TabsContent>

      <TabsContent value="promos">
        <PromotionsTab bundle={bundle} />
      </TabsContent>
    </Tabs>
  )
}

/* ---------- Gift codes ---------- */

function GiftCodesTab({ bundle }: { bundle: GiftsBundle }) {
  const t = useTranslations("studio.monetize.gifts.codes")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [disableTarget, setDisableTarget] = React.useState<GiftCodeRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<GiftCodeRow | null>(null)

  const canManage = bundle.canManageCodes

  const columns: DataTableColumn<GiftCodeRow>[] = [
    {
      key: "code",
      header: t("col.code"),
      cell: (row: GiftCodeRow) => (
        <code className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs tracking-wider">
          {row.code}
        </code>
      ),
    },
    {
      key: "credits",
      header: t("col.credits"),
      align: "right",
      width: "100px",
      cell: (row: GiftCodeRow) => (
        <span className="tabular-nums">${row.creditsUsd.toFixed(2)}</span>
      ),
    },
    {
      key: "uses",
      header: t("col.uses"),
      align: "right",
      width: "100px",
      cell: (row: GiftCodeRow) => (
        <span className="tabular-nums">
          {row.currentUses}/{row.maxUses}
        </span>
      ),
    },
    {
      key: "expires",
      header: t("col.expires"),
      width: "160px",
      cell: (row: GiftCodeRow) => (
        <span className="text-xs text-muted-foreground">
          {row.expiresAt ? formatDbTimestamp(row.expiresAt) : t("col.noExpiry")}
        </span>
      ),
    },
    {
      key: "status",
      header: t("col.status"),
      width: "90px",
      cell: (row: GiftCodeRow) =>
        row.isActive ? (
          <Badge variant="secondary">{t("status.active")}</Badge>
        ) : (
          <Badge variant="outline">{t("status.inactive")}</Badge>
        ),
    },
    ...(canManage
      ? ([
          {
            key: "actions",
            header: "",
            align: "right" as const,
            width: "120px",
            cell: (row: GiftCodeRow) => (
              <div className="flex items-center justify-end gap-1">
                {row.isActive ? (
                  <Button
                    variant="ghost"
                    size="icon"
                    onClick={() => setDisableTarget(row)}
                    title={t("disable")}
                  >
                    <Ban className="h-4 w-4" />
                  </Button>
                ) : null}
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleteTarget(row)}
                  title={t("delete")}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ),
          },
        ] as DataTableColumn<GiftCodeRow>[])
      : []),
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="h-4 w-4" />
            {t("title")}
          </CardTitle>
        </div>
        {canManage ? (
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            <Plus className="mr-1 h-4 w-4" />
            {t("create")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={bundle.giftCodes}
          rowKey={(r) => r.id}
          emptyTitle={t("empty")}
        />
      </CardContent>

      <CreateGiftCodeDialog open={createOpen} onOpenChange={setCreateOpen} />

      {disableTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDisableTarget(null)}
          title={t("disableConfirm.title")}
          description={t("disableConfirm.desc", { code: disableTarget.code })}
          confirmLabel={t("disable")}
          variant="destructive"
          successToast={t("disableConfirm.success")}
          action={() => disableGiftCodeAction({ id: disableTarget.id })}
        />
      ) : null}

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title={t("deleteConfirm.title")}
          description={t("deleteConfirm.desc", { code: deleteTarget.code })}
          confirmLabel={t("delete")}
          variant="destructive"
          successToast={t("deleteConfirm.success")}
          action={() => deleteGiftCodeAction({ id: deleteTarget.id })}
        />
      ) : null}
    </Card>
  )
}

/* ---------- Developer gifts ---------- */

function DeveloperGiftsTab({ bundle }: { bundle: GiftsBundle }) {
  const t = useTranslations("studio.monetize.gifts.dev")
  const columns: DataTableColumn<DeveloperGiftClaimRow>[] = [
    {
      key: "name",
      header: t("col.name"),
      cell: (row: DeveloperGiftClaimRow) => (
        <div>
          <div className="text-sm">{row.giftDisplayName}</div>
          <div className="font-mono text-[11px] text-muted-foreground">
            {row.giftName}
          </div>
        </div>
      ),
    },
    {
      key: "kind",
      header: t("col.kind"),
      width: "110px",
      cell: (row: DeveloperGiftClaimRow) => (
        <Badge variant="outline">{t(`kind.${row.giftKind}`)}</Badge>
      ),
    },
    {
      key: "amount",
      header: t("col.amount"),
      align: "right",
      width: "110px",
      cell: (row: DeveloperGiftClaimRow) => (
        <span className="tabular-nums">
          {row.giftKind === "balance" || row.giftKind === "credits"
            ? `$${row.amountClaimed.toFixed(2)}`
            : "—"}
        </span>
      ),
    },
    {
      key: "status",
      header: t("col.status"),
      width: "110px",
      cell: (row: DeveloperGiftClaimRow) => (
        <Badge
          variant={
            row.status === "failed"
              ? "destructive"
              : row.status === "processed"
                ? "secondary"
                : "outline"
          }
        >
          {t(`status.${row.status}`)}
        </Badge>
      ),
    },
    {
      key: "claimed",
      header: t("col.claimed"),
      width: "160px",
      cell: (row: DeveloperGiftClaimRow) => (
        <span className="text-xs text-muted-foreground">
          {formatDbTimestamp(row.claimedAt)}
        </span>
      ),
    },
  ]
  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-base">
          <Gift className="h-4 w-4" />
          {t("title")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={bundle.developerGifts}
          rowKey={(r) => r.id}
          emptyTitle={t("empty")}
        />
      </CardContent>
    </Card>
  )
}

/* ---------- Promotions ---------- */

function PromotionsTab({ bundle }: { bundle: GiftsBundle }) {
  const t = useTranslations("studio.monetize.gifts.promos")
  const [deleteTarget, setDeleteTarget] = React.useState<RechargePromotionRow | null>(
    null,
  )
  const [formOpen, setFormOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<RechargePromotionRow | null>(null)
  const canManage = bundle.canManagePromotions

  const { run: toggleRun } = useAction(togglePromotionAction, {
    errorToast: true,
  })

  const columns: DataTableColumn<RechargePromotionRow>[] = [
    {
      key: "name",
      header: t("col.name"),
      cell: (row: RechargePromotionRow) => (
        <div>
          <div className="text-sm font-medium">{row.displayName}</div>
          <div className="font-mono text-[11px] text-muted-foreground">
            {row.name}
          </div>
        </div>
      ),
    },
    {
      key: "type",
      header: t("col.type"),
      width: "130px",
      cell: (row: RechargePromotionRow) => (
        <Badge variant="outline">{t(`type.${row.promotionType}`)}</Badge>
      ),
    },
    {
      key: "discount",
      header: t("col.discount"),
      align: "right",
      width: "120px",
      cell: (row: RechargePromotionRow) => (
        <span className="tabular-nums text-sm">
          {row.discountRate !== null
            ? `${(row.discountRate * 100).toFixed(0)}%`
            : row.discountAmount !== null
              ? `$${row.discountAmount.toFixed(2)}`
              : "—"}
        </span>
      ),
    },
    {
      key: "active",
      header: t("col.active"),
      align: "center",
      width: "90px",
      cell: (row: RechargePromotionRow) =>
        canManage ? (
          <Switch
            checked={row.isActive}
            onCheckedChange={(next) =>
              void toggleRun({ id: row.id, isActive: next })
            }
            aria-label={`${t("col.active")}: ${row.displayName}`}
          />
        ) : row.isActive ? (
          <Badge>{t("status.active")}</Badge>
        ) : (
          <Badge variant="secondary">{t("status.inactive")}</Badge>
        ),
    },
    ...(canManage
      ? ([
          {
            key: "actions",
            header: "",
            align: "right" as const,
            width: "100px",
            cell: (row: RechargePromotionRow) => (
              <div className="flex items-center justify-end gap-1">
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => {
                    setEditTarget(row)
                    setFormOpen(true)
                  }}
                  title={t("edit")}
                >
                  <Pencil className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  onClick={() => setDeleteTarget(row)}
                  title={t("delete")}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            ),
          },
        ] as DataTableColumn<RechargePromotionRow>[])
      : []),
  ]

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Gift className="h-4 w-4" />
            {t("title")}
          </CardTitle>
        </div>
        {canManage ? (
          <Button
            size="sm"
            onClick={() => {
              setEditTarget(null)
              setFormOpen(true)
            }}
          >
            <Plus className="mr-1 h-4 w-4" />
            {t("create")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent>
        <DataTable
          columns={columns}
          rows={bundle.promotions}
          rowKey={(r) => r.id}
          emptyTitle={t("empty")}
        />
      </CardContent>

      <PromotionFormDialog
        open={formOpen}
        onOpenChange={(o) => {
          setFormOpen(o)
          if (!o) setEditTarget(null)
        }}
        editing={editTarget}
      />

      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title={t("deleteConfirm.title")}
          description={t("deleteConfirm.desc", { name: deleteTarget.displayName })}
          confirmLabel={t("delete")}
          variant="destructive"
          successToast={t("deleteConfirm.success")}
          action={() => deletePromotionAction({ id: deleteTarget.id })}
        />
      ) : null}
    </Card>
  )
}
