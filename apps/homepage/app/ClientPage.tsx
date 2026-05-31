"use client"

import { NewHomepage } from "@/components/new-homepage"
import { useEffect, useState } from "react"

// // Mobile content component
// function MobileContent() {
//   return (
//     <div className="min-h-screen bg-gradient-to-br from-blue-50 to-blue-100">
//       <header className="border-b bg-white/80 backdrop-blur-sm">
//         <div className="container mx-auto px-4 py-4 flex justify-between items-center">
//           <div className="flex items-center">
//             <Image src="/logo-icon.png" alt="PlayKit.ai" width={32} height={32} className="h-8 w-8" />
//             <span className="ml-2 font-semibold text-lg">DeveloperWorks</span>
//           </div>
//           <SignedIn>
//             <UserNav />
//           </SignedIn>
//         </div>
//       </header>

//       <main className="container mx-auto px-4 py-8">
//         <div className="text-center mb-8">
//           <Monitor className="h-16 w-16 text-blue-600 mx-auto mb-4" />
//           <h2 className="text-2xl font-bold text-gray-900 mb-4">专为桌面端设计</h2>
//           <p className="text-gray-600 mb-6">
//             本平台为游戏开发者提供专业的AI API代理服务，建议在电脑上使用以获得最佳体验。你也可以打开手机浏览器的“桌面模式”。
//           </p>

//           <SignedOut>
//             <div className="bg-white p-6 rounded-lg shadow-sm border">
//               <p className="text-sm text-gray-500 mb-4">请在电脑上登录以使用完整功能</p>
//               <div className="bg-gray-100 p-3 rounded-lg">
//                 <code className="text-sm break-all">agentlanddeveloperworks.capsuleer.me</code>
//               </div>
//             </div>
//           </SignedOut>
//         </div>
//       </main>
//     </div>
//   )
// }

export default function ClientPage() {
  const [isMobile, setIsMobile] = useState(false)

  useEffect(() => {
    // Client-side mobile detection
    const checkMobile = () => {
      const userAgent = navigator.userAgent.toLowerCase()
      const mobileKeywords = ["mobile", "android", "iphone", "ipad", "ipod", "blackberry", "windows phone"]
      return mobileKeywords.some((keyword) => userAgent.includes(keyword)) || window.innerWidth < 768
    }

    setIsMobile(checkMobile())

    const handleResize = () => setIsMobile(checkMobile())
    window.addEventListener("resize", handleResize)
    return () => window.removeEventListener("resize", handleResize)
  }, [])

  // If mobile, show simplified version
  // if (isMobile) {
  //   return <MobileContent />
  // }

  // Desktop version - Use new animated homepage
  return <NewHomepage />
}
