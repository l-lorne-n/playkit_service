"use client"

import { useEffect, useState, useRef } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle, ArrowRight } from "lucide-react"
import { Button } from "@playkit/ui"
import { useTranslations } from "next-intl"

export default function PaymentSuccessPage() {
  const router = useRouter()
  const t = useTranslations("common.payment")
  const [countdown, setCountdown] = useState(10)
  const isVisibleRef = useRef(true)

  useEffect(() => {
    const handleVisibility = () => {
      isVisibleRef.current = document.visibilityState === "visible"
    }
    document.addEventListener("visibilitychange", handleVisibility)
    return () => document.removeEventListener("visibilitychange", handleVisibility)
  }, [])

  useEffect(() => {
    const timer = setInterval(() => {
      if (!isVisibleRef.current) return
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timer)
          router.push("/")
          return 0
        }
        return prev - 1
      })
    }, 1000)

    return () => clearInterval(timer)
  }, [router])

  const handleAction = () => {
    router.push("/")
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-green-50 to-white">
      <div className="max-w-md mx-auto bg-white rounded-xl shadow-lg p-8 text-center">
        <div className="mb-6">
          <div className="mx-auto w-20 h-20 bg-green-100 rounded-full flex items-center justify-center">
            <CheckCircle className="h-12 w-12 text-green-500" />
          </div>
        </div>
        <h1 className="text-2xl font-bold text-foreground mb-3">
          {t("successTitle")}
        </h1>
        <p className="text-muted-foreground mb-6">
          {t("successDescription")}
        </p>
        <p className="text-sm text-muted-foreground/60 mb-4">
          {t("redirectCountdown", { seconds: countdown })}
        </p>
        <Button onClick={handleAction} className="w-full">
          {t("backToDashboard")}
          <ArrowRight className="ml-2 h-4 w-4" />
        </Button>
      </div>
    </div>
  )
}
