"use client"

import * as React from "react"
import { useRouter, useSearchParams } from "next/navigation"
import type { Roles } from "@playkit/auth"
import {
  Badge,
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
import { ModelGroupsTable } from "./model-groups-table"
import { DeactivatedGroupsTable } from "./deactivated-groups-table"
import { StandaloneTemplatesSection } from "./standalone-templates-section"
import { ModelGroupFormDialog } from "./model-group-form-dialog"
import { ModelProvidersDialog } from "./model-providers-dialog"
import { DeactivateGroupDialog } from "./deactivate-group-dialog"
import { TemplateFormDialog } from "./template-form-dialog"

type Props = {
  activatedGroups: ModelGroupRow[]
  deactivatedGroups: ModelGroupRow[]
  standaloneTemplates: TemplateRow[]
  allTemplates: TemplateRow[]
  providers: ProviderMeta[]
  keys: KeyMeta[]
  tab: string
  viewerRole: Roles
}

export function ModelsPageClient({
  activatedGroups,
  deactivatedGroups,
  standaloneTemplates,
  allTemplates,
  providers,
  keys,
  tab,
  viewerRole,
}: Props) {
  const router = useRouter()
  const searchParams = useSearchParams()

  const [createGroupOpen, setCreateGroupOpen] = React.useState(false)
  const [editGroup, setEditGroup] = React.useState<ModelGroupRow | null>(null)
  const [providersGroup, setProvidersGroup] = React.useState<ModelGroupRow | null>(null)
  const [deactivateGroup, setDeactivateGroup] = React.useState<ModelGroupRow | null>(null)
  const [editTemplate, setEditTemplate] = React.useState<TemplateRow | null>(null)

  const changeTab = React.useCallback(
    (nextTab: string) => {
      const next = new URLSearchParams(searchParams.toString())
      next.set("tab", nextTab)
      router.replace(`/models?${next.toString()}`, { scroll: false })
    },
    [router, searchParams],
  )

  return (
    <>
      <Card>
        <CardHeader>
          <CardTitle>平台模型管理</CardTitle>
        </CardHeader>
        <CardContent>
          <Tabs value={tab} onValueChange={changeTab}>
            <TabsList>
              <TabsTrigger value="activated">
                已激活
                <Badge variant="secondary" className="ml-1.5">
                  {activatedGroups.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger value="deactivated">
                已停用
                {deactivatedGroups.length > 0 && (
                  <Badge variant="outline" className="ml-1.5">
                    {deactivatedGroups.length}
                  </Badge>
                )}
              </TabsTrigger>
            </TabsList>

            <TabsContent value="activated" className="mt-6 space-y-6">
              <ModelGroupsTable
                groups={activatedGroups}
                viewerRole={viewerRole}
                onManageProviders={setProvidersGroup}
                onEditGroup={setEditGroup}
                onDeactivateGroup={setDeactivateGroup}
                onCreateGroup={() => setCreateGroupOpen(true)}
              />
              <StandaloneTemplatesSection
                templates={standaloneTemplates}
                groups={activatedGroups}
                providers={providers}
                keys={keys}
                viewerRole={viewerRole}
                onEditTemplate={setEditTemplate}
              />
            </TabsContent>

            <TabsContent value="deactivated" className="mt-6">
              <DeactivatedGroupsTable
                groups={deactivatedGroups}
                viewerRole={viewerRole}
              />
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      <ModelGroupFormDialog
        open={createGroupOpen}
        onOpenChange={setCreateGroupOpen}
        mode="create"
      />

      {editGroup && (
        <ModelGroupFormDialog
          open={!!editGroup}
          onOpenChange={(o) => !o && setEditGroup(null)}
          mode="edit"
          initial={editGroup}
        />
      )}

      {providersGroup && (
        <ModelProvidersDialog
          open={!!providersGroup}
          onOpenChange={(o) => !o && setProvidersGroup(null)}
          group={providersGroup}
          allTemplates={allTemplates}
          providers={providers}
          keys={keys}
          onEditTemplate={setEditTemplate}
        />
      )}

      {deactivateGroup && (
        <DeactivateGroupDialog
          open={!!deactivateGroup}
          onOpenChange={(o) => !o && setDeactivateGroup(null)}
          group={deactivateGroup}
          allGroups={activatedGroups}
        />
      )}

      {editTemplate && (
        <TemplateFormDialog
          open={!!editTemplate}
          onOpenChange={(o) => !o && setEditTemplate(null)}
          mode="edit"
          providers={providers}
          groups={activatedGroups}
          initial={editTemplate}
          keys={keys}
        />
      )}
    </>
  )
}
