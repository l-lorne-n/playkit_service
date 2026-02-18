import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getVersionByNumber, getLatestVersionByChannel, DEFAULT_CHANNEL } from '@playkit/db'
import { captureApiError } from "@playkit/common/sentry"

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const version = searchParams.get('version')
    const channel = searchParams.get('channel') || DEFAULT_CHANNEL

    // 1. 如果指定了版本，从数据库获取
    if (version) {
      const dbVersion = await getVersionByNumber('javascript', version)
      if (dbVersion?.download_url) {
        return NextResponse.redirect(dbVersion.download_url)
      }
    }

    // 2. 尝试从数据库获取通道最新版本
    const dbLatest = await getLatestVersionByChannel('javascript', channel)
    if (dbLatest?.download_url) {
      return NextResponse.redirect(dbLatest.download_url)
    }

    // 数据库没有数据，返回404
    return NextResponse.json(
      { error: 'JavaScript SDK not found. Please check the SDK download center for available versions.' },
      { status: 404 }
    )

  } catch (error) {
    console.error('SDK下载失败:', error)
    await captureApiError(error, "/api/sdk/download/javascript", "GET")
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
