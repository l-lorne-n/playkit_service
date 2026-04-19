"use client"

import * as React from "react"
import { useTranslations, useLocale } from "next-intl"
import {
  Download,
  Package,
  AlertTriangle,
  FileText,
  Copy,
  Check,
} from "lucide-react"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { DataTable, type DataTableColumn, EmptyState } from "@playkit/console/components"
import { formatDbDate } from "@/lib/date-utils"
import type { SdkBundle, SdkVersionRow } from "../_types"

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const PLATFORMS = [
  { id: "javascript", icon: "/JS_Logo.svg" },
  { id: "unity", icon: "/Unity_logo.svg" },
  { id: "godot", icon: "/Godot_icon.svg" },
  { id: "unreal", icon: "/UE-Icon-2023-Black.svg" },
] as const

const CHANNELS = ["stable", "beta", "canary"] as const

const CHANNEL_COLORS: Record<string, string> = {
  stable: "bg-green-500",
  beta: "bg-blue-500",
  canary: "bg-orange-500",
}

const CODE_SNIPPETS: Record<string, string> = {
  javascript: `import PlayKit from "./playkit-sdk"

const client = new PlayKit({
  gameId: "YOUR_GAME_ID",
  token: "YOUR_TOKEN",
})

const response = await client.chat.send({
  model: "your-model",
  messages: [{ role: "user", content: "Hello!" }],
})`,
  unity: `using PlayKit;

var client = new PlayKitClient("YOUR_GAME_ID", "YOUR_TOKEN");

var response = await client.Chat.SendAsync(new ChatRequest {
    Model = "your-model",
    Messages = new[] {
        new Message { Role = "user", Content = "Hello!" }
    }
});`,
  godot: `var client = PlayKitClient.new()
client.game_id = "YOUR_GAME_ID"
client.token = "YOUR_TOKEN"

var response = await client.chat_send({
    "model": "your-model",
    "messages": [{"role": "user", "content": "Hello!"}]
})`,
  unreal: `#include "PlayKitClient.h"

UPlayKitClient* Client = UPlayKitClient::Create(
    TEXT("YOUR_GAME_ID"), TEXT("YOUR_TOKEN"));

FPlayKitChatRequest Request;
Request.Model = TEXT("your-model");
Request.Messages.Add({TEXT("user"), TEXT("Hello!")});

Client->SendChat(Request, FOnChatResponse::CreateLambda(
    [](const FPlayKitChatResponse& Response) {
        UE_LOG(LogTemp, Log, TEXT("%s"), *Response.Content);
    }));`,
}

/* ------------------------------------------------------------------ */
/*  Helpers                                                            */
/* ------------------------------------------------------------------ */

function parseI18nJson(raw: string | null, locale: string): string {
  if (!raw) return ""
  try {
    const parsed = JSON.parse(raw)
    if (typeof parsed === "object" && parsed !== null) {
      return (
        parsed[locale] ||
        parsed[locale.split("-")[0]] ||
        parsed["en"] ||
        (Object.values(parsed)[0] as string) ||
        ""
      )
    }
    return raw
  } catch {
    return raw
  }
}

/* ------------------------------------------------------------------ */
/*  Root component                                                     */
/* ------------------------------------------------------------------ */

type Props = { bundle: SdkBundle }

export function SdkPageClient({ bundle }: Props) {
  const t = useTranslations("dashboard.sdk")

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-lg font-semibold">{t("title")}</h1>
        <p className="text-[13px] text-muted-foreground">{t("subtitle")}</p>
      </div>

      <Tabs defaultValue="javascript">
        <TabsList>
          {PLATFORMS.map((p) => (
            <TabsTrigger key={p.id} value={p.id} className="gap-1.5">
              <img
                src={p.icon}
                alt=""
                className="h-4 w-4 dark:invert"
                aria-hidden
              />
              {t(`platform.${p.id}`)}
            </TabsTrigger>
          ))}
        </TabsList>

        {PLATFORMS.map((p) => (
          <TabsContent key={p.id} value={p.id}>
            <PlatformPanel
              platformId={p.id}
              data={bundle[p.id] ?? { latest: null, versions: [] }}
            />
          </TabsContent>
        ))}
      </Tabs>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Per-platform panel                                                 */
/* ------------------------------------------------------------------ */

function PlatformPanel({
  platformId,
  data,
}: {
  platformId: string
  data: { latest: SdkVersionRow | null; versions: SdkVersionRow[] }
}) {
  const t = useTranslations("dashboard.sdk")
  const [channel, setChannel] = React.useState<string>("stable")

  const filtered = React.useMemo(
    () => data.versions.filter((v) => v.channel === channel),
    [data.versions, channel],
  )

  // Pick a hero version: the latest for the selected channel, or overall latest
  const hero = React.useMemo(() => {
    const channelLatest = filtered.find((v) => v.status === "published")
    return channelLatest ?? data.latest
  }, [filtered, data.latest])

  return (
    <div className="space-y-3 pt-3">
      {/* Channel selector */}
      <div className="flex items-center gap-1.5">
        <span className="text-[13px] text-muted-foreground mr-1">
          {t("channelLabel")}
        </span>
        {CHANNELS.map((ch) => (
          <Badge
            key={ch}
            variant={channel === ch ? "default" : "outline"}
            className="cursor-pointer select-none"
            onClick={() => setChannel(ch)}
          >
            <span
              className={`mr-1.5 inline-block h-2 w-2 rounded-full ${CHANNEL_COLORS[ch] ?? "bg-gray-500"}`}
            />
            {t(`channel.${ch}`)}
          </Badge>
        ))}
      </div>

      {/* Hero card */}
      {hero ? (
        <LatestCard version={hero} />
      ) : (
        <EmptyState
          title={t("noVersions")}
          description={t("noVersionsDesc")}
        />
      )}

      {/* Changelog */}
      {hero?.changelog && <ChangelogCard changelog={hero.changelog} />}

      {/* Version history table */}
      <VersionHistoryTable rows={filtered} />

      {/* Code snippet */}
      <CodeSnippetCard platformId={platformId} />
    </div>
  )
}

/* ------------------------------------------------------------------ */
/*  Latest version hero card                                           */
/* ------------------------------------------------------------------ */

function LatestCard({ version }: { version: SdkVersionRow }) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()

  return (
    <Card>
      <CardHeader className="pb-2">
        <div className="flex items-start justify-between gap-2">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Package className="h-4 w-4" />
              {t("latestVersion")}
            </CardTitle>
            <CardDescription className="text-[13px]">
              {t("latestVersionDesc")}
            </CardDescription>
          </div>
          <div className="flex items-center gap-1.5">
            {version.isRecommended && (
              <Badge variant="default">{t("recommended")}</Badge>
            )}
            <Badge variant="outline">
              <span
                className={`mr-1.5 inline-block h-2 w-2 rounded-full ${CHANNEL_COLORS[version.channel] ?? "bg-gray-500"}`}
              />
              {version.channel}
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex flex-wrap items-end gap-6">
          <div>
            <div className="text-xs text-muted-foreground">{t("version")}</div>
            <div className="text-2xl font-semibold tabular-nums">
              {version.version}
            </div>
          </div>
          <div>
            <div className="text-xs text-muted-foreground">
              {t("platformLabel")}
            </div>
            <div className="text-sm capitalize">{version.platform}</div>
          </div>
          {version.minEngineVersion && (
            <div>
              <div className="text-xs text-muted-foreground">
                {t("minEngine")}
              </div>
              <div className="text-sm tabular-nums">
                {version.minEngineVersion}
              </div>
            </div>
          )}
          <div>
            <div className="text-xs text-muted-foreground">
              {t("published")}
            </div>
            <div className="text-sm tabular-nums">
              {version.publishedAt
                ? formatDbDate(version.publishedAt, locale)
                : "-"}
            </div>
          </div>
        </div>

        {version.downloadUrl && (
          <Button asChild size="sm">
            <a
              href={version.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <Download className="mr-1.5 h-4 w-4" />
              {t("download")}
            </a>
          </Button>
        )}
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Changelog card                                                     */
/* ------------------------------------------------------------------ */

function ChangelogCard({ changelog }: { changelog: string }) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()
  const content = parseI18nJson(changelog, locale)
  if (!content) return null

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="flex items-center gap-2 text-base">
          <FileText className="h-4 w-4" />
          {t("changelog")}
        </CardTitle>
      </CardHeader>
      <CardContent>
        <div className="whitespace-pre-wrap text-[13px] text-muted-foreground">
          {content}
        </div>
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Version history DataTable                                          */
/* ------------------------------------------------------------------ */

function VersionHistoryTable({ rows }: { rows: SdkVersionRow[] }) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()

  const columns: DataTableColumn<SdkVersionRow>[] = React.useMemo(
    () => [
      {
        key: "version",
        header: t("col.version"),
        width: "140px",
        cell: (row: SdkVersionRow) => (
          <div className="flex items-center gap-1.5">
            <span className="font-mono text-[13px] font-medium tabular-nums">
              {row.version}
            </span>
            {row.isRecommended && (
              <Badge variant="default" className="text-[10px] px-1 py-0">
                {t("recommended")}
              </Badge>
            )}
          </div>
        ),
      },
      {
        key: "channel",
        header: t("col.channel"),
        width: "100px",
        cell: (row: SdkVersionRow) => (
          <Badge variant="outline" className="text-xs">
            <span
              className={`mr-1.5 inline-block h-2 w-2 rounded-full ${CHANNEL_COLORS[row.channel] ?? "bg-gray-500"}`}
            />
            {row.channel}
          </Badge>
        ),
      },
      {
        key: "status",
        header: t("col.status"),
        width: "120px",
        cell: (row: SdkVersionRow) =>
          row.status === "deprecated" ? (
            <Badge variant="secondary" className="gap-1 text-yellow-600">
              <AlertTriangle className="h-3 w-3" />
              {t("deprecated")}
            </Badge>
          ) : (
            <Badge variant="outline" className="text-green-600">
              {t("statusPublished")}
            </Badge>
          ),
      },
      {
        key: "publishedAt",
        header: t("col.publishedAt"),
        width: "140px",
        cell: (row: SdkVersionRow) => (
          <span className="text-xs text-muted-foreground tabular-nums">
            {row.publishedAt ? formatDbDate(row.publishedAt, locale) : "-"}
          </span>
        ),
      },
      {
        key: "deprecation",
        header: t("col.note"),
        cell: (row: SdkVersionRow) => {
          if (row.status !== "deprecated" || !row.deprecationReason) return null
          const reason = parseI18nJson(row.deprecationReason, locale)
          return (
            <span className="text-xs text-yellow-600 line-clamp-1">
              {reason}
            </span>
          )
        },
      },
      {
        key: "download",
        header: "",
        width: "60px",
        align: "right" as const,
        cell: (row: SdkVersionRow) =>
          row.downloadUrl ? (
            <Button variant="ghost" size="sm" asChild>
              <a
                href={row.downloadUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                <Download className="h-4 w-4" />
              </a>
            </Button>
          ) : null,
      },
    ],
    [t, locale],
  )

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("versionHistory")}</CardTitle>
      </CardHeader>
      <CardContent>
        <DataTable<SdkVersionRow>
          columns={columns}
          rows={rows}
          rowKey={(r) => r.id}
          emptyTitle={t("noVersions")}
          emptyDescription={t("noVersionsDesc")}
        />
      </CardContent>
    </Card>
  )
}

/* ------------------------------------------------------------------ */
/*  Code snippet card                                                  */
/* ------------------------------------------------------------------ */

function CodeSnippetCard({ platformId }: { platformId: string }) {
  const t = useTranslations("dashboard.sdk")
  const [copied, setCopied] = React.useState(false)
  const snippet = CODE_SNIPPETS[platformId]
  if (!snippet) return null

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(snippet)
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      /* ignore */
    }
  }

  return (
    <Card>
      <CardHeader className="pb-2">
        <CardTitle className="text-base">{t("quickStart")}</CardTitle>
        <CardDescription className="text-[13px]">
          {t("quickStartDesc")}
        </CardDescription>
      </CardHeader>
      <CardContent>
        <div className="relative">
          <pre className="overflow-x-auto rounded-md bg-muted/50 p-3 text-[13px] leading-relaxed">
            <code>{snippet}</code>
          </pre>
          <button
            onClick={handleCopy}
            className="absolute right-2 top-2 rounded-md p-1.5 hover:bg-background/80"
            aria-label="Copy"
          >
            {copied ? (
              <Check className="h-4 w-4 text-green-600" />
            ) : (
              <Copy className="h-4 w-4 text-muted-foreground" />
            )}
          </button>
        </div>
      </CardContent>
    </Card>
  )
}
