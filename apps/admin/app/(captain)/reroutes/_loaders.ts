import "server-only"

import {
  getModelsWithProvidersForAdmin,
  getReroutes,
  getRerouteStats,
} from "@playkit/db"
import type {
  AvailableModel,
  RerouteListResult,
  RerouteRow,
} from "./_types"

export async function listReroutes(): Promise<RerouteListResult> {
  const [reroutes, stats, models] = await Promise.all([
    getReroutes({ limit: 500 }),
    getRerouteStats(),
    getModelsWithProvidersForAdmin({ includeDeleted: false }),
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

  const availableModels: AvailableModel[] = models
    .map((m) => ({
      modelName: m.model_name,
      modelType: (m.model_type as AvailableModel["modelType"]) ?? "text",
    }))
    .filter((m): m is AvailableModel =>
      ["text", "image", "transcription", "3d"].includes(m.modelType),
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
