"use client"

import { AlertTriangle, Chrome, Globe } from "lucide-react"

interface UnsupportedBrowserNoticeProps {
  browserName: string | null
}

export function UnsupportedBrowserNotice({ browserName }: UnsupportedBrowserNoticeProps) {
  return (
    <div className="min-h-screen bg-gradient-to-br from-amber-50 to-orange-100 flex items-center justify-center p-4">
      <div className="max-w-lg mx-auto bg-white rounded-xl shadow-lg p-8 border border-amber-200">
        <div className="flex justify-center mb-6">
          <div className="bg-amber-100 p-4 rounded-full">
            <AlertTriangle className="h-12 w-12 text-amber-600" />
          </div>
        </div>

        <h1 className="text-2xl font-bold text-center text-gray-900 mb-4">
          请更换浏览器
        </h1>

        {browserName && (
          <p className="text-center text-amber-700 bg-amber-50 py-2 px-4 rounded-lg mb-4 text-sm">
            检测到您正在使用 <span className="font-semibold">{browserName}</span>
          </p>
        )}

        <p className="text-gray-600 text-center mb-6">
          为确保最佳使用体验和账户安全，PlayKit.ai 不支持微信内置浏览器及部分其他浏览器。
        </p>


        <div className="text-center">
          <p className="text-xs text-gray-500 mb-2">
            如果您在微信中看到此页面，请点击右上角菜单
          </p>
          <p className="text-xs text-gray-500 font-medium">
            选择「在浏览器中打开」
          </p>
        </div>

        <div className="mt-6 pt-4 border-t border-gray-100">
          <p className="text-xs text-gray-400 text-center">
            网址: agentlanddeveloperworks.capsuleer.me
          </p>
        </div>
      </div>
    </div>
  )
}
