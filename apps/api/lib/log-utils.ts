import { after, type NextRequest } from "next/server"
import { createLog } from "@playkit/db"
import { getSDKInfo } from "@/lib/sdk-utils"

type LogData = {
  userId: string
  action: string
  details?: any
  gameId?: string
  ipAddress?: string
  userAgent?: string
  // 费用归属字段
  billedTo?: string
  billingMode?: 'developer' | 'player'
  // SDK info
  sdkType?: string
  sdkVersion?: string
  // Request correlation
  requestId?: string
}

/**
 * 计算日志的费用归属
 * @param game - 游戏对象
 * @param callerId - 实际调用者的 user_id
 * @returns { billedTo, billingMode }
 */
export function getBillingInfo(
  game: { user_id: string; billing_mode?: 'developer' | 'player' | string },
  callerId: string
): { billedTo: string; billingMode: 'developer' | 'player' } {
  const billingMode = (game.billing_mode === 'developer' ? 'developer' : 'player') as 'developer' | 'player'
  const billedTo = billingMode === 'developer' ? game.user_id : callerId
  return { billedTo, billingMode }
}

/**
 * 延迟记录日志 - 在响应返回后执行
 * 使用 Next.js 的 after API，不会阻塞响应
 */
export function logAfterResponse(data: LogData, request?: NextRequest): void {
  if (request && !data.sdkType) {
    const sdk = getSDKInfo(request)
    data.sdkType = sdk.sdkType
    data.sdkVersion = sdk.sdkVersion
  }
  after(async () => {
    try {
      await createLog(data)
    } catch (err) {
      console.error("[LogUtils] Failed to create log after response:", err)
    }
  })
}

/**
 * 立即记录日志并返回 log ID（用于需要 traceId 的场景）
 * 这会阻塞响应，适用于错误日志需要返回 traceId 的情况
 */
export async function logImmediately(data: LogData, request?: NextRequest): Promise<string | null> {
  if (request && !data.sdkType) {
    const sdk = getSDKInfo(request)
    data.sdkType = sdk.sdkType
    data.sdkVersion = sdk.sdkVersion
  }
  try {
    const log = await createLog(data)
    return log.id
  } catch (err) {
    console.error("[LogUtils] Failed to create log:", err)
    return null
  }
}
