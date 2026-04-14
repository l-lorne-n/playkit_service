import "server-only"
import {
  getDefaultModelMappings,
  getPlatformModelTemplates,
} from "@playkit/db"
import type {
  DefaultModelRow,
  DefaultModelsLoadResult,
  TemplateOption,
} from "./_types"

export async function loadDefaultModelsPage(): Promise<DefaultModelsLoadResult> {
  const [mappings, templates] = await Promise.all([
    getDefaultModelMappings(),
    getPlatformModelTemplates(),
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

  const options: TemplateOption[] = templates
    .filter((t) => t.is_active !== false)
    .map((t) => ({
      id: String(t.id),
      modelName: String(t.model_name ?? ""),
      correspondingModelName: String(t.corresponding_model_name ?? ""),
      provider: String(t.provider ?? ""),
      modelType: t.model_type ?? null,
      hasGroup: Boolean((t as { group_id?: string | null }).group_id),
      isActive: Boolean(t.is_active),
      icon: t.icon ?? null,
    }))
    .filter((o) => o.modelName.length > 0)

  return { rows, templates: options }
}
