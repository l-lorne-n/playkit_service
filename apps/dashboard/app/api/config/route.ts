import { NextResponse } from 'next/server'
import { captureApiError } from "@playkit/common/sentry"

export async function GET() {
  try {
    // 返回公开的配置信息
    const config = {
      enableDevelopersChargeRmb: 'true'
    }

    return NextResponse.json(config)
  } catch (error) {
    console.error('获取配置失败:', error)
    await captureApiError(error, "/api/config", "GET")
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
