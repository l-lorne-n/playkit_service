import { and, desc, eq, getTableColumns, isNull, sql, type SQL } from "drizzle-orm"
import { db } from "../drizzle"
import { tts_voice_links, tts_voices } from "../schema/schema"
import type {
  TtsVoice,
  TtsVoiceLink,
  TtsVoiceListItem,
  TtsVoiceStatus,
} from "../types"

export const DEFAULT_TTS_VOICE_BASE_MODEL = "minimax-speech-2.8-turbo"

export type TtsVoiceDefaultSettings = Record<string, unknown>

export interface CreateTtsVoiceInput {
  voiceId: string
  name: string
  description?: string | null
  designPrompt?: string | null
  baseModel?: string
  defaultSettings?: TtsVoiceDefaultSettings | null
  previewText?: string | null
  previewAudioHex?: string | null
  previewAudioFormat?: string | null
  ownerTitleId: string
  ownerId: string
  createdBy: string
  activatedAt?: string | null
  activationError?: string | null
}

export interface CreateTtsVoiceLinkInput {
  ttsVoiceId: string
  ownerTitleId: string
  ownerId: string
  createdBy: string
}

export interface UpdateTtsVoiceInput {
  name?: string
  description?: string | null
  defaultSettings?: TtsVoiceDefaultSettings | null
}

function asTtsVoice(row: unknown): TtsVoice {
  return row as TtsVoice
}

function asTtsVoiceLink(row: unknown): TtsVoiceLink {
  return row as TtsVoiceLink
}

function sortVoiceList(items: TtsVoiceListItem[]): TtsVoiceListItem[] {
  return items.sort((a, b) => {
    const aTime = Date.parse(a.linked_at ?? a.created_at)
    const bTime = Date.parse(b.linked_at ?? b.created_at)
    return bTime - aTime
  })
}

// Preview clips run to hundreds of KB each; the list endpoint must never
// inline them. Audio is served per voice on demand.
const { preview_audio_hex: _previewAudioHex, ...ttsVoiceListColumns } =
  getTableColumns(tts_voices)
const ttsVoiceListSelection = {
  ...ttsVoiceListColumns,
  has_preview_audio: sql<boolean>`(${tts_voices.preview_audio_hex} IS NOT NULL)`,
}

export async function listTtsVoicesByTitle(
  ownerTitleId: string,
  ownerId: string,
): Promise<TtsVoiceListItem[]> {
  const ownRows = await db
    .select(ttsVoiceListSelection)
    .from(tts_voices)
    .where(
      and(
        eq(tts_voices.owner_title_id, ownerTitleId),
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )
    .orderBy(desc(tts_voices.created_at))

  const linkedRows = await db
    .select({
      ...ttsVoiceListSelection,
      link_id: tts_voice_links.id,
      linked_at: tts_voice_links.created_at,
    })
    .from(tts_voice_links)
    .innerJoin(tts_voices, eq(tts_voice_links.tts_voice_id, tts_voices.id))
    .where(
      and(
        eq(tts_voice_links.owner_title_id, ownerTitleId),
        eq(tts_voice_links.owner_id, ownerId),
        isNull(tts_voice_links.deleted_at),
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )
    .orderBy(desc(tts_voice_links.created_at))

  const ownItems = ownRows.map((row) => ({
    ...row,
    link_id: null,
    is_linked: false,
    linked_at: null,
  })) as unknown as TtsVoiceListItem[]

  const linkedItems = linkedRows.map((row) => ({
    ...row,
    is_linked: true,
  })) as unknown as TtsVoiceListItem[]

  return sortVoiceList([...ownItems, ...linkedItems])
}

export async function listActiveTtsVoiceIdsByOwner(
  ownerId: string,
): Promise<string[]> {
  const rows = await db
    .select({ voiceId: tts_voices.voice_id })
    .from(tts_voices)
    .where(
      and(
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )

  return rows.map((r) => r.voiceId)
}

export async function listActiveTtsVoicesByOwner(
  ownerId: string,
): Promise<Array<{ voice_id: string; name: string; description: string | null }>> {
  return db
    .select({
      voice_id: tts_voices.voice_id,
      name: tts_voices.name,
      description: tts_voices.description,
    })
    .from(tts_voices)
    .where(
      and(
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )
}

export async function getTtsVoiceById(
  id: string,
  ownerId?: string,
): Promise<TtsVoice | null> {
  const conditions: SQL[] = [
    eq(tts_voices.id, id),
    isNull(tts_voices.deleted_at),
  ]
  if (ownerId) conditions.push(eq(tts_voices.owner_id, ownerId))

  const rows = await db
    .select()
    .from(tts_voices)
    .where(and(...conditions))
    .limit(1)

  return rows[0] ? asTtsVoice(rows[0]) : null
}

export async function getTtsVoiceByVoiceId(
  voiceId: string,
  ownerId?: string,
): Promise<TtsVoice | null> {
  const conditions: SQL[] = [
    eq(tts_voices.voice_id, voiceId),
    eq(tts_voices.status, "active"),
    isNull(tts_voices.deleted_at),
  ]
  if (ownerId) conditions.push(eq(tts_voices.owner_id, ownerId))

  const rows = await db
    .select()
    .from(tts_voices)
    .where(and(...conditions))
    .limit(1)

  return rows[0] ? asTtsVoice(rows[0]) : null
}

export async function ttsVoiceLinkExists(
  ownerTitleId: string,
  ownerId: string,
  ttsVoiceId: string,
): Promise<boolean> {
  const rows = await db
    .select({ id: tts_voice_links.id })
    .from(tts_voice_links)
    .where(
      and(
        eq(tts_voice_links.owner_title_id, ownerTitleId),
        eq(tts_voice_links.owner_id, ownerId),
        eq(tts_voice_links.tts_voice_id, ttsVoiceId),
        isNull(tts_voice_links.deleted_at),
      ),
    )
    .limit(1)

  return rows.length > 0
}

export async function ttsVoiceNameExists(
  ownerTitleId: string,
  ownerId: string,
  name: string,
  excludeId?: string,
): Promise<boolean> {
  const conditions: SQL[] = [
    eq(tts_voices.owner_title_id, ownerTitleId),
    eq(tts_voices.owner_id, ownerId),
    eq(tts_voices.name, name),
    eq(tts_voices.status, "active"),
    isNull(tts_voices.deleted_at),
  ]
  if (excludeId) conditions.push(sql`${tts_voices.id} <> ${excludeId}`)

  const rows = await db
    .select({ id: tts_voices.id })
    .from(tts_voices)
    .where(and(...conditions))
    .limit(1)

  return rows.length > 0
}

export async function createTtsVoice(
  input: CreateTtsVoiceInput,
): Promise<TtsVoice> {
  const rows = await db
    .insert(tts_voices)
    .values({
      voice_id: input.voiceId,
      name: input.name,
      description: input.description ?? null,
      source: "design",
      design_prompt: input.designPrompt ?? null,
      base_model: input.baseModel ?? DEFAULT_TTS_VOICE_BASE_MODEL,
      default_settings: input.defaultSettings ?? null,
      preview_text: input.previewText ?? null,
      preview_audio_hex: input.previewAudioHex ?? null,
      preview_audio_format: input.previewAudioFormat ?? "mp3",
      owner_title_id: input.ownerTitleId,
      owner_id: input.ownerId,
      created_by: input.createdBy,
      status: input.activatedAt ? "active" : "pending_activation",
      activated_at: input.activatedAt ?? null,
      activation_error: input.activationError ?? null,
    })
    .returning()

  return asTtsVoice(rows[0])
}

export async function createTtsVoiceLink(
  input: CreateTtsVoiceLinkInput,
): Promise<TtsVoiceLink> {
  const rows = await db
    .insert(tts_voice_links)
    .values({
      tts_voice_id: input.ttsVoiceId,
      owner_title_id: input.ownerTitleId,
      owner_id: input.ownerId,
      created_by: input.createdBy,
    })
    .returning()

  return asTtsVoiceLink(rows[0])
}

export async function getTtsVoiceLinkById(
  id: string,
  ownerId?: string,
): Promise<TtsVoiceLink | null> {
  const conditions: SQL[] = [
    eq(tts_voice_links.id, id),
    isNull(tts_voice_links.deleted_at),
  ]
  if (ownerId) conditions.push(eq(tts_voice_links.owner_id, ownerId))

  const rows = await db
    .select()
    .from(tts_voice_links)
    .where(and(...conditions))
    .limit(1)

  return rows[0] ? asTtsVoiceLink(rows[0]) : null
}

export async function updateTtsVoice(
  id: string,
  ownerId: string,
  input: UpdateTtsVoiceInput,
): Promise<TtsVoice | null> {
  const update: Record<string, unknown> = {
    updated_at: sql`NOW()`,
  }
  if (input.name !== undefined) update.name = input.name
  if (input.description !== undefined) update.description = input.description
  if (input.defaultSettings !== undefined) {
    update.default_settings = input.defaultSettings
  }

  const rows = await db
    .update(tts_voices)
    .set(update)
    .where(
      and(
        eq(tts_voices.id, id),
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )
    .returning()

  return rows[0] ? asTtsVoice(rows[0]) : null
}

export async function setTtsVoiceStatus(
  id: string,
  ownerId: string,
  status: TtsVoiceStatus,
  activationError?: string | null,
): Promise<TtsVoice | null> {
  const rows = await db
    .update(tts_voices)
    .set({
      status,
      activation_error: activationError ?? null,
      updated_at: sql`NOW()`,
      ...(status === "active" ? { activated_at: sql`NOW()` } : {}),
    })
    .where(and(eq(tts_voices.id, id), eq(tts_voices.owner_id, ownerId)))
    .returning()

  return rows[0] ? asTtsVoice(rows[0]) : null
}

export async function softDeleteTtsVoice(
  id: string,
  ownerId: string,
): Promise<boolean> {
  const rows = await db
    .update(tts_voices)
    .set({
      status: "deleted",
      deleted_at: sql`NOW()`,
      updated_at: sql`NOW()`,
    })
    .where(
      and(
        eq(tts_voices.id, id),
        eq(tts_voices.owner_id, ownerId),
        eq(tts_voices.status, "active"),
        isNull(tts_voices.deleted_at),
      ),
    )
    .returning({ id: tts_voices.id })

  return rows.length > 0
}

export async function softDeleteTtsVoiceLink(
  id: string,
  ownerId: string,
): Promise<boolean> {
  const rows = await db
    .update(tts_voice_links)
    .set({
      deleted_at: sql`NOW()`,
    })
    .where(
      and(
        eq(tts_voice_links.id, id),
        eq(tts_voice_links.owner_id, ownerId),
        isNull(tts_voice_links.deleted_at),
      ),
    )
    .returning({ id: tts_voice_links.id })

  return rows.length > 0
}
