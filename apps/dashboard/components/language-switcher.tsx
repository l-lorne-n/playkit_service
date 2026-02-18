'use client'

import { useTransition } from 'react'
import { useLocale } from 'next-intl'
import { setLocaleCookie } from '@/lib/locale'
import { Button } from '@playkit/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@playkit/ui/dropdown-menu'
import { Globe, Check } from 'lucide-react'
import { locales } from '@/i18n/config'
import { localeNames } from '@/lib/i18n-utils'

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
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          disabled={isPending}
          className="gap-1.5"
        >
          <Globe className="h-4 w-4" />
          <span>{localeNames[locale] || locale}</span>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {locales.map((loc) => (
          <DropdownMenuItem
            key={loc}
            onClick={() => switchLocale(loc)}
            className="flex items-center justify-between gap-2"
          >
            <span>{localeNames[loc] || loc}</span>
            {locale === loc && <Check className="h-4 w-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
