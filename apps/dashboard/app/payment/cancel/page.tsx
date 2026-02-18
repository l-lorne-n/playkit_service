"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { XCircle, ArrowRight } from "lucide-react"
import { Button } from "@playkit/ui"

export default function PaymentCancelPage() {
  const router = useRouter()
  const [countdown, setCountdown] = useState(5)

  useEffect(() => {
    const timer = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          router.push("/dashboard")
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [router])

  const handleAction = () => {
    router.push("/dashboard")
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-red-50 to-white">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg p-8 text-center">
        <div className="mb-6">
          <div className="mx-auto w-20 h-20 bg-red-100 rounded-full flex items-center justify-center">
            <XCircle className="h-12 w-12 text-red-500" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-gray-900 mb-3">
          支付已取消
        </h1>
        <p className="text-gray-600 mb-6">
          您已取消支付，如需充值请重新操作。
        </p>
        <p className="text-sm text-gray-400 mb-4">
          将在 {countdown} 秒后返回仪表盘...
        </p>
        <Button onClick={handleAction} variant="outline" className="w-full">
          返回仪表盘
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
