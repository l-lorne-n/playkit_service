import { getRequestConfig } from 'next-intl/server'
import { cookies, headers } from 'next/headers'
import { locales, defaultLocale } from './config'

export default getRequestConfig(async () => {
  // 优先从 cookie 读取
  const cookieStore = await cookies()
  const localeCookie = cookieStore.get('locale')?.value

  if (localeCookie && locales.includes(localeCookie as typeof locales[number])) {
    return {
      locale: localeCookie,
      messages: (await import(`../messages/${localeCookie}.json`)).default
    }
  }

  // 否则从 Accept-Language 头检测
  const headersList = await headers()
  const acceptLanguage = headersList.get('accept-language') || ''
  const acceptLangLower = acceptLanguage.toLowerCase()

  // 检测语言：zh-TW, zh-HK, zh-Hant 使用繁体中文，其他 zh 使用简体中文
  let locale: string = 'en'
  if (acceptLangLower.startsWith('zh')) {
    if (acceptLangLower.includes('tw') || acceptLangLower.includes('hk') || acceptLangLower.includes('hant')) {
      locale = 'zh-TW'
    } else {
      locale = 'zh-CN'
    }
  }

  return {
    locale,
    messages: (await import(`../messages/${locale}.json`)).default
  }
})
