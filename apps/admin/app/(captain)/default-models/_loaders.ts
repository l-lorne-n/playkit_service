import "server-only"
import {
  getAllProviderGroups,
  getDefaultModelMappings,
} from "@playkit/db"
import type {
  DefaultModelRow,
  DefaultModelsLoadResult,
  GroupOption,
} from "./_types"

export async function loadDefaultModelsPage(): Promise<DefaultModelsLoadResult> {
  const [mappings, groups] = await Promise.all([
    getDefaultModelMappings(),
    getAllProviderGroups(),
  ])

  const rows: DefaultModelRow[] = mappings.map((m) => ({
    rerouteId: m.rerouteId,
    virtualName: m.virtualName,
    templateName: m.templateName,
    provider: m.template.provider,
    correspondingModelName: m.template.corresponding_model_name,
    modelType: m.template.model_type ?? null,
    groupId: m.template.group_id ?? null,
    icon: m.template.icon ?? null,
  }))

  const groupOptions: GroupOption[] = groups.map((g) => ({
    id: g.id,
    modelName: g.model_name,
    modelType: g.model_type ?? null,
    description: g.description ?? null,
    icon: g.icon ?? null,
  }))

  return { rows, groups: groupOptions }
}
