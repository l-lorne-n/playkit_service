import { NextResponse } from "next/server"

/**
 * Stage 5: `model_provider_groups` was dropped. Resolve a group projection
 * by id from the catalog (`projectModel(model)` where model is looked up
 * via the deterministic `modelNameToUuid(modelName)` mapping).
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

export function PUT() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}

export function DELETE() {
  return new NextResponse(RETIRED_BODY, { status: 410, headers: RETIRED_HEADERS })
}
