// 导入统一的日志功能
import { createLog } from "./database"

// Convenience functions for different log levels using the unified createLog interface
export const logger = {
  info: (action: string, details?: any, userId?: string, gameId?: string) => 
    createLog({ userId: userId || "system", action, details, gameId }),
  warn: (action: string, details?: any, userId?: string, gameId?: string) => 
    createLog({ userId: userId || "system", action, details, gameId }),
  error: (action: string, details?: any, userId?: string, gameId?: string) =>
    createLog({ userId: userId || "system", action, details, gameId }),
  debug: (action: string, details?: any, userId?: string, gameId?: string) =>
    createLog({ userId: userId || "system", action, details, gameId }),
}

export function createLogger(context: string) {
  return {
    info: (message: string, data?: any) => {
      console.log(`[${context}] ${message}`, data ? JSON.stringify(data, null, 2) : "")
    },
    error: (message: string, error?: any) => {
      console.error(`[${context}] ${message}`, error)
    },
    warn: (message: string, data?: any) => {
      console.warn(`[${context}] ${message}`, data ? JSON.stringify(data, null, 2) : "")
    },
    debug: (message: string, data?: any) => {
      if (process.env.NODE_ENV === "development") {
        console.debug(`[${context}] ${message}`, data ? JSON.stringify(data, null, 2) : "")
      }
    },
  }
}
