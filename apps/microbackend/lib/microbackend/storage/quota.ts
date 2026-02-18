/**
 * Quota / Guard — Pay-as-you-go 模式
 *
 * 不设文档条数和存储容量的硬上限，改由钱包余额控制。
 * 仅保留技术保护性限制（单文件大小）防止滥用。
 *
 * 未来如果引入 Plan（Free / Pro / Enterprise），
 * 可在此模块加入 plan-based 限额逻辑。
 */

import * as Sentry from "@sentry/nextjs"

// ---- 技术保护限制（不可配置） ----

/** 单个 Blob 文件最大 50MB（Vercel Blob 平台限制） */
const MAX_BLOB_FILE_SIZE = 50 * 1024 * 1024

// ---- Types ----

export interface QuotaCheck {
  allowed: boolean
  reason?: string
}

// ---- Document quota ----

/**
 * Document writes are always allowed in pay-as-you-go mode.
 * Size validation (256KB) is handled in document-store.ts.
 * Billing is handled by the daily cron job.
 */
export async function checkDocumentQuota(
  _gameId: string,
  _collection: string
): Promise<QuotaCheck> {
  return { allowed: true }
}

// ---- Blob quota ----

/**
 * Only enforces single-file size limit (50MB).
 * Total storage is pay-as-you-go — no cap.
 */
export async function checkBlobQuota(
  _gameId: string,
  fileSizeBytes: number
): Promise<QuotaCheck> {
  if (fileSizeBytes > MAX_BLOB_FILE_SIZE) {
    const sizeMB = (fileSizeBytes / 1024 / 1024).toFixed(1)
    return {
      allowed: false,
      reason: `File too large: ${sizeMB} MB exceeds the ${MAX_BLOB_FILE_SIZE / 1024 / 1024} MB per-file limit.`,
    }
  }

  return { allowed: true }
}

// ---- Cache invalidation (kept for interface compat, now no-op) ----

export async function invalidateDocumentQuotaCache(
  _gameId: string,
  _collection: string
): Promise<void> {
  // No-op in pay-as-you-go mode — no cached counts to invalidate
}

export async function invalidateBlobQuotaCache(
  _gameId: string
): Promise<void> {
  // No-op in pay-as-you-go mode
}
