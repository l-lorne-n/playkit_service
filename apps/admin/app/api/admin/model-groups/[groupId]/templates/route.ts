import { NextResponse } from "next/server"

/**
 * Stage 5: group → templates is implicit in the catalog. Iterate
 * `model.bindings` from `ALL_MODELS` (`@playkit/db/model-catalog`).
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
