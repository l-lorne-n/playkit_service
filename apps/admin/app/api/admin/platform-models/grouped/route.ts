import { NextResponse } from "next/server"

/**
 * Stage 5: the grouped projection of `platform_model_templates` is no
 * longer DB-backed. Consumers should read directly from the catalog
 * (`ALL_MODELS` in `@playkit/db/model-catalog`) and overlay routing-table
 * runtime fields if needed.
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
