import { NextRequest, NextResponse } from "next/server"
import * as Sentry from "@sentry/nextjs"
import { ERROR_CODES, getErrorMessage } from "@playkit/common/errors"
import { captureApiError, logger } from "@playkit/common/sentry"
import { saveExchangeRates, type ExchangeRateData } from "@playkit/common/exchange-rates"

const EXCHANGE_RATE_API_URL =
  "https://v6.exchangerate-api.com/v6/f79625908ae863aafd856997/latest/USD"

// GET /api/cron/sync-exchange-rates - 每日同步USD汇率
export async function GET(request: NextRequest) {
  return Sentry.startSpan(
    {
      op: "cron.job",
      name: "sync-exchange-rates",
    },
    async (span) => {
      try {
        // 验证cron授权
        const authHeader = request.headers.get("authorization")
        const cronSecret = process.env.CRON_SECRET

        if (cronSecret && authHeader !== `Bearer ${cronSecret}`) {
          return NextResponse.json(
            {
              error: getErrorMessage(ERROR_CODES.CRON_UNAUTHORIZED),
              code: ERROR_CODES.CRON_UNAUTHORIZED,
            },
            { status: 401 }
          )
        }

        logger.info("[CRON] Starting exchange rate sync job...")

        // 获取汇率数据
        const response = await fetch(EXCHANGE_RATE_API_URL)

        if (!response.ok) {
          throw new Error(
            `Failed to fetch exchange rates: ${response.status} ${response.statusText}`
          )
        }

        const data: ExchangeRateData = await response.json()

        if (data.result !== "success") {
          throw new Error(`Exchange rate API returned error: ${data.result}`)
        }

        // 保存到Redis
        await saveExchangeRates(data)

        const rateCount = Object.keys(data.conversion_rates).length

        span.setAttribute("rates_count", rateCount)
        span.setAttribute("base_code", data.base_code)
        span.setAttribute("last_update", data.time_last_update_utc)

        logger.info(
          logger.fmt`[CRON] Successfully synced ${rateCount} exchange rates from ${data.time_last_update_utc}`
        )

        return NextResponse.json({
          success: true,
          message: `Successfully synced ${rateCount} exchange rates`,
          ratesCount: rateCount,
          baseCode: data.base_code,
          lastUpdate: data.time_last_update_utc,
          nextUpdate: data.time_next_update_utc,
          timestamp: new Date().toISOString(),
        })
      } catch (error) {
        logger.error("[CRON] Failed to sync exchange rates:", { error })
        await captureApiError(error, "/api/cron/sync-exchange-rates", "GET")
        return NextResponse.json(
          { error: "Failed to sync exchange rates" },
          { status: 500 }
        )
      }
    }
  )
}
