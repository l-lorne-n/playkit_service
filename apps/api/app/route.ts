import { NextResponse } from "next/server"

export async function GET() {
  return NextResponse.json({
    message: "Welcome! To start building your ai native game, head to https://playkit.ai"
  })
}
