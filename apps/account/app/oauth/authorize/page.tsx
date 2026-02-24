import { Suspense } from "react"
import { Loader2 } from "lucide-react"
import OAuthAuthorizePage from "./client-page"

function LoadingFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-gray-900 via-gray-800 to-gray-900">
      <Loader2 className="h-8 w-8 animate-spin text-gray-400" />
    </div>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<LoadingFallback />}>
      <OAuthAuthorizePage />
    </Suspense>
  )
}
