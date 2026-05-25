import { NextResponse } from "next/server"

/**
 * Stage 5: this endpoint used to project `platform_model_templates` columns
 * (model_name, provider, corresponding_model_name, model_type) alongside
 * `model_usage` aggregates. Those columns no longer exist in the DB; the
 * runtime template shape lives in the catalog and is surfaced via
 * routing-table. Usage analytics that need template metadata should resolve
 * the template by its anchor id against the catalog binding (code) and
 * project through `projectBinding`.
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
