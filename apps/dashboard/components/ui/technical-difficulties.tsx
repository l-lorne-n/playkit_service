"use client";

import { useEffect, useState } from "react";
import { AlertCircle, RefreshCw, Home, Mail } from "lucide-react";

interface TechnicalDifficultiesProps {
  error?: Error & { digest?: string };
  reset?: () => void;
  showDetails?: boolean;
}

// Detect browser language for i18n
function getLanguage(): "en" | "zh" {
  if (typeof window === "undefined") return "en";
  const lang = navigator.language || "en";
  return lang.startsWith("zh") ? "zh" : "en";
}

const translations = {
  en: {
    title: "We're experiencing technical difficulties",
    subtitle: "Our team has been notified and is working to fix the issue.",
    description:
      "This could be due to a temporary server issue or network problem. Please try again in a few moments.",
    tryAgain: "Try Again",
    goHome: "Go to Homepage",
    contactSupport: "Contact Support",
    errorId: "Error ID",
    technicalDetails: "Technical Details",
  },
  zh: {
    title: "我们正在遇到技术问题",
    subtitle: "我们的团队已收到通知，正在努力修复中。",
    description:
      "这可能是由于临时的服务器问题或网络问题导致的。请稍后重试。",
    tryAgain: "重试",
    goHome: "返回首页",
    contactSupport: "联系支持",
    errorId: "错误 ID",
    technicalDetails: "技术详情",
  },
};

export function TechnicalDifficulties({
  error,
  reset,
  showDetails = false,
}: TechnicalDifficultiesProps) {
  const [lang, setLang] = useState<"en" | "zh">("en");
  const [isRetrying, setIsRetrying] = useState(false);

  useEffect(() => {
    setLang(getLanguage());
  }, []);

  const t = translations[lang];

  const handleRetry = () => {
    setIsRetrying(true);
    // Small delay for visual feedback
    setTimeout(() => {
      if (reset) {
        reset();
      } else {
        window.location.reload();
      }
    }, 500);
  };

  const handleGoHome = () => {
    window.location.href = "/";
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-gray-100 flex items-center justify-center p-4">
      <div className="max-w-md w-full">
        {/* Animated Icon */}
        <div className="flex justify-center mb-8">
          <div className="relative">
            <div className="w-24 h-24 bg-red-100 rounded-full flex items-center justify-center animate-pulse">
              <AlertCircle className="w-12 h-12 text-red-500" />
            </div>
            {/* Decorative rings */}
            <div className="absolute inset-0 w-24 h-24 border-4 border-red-200 rounded-full animate-ping opacity-20" />
          </div>
        </div>

        {/* Main Content */}
        <div className="bg-white rounded-2xl shadow-xl p-8 text-center">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">{t.title}</h1>
          <p className="text-gray-600 mb-4">{t.subtitle}</p>
          <p className="text-sm text-gray-500 mb-8">{t.description}</p>

          {/* Action Buttons */}
          <div className="space-y-3">
            <button
              onClick={handleRetry}
              disabled={isRetrying}
              className="w-full flex items-center justify-center gap-2 bg-gray-900 text-white py-3 px-6 rounded-lg hover:bg-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <RefreshCw
                className={`w-4 h-4 ${isRetrying ? "animate-spin" : ""}`}
              />
              {t.tryAgain}
            </button>

            <button
              onClick={handleGoHome}
              className="w-full flex items-center justify-center gap-2 bg-gray-100 text-gray-700 py-3 px-6 rounded-lg hover:bg-gray-200 transition-colors"
            >
              <Home className="w-4 h-4" />
              {t.goHome}
            </button>

            <a
              href="mailto:support@playkit.ai"
              className="w-full flex items-center justify-center gap-2 text-gray-500 py-2 px-6 hover:text-gray-700 transition-colors text-sm"
            >
              <Mail className="w-4 h-4" />
              {t.contactSupport}
            </a>
          </div>

          {/* Error Details (only shown in development or when explicitly requested) */}
          {(showDetails || process.env.NODE_ENV === "development") &&
            error && (
              <div className="mt-8 pt-6 border-t border-gray-100">
                <details className="text-left">
                  <summary className="text-sm text-gray-500 cursor-pointer hover:text-gray-700">
                    {t.technicalDetails}
                  </summary>
                  <div className="mt-3 p-3 bg-gray-50 rounded-lg">
                    {error.digest && (
                      <p className="text-xs text-gray-500 mb-2">
                        <span className="font-medium">{t.errorId}:</span>{" "}
                        {error.digest}
                      </p>
                    )}
                    <pre className="text-xs text-gray-600 overflow-auto max-h-32 whitespace-pre-wrap">
                      {error.message}
                    </pre>
                  </div>
                </details>
              </div>
            )}
        </div>

        {/* Status indicator */}
        <div className="mt-6 text-center">
          <div className="inline-flex items-center gap-2 text-sm text-gray-500">
            <span className="w-2 h-2 bg-yellow-400 rounded-full animate-pulse" />
            {lang === "zh" ? "系统状态: 检测中" : "System Status: Checking"}
          </div>
        </div>
      </div>
    </div>
  );
}

export default TechnicalDifficulties;
