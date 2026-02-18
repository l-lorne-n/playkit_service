/**
 * Steam Microtransaction API Client
 *
 * Supports both production (ISteamMicroTxn) and sandbox (ISteamMicroTxnSandbox) modes.
 * - Developer Token requests use Sandbox API (testing, no real charges)
 * - Player Token requests use Production API (real charges)
 *
 * Reference: https://partner.steamgames.com/doc/webapi/isteammicrotxn
 */

import * as Sentry from "@sentry/nextjs"

// ============================================
// Constants
// ============================================

const STEAM_API_PROD = 'https://partner.steam-api.com/ISteamMicroTxn'
const STEAM_API_SANDBOX = 'https://partner.steam-api.com/ISteamMicroTxnSandbox'

// ============================================
// Types
// ============================================

export interface SteamMicroTxnClientOptions {
  useSandbox: boolean       // true = ISteamMicroTxnSandbox
  publisherKey: string      // Steam Publisher Web API Key
  appId: number            // Steam App ID
}

export interface SteamUserInfo {
  steamId: string
  country: string
  currency: string
  status: 'Active' | 'Trusted' | 'Locked' | 'Unknown'
}

export interface SteamTxnItem {
  itemid: number          // Unique item ID within transaction (1-255)
  qty: number             // Quantity
  amount: number          // Price in cents
  description: string     // Item description
  category?: string       // Optional category for reporting
  associatedBundle?: string  // Optional bundle reference
  billingType?: string    // Optional billing type
}

export interface InitTxnParams {
  orderId: bigint         // Unique order ID (assigned by us)
  steamId: string         // Steam64 ID
  items: SteamTxnItem[]   // Items to purchase
  language?: string       // Display language (default: en)
  currency?: string       // Currency code (e.g., USD, EUR)
  usermsg?: string        // Optional message to user
}

export interface InitTxnResult {
  success: boolean
  orderId: bigint
  transId?: bigint
  steamUrl?: string       // URL for web-based payment (if not using overlay)
  error?: string
  errorCode?: number
}

export interface FinalizeTxnResult {
  success: boolean
  orderId: bigint
  transId?: bigint
  error?: string
  errorCode?: number
}

export interface QueryTxnResult {
  success: boolean
  orderId: bigint
  transId?: bigint
  status: TxnStatus
  time?: string
  currency?: string
  country?: string
  items?: Array<{
    itemid: number
    qty: number
    amount: number
    status: string
  }>
  error?: string
}

export type TxnStatus =
  | 'Init'          // Transaction initialized
  | 'Approved'      // User approved in Steam
  | 'Succeeded'     // Finalized successfully
  | 'Failed'        // Failed
  | 'Refunded'      // Full refund
  | 'PartialRefund' // Partial refund
  | 'Chargedback'   // Chargeback
  | 'RefundedSuspectedFraud'
  | 'RefundedFriendlyFraud'

export interface RefundTxnResult {
  success: boolean
  error?: string
}

export interface SteamReportTxn {
  orderid: bigint
  transid: bigint
  steamid: string
  status: TxnStatus
  currency: string
  time: string
  country: string
  usstate?: string
  items: Array<{
    itemid: number
    qty: number
    amount: number
    vat: number
    itemstatus: string
  }>
}

export interface GetReportResult {
  success: boolean
  transactions: SteamReportTxn[]
  error?: string
}

// ============================================
// Steam Microtransaction Client
// ============================================

export class SteamMicroTxnClient {
  private baseUrl: string
  private publisherKey: string
  private appId: number
  private useSandbox: boolean

  constructor(options: SteamMicroTxnClientOptions) {
    this.useSandbox = options.useSandbox
    this.baseUrl = options.useSandbox ? STEAM_API_SANDBOX : STEAM_API_PROD
    this.publisherKey = options.publisherKey
    this.appId = options.appId
  }

  /**
   * Get user info to verify purchase eligibility
   */
  async getUserInfo(steamId: string): Promise<SteamUserInfo> {
    const url = `${this.baseUrl}/GetUserInfo/v2/`
    const params = new URLSearchParams({
      key: this.publisherKey,
      steamid: steamId,
    })

    try {
      const response = await fetch(`${url}?${params}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        const params = data.response.params
        return {
          steamId: params.steamid,
          country: params.country,
          currency: params.currency,
          status: params.status
        }
      }

      throw new Error(data.response?.error?.errordesc || 'Failed to get user info')
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'getUserInfo' },
        extra: { steamId, useSandbox: this.useSandbox }
      })
      throw error
    }
  }

  /**
   * Initialize a transaction
   * This will trigger the Steam payment UI in the game client
   */
  async initTxn(params: InitTxnParams): Promise<InitTxnResult> {
    const url = `${this.baseUrl}/InitTxn/v3/`

    // Build item list as indexed parameters
    const formData = new URLSearchParams()
    formData.append('key', this.publisherKey)
    formData.append('orderid', params.orderId.toString())
    formData.append('steamid', params.steamId)
    formData.append('appid', this.appId.toString())
    formData.append('itemcount', params.items.length.toString())
    formData.append('language', params.language || 'en')
    formData.append('currency', params.currency || 'USD')

    if (params.usermsg) {
      formData.append('usermsg', params.usermsg)
    }

    // Add items (indexed parameters)
    params.items.forEach((item, index) => {
      formData.append(`itemid[${index}]`, item.itemid.toString())
      formData.append(`qty[${index}]`, item.qty.toString())
      formData.append(`amount[${index}]`, item.amount.toString())
      formData.append(`description[${index}]`, item.description)
      if (item.category) {
        formData.append(`category[${index}]`, item.category)
      }
    })

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: formData.toString()
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        return {
          success: true,
          orderId: params.orderId,
          transId: data.response.params?.transid ? BigInt(data.response.params.transid) : undefined,
          steamUrl: data.response.params?.steamurl
        }
      }

      return {
        success: false,
        orderId: params.orderId,
        error: data.response?.error?.errordesc || 'InitTxn failed',
        errorCode: data.response?.error?.errorcode
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'initTxn' },
        extra: { orderId: params.orderId.toString(), steamId: params.steamId, useSandbox: this.useSandbox }
      })
      return {
        success: false,
        orderId: params.orderId,
        error: error instanceof Error ? error.message : 'InitTxn failed'
      }
    }
  }

  /**
   * Finalize a transaction after user approval
   * Call this after receiving MicroTxnAuthorizationResponse_t callback
   */
  async finalizeTxn(orderId: bigint): Promise<FinalizeTxnResult> {
    const url = `${this.baseUrl}/FinalizeTxn/v2/`
    const formData = new URLSearchParams()
    formData.append('key', this.publisherKey)
    formData.append('orderid', orderId.toString())
    formData.append('appid', this.appId.toString())

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: formData.toString()
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        return {
          success: true,
          orderId,
          transId: data.response.params?.transid ? BigInt(data.response.params.transid) : undefined
        }
      }

      return {
        success: false,
        orderId,
        error: data.response?.error?.errordesc || 'FinalizeTxn failed',
        errorCode: data.response?.error?.errorcode
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'finalizeTxn' },
        extra: { orderId: orderId.toString(), useSandbox: this.useSandbox }
      })
      return {
        success: false,
        orderId,
        error: error instanceof Error ? error.message : 'FinalizeTxn failed'
      }
    }
  }

  /**
   * Query transaction status
   */
  async queryTxn(orderId: bigint): Promise<QueryTxnResult> {
    const url = `${this.baseUrl}/QueryTxn/v2/`
    const params = new URLSearchParams({
      key: this.publisherKey,
      appid: this.appId.toString(),
      orderid: orderId.toString(),
    })

    try {
      const response = await fetch(`${url}?${params}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        const txnParams = data.response.params
        return {
          success: true,
          orderId,
          transId: txnParams.transid ? BigInt(txnParams.transid) : undefined,
          status: txnParams.status as TxnStatus,
          time: txnParams.time,
          currency: txnParams.currency,
          country: txnParams.country,
          items: txnParams.items
        }
      }

      return {
        success: false,
        orderId,
        status: 'Failed',
        error: data.response?.error?.errordesc || 'QueryTxn failed'
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'queryTxn' },
        extra: { orderId: orderId.toString(), useSandbox: this.useSandbox }
      })
      return {
        success: false,
        orderId,
        status: 'Failed',
        error: error instanceof Error ? error.message : 'QueryTxn failed'
      }
    }
  }

  /**
   * Refund a transaction (use sparingly)
   */
  async refundTxn(orderId: bigint): Promise<RefundTxnResult> {
    const url = `${this.baseUrl}/RefundTxn/v2/`
    const formData = new URLSearchParams()
    formData.append('key', this.publisherKey)
    formData.append('orderid', orderId.toString())
    formData.append('appid', this.appId.toString())

    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
          'Accept': 'application/json'
        },
        body: formData.toString()
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        return { success: true }
      }

      return {
        success: false,
        error: data.response?.error?.errordesc || 'RefundTxn failed'
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'refundTxn' },
        extra: { orderId: orderId.toString(), useSandbox: this.useSandbox }
      })
      return {
        success: false,
        error: error instanceof Error ? error.message : 'RefundTxn failed'
      }
    }
  }

  /**
   * Get settlement/sales report
   * Use this in cron job to detect refunds and chargebacks
   *
   * @param type - Report type: 'GAMESALES', 'STEAM', 'SETTLEMENT'
   * @param startTime - Start of time range
   * @param endTime - End of time range (optional, defaults to now)
   * @param maxResults - Maximum number of results (default 1000)
   */
  async getReport(
    type: 'GAMESALES' | 'STEAM' | 'SETTLEMENT',
    startTime: Date,
    endTime?: Date,
    maxResults: number = 1000
  ): Promise<GetReportResult> {
    const url = `${this.baseUrl}/GetReport/v4/`

    // Format dates as YYYY-MM-DDTHH:MM:SSZ
    const formatDate = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z')

    const params = new URLSearchParams({
      key: this.publisherKey,
      appid: this.appId.toString(),
      type,
      time: formatDate(startTime),
      maxresults: maxResults.toString()
    })

    if (endTime) {
      params.append('endtime', formatDate(endTime))
    }

    try {
      const response = await fetch(`${url}?${params}`, {
        method: 'GET',
        headers: { 'Accept': 'application/json' }
      })

      const data = await response.json()

      if (data.response?.result === 'OK') {
        const orders = data.response.params?.orders || []
        return {
          success: true,
          transactions: orders.map((order: any) => ({
            orderid: BigInt(order.orderid),
            transid: BigInt(order.transid),
            steamid: order.steamid,
            status: order.status as TxnStatus,
            currency: order.currency,
            time: order.time,
            country: order.country,
            usstate: order.usstate,
            items: order.items || []
          }))
        }
      }

      return {
        success: false,
        transactions: [],
        error: data.response?.error?.errordesc || 'GetReport failed'
      }
    } catch (error) {
      Sentry.captureException(error, {
        tags: { module: 'steam-microtxn', action: 'getReport' },
        extra: { type, startTime: startTime.toISOString(), useSandbox: this.useSandbox }
      })
      return {
        success: false,
        transactions: [],
        error: error instanceof Error ? error.message : 'GetReport failed'
      }
    }
  }
}

// ============================================
// Factory Function
// ============================================

/**
 * Create a Steam Microtransaction client
 *
 * @param options - Configuration options
 * @param options.useSandbox - true for sandbox mode (testing), false for production
 * @param options.appId - Steam App ID
 * @param options.publisherKey - Steam Publisher Web API Key (from game's Dashboard config)
 * @returns SteamMicroTxnClient instance
 */
export function createSteamClient(options: {
  useSandbox: boolean
  appId: number
  publisherKey: string
}): SteamMicroTxnClient {
  if (!options.publisherKey) {
    throw new Error('Steam Publisher Key is not configured for this game')
  }

  return new SteamMicroTxnClient({
    useSandbox: options.useSandbox,
    publisherKey: options.publisherKey,
    appId: options.appId
  })
}

/**
 * Generate a unique order ID for Steam transactions
 * Uses timestamp + random component to ensure uniqueness
 */
export function generateSteamOrderId(): bigint {
  const timestamp = Date.now()
  const random = Math.floor(Math.random() * 1000000)
  return BigInt(`${timestamp}${random.toString().padStart(6, '0')}`)
}
