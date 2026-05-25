import "server-only"
import { getDefaultModelMappings } from "@playkit/db"
import { ALL_MODELS, projectModel } from "@playkit/db/model-catalog"
import type {
  DefaultModelRow,
  DefaultModelsLoadResult,
  GroupOption,
} from "./_types"

export async function loadDefaultModelsPage(): Promise<DefaultModelsLoadResult> {
  // Stage 5: group list is sourced from the in-process catalog. Each catalog
  // model projects to a `ModelProviderGroup` with deterministic id
  // `modelNameToUuid(modelName)` — same shape the legacy DB query returned.
  const mappings = await getDefaultModelMappings()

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

  const groupOptions: GroupOption[] = ALL_MODELS.map((m) => {
    const group = projectModel(m)
    return {
      id: group.id,
      modelName: group.model_name,
      modelType: group.model_type ?? null,
      description: group.description ?? null,
      icon: group.icon ?? null,
    }
  })

  return { rows, groups: groupOptions }
}
