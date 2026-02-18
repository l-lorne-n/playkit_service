// File: app/api/location/route.ts
import { NextRequest, NextResponse } from 'next/server';
import { headers } from 'next/headers';
import { createCorsResponse, handleCorsOptions } from '@/lib/cors';

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request);
}

export async function GET() {
  const headersList = await headers();

  // 尝试获取 Vercel 的请求头，如果不存在（在本地），则提供 'XX' 作为默认值
  const country = headersList.get('x-vercel-ip-country') ?? 'XX';
  const region = headersList.get('x-vercel-ip-country-region') ?? 'Local-Region';
  const city = headersList.get('x-vercel-ip-city') ?? 'Localhost-City';
  
  // 为了更清晰，我们可以加一个字段来表明当前环境
  const environment = headersList.get('x-vercel-ip-country') ? 'Vercel' : 'Localhost';

  // 返回数据
  return createCorsResponse({
    country,
    region,
    city,
    environment, // 这个字段可以帮助你判断数据来源
  });
}