// SDK版本管理相关功能
import { db } from "../drizzle"
import { sdk_versions } from "../schema/schema"
import { SDKVersion, SDKPlatform, SDKChannel } from "../types"
import { createAdminAction } from "./admin"
import { eq, and, or, inArray, sql } from "drizzle-orm"
import { withDbRetry } from "./utils"

// GitHub仓库映射
const GITHUB_REPOS: Record<string, string> = {
  unity: 'PlayKit-ai/PlayKit-UnitySDK',
  godot: 'cnqdztp/Developerworks-GodotSDK',
  javascript: 'cnqdztp/Developerworks-Javascript'
}

// 默认通道
export const DEFAULT_CHANNEL: SDKChannel = 'stable'

// 预定义通道列表
export const SDK_CHANNELS: SDKChannel[] = ['stable', 'beta', 'canary']

/**
 * 根据平台和release tag构建下载URL
 */
export function buildDownloadUrl(platform: string, releaseTag: string): string {
  const repo = GITHUB_REPOS[platform]
  if (!repo) {
    return ''
  }

  // Unity需要特殊处理，从release assets获取.unitypackage
  if (platform === 'unity') {
    return `https://api.github.com/repos/${repo}/releases/tags/${releaseTag}`
  }

  // 其他平台使用zipball
  return `https://github.com/${repo}/archive/refs/tags/${releaseTag}.zip`
}

/**
 * 解析语义版本号用于排序
 * 支持格式: v1.0.0, 1.0.0, v1.0.0-beta.1, v0.2.1.2-canary (4位版本号)
 */
function parseSemanticVersion(version: string): { major: number; minor: number; patch: number; build: number; prerelease: string } {
  // 移除v前缀
  const cleanVersion = version.replace(/^v/i, '')
  // 分离主版本和预发布标签
  const [main, prerelease = ''] = cleanVersion.split('-')
  const parts = main.split('.').map(n => parseInt(n, 10) || 0)
  const [major = 0, minor = 0, patch = 0, build = 0] = parts
  return { major, minor, patch, build, prerelease }
}

/**
 * 比较语义版本号
 * 返回: 正数表示a>b, 负数表示a<b, 0表示相等
 */
function compareSemanticVersions(a: string, b: string): number {
  const va = parseSemanticVersion(a)
  const vb = parseSemanticVersion(b)

  // 先比较主版本 (major.minor.patch.build)
  if (va.major !== vb.major) return vb.major - va.major
  if (va.minor !== vb.minor) return vb.minor - va.minor
  if (va.patch !== vb.patch) return vb.patch - va.patch
  if (va.build !== vb.build) return vb.build - va.build

  // 预发布版本排在正式版本之后
  if (va.prerelease && !vb.prerelease) return 1
  if (!va.prerelease && vb.prerelease) return -1
  if (va.prerelease && vb.prerelease) {
    return va.prerelease.localeCompare(vb.prerelease)
  }

  return 0
}

/**
 * 对SDK版本列表按推荐+语义版本排序
 * 排序规则: 推荐版本置顶，然后按语义版本从高到低
 */
function sortSDKVersions(versions: SDKVersion[]): SDKVersion[] {
  return [...versions].sort((a, b) => {
    // 推荐版本置顶
    if (a.is_recommended && !b.is_recommended) return -1
    if (!a.is_recommended && b.is_recommended) return 1

    // 按语义版本从高到低排序
    return compareSemanticVersions(a.version, b.version)
  })
}

/**
 * 获取所有SDK版本（管理员用）
 */
export async function getAllSDKVersions(platform?: string, channel?: string): Promise<SDKVersion[]> {
  let versions: SDKVersion[]

  if (platform && channel) {
    versions = await db
      .select()
      .from(sdk_versions)
      .where(and(
        eq(sdk_versions.platform, platform),
        eq(sdk_versions.channel, channel)
      )) as SDKVersion[]
  } else if (platform) {
    versions = await db
      .select()
      .from(sdk_versions)
      .where(eq(sdk_versions.platform, platform)) as SDKVersion[]
  } else if (channel) {
    versions = await db
      .select()
      .from(sdk_versions)
      .where(eq(sdk_versions.channel, channel)) as SDKVersion[]
  } else {
    versions = await db
      .select()
      .from(sdk_versions) as SDKVersion[]
  }

  // 应用排序：推荐版本置顶 + 语义版本排序
  return sortSDKVersions(versions)
}

/**
 * 获取平台的已发布版本列表（开发者用）
 * 包括已弃用的版本（用于历史记录）
 */
export async function getPublishedVersionsByPlatform(
  platform: string,
  channel?: string,
  includeDeprecated: boolean = true
): Promise<SDKVersion[]> {
  // Public-facing read; retry transient pg connection errors so the SDK download
  // page doesn't 502 on a single Neon idle-drop.
  const versions = await withDbRetry(async () => {
    if (channel) {
      if (includeDeprecated) {
        return await db
          .select()
          .from(sdk_versions)
          .where(and(
            eq(sdk_versions.platform, platform),
            eq(sdk_versions.channel, channel),
            inArray(sdk_versions.status, ['published', 'deprecated'])
          )) as SDKVersion[]
      }
      return await db
        .select()
        .from(sdk_versions)
        .where(and(
          eq(sdk_versions.platform, platform),
          eq(sdk_versions.channel, channel),
          eq(sdk_versions.status, 'published')
        )) as SDKVersion[]
    }
    if (includeDeprecated) {
      return await db
        .select()
        .from(sdk_versions)
        .where(and(
          eq(sdk_versions.platform, platform),
          inArray(sdk_versions.status, ['published', 'deprecated'])
        )) as SDKVersion[]
    }
    return await db
      .select()
      .from(sdk_versions)
      .where(and(
        eq(sdk_versions.platform, platform),
        eq(sdk_versions.status, 'published')
      )) as SDKVersion[]
  })

  return sortSDKVersions(versions)
}

/**
 * 获取指定通道的最新版本（按语义版本号排序，而非发布时间）
 */
export async function getLatestVersionByChannel(
  platform: string,
  channel: string = DEFAULT_CHANNEL
): Promise<SDKVersion | null> {
  const result = await withDbRetry(() =>
    db
      .select()
      .from(sdk_versions)
      .where(and(
        eq(sdk_versions.platform, platform),
        eq(sdk_versions.channel, channel),
        eq(sdk_versions.status, 'published')
      ))
  ) as SDKVersion[]

  if (result.length === 0) {
    return null
  }

  // 按语义版本排序，取最高版本
  const sorted = sortSDKVersions(result)
  return sorted[0]
}

/**
 * 获取最新发布的版本（默认stable通道）
 */
export async function getLatestPublishedVersion(
  platform: string,
  channel: string = DEFAULT_CHANNEL
): Promise<SDKVersion | null> {
  return getLatestVersionByChannel(platform, channel)
}

/**
 * 根据版本号获取版本
 */
export async function getVersionByNumber(
  platform: string,
  version: string
): Promise<SDKVersion | null> {
  const result = await db
    .select()
    .from(sdk_versions)
    .where(and(
      eq(sdk_versions.platform, platform),
      eq(sdk_versions.version, version)
    ))
    .limit(1)
  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 根据ID获取版本
 */
export async function getSDKVersionById(id: string): Promise<SDKVersion | null> {
  const result = await db
    .select()
    .from(sdk_versions)
    .where(eq(sdk_versions.id, id))
    .limit(1)
  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 获取所有通道的最新版本（按语义版本号排序，而非发布时间）
 */
export async function getAllChannelLatestVersions(
  platform: string
): Promise<Record<string, SDKVersion>> {
  // 获取所有已发布的版本
  const result = await db
    .select()
    .from(sdk_versions)
    .where(and(
      eq(sdk_versions.platform, platform),
      eq(sdk_versions.status, 'published')
    )) as SDKVersion[]

  // 按通道分组
  const channelGroups: Record<string, SDKVersion[]> = {}
  for (const version of result) {
    if (!channelGroups[version.channel]) {
      channelGroups[version.channel] = []
    }
    channelGroups[version.channel].push(version)
  }

  // 每个通道按语义版本排序，取最高版本
  const channelVersions: Record<string, SDKVersion> = {}
  for (const [channel, versions] of Object.entries(channelGroups)) {
    // sortSDKVersions 会按语义版本从高到低排序
    const sorted = sortSDKVersions(versions)
    if (sorted.length > 0) {
      channelVersions[channel] = sorted[0]
    }
  }
  return channelVersions
}

/**
 * 创建新版本
 */
export async function createSDKVersion(data: {
  platform: SDKPlatform
  version: string
  releaseTag: string
  channel?: SDKChannel
  downloadUrl?: string
  changelog?: string
  minEngineVersion?: string
  createdBy: string
}): Promise<SDKVersion> {
  // 如果没有提供下载URL，自动构建
  const downloadUrl = data.downloadUrl || buildDownloadUrl(data.platform, data.releaseTag)
  const channel = data.channel || DEFAULT_CHANNEL

  const result = await db
    .insert(sdk_versions)
    .values({
      platform: data.platform,
      version: data.version,
      release_tag: data.releaseTag,
      channel,
      download_url: downloadUrl || null,
      changelog: data.changelog || null,
      min_engine_version: data.minEngineVersion || null,
      created_by: data.createdBy
    })
    .returning()

  // 记录管理员操作
  await createAdminAction(
    data.createdBy,
    'create_sdk_version',
    'sdk_version',
    result[0].id,
    { platform: data.platform, version: data.version, channel }
  )

  return result[0] as SDKVersion
}

/**
 * 更新版本信息
 */
export async function updateSDKVersion(
  id: string,
  data: {
    version?: string
    releaseTag?: string
    channel?: SDKChannel
    downloadUrl?: string
    changelog?: string
    minEngineVersion?: string
  },
  updatedBy: string
): Promise<SDKVersion | null> {
  const existing = await getSDKVersionById(id)
  if (!existing) return null

  // 如果更新了release_tag但没有提供download_url，重新构建
  let downloadUrl = data.downloadUrl
  if (data.releaseTag && !data.downloadUrl) {
    downloadUrl = buildDownloadUrl(existing.platform, data.releaseTag)
  }

  // Build update object with only provided fields
  const updateData: any = {}
  if (data.version !== undefined) updateData.version = data.version
  if (data.releaseTag !== undefined) updateData.release_tag = data.releaseTag
  if (data.channel !== undefined) updateData.channel = data.channel
  if (downloadUrl !== undefined) updateData.download_url = downloadUrl
  if (data.changelog !== undefined) updateData.changelog = data.changelog
  if (data.minEngineVersion !== undefined) updateData.min_engine_version = data.minEngineVersion

  const result = await db
    .update(sdk_versions)
    .set(updateData)
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      updatedBy,
      'update_sdk_version',
      'sdk_version',
      id,
      data
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 发布版本
 */
export async function publishSDKVersion(
  id: string,
  publishedBy: string
): Promise<SDKVersion | null> {
  const result = await db
    .update(sdk_versions)
    .set({
      status: 'published',
      published_by: publishedBy,
      published_at: sql`CURRENT_TIMESTAMP`
    })
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      publishedBy,
      'publish_sdk_version',
      'sdk_version',
      id,
      { version: result[0].version, platform: result[0].platform, channel: result[0].channel }
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 弃用版本
 * @param deprecationReason i18n格式的废弃原因 JSON字符串
 */
export async function deprecateSDKVersion(
  id: string,
  deprecatedBy: string,
  deprecationReason?: string
): Promise<SDKVersion | null> {
  const result = await db
    .update(sdk_versions)
    .set({
      status: 'deprecated',
      is_recommended: false,
      deprecation_reason: deprecationReason || null
    })
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      deprecatedBy,
      'deprecate_sdk_version',
      'sdk_version',
      id,
      {
        version: result[0].version,
        platform: result[0].platform,
        channel: result[0].channel,
        deprecation_reason: deprecationReason
      }
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 设置版本为推荐版本
 * 同一平台+通道只能有一个推荐版本，设置新推荐时自动取消旧的
 */
export async function setRecommendedVersion(
  id: string,
  setBy: string
): Promise<SDKVersion | null> {
  const existing = await getSDKVersionById(id)
  if (!existing) return null

  // 取消同平台+通道的其他推荐版本
  await db
    .update(sdk_versions)
    .set({ is_recommended: false })
    .where(and(
      eq(sdk_versions.platform, existing.platform),
      eq(sdk_versions.channel, existing.channel),
      eq(sdk_versions.is_recommended, true),
      sql`${sdk_versions.id} != ${id}`
    ))

  // 设置当前版本为推荐
  const result = await db
    .update(sdk_versions)
    .set({ is_recommended: true })
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      setBy,
      'set_recommended_sdk_version',
      'sdk_version',
      id,
      {
        version: result[0].version,
        platform: result[0].platform,
        channel: result[0].channel
      }
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 取消版本的推荐状态
 */
export async function unsetRecommendedVersion(
  id: string,
  unsetBy: string
): Promise<SDKVersion | null> {
  const result = await db
    .update(sdk_versions)
    .set({ is_recommended: false })
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      unsetBy,
      'unset_recommended_sdk_version',
      'sdk_version',
      id,
      {
        version: result[0].version,
        platform: result[0].platform,
        channel: result[0].channel
      }
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 重新发布已弃用的版本
 */
export async function republishSDKVersion(
  id: string,
  republishedBy: string
): Promise<SDKVersion | null> {
  // 先检查版本是否存在且已弃用
  const existing = await getSDKVersionById(id)
  if (!existing) return null
  if (existing.status !== 'deprecated') {
    throw new Error('SDK_VERSION_NOT_DEPRECATED')
  }

  const result = await db
    .update(sdk_versions)
    .set({
      status: 'published',
      published_by: republishedBy,
      published_at: sql`CURRENT_TIMESTAMP`,
      deprecation_reason: null
    })
    .where(eq(sdk_versions.id, id))
    .returning()

  if (result.length > 0) {
    await createAdminAction(
      republishedBy,
      'republish_sdk_version',
      'sdk_version',
      id,
      { version: result[0].version, platform: result[0].platform, channel: result[0].channel }
    )
  }

  return result.length > 0 ? result[0] as SDKVersion : null
}

/**
 * 删除版本
 */
export async function deleteSDKVersion(
  id: string,
  deletedBy: string
): Promise<boolean> {
  const existing = await getSDKVersionById(id)
  if (!existing) return false

  await db
    .delete(sdk_versions)
    .where(eq(sdk_versions.id, id))

  await createAdminAction(
    deletedBy,
    'delete_sdk_version',
    'sdk_version',
    id,
    { version: existing.version, platform: existing.platform, channel: existing.channel }
  )

  return true
}

/**
 * 获取版本或回退到GitHub latest
 * 用于兼容现有逻辑
 */
export async function getVersionOrFallback(
  platform: string,
  channel: string = DEFAULT_CHANNEL
): Promise<{ version: string; downloadUrl: string; channel: string; isFromDb: boolean } | null> {
  // 1. 尝试获取指定通道的最新版本
  const dbVersion = await getLatestVersionByChannel(platform, channel)

  if (dbVersion && dbVersion.download_url) {
    return {
      version: dbVersion.version,
      downloadUrl: dbVersion.download_url,
      channel: dbVersion.channel,
      isFromDb: true
    }
  }

  // 2. 回退到null，让调用方使用GitHub API
  return null
}
