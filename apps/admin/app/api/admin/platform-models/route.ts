import { NextResponse } from "next/server"

/**
 * Stage 5: this endpoint used to serve a DB-backed projection of
 * `platform_model_templates`. Post-Stage-5 that table is an FK anchor only;
 * the runtime list of models lives in `packages/db/src/model-catalog/`.
 *
 * Consumers should call the catalog directly (or use the routing-table-backed
 * helpers `getActiveTemplates` / `getRecommendedTemplates` from `@playkit/db`).
 */
const RETIRED_BODY = JSON.stringify({
  error: "GONE",
  message:
    "DB-direct model edits are retired. Edit packages/db/src/model-catalog/{providers,models}/*.ts and open a PR. Runtime overrides go through admin /(captain)/models server actions.",
})

const RETIRED_HEADERS = { "Content-Type": "application/json" }

export function GET() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}

export function POST() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}
