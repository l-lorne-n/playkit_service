"use client"

import { useState } from "react"
import { Button } from "@playkit/ui"
import { Badge } from "@playkit/ui"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@playkit/ui"
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@playkit/ui"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@playkit/ui"
import { ChevronDown, ChevronUp, ChevronRight, Download, Loader2, FileText, AlertTriangle } from "lucide-react"
import { useTranslations, useLocale } from "next-intl"
import { ChangelogDisplay } from "./changelog-display"
import { formatDbDate } from "@/lib/date-utils"

interface VersionInfo {
  id: string
  version: string
  channel: string
  releaseTag: string
  downloadUrl: string | null
  changelog: string | null
  minEngineVersion: string | null
  publishedAt: string | null
  status?: 'draft' | 'published' | 'deprecated'
  deprecationReason?: string | null
}

interface VersionHistoryProps {
  versions: VersionInfo[]
  platformId: string
  onDownload: (version: string, channel: string) => Promise<void>
  downloading: string | null
}

const CHANNEL_CONFIG: Record<string, { label: string; color: string }> = {
  stable: { label: 'Stable', color: 'bg-green-500' },
  beta: { label: 'Beta', color: 'bg-blue-500' },
  canary: { label: 'Canary', color: 'bg-orange-500' },
}

// Helper to parse i18n deprecation reason
function parseDeprecationReason(reason: string | null | undefined, locale: string): string {
  if (!reason) return ''
  try {
    const parsed = JSON.parse(reason)
    // Try exact locale match first, then language code, then fallback
    return parsed[locale] || parsed[locale.split('-')[0]] || parsed['en'] || parsed['zh-CN'] || Object.values(parsed)[0] || ''
  } catch {
    return reason
  }
}

export function VersionHistory({ versions, platformId, onDownload, downloading }: VersionHistoryProps) {
  const t = useTranslations("dashboard.sdk")
  const locale = useLocale()
  const [isOpen, setIsOpen] = useState(false)
  const [expandedVersions, setExpandedVersions] = useState<Set<string>>(new Set())
  const [deprecationWarningOpen, setDeprecationWarningOpen] = useState(false)
  const [pendingDownloadVersion, setPendingDownloadVersion] = useState<VersionInfo | null>(null)

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return '-'
    return formatDbDate(dateStr, locale, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    })
  }

  const toggleVersionExpand = (versionId: string) => {
    setExpandedVersions(prev => {
      const next = new Set(prev)
      if (next.has(versionId)) {
        next.delete(versionId)
      } else {
        next.add(versionId)
      }
      return next
    })
  }

  const handleDownloadClick = (version: VersionInfo) => {
    if (version.status === 'deprecated') {
      setPendingDownloadVersion(version)
      setDeprecationWarningOpen(true)
    } else {
      onDownload(version.version, version.channel)
    }
  }

  const confirmDeprecatedDownload = () => {
    if (pendingDownloadVersion) {
      onDownload(pendingDownloadVersion.version, pendingDownloadVersion.channel)
      setDeprecationWarningOpen(false)
      setPendingDownloadVersion(null)
    }
  }

  if (versions.length === 0) {
    return null
  }

  return (
    <Collapsible open={isOpen} onOpenChange={setIsOpen}>
      <CollapsibleTrigger asChild>
        <Button variant="ghost" className="w-full justify-between">
          <span>{t("versionHistory")} ({versions.length})</span>
          {isOpen ? (
            <ChevronUp className="h-4 w-4" />
          ) : (
            <ChevronDown className="h-4 w-4" />
          )}
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent className="mt-2">
        <div className="rounded-md border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead>{t("version")}</TableHead>
                <TableHead>{t("channel")}</TableHead>
                <TableHead>{t("publishedDate")}</TableHead>
                <TableHead className="text-right">{t("actions")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {versions.map((version) => {
                const channelConfig = CHANNEL_CONFIG[version.channel] || { label: version.channel, color: 'bg-gray-500' }
                const isDownloading = downloading === version.version
                const isExpanded = expandedVersions.has(version.id)
                const hasChangelog = version.changelog && version.changelog.trim() !== ''
                const isDeprecated = version.status === 'deprecated'

                return (
                  <>
                    <TableRow
                      key={version.id}
                      className={`${hasChangelog ? "cursor-pointer hover:bg-muted/50" : ""} ${isDeprecated ? "opacity-60" : ""}`}
                      onClick={() => hasChangelog && toggleVersionExpand(version.id)}
                    >
                      <TableCell className="w-8 pr-0">
                        {hasChangelog && (
                          <ChevronRight
                            className={`h-4 w-4 text-muted-foreground transition-transform ${isExpanded ? 'rotate-90' : ''}`}
                          />
                        )}
                      </TableCell>
                      <TableCell className="font-mono font-medium">
                        <div className="flex items-center gap-2">
                          {version.version}
                          {isDeprecated && (
                            <span title="已废弃">
                              <AlertTriangle className="h-4 w-4 text-yellow-500" />
                            </span>
                          )}
                          {hasChangelog && !isDeprecated && (
                            <FileText className="h-3 w-3 text-muted-foreground" />
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="text-xs">
                          <span className={`w-2 h-2 rounded-full mr-1.5 ${channelConfig.color}`} />
                          {channelConfig.label}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {formatDate(version.publishedAt)}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={(e) => {
                            e.stopPropagation()
                            handleDownloadClick(version)
                          }}
                          disabled={isDownloading || !version.downloadUrl}
                        >
                          {isDownloading ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <Download className="h-4 w-4" />
                          )}
                        </Button>
                      </TableCell>
                    </TableRow>
                    {isExpanded && hasChangelog && (
                      <TableRow key={`${version.id}-changelog`}>
                        <TableCell colSpan={5} className="bg-muted/30 py-3">
                          <div className="pl-8">
                            <div className="text-xs font-medium text-muted-foreground mb-1">
                              {t("changelog")}
                            </div>
                            <ChangelogDisplay
                              changelog={version.changelog}
                              className="text-sm"
                            />
                          </div>
                        </TableCell>
                      </TableRow>
                    )}
                  </>
                )
              })}
            </TableBody>
          </Table>
        </div>
      </CollapsibleContent>

      {/* Deprecation Warning Dialog */}
      <AlertDialog open={deprecationWarningOpen} onOpenChange={setDeprecationWarningOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle className="flex items-center gap-2">
              <AlertTriangle className="h-5 w-5 text-yellow-500" />
              此版本已废弃
            </AlertDialogTitle>
            <AlertDialogDescription asChild>
              <div>
                <p className="mb-2">
                  版本 <strong>{pendingDownloadVersion?.version}</strong> 已被标记为废弃。
                </p>
                {pendingDownloadVersion?.deprecationReason && (
                  <div className="mt-2 p-3 bg-muted rounded-md">
                    <div className="text-xs font-medium text-muted-foreground mb-1">废弃原因：</div>
                    <p className="text-sm text-foreground">
                      {parseDeprecationReason(pendingDownloadVersion.deprecationReason, locale)}
                    </p>
                  </div>
                )}
                <p className="mt-3 text-sm">
                  建议使用最新版本。确定要继续下载此版本吗？
                </p>
              </div>
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => {
              setDeprecationWarningOpen(false)
              setPendingDownloadVersion(null)
            }}>
              取消
            </AlertDialogCancel>
            <AlertDialogAction onClick={confirmDeprecatedDownload}>
              仍然下载
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Collapsible>
  )
}
