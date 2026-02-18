import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getVersionByNumber, getLatestVersionByChannel, DEFAULT_CHANNEL } from '@playkit/db'
import { captureApiError } from "@playkit/common/sentry"

// Mapping of addon names to their asset name patterns
const ADDON_PATTERNS: Record<string, string> = {
  steam: 'steamaddon',
}

export async function GET(request: NextRequest) {
  try {
    const { userId } = await auth()

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const { searchParams } = new URL(request.url)
    const version = searchParams.get('version')
    const channel = searchParams.get('channel') || DEFAULT_CHANNEL
    const addon = searchParams.get('addon')?.toLowerCase()

    if (!addon || !ADDON_PATTERNS[addon]) {
      return NextResponse.json(
        { error: 'Invalid addon parameter. Available addons: ' + Object.keys(ADDON_PATTERNS).join(', ') },
        { status: 400 }
      )
    }

    const addonPattern = ADDON_PATTERNS[addon]

    // Helper function to find addon asset
    const findAddonAsset = (assets: any[]) => {
      return assets?.find((asset: any) =>
        asset.name.endsWith('.unitypackage') &&
        asset.name.toLowerCase().includes(addonPattern)
      )
    }

    // 1. 如果指定了版本，从数据库获取
    if (version) {
      const dbVersion = await getVersionByNumber('unity', version)
      if (dbVersion?.download_url) {
        if (dbVersion.download_url.includes('api.github.com')) {
          const releaseResponse = await fetch(dbVersion.download_url)
          const releaseData = await releaseResponse.json()
          const addonAsset = findAddonAsset(releaseData.assets)
          if (addonAsset) {
            return NextResponse.redirect(addonAsset.browser_download_url)
          }
          // Addon not found in this release
          return NextResponse.json(
            { error: `${addon} addon not available for version ${version}` },
            { status: 404 }
          )
        }
      }
    }

    // 2. 尝试从数据库获取通道最新版本
    const dbLatest = await getLatestVersionByChannel('unity', channel)
    if (dbLatest?.download_url) {
      if (dbLatest.download_url.includes('api.github.com')) {
        const releaseResponse = await fetch(dbLatest.download_url)
        const releaseData = await releaseResponse.json()
        const addonAsset = findAddonAsset(releaseData.assets)
        if (addonAsset) {
          return NextResponse.redirect(addonAsset.browser_download_url)
        }
        // Addon not found in this release
        return NextResponse.json(
          { error: `${addon} addon not available for the latest version` },
          { status: 404 }
        )
      }
    }

    return NextResponse.json(
      { error: 'Unity SDK version not found' },
      { status: 404 }
    )

  } catch (error) {
    console.error('Unity addon download failed:', error)
    await captureApiError(error, "/api/sdk/download/unity-addon", "GET")
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
