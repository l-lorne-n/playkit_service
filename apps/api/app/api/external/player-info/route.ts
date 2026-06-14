import { type NextRequest, NextResponse } from "next/server"
import { verifyBearerToken, createAuthErrorResponse } from "@/lib/auth/token-middleware"
import { getUserCredits, getGamePlayerNickname, getGameById } from "@playkit/db"
import { createCorsResponse, handleCorsOptions, addCorsHeaders } from "@/lib/cors"
import { createClerkClient } from "@clerk/nextjs/server"
import { captureApiError } from "@playkit/common/sentry"
import { refreshDailyCredits, getWallet, DAILY_GIFT_USD } from "@playkit/db"
import { ensureChannelWallet, getChannelWallet } from "@playkit/db"
import { getGameCurrencyConfig, usdToDisplayAmountSync } from "@playkit/db"
import { checkAndGrantAllBonuses, type BonusGrantResult } from "@playkit/db"
import { getTokenBalance } from "@playkit/db"
import { tokenAllows, SCOPES } from "@playkit/auth/scopes"

const clerkClient = createClerkClient({
  secretKey: process.env.CLERK_SECRET_KEY,
})

// Handle preflight OPTIONS request
export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request)
}

export async function GET(request: NextRequest) {
  try {
    // 使用统一的认证中间件 (支持JWT和Player Token)
    const authResult = await verifyBearerToken(request)

    if (!authResult.success) {
      const errorResponse = createAuthErrorResponse(authResult)
      // Add CORS headers to error response
      return addCorsHeaders(errorResponse, request)
    }

    const userId = authResult.userId!
    const token = authResult.token

    // Developer-class key = carries game:edit (developer:full), derived from
    // scopes/prefix, never token_type. A Clerk JWT is a player-context browser
    // session. A player key (player:play) lacks game:edit → player context, even
    // when the holder happens to own the game (no ownership reclassification).
    const isJwt = token?.type === 'jwt'
    const isDeveloperToken = !isJwt && !!token && tokenAllows(token, SCOPES.GAME_EDIT)

    // 根据 token 类型和渠道类型获取不同的余额信息
    let credits: number = 0
    let displayBalance: number | null = null  // 显示货币余额（已换算）
    let rechargeMethod: 'browser' | 'steam' | 'ios' | 'android' | null = null
    let channelType: string | null = null

    // 获取游戏信息以确定渠道类型（需要在 daily refresh 之前确定）
    // 优先使用 token.game_id，如果为 null 则尝试从 X-Game-Id header 获取
    // 这支持 Global Developer Token（没有绑定 game_id）的场景
    let gameId = token?.game_id
    if (!gameId) {
      const headerGameId = request.headers.get('X-Game-Id')
      if (headerGameId) {
        gameId = headerGameId
        console.log(`[player-info] Using gameId from X-Game-Id header: ${gameId}`)
      }
    }

    let game: any = null
    if (gameId) {
      game = await getGameById(gameId)
      channelType = game?.channel_type || null
    }

    // 判断是否为非standalone渠道
    const isNonStandalone = channelType && channelType !== 'standalone'
    const isStandalone = !isNonStandalone

    // 对于非开发者token，自动触发每日余额刷新
    let dailyRefreshResult: {
      refreshed: boolean
      message: string
      balanceBefore?: number
      balanceAfter?: number
      amountAdded?: number
    } | null = null

    // PlayKit每日赠金（仅standalone渠道 + player token，通用余额）
    // 非standalone渠道（如Steam）不发放每日赠金，因为这些渠道使用channel_wallet
    if (!isDeveloperToken && isStandalone) {
      try {
        const refreshResult = await refreshDailyCredits(userId)

        dailyRefreshResult = {
          refreshed: refreshResult.refreshed,
          message: refreshResult.message,
          balanceBefore: refreshResult.balanceBefore,
          balanceAfter: refreshResult.balanceAfter,
          amountAdded: refreshResult.refreshed ? DAILY_GIFT_USD : 0
        }

        if (refreshResult.refreshed) {
          console.log(`[player-info] Daily credits refreshed for user ${userId}`)
        }
      } catch (error) {
        // 刷新失败不影响获取信息
        console.error(`[player-info] Failed to refresh daily credits:`, error)
        dailyRefreshResult = {
          refreshed: false,
          message: 'Error refreshing credits'
        }
      }
    }

    // 游戏赠金（首次登录 + 每日登录，由开发者配置）
    let gameBonusResult: {
      welcome: BonusGrantResult | null
      daily: BonusGrantResult | null
    } | null = null

    if (!isDeveloperToken && gameId) {
      try {
        gameBonusResult = await checkAndGrantAllBonuses(userId, gameId, isStandalone)

        if (gameBonusResult.welcome?.granted) {
          console.log(
            `[player-info] Welcome bonus $${gameBonusResult.welcome.amountUsd.toFixed(4)} ` +
            `granted to ${userId} for game ${gameId} (${gameBonusResult.welcome.walletType})`
          )
        }
        if (gameBonusResult.daily?.granted) {
          console.log(
            `[player-info] Daily bonus $${gameBonusResult.daily.amountUsd.toFixed(4)} ` +
            `granted to ${userId} for game ${gameId} (${gameBonusResult.daily.walletType})`
          )
        }
      } catch (error) {
        // 赠金发放失败不影响获取信息
        console.error(`[player-info] Failed to grant game bonus:`, error)
      }
    }

    if (isDeveloperToken) {
      // Developer Token: 返回 min(组织钱包, Token额度) 作为可用余额
      // 这样对SDK是透明的，SDK直接使用返回的balance即可

      // 1. 获取组织钱包余额（通过游戏owner_id）
      let orgWalletBalanceUsd = 0
      if (game?.owner_id) {
        const orgWallet = await getWallet(game.owner_id)
        if (orgWallet) {
          orgWalletBalanceUsd = orgWallet.balance_usd
        }
      }

      // 2. 获取Token额度
      const tokenBalance = await getTokenBalance(token.id)

      // 3. 计算有效余额 = min(组织钱包, Token额度)
      // Token额度为null表示无限制，此时只受组织钱包限制
      let effectiveBalanceUsd: number
      if (tokenBalance === null) {
        effectiveBalanceUsd = orgWalletBalanceUsd
      } else {
        effectiveBalanceUsd = Math.min(orgWalletBalanceUsd, tokenBalance)
      }

      // 4. 应用货币换算（如果有游戏配置）
      if (gameId) {
        const currencyConfig = await getGameCurrencyConfig(gameId)
        displayBalance = usdToDisplayAmountSync(effectiveBalanceUsd, currencyConfig)
      } else {
        displayBalance = effectiveBalanceUsd
      }

      // Developer Token 不需要 rechargeMethod（沙盒充值通过 Steam sandbox API）
      rechargeMethod = null
      // credits 字段对 Developer Token 无意义（消费的是组织钱包）
      credits = 0

      console.log(`[player-info] Developer token effective balance: org=$${orgWalletBalanceUsd.toFixed(4)}, token=${tokenBalance !== null ? '$' + tokenBalance.toFixed(4) : 'unlimited'} -> effective=$${effectiveBalanceUsd.toFixed(4)} -> display=${displayBalance}`)
    } else if (isNonStandalone && gameId) {
      // 非standalone渠道 (Steam, iOS, Android等): 使用渠道钱包
      try {
        // 确保渠道钱包存在并获取余额
        const channelWallet = await ensureChannelWallet(gameId, userId)
        const balanceUsd = channelWallet.balance_usd

        // 获取货币配置并换算
        const currencyConfig = await getGameCurrencyConfig(gameId)
        displayBalance = usdToDisplayAmountSync(balanceUsd, currencyConfig)

        // 根据渠道类型确定recharge_method
        if (channelType?.startsWith('steam_')) {
          rechargeMethod = 'steam'
        } else if (channelType === 'ios') {
          rechargeMethod = 'ios'
        } else if (channelType === 'android') {
          rechargeMethod = 'android'
        } else {
          rechargeMethod = 'browser'  // fallback
        }

        console.log(`[player-info] Channel wallet for ${userId}: ${balanceUsd} USD -> ${displayBalance} display`)
      } catch (error) {
        console.error(`[player-info] Failed to get channel wallet:`, error)
        displayBalance = 0
        rechargeMethod = 'browser'
      }

      // 兼容旧版：也获取credits（虽然可能不使用）
      const userCredit = await getUserCredits(userId)
      credits = Number(userCredit.credits)
    } else {
      // standalone渠道 或 JWT: 使用unified_wallet
      const userCredit = await getUserCredits(userId)
      credits = Number(userCredit.credits)

      // 获取unified wallet余额作为displayBalance
      // 使用 game.owner_id 作为钱包所有者（如果有游戏上下文）
      // 这确保即使游戏属于组织，也能获取正确的组织钱包
      const walletOwnerId = game?.owner_id || userId
      const wallet = await getWallet(walletOwnerId)
      if (wallet) {
        // 对于standalone，如果有游戏配置，也进行换算
        if (gameId) {
          const currencyConfig = await getGameCurrencyConfig(gameId)
          displayBalance = usdToDisplayAmountSync(wallet.balance_usd, currencyConfig)
        } else {
          // 没有游戏上下文，直接返回USD值
          displayBalance = wallet.balance_usd
        }
        console.log(`[player-info] Standalone wallet for owner ${walletOwnerId}: ${wallet.balance_usd} USD -> ${displayBalance} display`)
      } else {
        displayBalance = 0
      }

      rechargeMethod = 'browser'
    }

    // 获取昵称的逻辑:
    // 1. 如果token绑定了游戏，先查找该游戏的per-game nickname
    // 2. 如果没有per-game nickname，则尝试从Clerk获取first_name
    // 3. 如果Clerk也没有first_name，则返回null
    let nickname: string | null = null
    // 注意: gameId 已在上面定义

    // 尝试获取per-game nickname
    if (gameId) {
      nickname = await getGamePlayerNickname(gameId, userId)
    }

    // 如果没有per-game nickname，尝试从Clerk获取first_name
    if (!nickname) {
      try {
        const user = await clerkClient.users.getUser(userId)
        if (user.firstName) {
          nickname = user.firstName
        }
      } catch (clerkError) {
        // Clerk获取失败时忽略，nickname保持为null
        console.log("Failed to get user info from Clerk:", clerkError)
      }
    }

    // 构建响应
    const response: any = {
      userId: userId,
      nickname: nickname,
      tokenType: isDeveloperToken ? 'developer' : (authResult.token?.type === 'jwt' ? 'jwt' : 'player'),
      tokenId: authResult.token?.type === 'jwt' ? null : authResult.token?.id,
      // balance: 统一的显示余额（SDK只需要读这个字段）
      // - Developer Token: min(组织钱包, token额度)
      // - Player Token (standalone): unified_wallet
      // - Player Token (non-standalone): channel_wallet
      balance: displayBalance ?? 0,
    }

    // credits 字段已废弃，仅为旧版SDK兼容保留
    // 新SDK应只使用 balance 字段
    if (!isDeveloperToken) {
      response.credits = credits  // 仅 Player Token 保留此字段
    }
    if (rechargeMethod) {
      response.rechargeMethod = rechargeMethod  // 'browser' | 'steam' | 'ios' | 'android'
    }
    if (channelType) {
      response.channelType = channelType  // 渠道类型（供调试/信息用途）
    }

    // 注：developerBalance 字段已废弃（旧的 RMB 开发者账户系统）
    // Developer Token 现在使用 balance 字段返回 min(组织钱包, Token额度)

    // 添加每日刷新结果（仅对非开发者token，PlayKit每日赠金）
    if (dailyRefreshResult) {
      response.dailyRefresh = dailyRefreshResult
    }

    // 添加游戏赠金结果（开发者配置的首次/每日赠金）
    if (gameBonusResult) {
      // 获取货币配置用于换算显示金额
      const currencyConfig = gameId ? await getGameCurrencyConfig(gameId) : null

      response.gameBonus = {
        welcome: gameBonusResult.welcome ? {
          granted: gameBonusResult.welcome.granted,
          amountUsd: gameBonusResult.welcome.amountUsd,
          displayAmount: currencyConfig
            ? usdToDisplayAmountSync(gameBonusResult.welcome.amountUsd, currencyConfig)
            : gameBonusResult.welcome.amountUsd,
          isExclusive: gameBonusResult.welcome.isExclusive,
          reason: gameBonusResult.welcome.reason
        } : null,
        daily: gameBonusResult.daily ? {
          granted: gameBonusResult.daily.granted,
          amountUsd: gameBonusResult.daily.amountUsd,
          displayAmount: currencyConfig
            ? usdToDisplayAmountSync(gameBonusResult.daily.amountUsd, currencyConfig)
            : gameBonusResult.daily.amountUsd,
          isExclusive: gameBonusResult.daily.isExclusive,
          reason: gameBonusResult.daily.reason
        } : null
      }
    }

    return createCorsResponse(response, {}, request)
  } catch (error) {
    console.error("Error fetching player info:", error)
    await captureApiError(error, "/api/external/player-info", "GET")
    return createCorsResponse({ error: "Server error" }, { status: 500 }, request)
  }
}
