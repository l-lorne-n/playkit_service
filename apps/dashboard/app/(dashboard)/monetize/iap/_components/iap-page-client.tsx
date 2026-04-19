"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import type { z } from "zod"
import {
  Alert,
  AlertDescription,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Switch,
  Textarea,
} from "@playkit/ui"
import {
  ConfirmDialog,
  DataTable,
  type DataTableColumn,
  EmptyState,
  FormDialog,
  PageToolbar,
} from "@playkit/console/components"
import { useAction } from "@playkit/console/hooks"
import {
  CheckCircle2,
  Info,
  Pencil,
  Plus,
  ShoppingCart,
  Trash2,
  XCircle,
} from "lucide-react"
import { ChannelPicker } from "../../_lib/no-channel"
import type { IapBundle, IapRow } from "../_types"
import {
  CreateIapSchema,
  type CreateIapInput,
  type UpdateIapInput,
  UpdateIapSchema,
} from "../_schemas"
import {
  createIapAction,
  deleteIapAction,
  toggleIapActiveAction,
  updateIapAction,
} from "../_actions"

type Props = {
  bundle: IapBundle
  channels: { id: string; name: string; channelType: string | null }[]
}

export function IapPageClient({ bundle, channels }: Props) {
  const t = useTranslations("dashboard.monetize.iap")
  const [search, setSearch] = React.useState("")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [editTarget, setEditTarget] = React.useState<IapRow | null>(null)
  const [deleteTarget, setDeleteTarget] = React.useState<IapRow | null>(null)

  const filtered = React.useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return bundle.products
    return bundle.products.filter(
      (p) =>
        p.sku.toLowerCase().includes(q) ||
        p.name.toLowerCase().includes(q) ||
        (p.platformProductId ?? "").toLowerCase().includes(q),
    )
  }, [bundle.products, search])

  const { run: toggleRun } = useAction(toggleIapActiveAction, {
    errorToast: true,
  })

  const columns: DataTableColumn<IapRow>[] = [
    {
      key: "sku",
      header: t("col.sku"),
      cell: (row: IapRow) => (
        <code className="rounded border bg-muted px-1.5 py-0.5 font-mono text-xs">
          {row.sku}
        </code>
      ),
    },
    { key: "name", header: t("col.name"), cell: (row: IapRow) => row.name },
    {
      key: "price",
      header: t("col.price"),
      align: "right",
      width: "120px",
      cell: (row: IapRow) => <span>${row.priceUsd.toFixed(2)}</span>,
    },
    ...(!bundle.isStandalone
      ? [
          {
            key: "rate",
            header: t("col.rate"),
            align: "right" as const,
            width: "110px",
            cell: (row: IapRow) => (
              <span className="text-xs text-muted-foreground">
                {(row.rechargeRate * 100).toFixed(0)}%
              </span>
            ),
          },
        ]
      : []),
    {
      key: "display",
      header: t("col.display"),
      align: "right",
      width: "130px",
      cell: (row: IapRow) => (
        <span className="font-medium">{Math.round(row.displayAmount)}</span>
      ),
    },
    {
      key: "active",
      header: t("col.status"),
      align: "center",
      width: "110px",
      cell: (row: IapRow) =>
        bundle.isModifiable ? (
          <Switch
            checked={row.isActive}
            onCheckedChange={(next) =>
              void toggleRun({
                channelId: bundle.channelId,
                productId: row.id,
                isActive: next,
              })
            }
            aria-label={`${t("col.status")}: ${row.sku}`}
          />
        ) : row.isActive ? (
          <Badge>{t("status.active")}</Badge>
        ) : (
          <Badge variant="secondary">{t("status.inactive")}</Badge>
        ),
    },
    {
      key: "actions",
      header: "",
      width: "100px",
      align: "right",
      cell: (row: IapRow) =>
        bundle.isModifiable ? (
          <div className="flex items-center justify-end gap-1">
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation()
                setEditTarget(row)
              }}
            >
              <Pencil className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              onClick={(e) => {
                e.stopPropagation()
                setDeleteTarget(row)
              }}
            >
              <Trash2 className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ) : null,
    },
  ].filter(Boolean) as DataTableColumn<IapRow>[]

  const createDefaults: CreateIapInput = {
    channelId: bundle.channelId,
    sku: "",
    name: "",
    description: "",
    priceUsd: 0.99,
    rechargeRate: bundle.isStandalone ? 1 : 0.65,
    platformProductId: "",
    isActive: true,
  }

  return (
    <div className="space-y-4">
      <ChannelPicker channels={channels} currentChannelId={bundle.channelId} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ShoppingCart className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <PageToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t("searchPlaceholder")}
            right={
              bundle.isModifiable ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus className="mr-2 h-4 w-4" />
                  {t("create")}
                </Button>
              ) : null
            }
          />

          {/* Desktop table */}
          <div className="hidden md:block">
            <DataTable
              columns={columns}
              rows={filtered}
              rowKey={(r) => r.id}
              emptyTitle={t("empty.title")}
              emptyDescription={t("empty.description")}
              emptyAction={
                bundle.isModifiable ? (
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" />
                    {t("create")}
                  </Button>
                ) : null
              }
            />
          </div>

          {/* Mobile card list */}
          <div className="space-y-2 md:hidden">
            {filtered.length === 0 ? (
              <EmptyState
                icon={<ShoppingCart className="h-6 w-6" />}
                title={t("empty.title")}
                description={t("empty.description")}
                action={
                  bundle.isModifiable ? (
                    <Button size="sm" onClick={() => setCreateOpen(true)}>
                      <Plus className="mr-2 h-4 w-4" />
                      {t("create")}
                    </Button>
                  ) : null
                }
              />
            ) : (
              filtered.map((row) => (
                <MobileRow
                  key={row.id}
                  row={row}
                  isStandalone={bundle.isStandalone}
                  isModifiable={bundle.isModifiable}
                  onEdit={() => setEditTarget(row)}
                  onDelete={() => setDeleteTarget(row)}
                  onToggle={(next) =>
                    void toggleRun({
                      channelId: bundle.channelId,
                      productId: row.id,
                      isActive: next,
                    })
                  }
                />
              ))
            )}
          </div>

          {!bundle.isModifiable ? (
            <Alert>
              <Info className="h-4 w-4" />
              <AlertDescription>{t("readOnlyNotice")}</AlertDescription>
            </Alert>
          ) : null}
        </CardContent>
      </Card>

      {/* Create */}
      {createOpen ? (
        <FormDialog<CreateIapInput, { id: string }>
          open={createOpen}
          onOpenChange={setCreateOpen}
          title={t("dialog.createTitle")}
          description={t("dialog.createDescription")}
          schema={
            CreateIapSchema as unknown as z.ZodType<
              CreateIapInput,
              z.ZodTypeDef,
              CreateIapInput
            >
          }
          defaultValues={createDefaults}
          action={createIapAction}
          submitLabel={t("dialog.create")}
          cancelLabel={t("dialog.cancel")}
          successToast={t("dialog.createSuccess")}
        >
          {(form) => (
            <IapFormFields form={form} isStandalone={bundle.isStandalone} />
          )}
        </FormDialog>
      ) : null}

      {/* Edit */}
      {editTarget ? (
        <FormDialog<UpdateIapInput, { id: string }>
          open={!!editTarget}
          onOpenChange={(o) => !o && setEditTarget(null)}
          title={t("dialog.editTitle")}
          description={t("dialog.editDescription")}
          schema={
            UpdateIapSchema as unknown as z.ZodType<
              UpdateIapInput,
              z.ZodTypeDef,
              UpdateIapInput
            >
          }
          defaultValues={{
            channelId: bundle.channelId,
            productId: editTarget.id,
            sku: editTarget.sku,
            name: editTarget.name,
            description: editTarget.description ?? "",
            priceUsd: editTarget.priceUsd,
            rechargeRate: editTarget.rechargeRate,
            platformProductId: editTarget.platformProductId ?? "",
            isActive: editTarget.isActive,
          }}
          action={updateIapAction}
          submitLabel={t("dialog.save")}
          cancelLabel={t("dialog.cancel")}
          successToast={t("dialog.editSuccess")}
        >
          {(form) => (
            <IapFormFields
              form={form}
              isStandalone={bundle.isStandalone}
              skuLocked
            />
          )}
        </FormDialog>
      ) : null}

      {/* Delete */}
      {deleteTarget ? (
        <ConfirmDialog
          open
          onOpenChange={(o) => !o && setDeleteTarget(null)}
          title={t("dialog.deleteTitle")}
          description={
            <p>
              {t("dialog.deleteDescription")}{" "}
              <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
                {deleteTarget.sku}
              </code>
            </p>
          }
          confirmLabel={t("dialog.delete")}
          cancelLabel={t("dialog.cancel")}
          variant="destructive"
          successToast={t("dialog.deleteSuccess")}
          action={() =>
            deleteIapAction({
              channelId: bundle.channelId,
              productId: deleteTarget.id,
            })
          }
        />
      ) : null}
    </div>
  )
}

function MobileRow({
  row,
  isStandalone,
  isModifiable,
  onEdit,
  onDelete,
  onToggle,
}: {
  row: IapRow
  isStandalone: boolean
  isModifiable: boolean
  onEdit: () => void
  onDelete: () => void
  onToggle: (next: boolean) => void
}) {
  const t = useTranslations("dashboard.monetize.iap")
  return (
    <div className="space-y-2 rounded-md border bg-background p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="font-medium">{row.name}</div>
          <code className="mt-1 inline-block rounded bg-muted px-1.5 py-0.5 font-mono text-[11px]">
            {row.sku}
          </code>
        </div>
        <div className="flex items-center gap-2">
          {row.isActive ? (
            <CheckCircle2 className="h-4 w-4 text-emerald-500" />
          ) : (
            <XCircle className="h-4 w-4 text-muted-foreground" />
          )}
          {isModifiable ? (
            <Switch checked={row.isActive} onCheckedChange={onToggle} />
          ) : null}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
        <span>${row.priceUsd.toFixed(2)}</span>
        {!isStandalone ? (
          <span>
            {t("col.rate")}: {(row.rechargeRate * 100).toFixed(0)}%
          </span>
        ) : null}
        <span>
          {t("col.display")}: {Math.round(row.displayAmount)}
        </span>
      </div>
      {isModifiable ? (
        <div className="flex items-center justify-end gap-1 pt-1">
          <Button variant="ghost" size="sm" onClick={onEdit}>
            <Pencil className="mr-1 h-3.5 w-3.5" />
            {t("mobile.edit")}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="text-destructive"
            onClick={onDelete}
          >
            <Trash2 className="mr-1 h-3.5 w-3.5" />
            {t("mobile.delete")}
          </Button>
        </div>
      ) : null}
    </div>
  )
}

type IapFormShape = {
  channelId: string
  sku: string
  name: string
  description?: string | null
  priceUsd: number
  rechargeRate: number
  platformProductId?: string | null
  isActive: boolean
  productId?: string
}

type IapFormLike = {
  control: unknown
  watch: (name: keyof IapFormShape) => unknown
}

function IapFormFields({
  form,
  isStandalone,
  skuLocked,
}: {
  form: IapFormLike
  isStandalone: boolean
  skuLocked?: boolean
}) {
  const control = form.control as never
  const t = useTranslations("dashboard.monetize.iap.fields")
  const priceUsd = Number(form.watch("priceUsd") ?? 0)
  const rechargeRate = Number(form.watch("rechargeRate") ?? 0)

  return (
    <>
      <FormField
        control={control}
        name="sku"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("skuLabel")}</FormLabel>
            <FormControl>
              <Input
                {...field}
                disabled={skuLocked}
                placeholder={t("skuPlaceholder")}
                onChange={(e) => field.onChange(e.target.value.toLowerCase())}
              />
            </FormControl>
            <FormDescription>{t("skuHelp")}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="name"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("nameLabel")}</FormLabel>
            <FormControl>
              <Input {...field} placeholder={t("namePlaceholder")} />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="description"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("descriptionLabel")}</FormLabel>
            <FormControl>
              <Textarea
                {...field}
                value={field.value ?? ""}
                rows={2}
                placeholder={t("descriptionPlaceholder")}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="priceUsd"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("priceLabel")}</FormLabel>
            <FormControl>
              <Input
                type="number"
                min={0.01}
                step={0.01}
                {...field}
                value={field.value ?? ""}
                onChange={(e) => field.onChange(e.target.valueAsNumber)}
              />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      {!isStandalone ? (
        <FormField
          control={control}
          name="rechargeRate"
          render={({ field }) => (
            <FormItem>
              <FormLabel>{t("rateLabel")}</FormLabel>
              <FormControl>
                <div className="flex items-center gap-2">
                  <Input
                    type="number"
                    min={0}
                    max={1}
                    step={0.01}
                    {...field}
                    value={field.value ?? ""}
                    onChange={(e) => field.onChange(e.target.valueAsNumber)}
                    className="w-24"
                  />
                  <span className="text-xs text-muted-foreground">
                    ({(Number(field.value ?? 0) * 100).toFixed(0)}%)
                  </span>
                </div>
              </FormControl>
              <FormDescription>
                ${priceUsd.toFixed(2)} × {rechargeRate.toFixed(2)} = $
                {(priceUsd * rechargeRate).toFixed(2)} {t("creditPreview")}
              </FormDescription>
              <FormMessage />
            </FormItem>
          )}
        />
      ) : null}
      <FormField
        control={control}
        name="platformProductId"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t("platformIdLabel")}</FormLabel>
            <FormControl>
              <Input
                {...field}
                value={field.value ?? ""}
                placeholder={t("platformIdPlaceholder")}
              />
            </FormControl>
            <FormDescription>{t("platformIdHelp")}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={control}
        name="isActive"
        render={({ field }) => (
          <FormItem className="flex flex-row items-center justify-between rounded-md border p-3">
            <div className="space-y-0.5">
              <FormLabel className="text-sm">{t("activeLabel")}</FormLabel>
              <FormDescription className="text-xs">
                {t("activeHelp")}
              </FormDescription>
            </div>
            <FormControl>
              <Switch checked={field.value} onCheckedChange={field.onChange} />
            </FormControl>
          </FormItem>
        )}
      />
    </>
  )
}
