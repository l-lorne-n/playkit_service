// All /ai/{gameId}/v1/* AI endpoints are DEPRECATED and removed. First-party
// SDKs (JS / Unity) target the /ai/{gameId}/v2/* endpoints. This optional
// catch-all returns HTTP 410 Gone for every v1 path so old callers get an
// explicit, actionable error instead of a 404.
import { type NextRequest } from "next/server"
import { handleCorsOptions, createCorsResponse } from "@/lib/cors"

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

function gone() {
  return createCorsResponse(
    {
      error: {
        code: "ROUTE_DEPRECATED",
        message:
          "v1 AI endpoints have been removed. Use the /ai/{gameId}/v2/* endpoints instead.",
      },
    },
    { status: 410 },
    undefined,
    true,
  )
}

export const GET = gone
export const POST = gone
export const PUT = gone
export const PATCH = gone
export const DELETE = gone
