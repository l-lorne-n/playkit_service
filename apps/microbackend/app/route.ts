import { NextResponse } from "next/server"

function methodNotAllowed() {
  return NextResponse.json(
    { error: "Method Not Allowed" },
    { status: 405 }
  )
}

export const GET = methodNotAllowed
export const POST = methodNotAllowed
export const PUT = methodNotAllowed
export const DELETE = methodNotAllowed
export const PATCH = methodNotAllowed
