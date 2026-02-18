import { Suspense } from "react"
import { SupportCenter } from "@/components/support/support-center"
import { LoadingSpinner } from "@playkit/ui/spinner"

export default function SupportPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <LoadingSpinner text="加载中..." />
        </div>
      }>
        <SupportCenter />
      </Suspense>
    </div>
  )
}