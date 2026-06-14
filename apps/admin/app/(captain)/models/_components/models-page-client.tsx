"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import type { Roles } from "@playkit/auth"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import { toast } from "sonner"
import type { ModelRowVM, ProviderRefVM } from "../_types"
import { CatalogReadonlySection } from "./catalog-readonly-section"
import { RuntimeKnobsSection } from "./runtime-knobs-section"
import { DisplayKnobsSection } from "./display-knobs-section"
import { flushRoutingCacheAction } from "../_actions"

type Props = {
  models: ModelRowVM[]
  providers: ProviderRefVM[]
  tab: string
  viewerRole: Roles
}

/**
 * Stage-4 admin Models page.
 *
 * Replaces the legacy "create/edit group + template" UI with three tabs:
 *  - catalog   (Section A — read-only mirror of the code-defined catalog)
 *  - runtime   (Section B — Redis kill switches, weights, failover tuning)
 *  - display   (Section C — model_display upserts for marketing/UX)
 *
 * Structural changes (add/remove models or bindings) are now PRs against
 * `packages/db/src/model-catalog/`. Maintainers never touch tables here.
 */
export function ModelsPageClient({ models, providers, tab, viewerRole }: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const changeTab = React.useCallback(
    (nextTab: string) => {
      const next = new URLSearchParams(searchParams.toString())
      next.set("tab", nextTab)
      router.replace(`/models?${next.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  // viewerRole is currently passed through but every action in the new flow
  // re-checks the role server-side. Reserved for future per-section gating.
  void viewerRole

  const [flushing, startFlush] = React.useTransition()
  const onFlush = React.useCallback(() => {
    startFlush(async () => {
      const r = await flushRoutingCacheAction()
      if (r.ok) {
        toast.success("路由缓存已刷新", {
          description: "运行实例将在下次请求时重新加载最新目录（其它实例最多 60s 内跟上）。",
        })
        router.refresh()
      } else {
        toast.error(r.message || "刷新路由缓存失败")
      }
    })
  }, [router])

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="space-y-1">
            <CardTitle>平台模型管理（Stage 4 · 目录只读 + 运行时旋钮）</CardTitle>
            <p className="text-sm text-muted-foreground">
              模型目录由代码定义。新增/删除/修改 model 或 provider 绑定请发 PR：
              <code className="ml-1 rounded bg-muted px-1 py-0.5 text-xs">
                packages/db/src/model-catalog/
              </code>
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={onFlush}
              disabled={flushing}
              title="删除共享的 L2 Redis 路由缓存，让运行实例重新从代码目录加载路由。代码改了 model/provider/binding 并部署后点这里立即生效。"
            >
              {flushing ? "刷新中…" : "刷新路由缓存"}
            </Button>
            <Badge variant="outline">
              {models.length} 模型 · {providers.length} provider
            </Badge>
          </div>
        </div>
      </CardHeader>
      <CardContent>
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList>
            <TabsTrigger value="catalog">目录</TabsTrigger>
            <TabsTrigger value="runtime">运行时旋钮</TabsTrigger>
            <TabsTrigger value="display">展示配置</TabsTrigger>
          </TabsList>

          <TabsContent value="catalog" className="mt-6">
            <CatalogReadonlySection models={models} />
          </TabsContent>

          <TabsContent value="runtime" className="mt-6">
            <RuntimeKnobsSection models={models} />
          </TabsContent>

          <TabsContent value="display" className="mt-6">
            <DisplayKnobsSection models={models} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
