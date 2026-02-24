import { NextResponse } from "next/server"

export async function GET() {
  const config = {
    enableDevelopersChargeRmb: process.env.ENABLE_DEVELOPERS_CHARGE_RMB === "true",
  }
  return NextResponse.json(config)
}
