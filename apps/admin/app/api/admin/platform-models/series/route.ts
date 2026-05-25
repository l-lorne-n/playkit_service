import { NextResponse } from "next/server"

/**
 * Stage 5: the `series` column was dropped from `platform_model_templates`.
 * Series metadata now lives in the catalog (`model.display.series`).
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
