"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { useTranslations, useLocale } from "next-intl"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardContent,
  CardDescription,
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
  RadioGroup,
  RadioGroupItem,
  Textarea,
} from "@playkit/ui"
import { useAction } from "@playkit/console/hooks"
import {
  AlertTriangle,
  ArrowRightLeft,
  Building2,
  Check,
  Copy,
  Pencil,
  Trash2,
  User,
} from "lucide-react"
import { formatDbTimestamp } from "@/lib/date-utils"
import {
  deleteGameAction,
  transferGameAction,
  updateGameSettingsAction,
} from "../_actions"

export type TransferDestination = {
  id: string
  name: string
  kind: "personal" | "org"
}

interface GameSettingsClientProps {
  game: {
    id: string
    name: string
    description: string | null
    createdAt: string
  }
  capabilities: {
    canEdit: boolean
    canDelete: boolean
    canTransfer: boolean
  }
  transferDestinations: TransferDestination[]
}

export function GameSettingsClient({
  game,
  capabilities,
  transferDestinations,
}: GameSettingsClientProps) {
  const t = useTranslations("dashboard.gameSettings")
  const locale = useLocale()
  const router = useRouter()
  const [copied, setCopied] = React.useState(false)
  const [editing, setEditing] = React.useState(false)
  const [transferOpen, setTransferOpen] = React.useState(false)
  const [deleteOpen, setDeleteOpen] = React.useState(false)

  const copyId = React.useCallback(() => {
    void navigator.clipboard?.writeText(game.id)
    setCopied(true)
    window.setTimeout(() => setCopied(false), 1500)
  }, [game.id])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight lg:text-2xl">
          {t("title")}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("description", { game: game.name })}
        </p>
      </div>

      <Card>
        <CardHeader className="flex flex-row items-start justify-between gap-3 space-y-0 pb-3 lg:pb-4">
          <div>
            <CardTitle className="text-base lg:text-lg">{t("basicInfo")}</CardTitle>
            <CardDescription className="text-sm">
              {editing ? t("edit.description") : t("description", { game: game.name })}
            </CardDescription>
          </div>
          {capabilities.canEdit && !editing && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setEditing(true)}
              className="gap-1.5"
            >
              <Pencil className="h-3.5 w-3.5" />
              {t("edit.button")}
            </Button>
          )}
        </CardHeader>
        <CardContent>
          {editing ? (
            <EditForm
              game={game}
              onCancel={() => setEditing(false)}
              onSaved={() => {
                setEditing(false)
                router.refresh()
              }}
            />
          ) : (
            <dl className="divide-y rounded-lg border">
              <Field label={t("name")} value={game.name} />
              <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                <dt className="text-sm text-muted-foreground">{t("gameId")}</dt>
                <dd className="flex min-w-0 items-center gap-2">
                  <code className="truncate font-mono text-xs">{game.id}</code>
                  <button
                    type="button"
                    onClick={copyId}
                    title={t("gameId")}
                    aria-label={t("gameId")}
                    className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  >
                    {copied ? (
                      <Check className="h-3.5 w-3.5 text-emerald-500" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                  </button>
                </dd>
              </div>
              {game.description ? (
                <Field label={t("gameDescription")} value={game.description} />
              ) : (
                <div className="flex items-center justify-between gap-3 px-3 py-2.5">
                  <dt className="shrink-0 text-sm text-muted-foreground">
                    {t("gameDescription")}
                  </dt>
                  <dd className="text-sm italic text-muted-foreground/70">
                    {t("noDescription")}
                  </dd>
                </div>
              )}
              <Field
                label={t("createdAt")}
                value={formatDbTimestamp(game.createdAt, locale)}
              />
            </dl>
          )}
        </CardContent>
      </Card>

      {(capabilities.canTransfer || capabilities.canDelete) && (
        <Card className="border-destructive/50">
          <CardHeader className="pb-3 lg:pb-4">
            <CardTitle className="flex items-center gap-2 text-base lg:text-lg">
              <AlertTriangle className="h-4 w-4 text-destructive" />
              {t("danger.title")}
            </CardTitle>
            <CardDescription className="text-sm">
              {t("danger.description")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {capabilities.canTransfer && (
              <DangerRow
                icon={<ArrowRightLeft className="h-4 w-4" />}
                title={t("transfer.title")}
                description={t("transfer.description")}
                buttonLabel={t("transfer.button")}
                buttonVariant="outline"
                onClick={() => setTransferOpen(true)}
                disabled={transferDestinations.length === 0}
                disabledHint={
                  transferDestinations.length === 0
                    ? t("transfer.noDestinations")
                    : undefined
                }
              />
            )}
            {capabilities.canDelete && (
              <DangerRow
                icon={<Trash2 className="h-4 w-4" />}
                title={t("delete.title")}
                description={t("delete.description")}
                buttonLabel={t("delete.button")}
                buttonVariant="destructive"
                onClick={() => setDeleteOpen(true)}
              />
            )}
          </CardContent>
        </Card>
      )}

      {capabilities.canTransfer && (
        <TransferDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          game={game}
          destinations={transferDestinations}
          onTransferred={() => {
            setTransferOpen(false)
            router.push("/")
            router.refresh()
          }}
        />
      )}

      {capabilities.canDelete && (
        <DeleteDialog
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          game={game}
          onDeleted={() => {
            setDeleteOpen(false)
            router.push("/")
            router.refresh()
          }}
        />
      )}
    </div>
  )
}

function Field({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3 px-3 py-2.5">
      <dt className="shrink-0 text-sm text-muted-foreground">{label}</dt>
      <dd className="min-w-0 truncate text-right text-sm font-medium">{value}</dd>
    </div>
  )
}

function DangerRow({
  icon,
  title,
  description,
  buttonLabel,
  buttonVariant,
  onClick,
  disabled,
  disabledHint,
}: {
  icon: React.ReactNode
  title: string
  description: string
  buttonLabel: string
  buttonVariant: "outline" | "destructive"
  onClick: () => void
  disabled?: boolean
  disabledHint?: string
}) {
  return (
    <div className="flex items-start justify-between gap-3 rounded-lg border p-3">
      <div className="flex min-w-0 items-start gap-3">
        <div className="mt-0.5 shrink-0 text-muted-foreground">{icon}</div>
        <div className="min-w-0">
          <div className="text-sm font-medium">{title}</div>
          <div className="mt-0.5 text-xs text-muted-foreground">{description}</div>
          {disabled && disabledHint && (
            <div className="mt-1 text-[11px] text-muted-foreground/80">
              {disabledHint}
            </div>
          )}
        </div>
      </div>
      <Button
        size="sm"
        variant={buttonVariant}
        onClick={onClick}
        disabled={disabled}
        className="shrink-0"
      >
        {buttonLabel}
      </Button>
    </div>
  )
}

function EditForm({
  game,
  onCancel,
  onSaved,
}: {
  game: { id: string; name: string; description: string | null }
  onCancel: () => void
  onSaved: () => void
}) {
  const t = useTranslations("dashboard.gameSettings")
  const [name, setName] = React.useState(game.name)
  const [description, setDescription] = React.useState(game.description ?? "")
  const save = useAction(updateGameSettingsAction, {
    successToast: t("edit.toastSaved"),
    errorToast: true,
  })

  const trimmed = name.trim()
  const dirty = trimmed !== game.name || description.trim() !== (game.description ?? "")
  const valid = trimmed.length > 0 && trimmed.length <= 255

  const submit = async () => {
    const r = await save.run({
      gameId: game.id,
      name: trimmed,
      description: description.trim() || null,
    })
    if (r?.ok) onSaved()
  }

  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <Label htmlFor="game-name" className="text-sm">
          {t("name")}
        </Label>
        <Input
          id="game-name"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={255}
          autoFocus
        />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="game-description" className="text-sm">
          {t("gameDescription")}
        </Label>
        <Textarea
          id="game-description"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder={t("edit.descriptionPlaceholder")}
        />
      </div>
      <div className="flex items-center justify-end gap-2">
        <Button variant="ghost" size="sm" onClick={onCancel}>
          {t("edit.cancel")}
        </Button>
        <Button
          size="sm"
          onClick={submit}
          disabled={!dirty || !valid || save.isPending}
        >
          {save.isPending ? t("edit.saving") : t("edit.save")}
        </Button>
      </div>
    </div>
  )
}

function TransferDialog({
  open,
  onOpenChange,
  game,
  destinations,
  onTransferred,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  game: { id: string; name: string }
  destinations: TransferDestination[]
  onTransferred: () => void
}) {
  const t = useTranslations("dashboard.gameSettings")
  const [picked, setPicked] = React.useState<string | null>(null)
  const [confirmName, setConfirmName] = React.useState("")
  const transfer = useAction(transferGameAction, {
    successToast: t("transfer.toastDone"),
    errorToast: true,
  })

  React.useEffect(() => {
    if (!open) {
      setPicked(null)
      setConfirmName("")
    }
  }, [open])

  const nameMatches = confirmName.trim() === game.name
  const ready = picked !== null && nameMatches

  const submit = async () => {
    if (!ready || !picked) return
    const r = await transfer.run({
      gameId: game.id,
      toOwnerId: picked,
      confirmName: confirmName.trim(),
    })
    if (r?.ok) onTransferred()
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-4 w-4" />
            {t("transfer.dialogTitle", { game: game.name })}
          </DialogTitle>
          <DialogDescription>
            {t("transfer.dialogDescription")}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-2">
            <Label className="text-sm">{t("transfer.destinationLabel")}</Label>
            <RadioGroup
              value={picked ?? ""}
              onValueChange={(v) => setPicked(v)}
              className="space-y-1.5"
            >
              {destinations.map((d) => (
                <Label
                  key={d.id}
                  htmlFor={`dest-${d.id}`}
                  className="flex cursor-pointer items-center gap-3 rounded-md border p-2.5 hover:bg-accent"
                >
                  <RadioGroupItem value={d.id} id={`dest-${d.id}`} />
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded bg-muted text-muted-foreground">
                    {d.kind === "personal" ? (
                      <User className="h-3.5 w-3.5" />
                    ) : (
                      <Building2 className="h-3.5 w-3.5" />
                    )}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">
                      {d.kind === "personal"
                        ? t("transfer.personalWorkspace")
                        : d.name}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">
                      {d.id}
                    </span>
                  </span>
                </Label>
              ))}
            </RadioGroup>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="confirm-name-transfer" className="text-sm">
              {t("transfer.confirmLabel", { game: game.name })}
            </Label>
            <Input
              id="confirm-name-transfer"
              value={confirmName}
              onChange={(e) => setConfirmName(e.target.value)}
              placeholder={game.name}
              autoComplete="off"
            />
            {confirmName.length > 0 && !nameMatches && (
              <p className="text-[11px] text-destructive">
                {t("transfer.confirmMismatch")}
              </p>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="ghost" onClick={() => onOpenChange(false)}>
            {t("edit.cancel")}
          </Button>
          <Button onClick={submit} disabled={!ready || transfer.isPending}>
            {transfer.isPending
              ? t("transfer.transferring")
              : t("transfer.confirmButton")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function DeleteDialog({
  open,
  onOpenChange,
  game,
  onDeleted,
}: {
  open: boolean
  onOpenChange: (v: boolean) => void
  game: { id: string; name: string }
  onDeleted: () => void
}) {
  const t = useTranslations("dashboard.gameSettings")
  const [confirmName, setConfirmName] = React.useState("")
  const remove = useAction(deleteGameAction, {
    successToast: t("delete.toastDone"),
    errorToast: true,
  })

  React.useEffect(() => {
    if (!open) setConfirmName("")
  }, [open])

  const nameMatches = confirmName.trim() === game.name

  const submit = async () => {
    if (!nameMatches) return
    const r = await remove.run({
      gameId: game.id,
      confirmName: confirmName.trim(),
    })
    if (r?.ok) onDeleted()
  }

  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent className="max-w-md">
        <AlertDialogHeader>
          <AlertDialogTitle className="flex items-center gap-2">
            <Trash2 className="h-4 w-4 text-destructive" />
            {t("delete.dialogTitle", { game: game.name })}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {t("delete.dialogDescription")}
          </AlertDialogDescription>
        </AlertDialogHeader>

        <div className="space-y-1.5">
          <Label htmlFor="confirm-name-delete" className="text-sm">
            {t("delete.confirmLabel", { game: game.name })}
          </Label>
          <Input
            id="confirm-name-delete"
            value={confirmName}
            onChange={(e) => setConfirmName(e.target.value)}
            placeholder={game.name}
            autoComplete="off"
          />
          {confirmName.length > 0 && !nameMatches && (
            <p className="text-[11px] text-destructive">
              {t("delete.confirmMismatch")}
            </p>
          )}
        </div>

        <AlertDialogFooter>
          <AlertDialogCancel>{t("edit.cancel")}</AlertDialogCancel>
          <AlertDialogAction
            onClick={(e) => {
              e.preventDefault()
              void submit()
            }}
            disabled={!nameMatches || remove.isPending}
            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
          >
            {remove.isPending ? t("delete.deleting") : t("delete.confirmButton")}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
