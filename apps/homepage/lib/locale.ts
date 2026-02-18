'use server'

import { cookies } from 'next/headers'
import { locales, type Locale } from '@/i18n/config'

export async function setLocaleCookie(locale: string) {
  if (!locales.includes(locale as Locale)) {
    return { success: false, error: 'Invalid locale' }
  }

  const cookieStore = await cookies()
  cookieStore.set('locale', locale, {
    path: '/',
    maxAge: 60 * 60 * 24 * 365, // 1 year
    sameSite: 'lax',
  })

  return { success: true }
}

export async function getLocaleCookie() {
  const cookieStore = await cookies()
  return cookieStore.get('locale')?.value
}
