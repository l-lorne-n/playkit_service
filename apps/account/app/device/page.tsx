"use client"

import { useState, useEffect } from "react"
import { useSearchParams, useRouter } from "next/navigation"
import { Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@playkit/ui"
import { Loader2, Monitor } from "lucide-react"
import { useTranslations } from "@/components/oauth/i18n"
import { AuthScreen } from "@/components/auth/auth-card"

/**
 * /device - RFC 8628 verification_uri
 *
 * This page allows users to enter the user_code displayed on their device.
 * If accessed via verification_uri_complete, the code is pre-filled.
 *
 * After entering a valid code, redirects to /oauth/authorize?session_id=...&flow=device
 */
export default function DevicePage() {
  const searchParams = useSearchParams()
  const router = useRouter()
  const { t } = useTranslations()

  // Pre-fill user_code from URL (verification_uri_complete)
  const prefilledCode = searchParams.get('user_code') || ''
  const [userCode, setUserCode] = useState(prefilledCode)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")

  // Format user_code input as XXXX-XXXX
  const handleCodeChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '')
    if (value.length > 4) {
      value = value.slice(0, 4) + '-' + value.slice(4, 8)
    }
    setUserCode(value)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    const cleanCode = userCode.replace('-', '').trim()
    if (cleanCode.length !== 8) {
      setError(t('device_invalid_code'))
      setLoading(false)
      return
    }

    try {
      // Look up session by user_code
      // For now, since user_code is not yet stored in DB column,
      // we redirect to the consent page directly.
      // TODO: Add user_code column to device_auth_sessions table and look up by it.

      // Placeholder: show error for now since user_code DB lookup isn't wired
      setError(t('device_invalid_code'))
    } catch (err) {
      setError(t('device_invalid_code'))
    } finally {
      setLoading(false)
    }
  }

  // Auto-submit if code is pre-filled via verification_uri_complete
  useEffect(() => {
    if (prefilledCode && prefilledCode.length >= 8) {
      // Pre-filled codes mean the user came from verification_uri_complete
      // In practice, verification_uri_complete goes to /oauth/authorize directly
      // This page is only for manual user_code entry
    }
  }, [prefilledCode])

  return (
    <AuthScreen>
      <Card className="w-full rounded-2xl border-border/60 shadow-sm">
        <CardHeader className="space-y-3 text-center">
          <div className="flex justify-center mb-2">
            <div className="w-16 h-16 bg-gradient-to-br from-blue-500 to-purple-600 rounded-lg flex items-center justify-center">
              <Monitor className="w-8 h-8 text-white" />
            </div>
          </div>
          <CardTitle className="text-2xl font-bold">{t('device_title')}</CardTitle>
          <CardDescription>{t('device_subtitle')}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="space-y-2">
              <Label htmlFor="user-code" className="text-center block">Code</Label>
              <Input
                id="user-code"
                type="text"
                placeholder={t('device_code_placeholder')}
                value={userCode}
                onChange={handleCodeChange}
                maxLength={9}
                className="text-center text-2xl font-mono tracking-widest"
                autoFocus
                autoComplete="off"
              />
            </div>

            {error && (
              <div className="text-sm text-red-600 bg-red-50 p-3 rounded-md border border-red-200">
                {error}
              </div>
            )}

            <Button
              type="submit"
              className="w-full"
              size="lg"
              disabled={loading || userCode.replace('-', '').length !== 8}
            >
              {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('device_submit')}
            </Button>
          </form>
        </CardContent>
      </Card>
    </AuthScreen>
  )
}
