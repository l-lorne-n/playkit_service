'use client'

import { useTransition } from 'react'
import { useLocale } from 'next-intl'
import { setLocaleCookie } from '@/lib/locale'
import { Button } from '@playkit/ui/button'
import { Check } from 'lucide-react'
import { locales } from '@/i18n/config'
import { localeNames } from '@/lib/i18n-utils'

/**
 * 就地渲染的语言列表（不使用 portal 浮层）。
 * 该组件会被嵌进 Clerk 托管账户弹窗里（见 account-preferences.tsx），而 Clerk
 * 弹窗自带 focus-lock，会吞掉 Radix dropdown/select 这类 portal 到 body 的浮层，
 * 导致点击无效。因此这里直接平铺成一组按钮，避免任何浮层。
 */
export function LanguageSwitcher() {
  const locale = useLocale()
  const [isPending, startTransition] = useTransition()

  const switchLocale = (newLocale: string) => {
    if (newLocale === locale) return
    startTransition(async () => {
      await setLocaleCookie(newLocale)
      window.location.reload()
    })
  }

  return (
    <div className="flex flex-col gap-1">
      {locales.map((loc) => {
        const isActive = locale === loc
        return (
          <Button
            key={loc}
            variant="ghost"
            size="sm"
            disabled={isPending}
            onClick={() => switchLocale(loc)}
            aria-pressed={isActive}
            className={`w-full justify-between gap-2 ${
              isActive ? 'bg-accent text-accent-foreground' : ''
            }`}
          >
            <span>{localeNames[loc] || loc}</span>
            {isActive && <Check className="h-4 w-4" />}
          </Button>
        )
      })}
    </div>
  )
}
