import { permanentRedirect } from "next/navigation"

function mapViewToPath(view: string | undefined): string {
  switch (view) {
    case "overview":
    case "ai-text":
    case "ai-image":
    case "ai-voice":
    case "ai-3d":
      return "/ai"
    case "billing":
      return "/monetize/mode"
    case "in-game-currency":
      return "/monetize/currency"
    case "iap-products":
      return "/monetize/iap"
    case "bonus":
    case "gifts":
      return "/monetize/incentives"
    case "contentSafety":
      return "/configure/safety"
    case "settings":
    case "auth":
      return "/configure/auth"
    case "logs":
    case "data":
      return "/observe/logs"
    case "sdk":
      return "/sdk"
    case "wallet":
    case "account":
      return "/wallet"
    case "tokens":
    case "keys":
      return "/configure/auth"
    default:
      return "/ai"
  }
}

export default async function LegacyGamePage({
  params,
  searchParams,
}: {
  params: Promise<{ titleId: string; gameId: string }>
  searchParams: Promise<{ view?: string; welcome?: string }>
}) {
  const { titleId, gameId } = await params
  const query = await searchParams
  let target = mapViewToPath(query.view)
  const sep = target.includes("?") ? "&" : "?"
  target += `${sep}project=${titleId}&build=${gameId}`
  if (query.welcome) target += "&welcome=1"
  permanentRedirect(target)
}
