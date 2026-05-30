"use server"

import { revalidatePath, updateTag } from "next/cache"
import {
  createSDKVersion,
  deleteSDKVersion,
  deprecateSDKVersion,
  getSDKVersionById,
  publishSDKVersion,
  republishSDKVersion,
  setRecommendedVersion,
  unsetRecommendedVersion,
  updateSDKVersion,
} from "@playkit/db"
import {
  CreateSDKVersionSchema,
  DeprecateSchema,
  IdOnlySchema,
  UpdateSDKVersionSchema,
  type CreateSDKVersionInput,
  type DeprecateInput,
  type IdOnlyInput,
  type UpdateSDKVersionInput,
} from "./_schemas"
import { fail, ok, type ActionResult } from "@playkit/console/server"
import { isActor, requireActorPlatformRole } from "@playkit/console/server"
import { validate } from "@playkit/console/server"
import { writeAudit } from "@playkit/console/server"

const MAINTAINERS = [
  "maintainer",
  "administrator",
  "super_admin",
  "creator",
] as const
const ADMINS = ["administrator", "super_admin", "creator"] as const

const BETA_KEYWORDS = ["beta", "canary", "alpha", "rc", "preview"]

function invalidate() {
  updateTag("sdk-versions")
  revalidatePath("/sdk-versions")
}

function hasPrereleaseKeyword(version: string, releaseTag: string): boolean {
  const combined = `${version} ${releaseTag}`.toLowerCase()
  return BETA_KEYWORDS.some((kw) => combined.includes(kw))
}

function nonEmpty(s: string): string | undefined {
  const trimmed = s.trim()
  return trimmed.length > 0 ? trimmed : undefined
}

export async function createSDKVersionAction(
  input: CreateSDKVersionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(CreateSDKVersionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  if (
    data.channel === "stable" &&
    !data.skipBetaWarning &&
    hasPrereleaseKeyword(data.version, data.releaseTag)
  ) {
    return fail(
      "VALIDATION",
      "版本号包含预发布标识（beta/canary 等），当前选择的是 Stable 通道，请确认后重试",
      { _warning: ["stable_with_prerelease_keyword"] },
    )
  }

  try {
    const created = await createSDKVersion({
      platform: data.platform,
      version: data.version,
      releaseTag: data.releaseTag,
      channel: data.channel,
      downloadUrl: nonEmpty(data.downloadUrl),
      changelog: nonEmpty(data.changelog),
      minEngineVersion: nonEmpty(data.minEngineVersion),
      createdBy: actor.userId,
    })

    await writeAudit(actor, {
      action: "sdk_version_create",
      targetType: "sdk_version",
      targetId: created.id,
      details: {
        platform: data.platform,
        version: data.version,
        channel: data.channel,
      },
    })

    invalidate()
    return ok({ id: created.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("unique_platform_version"))
      return fail("CONFLICT", "该平台下已存在相同版本号")
    console.error("[ACTION] createSDKVersionAction 失败", err)
    return fail("INTERNAL", "创建 SDK 版本失败")
  }
}

export async function updateSDKVersionAction(
  input: UpdateSDKVersionInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(UpdateSDKVersionSchema, input)
  if (!parsed.ok) return parsed
  const data = parsed.data

  try {
    const updated = await updateSDKVersion(
      data.id,
      {
        version: data.version,
        releaseTag: data.releaseTag,
        channel: data.channel,
        downloadUrl: nonEmpty(data.downloadUrl),
        changelog: nonEmpty(data.changelog),
        minEngineVersion: nonEmpty(data.minEngineVersion),
      },
      actor.userId,
    )

    if (!updated) return fail("NOT_FOUND", "SDK 版本不存在")

    await writeAudit(actor, {
      action: "sdk_version_update",
      targetType: "sdk_version",
      targetId: data.id,
      details: { version: data.version, channel: data.channel },
    })

    invalidate()
    return ok({ id: data.id })
  } catch (err) {
    const msg = err instanceof Error ? err.message : ""
    if (msg.includes("unique_platform_version"))
      return fail("CONFLICT", "该平台下已存在相同版本号")
    console.error("[ACTION] updateSDKVersionAction 失败", err)
    return fail("INTERNAL", "更新 SDK 版本失败")
  }
}

export async function publishSDKVersionAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getSDKVersionById(id)
    if (!existing) return fail("NOT_FOUND", "SDK 版本不存在")
    if (existing.status === "published")
      return fail("CONFLICT", "该版本已发布")

    const published = await publishSDKVersion(id, actor.userId)
    if (!published) return fail("INTERNAL", "发布失败")

    await writeAudit(actor, {
      action: "sdk_version_publish",
      targetType: "sdk_version",
      targetId: id,
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] publishSDKVersionAction 失败", err)
    return fail("INTERNAL", "发布失败")
  }
}

export async function deprecateSDKVersionAction(
  input: DeprecateInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(DeprecateSchema, input)
  if (!parsed.ok) return parsed
  const { id, deprecationReason } = parsed.data

  try {
    const existing = await getSDKVersionById(id)
    if (!existing) return fail("NOT_FOUND", "SDK 版本不存在")
    if (existing.status === "deprecated")
      return fail("CONFLICT", "该版本已废弃")

    const deprecated = await deprecateSDKVersion(
      id,
      actor.userId,
      deprecationReason,
    )
    if (!deprecated) return fail("INTERNAL", "废弃失败")

    await writeAudit(actor, {
      action: "sdk_version_deprecate",
      targetType: "sdk_version",
      targetId: id,
      details: { reason: deprecationReason },
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deprecateSDKVersionAction 失败", err)
    return fail("INTERNAL", "废弃失败")
  }
}

export async function republishSDKVersionAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getSDKVersionById(id)
    if (!existing) return fail("NOT_FOUND", "SDK 版本不存在")
    if (existing.status !== "deprecated")
      return fail("CONFLICT", "只有已废弃的版本才能重新发布")

    const republished = await republishSDKVersion(id, actor.userId)
    if (!republished) return fail("INTERNAL", "重新发布失败")

    await writeAudit(actor, {
      action: "sdk_version_republish",
      targetType: "sdk_version",
      targetId: id,
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] republishSDKVersionAction 失败", err)
    return fail("INTERNAL", "重新发布失败")
  }
}

export async function setRecommendedSDKVersionAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getSDKVersionById(id)
    if (!existing) return fail("NOT_FOUND", "SDK 版本不存在")
    if (existing.status === "deprecated")
      return fail("CONFLICT", "不能将已废弃的版本设为推荐")

    const updated = await setRecommendedVersion(id, actor.userId)
    if (!updated) return fail("INTERNAL", "设置推荐失败")

    await writeAudit(actor, {
      action: "sdk_version_set_recommended",
      targetType: "sdk_version",
      targetId: id,
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] setRecommendedSDKVersionAction 失败", err)
    return fail("INTERNAL", "设置推荐失败")
  }
}

export async function unsetRecommendedSDKVersionAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...MAINTAINERS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const existing = await getSDKVersionById(id)
    if (!existing) return fail("NOT_FOUND", "SDK 版本不存在")

    const updated = await unsetRecommendedVersion(id, actor.userId)
    if (!updated) return fail("INTERNAL", "取消推荐失败")

    await writeAudit(actor, {
      action: "sdk_version_unset_recommended",
      targetType: "sdk_version",
      targetId: id,
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] unsetRecommendedSDKVersionAction 失败", err)
    return fail("INTERNAL", "取消推荐失败")
  }
}

export async function deleteSDKVersionAction(
  input: IdOnlyInput,
): Promise<ActionResult<{ id: string }>> {
  const actor = await requireActorPlatformRole([...ADMINS])
  if (!isActor(actor)) return actor

  const parsed = validate(IdOnlySchema, input)
  if (!parsed.ok) return parsed
  const { id } = parsed.data

  try {
    const success = await deleteSDKVersion(id, actor.userId)
    if (!success) return fail("NOT_FOUND", "SDK 版本不存在")

    await writeAudit(actor, {
      action: "sdk_version_delete",
      targetType: "sdk_version",
      targetId: id,
    })

    invalidate()
    return ok({ id })
  } catch (err) {
    console.error("[ACTION] deleteSDKVersionAction 失败", err)
    return fail("INTERNAL", "删除失败")
  }
}
