"use client"

import * as React from "react"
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
  tab: string
  viewerRole: Roles
}

export function ModelsPageClient({
  groups,
  templates,
  providers,
  tab,
  viewerRole,
}: Props) {
  const [active, setActive] = React.useState(tab || "groups")

  return (
    <Card>
      <CardHeader>
        <CardTitle>平台模型管理</CardTitle>
      </CardHeader>
      <CardContent>
        <Tabs value={active} onValueChange={setActive}>
          <TabsList>
            <TabsTrigger value="groups">模型组 ({groups.length})</TabsTrigger>
            <TabsTrigger value="templates">
              平台模板 ({templates.length})
            </TabsTrigger>
            <TabsTrigger value="providers">Providers</TabsTrigger>
          </TabsList>
          <TabsContent value="groups" className="mt-4">
            <ModelGroupsTab groups={groups} viewerRole={viewerRole} />
          </TabsContent>
          <TabsContent value="templates" className="mt-4">
            <TemplatesTab
              templates={templates}
              groups={groups}
              providers={providers}
              viewerRole={viewerRole}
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
