import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { getVersionByNumber, getLatestVersionByChannel, DEFAULT_CHANNEL } from '@playkit/db'
import { captureApiError } from "@playkit/common/sentry"

// List of known addons to check for
const KNOWN_ADDONS = ['steam'] as const
type AddonName = typeof KNOWN_ADDONS[number]

interface AddonInfo {
  name: AddonName
  displayName: string
  available: boolean
  downloadUrl: string | null
  fileName: string | null
  fileSize: number | null
}

// Helper function to extract addon info from assets
function extractAddonInfo(assets: any[]): AddonInfo[] {
  const addons: AddonInfo[] = []

  for (const addonName of KNOWN_ADDONS) {
    const asset = assets?.find((a: any) =>
      a.name.endsWith('.unitypackage') &&
      a.name.toLowerCase().includes(`${addonName}addon`)
    )

    const displayNames: Record<AddonName, string> = {
      steam: 'Steam Addon',
    }

    addons.push({
      name: addonName,
      displayName: displayNames[addonName],
      available: !!asset,
      downloadUrl: asset?.browser_download_url || null,
      fileName: asset?.name || null,
      fileSize: asset?.size || null,
    })
  }

  return addons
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

    let releaseUrl: string | null = null

    // 1. 如果指定了版本，从数据库获取
    if (version) {
      const dbVersion = await getVersionByNumber('unity', version)
      if (dbVersion?.download_url?.includes('api.github.com')) {
        releaseUrl = dbVersion.download_url
      }
    }

    // 2. 否则获取通道最新版本
    if (!releaseUrl) {
      const dbLatest = await getLatestVersionByChannel('unity', channel)
      if (dbLatest?.download_url?.includes('api.github.com')) {
        releaseUrl = dbLatest.download_url
      }
    }

    if (!releaseUrl) {
      return NextResponse.json({
        addons: KNOWN_ADDONS.map(name => ({
          name,
          displayName: name === 'steam' ? 'Steam Addon' : name,
          available: false,
          downloadUrl: null,
          fileName: null,
          fileSize: null,
        }))
      })
    }

    // Fetch release data
    const releaseResponse = await fetch(releaseUrl)
    const releaseData = await releaseResponse.json()

    const addons = extractAddonInfo(releaseData.assets || [])

    return NextResponse.json({
      version: releaseData.tag_name,
      addons,
    })

  } catch (error) {
    console.error('Failed to fetch Unity addons:', error)
    await captureApiError(error, "/api/sdk/addons/unity", "GET")
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
