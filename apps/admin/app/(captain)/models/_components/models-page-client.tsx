"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import type { Roles } from "@playkit/auth"
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@playkit/ui"
import type {
  KeyMeta,
  ModelGroupRow,
  ProviderMeta,
  TemplateRow,
} from "../_types"
import { ModelGroupsTab } from "./model-groups-tab"
import { TemplatesTab } from "./templates-tab"
import { ProvidersTab } from "./providers-tab"

type Props = {
  groups: ModelGroupRow[]
  templates: TemplateRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
  tab: string
  viewerRole: Roles
}

export function ModelsPageClient({
  groups,
  templates,
  providers,
  keys,
  tab,
  viewerRole,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [groupFilterForTemplates, setGroupFilterForTemplates] = React.useState<string | undefined>(undefined)

  const changeTab = React.useCallback(
    (nextTab: string) => {
      const next = new URLSearchParams(searchParams.toString())
      next.set("tab", nextTab)
      router.replace(`/models?${next.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  const navigateToTemplates = React.useCallback(
    (groupId: string) => {
      setGroupFilterForTemplates(groupId)
      changeTab("templates")
    },
    [changeTab],
  )

  return (
    <Card>
      <CardHeader>
        <CardTitle>平台模型管理</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={tab} onValueChange={changeTab}>
          <TabsList>
            <TabsTrigger value="groups">模型组 ({groups.length})</TabsTrigger>
            <TabsTrigger value="templates">
              平台模板 ({templates.length})
            </TabsTrigger>
            <TabsTrigger value="providers">供应商</TabsTrigger>
          </TabsList>
          <TabsContent value="groups" className="mt-4">
            <ModelGroupsTab groups={groups} viewerRole={viewerRole} onNavigateToTemplates={navigateToTemplates} />
          </TabsContent>
          <TabsContent value="templates" className="mt-4">
            <TemplatesTab
              templates={templates}
              groups={groups}
              providers={providers}
              keys={keys}
              viewerRole={viewerRole}
              initialGroupFilter={groupFilterForTemplates}
            />
          </TabsContent>
          <TabsContent value="providers" className="mt-4">
            <ProvidersTab templates={templates} providers={providers} />
          </TabsContent>
        </Tabs>
      </CardContent>
    </Card>
  )
}
