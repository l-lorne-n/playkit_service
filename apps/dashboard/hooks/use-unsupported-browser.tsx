"use client"

import * as React from "react"

export interface UnsupportedBrowserInfo {
  isUnsupported: boolean
  browserName: string | null
  isWechat: boolean
  isChineseBrowser: boolean
}

// 中国国产浏览器的 UserAgent 特征
const CHINESE_BROWSER_PATTERNS: Array<{ pattern: RegExp; name: string }> = [
  // 微信内置浏览器
  { pattern: /MicroMessenger/i, name: "微信内置浏览器" },
  // QQ浏览器
  { pattern: /QQBrowser/i, name: "QQ浏览器" },
  { pattern: /MQQBrowser/i, name: "QQ浏览器" },
  // UC浏览器
  { pattern: /UCBrowser/i, name: "UC浏览器" },
  { pattern: /UCWEB/i, name: "UC浏览器" },
  // 百度浏览器
  { pattern: /baidubrowser/i, name: "百度浏览器" },
  { pattern: /baiduboxapp/i, name: "百度App" },
  // 搜狗浏览器
  { pattern: /SogouMobileBrowser/i, name: "搜狗浏览器" },
  { pattern: /MetaSr/i, name: "搜狗浏览器" },
  { pattern: /SE 2\.X/i, name: "搜狗浏览器" },
  // 360浏览器
  { pattern: /360SE/i, name: "360安全浏览器" },
  { pattern: /360EE/i, name: "360极速浏览器" },
  { pattern: /QIHU/i, name: "360浏览器" },
  // 猎豹浏览器
  { pattern: /LBBROWSER/i, name: "猎豹浏览器" },
  { pattern: /LieBaoFast/i, name: "猎豹浏览器" },
  // 2345浏览器
  { pattern: /2345Explorer/i, name: "2345浏览器" },
  { pattern: /2345Browser/i, name: "2345浏览器" },
  { pattern: /Mb2345Browser/i, name: "2345浏览器" },
  // 傲游浏览器
  { pattern: /Maxthon/i, name: "傲游浏览器" },
  // 夸克浏览器
  { pattern: /Quark/i, name: "夸克浏览器" },
  // 华为浏览器
  { pattern: /HuaweiBrowser/i, name: "华为浏览器" },
  { pattern: /HUAWEI/i, name: "华为浏览器" },
  // OPPO浏览器
  { pattern: /OppoBrowser/i, name: "OPPO浏览器" },
  { pattern: /HeyTapBrowser/i, name: "OPPO浏览器" },
  // vivo浏览器
  { pattern: /VivoBrowser/i, name: "vivo浏览器" },
  // 小米浏览器
  { pattern: /MiuiBrowser/i, name: "小米浏览器" },
  { pattern: /XiaoMi\/MiuiBrowser/i, name: "小米浏览器" },
  // 联想浏览器
  { pattern: /SLBrowser/i, name: "联想浏览器" },
  // 金山浏览器
  { pattern: /KingBrowser/i, name: "金山浏览器" },
  // 世界之窗浏览器
  { pattern: /TheWorld/i, name: "世界之窗浏览器" },
  // 遨游浏览器（新版傲游）
  { pattern: /MxBrowser/i, name: "傲游浏览器" },
  // 抖音/TikTok内置浏览器
  { pattern: /BytedanceWebview/i, name: "抖音内置浏览器" },
  { pattern: /ByteLocale/i, name: "字节跳动App" },
  // 微博内置浏览器
  { pattern: /Weibo/i, name: "微博内置浏览器" },
  // 钉钉内置浏览器
  { pattern: /DingTalk/i, name: "钉钉内置浏览器" },
  // 支付宝内置浏览器
  { pattern: /AlipayClient/i, name: "支付宝内置浏览器" },
  // 淘宝内置浏览器
  { pattern: /AliApp\(TB/i, name: "淘宝内置浏览器" },
  // 京东内置浏览器
  { pattern: /JDAPP/i, name: "京东内置浏览器" },
]

/**
 * 检测当前浏览器是否为不支持的浏览器（微信或中国国产浏览器）
 */
export function detectUnsupportedBrowser(userAgent: string): UnsupportedBrowserInfo {
  const ua = userAgent || ""

  // 检测微信
  const isWechat = /MicroMessenger/i.test(ua)

  // 检测国产浏览器
  let browserName: string | null = null
  let isChineseBrowser = false

  for (const { pattern, name } of CHINESE_BROWSER_PATTERNS) {
    if (pattern.test(ua)) {
      browserName = name
      isChineseBrowser = true
      break
    }
  }

  return {
    isUnsupported: isWechat || isChineseBrowser,
    browserName,
    isWechat,
    isChineseBrowser,
  }
}

/**
 * React Hook: 检测是否使用了不支持的浏览器
 */
export function useUnsupportedBrowser(): UnsupportedBrowserInfo & { isLoading: boolean } {
  const [result, setResult] = React.useState<UnsupportedBrowserInfo>({
    isUnsupported: false,
    browserName: null,
    isWechat: false,
    isChineseBrowser: false,
  })
  const [isLoading, setIsLoading] = React.useState(true)

  React.useEffect(() => {
    if (typeof window !== "undefined" && typeof navigator !== "undefined") {
      const detection = detectUnsupportedBrowser(navigator.userAgent)
      setResult(detection)
    }
    setIsLoading(false)
  }, [])

  return { ...result, isLoading }
}
