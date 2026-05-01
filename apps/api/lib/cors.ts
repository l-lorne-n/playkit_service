import { NextRequest, NextResponse } from "next/server"

// 允许的域名列表
const ALLOWED_ORIGINS = [
  'https://space.playkit.com',
  'https://space.playkit.ai',
  'https://playkit.ai',
  'http://localhost:3000',
  'http://localhost:3001',
  'http://127.0.0.1:3000',
  'http://127.0.0.1:3001',
] as const

// 基础CORS配置
const BASE_CORS_HEADERS = {
  'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
  'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Requested-With, X-Game-Id, X-Sdk-Type, X-Sdk-Version',
  'Access-Control-Allow-Credentials': 'true',
  'Access-Control-Max-Age': '86400', // 24 hours
} as const

/**
 * 根据请求的Origin获取CORS头
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
function getCorsHeaders(request?: NextRequest, allowAll = false): Record<string, string> {
  const origin = request?.headers.get('origin')

  // 如果设置了allowAll，直接返回通配符CORS头
  if (allowAll) {
    return {
      ...BASE_CORS_HEADERS,
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Credentials': 'false', // 通配符时必须为false
    }
  }

  // 如果有Origin且在允许列表中，使用具体Origin
  if (origin && ALLOWED_ORIGINS.includes(origin as any)) {
    return {
      ...BASE_CORS_HEADERS,
      'Access-Control-Allow-Origin': origin,
    }
  }

  // 否则使用通配符（但这意味着credentials不会工作）
  return {
    ...BASE_CORS_HEADERS,
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Credentials': 'false', // 通配符时必须为false
  }
}

/**
 * 创建包含CORS头的响应
 * @param body - 响应体
 * @param init - 响应初始化选项
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function createCorsResponse(
  body?: any,
  init?: ResponseInit,
  request?: NextRequest,
  allowAll = false
): NextResponse {
  const headers = new Headers(init?.headers)

  // 添加CORS头
  const corsHeaders = getCorsHeaders(request, allowAll)
  Object.entries(corsHeaders).forEach(([key, value]) => {
    headers.set(key, value)
  })

  if (body !== undefined) {
    return NextResponse.json(body, {
      ...init,
      headers,
    })
  }

  return new NextResponse(null, {
    ...init,
    headers,
  })
}

/**
 * 处理preflight OPTIONS请求
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function handleCorsOptions(request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  return new NextResponse(null, {
    status: 200,
    headers: corsHeaders,
  })
}

/**
 * 为现有响应添加CORS头
 * @param response - NextResponse对象
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function addCorsHeaders(response: NextResponse, request?: NextRequest, allowAll = false): NextResponse {
  const corsHeaders = getCorsHeaders(request, allowAll)
  Object.entries(corsHeaders).forEach(([key, value]) => {
    response.headers.set(key, value)
  })
  return response
}

/**
 * 创建带有特定方法的CORS头（用于覆盖默认的Allow-Methods）
 * @param allowedMethods - 允许的HTTP方法列表
 * @param request - NextRequest对象
 * @param allowAll - 是否允许所有来源（不检查ALLOWED_ORIGINS列表）
 */
export function createCorsHeaders(allowedMethods?: string[], request?: NextRequest, allowAll = false): Record<string, string> {
  const headers = getCorsHeaders(request, allowAll)

  if (allowedMethods) {
    headers['Access-Control-Allow-Methods'] = allowedMethods.join(', ')
  }

  return headers
}

/**
 * CORS中间件装饰器 - 用于包装API处理函数
 */
export function withCors<T extends (...args: any[]) => Promise<NextResponse>>(
  handler: T,
  allowedMethods?: string[]
): T {
  return (async (...args: Parameters<T>) => {
    try {
      const response = await handler(...args)

      // 尝试从参数中获取request对象
      const request = args.find(arg => arg && typeof arg === 'object' && 'headers' in arg) as NextRequest | undefined

      // 添加CORS头到响应
      const corsHeaders = createCorsHeaders(allowedMethods, request)
      Object.entries(corsHeaders).forEach(([key, value]) => {
        response.headers.set(key, value)
      })

      return response
    } catch (error) {
      // 确保错误响应也包含CORS头
      console.error('API Handler Error:', error)
      const request = args.find(arg => arg && typeof arg === 'object' && 'headers' in arg) as NextRequest | undefined
      const errorResponse = createCorsResponse(
        { error: 'Internal server error' },
        { status: 500 },
        request
      )
      return errorResponse
    }
  }) as T
}