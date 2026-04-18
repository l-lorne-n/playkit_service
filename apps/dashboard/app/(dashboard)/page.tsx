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
      return "/monetize/gifts"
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

export default async function LegacyDashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ view?: string; welcome?: string }>
}) {
  const params = await searchParams
  let target = mapViewToPath(params.view)
  if (params.welcome) target += (target.includes("?") ? "&" : "?") + "welcome=1"
  permanentRedirect(target)
}
