"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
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
} from "@playkit/ui"
import {
  DataTable,
  type DataTableColumn,
} from "@playkit/console/components"
import {
  CLIENT_DISTRIBUTABLE_SCOPES,
  SCOPES,
  expandBundle,
  type Scope,
} from "@playkit/auth/scopes"
import { Info, KeyRound, Plus, Trash2 } from "lucide-react"
import { formatUsdAmount } from "@/lib/currency-display"
import type { AuthBundle, DeveloperTokenRow } from "../_types"
import { CreateTokenDialog } from "./create-token-dialog"
import { RevokeTokenDialog } from "./revoke-token-dialog"

/** 与旧的 `formatDbTimestamp` 保持一致的"never / 日期时间"展示。 */
function formatWhen(value: string | null, fallback: string): string {
  if (!value) return fallback
  const d = new Date(value)
  if (Number.isNaN(d.getTime())) return fallback
  return d.toLocaleString()
}

function formatBalance(raw: string | null): string {
  if (raw === null) return "∞"
  const n = Number.parseFloat(raw)
  if (!Number.isFinite(n)) return "∞"
  return formatUsdAmount(n)
}

function truncateTokenId(id: string): string {
  if (id.length <= 22) return id
  return `${id.slice(0, 12)}…${id.slice(-6)}`
}

/** Deep-equals a raw scope array against a single canonical bundle/atom. */
function scopesEqual(scopes: string[], expected: string): boolean {
  return scopes.length === 1 && scopes[0] === expected
}

type Purpose =
  | { kind: "full" | "analytics" | "play" }
  | { kind: "custom"; count: number }

/**
 * Derive a coarse "purpose" from the token's raw scope set. The three named
 * bundles map to a one-word label; anything else is Custom with the atom count
 * (after bundle expansion, so a custom selection reads its real breadth).
 */
function derivePurpose(scopes: string[]): Purpose {
  if (scopesEqual(scopes, "developer:full")) return { kind: "full" }
  if (scopesEqual(scopes, "analytics:read")) return { kind: "analytics" }
  if (scopesEqual(scopes, "player:play")) return { kind: "play" }
  return { kind: "custom", count: expandScopeSet(scopes).size }
}

/** Flatten a raw scope array (bundles + atoms) to the set of canonical atoms. */
function expandScopeSet(scopes: string[]): Set<Scope> {
  const out = new Set<Scope>()
  for (const s of scopes) {
    for (const atom of expandBundle(s)) out.add(atom)
  }
  return out
}

/**
 * A key is "server-only" when its expanded scopes are NOT all client-safe —
 * i.e. it carries at least one scope that must never be distributed to players.
 * Legacy rows with an empty scopes array fall back to the durable id prefix
 * (`dev-` → developer:full) so they read as server-only, matching enforcement.
 */
function isServerOnly(scopes: string[], tokenId: string): boolean {
  const expanded =
    scopes.length > 0
      ? expandScopeSet(scopes)
      : expandScopeSet([tokenId.startsWith("dev-") ? "developer:full" : "player:play"])
  for (const atom of expanded) {
    if (!CLIENT_DISTRIBUTABLE_SCOPES.has(atom)) return true
  }
  return false
}

/** A key is "billable" when it can call AI or invoke the microbackend. */
function isBillable(scopes: string[], tokenId: string): boolean {
  const expanded =
    scopes.length > 0
      ? expandScopeSet(scopes)
      : expandScopeSet([tokenId.startsWith("dev-") ? "developer:full" : "player:play"])
  return expanded.has(SCOPES.AI_CALL) || expanded.has(SCOPES.MICROBACKEND_INVOKE)
}

export function TokensTable({ bundle }: { bundle: AuthBundle }) {
  const t = useTranslations("dashboard.configure.auth.tokens")
  const [createOpen, setCreateOpen] = React.useState(false)
  const [revokeTarget, setRevokeTarget] =
    React.useState<DeveloperTokenRow | null>(null)

  const columns: DataTableColumn<DeveloperTokenRow>[] = [
    {
      key: "name",
      header: t("col.name"),
      cell: (row: DeveloperTokenRow) => (
        <span>{row.name ?? t("unnamed")}</span>
      ),
    },
    {
      key: "purpose",
      header: t("columns.purpose"),
      width: "200px",
      cell: (row: DeveloperTokenRow) => {
        const purpose = derivePurpose(row.scopes)
        return (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-sm">
              {purpose.kind === "custom"
                ? t("purpose.custom", { count: purpose.count })
                : t(`purpose.${purpose.kind}`)}
            </span>
            {isServerOnly(row.scopes, row.id) ? (
              <Badge variant="outline" className="text-xs">
                {t("badge.serverOnly")}
              </Badge>
            ) : null}
            {isBillable(row.scopes, row.id) ? (
              <Badge variant="outline" className="text-xs">
                {t("badge.billable")}
              </Badge>
            ) : null}
          </div>
        )
      },
    },
    {
      key: "id",
      header: t("col.id"),
      cell: (row: DeveloperTokenRow) => (
        <code className="rounded bg-muted px-1.5 py-0.5 font-mono text-xs">
          {truncateTokenId(row.id)}
        </code>
      ),
    },
    {
      key: "balance",
      header: t("col.balance"),
      align: "right",
      width: "120px",
      cell: (row: DeveloperTokenRow) => (
        <span className="font-medium">
          {formatBalance(row.availableBalanceUsd)}
        </span>
      ),
    },
    {
      key: "created",
      header: t("col.createdAt"),
      width: "180px",
      cell: (row: DeveloperTokenRow) => (
        <span className="text-xs text-muted-foreground">
          {formatWhen(row.createdAt, t("never"))}
        </span>
      ),
    },
    {
      key: "lastUsed",
      header: t("col.lastUsed"),
      width: "180px",
      className: "hidden md:table-cell",
      cell: (row: DeveloperTokenRow) => (
        <span className="text-xs text-muted-foreground">
          {formatWhen(row.lastUsedAt, t("never"))}
        </span>
      ),
    },
    {
      key: "expires",
      header: t("col.expires"),
      width: "140px",
      className: "hidden md:table-cell",
      cell: (row: DeveloperTokenRow) =>
        row.expiresAt ? (
          <Badge variant="outline" className="text-xs">
            {formatWhen(row.expiresAt, t("never"))}
          </Badge>
        ) : (
          <span className="text-xs text-muted-foreground">{t("never")}</span>
        ),
    },
    {
      key: "actions",
      header: "",
      align: "right",
      width: "100px",
      cell: (row: DeveloperTokenRow) =>
        bundle.isModifiable ? (
          <Button
            variant="ghost"
            size="icon"
            onClick={(e) => {
              e.stopPropagation()
              setRevokeTarget(row)
            }}
            aria-label={t("revokeBtn")}
          >
            <Trash2 className="h-4 w-4 text-destructive" />
          </Button>
        ) : null,
    },
  ]

  return (
    <Card id="server-keys" tabIndex={-1}>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <KeyRound className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>
            {t("description", {
              count: bundle.tokens.length,
              limit: bundle.tokenLimit,
            })}
          </CardDescription>
        </div>
        {bundle.isModifiable ? (
          <Button
            size="sm"
            disabled={!bundle.canCreateToken}
            onClick={() => setCreateOpen(true)}
          >
            <Plus className="mr-2 h-4 w-4" />
            {t("createBtn")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="space-y-3">
        <DataTable<DeveloperTokenRow>
          columns={columns}
          rows={bundle.tokens}
          rowKey={(r) => r.id}
          emptyTitle={t("empty.title")}
          emptyDescription={t("empty.description")}
          emptyAction={
            bundle.isModifiable && bundle.canCreateToken ? (
              <Button size="sm" onClick={() => setCreateOpen(true)}>
                <Plus className="mr-2 h-4 w-4" />
                {t("createBtn")}
              </Button>
            ) : null
          }
        />

        {!bundle.canCreateToken && bundle.isModifiable ? (
          <Alert>
            <Info className="h-4 w-4" />
            <AlertDescription>
              {t("limitReached", { limit: bundle.tokenLimit })}
            </AlertDescription>
          </Alert>
        ) : null}
      </CardContent>

      {createOpen ? (
        <CreateTokenDialog
          channelId={bundle.channelId}
          open={createOpen}
          onOpenChange={setCreateOpen}
        />
      ) : null}

      {revokeTarget ? (
        <RevokeTokenDialog
          channelId={bundle.channelId}
          token={revokeTarget}
          open
          onOpenChange={(next) => !next && setRevokeTarget(null)}
        />
      ) : null}
    </Card>
  )
}
