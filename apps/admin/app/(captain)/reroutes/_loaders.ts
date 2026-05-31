import "server-only"

import { getReroutes, getRerouteStats } from "@playkit/db"
import { ALL_MODELS } from "@playkit/db/model-catalog"
import type {
  AvailableModel,
  RerouteListResult,
  RerouteRow,
} from "./_types"

export async function listReroutes(): Promise<RerouteListResult> {
  // Stage 5: model list is sourced from the in-process catalog. Stage 4
  // already wired admin model management to PR + Redis overrides, so the
  // catalog is the only place that lists available models.
  const [reroutes, stats] = await Promise.all([
    getReroutes({ limit: 500 }),
    getRerouteStats(),
  ])

  const rows: RerouteRow[] = reroutes.map((r) => ({
    id: r.id,
    sourceModelName: r.source_model_name,
    targetModelName: r.target_model_name,
    isActive: r.is_active,
    rerouteType: r.reroute_type,
    reason: r.reason,
    createdBy: r.created_by,
    createdAt: r.created_at,
    updatedAt: r.updated_at,
  }))

  const availableModels: AvailableModel[] = ALL_MODELS
    .map((m) => ({
      modelName: m.modelName,
      modelType: m.modelType as AvailableModel["modelType"],
    }))
    .filter((m): m is AvailableModel =>
      ["text", "image", "transcription", "tts", "3d"].includes(m.modelType),
    )
    .sort((a, b) => a.modelName.localeCompare(b.modelName))

  return {
    rows,
    stats: {
      totalReroutes: stats.totalReroutes,
      activeReroutes: stats.activeReroutes,
      inactiveReroutes: stats.inactiveReroutes,
    },
    availableModels,
  }
}
