/**
 * 3D 生成 Provider 类型定义
 * 基于 Tripo API v2 规范
 */

// Text to Model 输入参数
export interface Text2ModelInput {
  type: 'text_to_model'
  prompt: string                          // 必填，最大 1024 字符
  model_version?: string                  // 默认 'v2.5-20250123'
  negative_prompt?: string                // 可选，最大 255 字符
  image_seed?: number                     // 随机种子（图像生成）
  model_seed?: number                     // 随机种子（模型生成）

  // model_version >= v2.0 选项
  face_limit?: number                     // 面数限制
  texture?: boolean                       // 启用纹理，默认 true
  pbr?: boolean                           // 启用 PBR，默认 true
  texture_seed?: number                   // 纹理随机种子
  texture_quality?: 'standard' | 'detailed'  // 纹理质量
  auto_size?: boolean                     // 自动缩放到真实尺寸
  quad?: boolean                          // 启用四边形网格输出
  compress?: 'geometry'                   // 压缩类型
  smart_low_poly?: boolean                // 低多边形网格
  generate_parts?: boolean                // 生成分段模型

  // model_version >= v3.0 选项
  geometry_quality?: 'standard' | 'detailed'  // 几何质量
}

// 3D 任务输出
export interface Task3DOutput {
  model?: string                          // 模型下载 URL（GLB 格式，5分钟有效）
  base_model?: string                     // 基础模型 URL
  pbr_model?: string                      // PBR 模型 URL
  rendered_image?: string                 // 预览图 URL
  generated_image?: string                // 生成的图片 URL
}

// Tripo API 错误响应
export interface TripoErrorResponse {
  code: number
  message?: string
}

// Tripo API 成功响应
export interface TripoSuccessResponse<T> {
  code: 0
  data: T
}

// Tripo 创建任务响应
export interface TripoCreateTaskData {
  task_id: string
}

// Tripo 任务状态响应
export interface TripoTaskStatusData {
  task_id: string
  type: string
  status: 'queued' | 'running' | 'success' | 'failed' | 'banned' | 'expired' | 'cancelled' | 'unknown'
  input: Record<string, any>
  output: Task3DOutput
  progress: number
  create_time: number
}

// Tripo 错误码映射
export const TRIPO_ERROR_CODES: Record<number, string> = {
  2000: 'TRIPO_RATE_LIMIT',
  2001: 'TRIPO_TASK_NOT_FOUND',
  2002: 'TRIPO_UNSUPPORTED_TYPE',
  2008: 'TRIPO_CONTENT_POLICY',
  2010: 'TRIPO_INSUFFICIENT_CREDITS',
  2015: 'TRIPO_VERSION_DEPRECATED',
  2018: 'TRIPO_MODEL_TOO_COMPLEX',
}

// 默认模型版本
export const DEFAULT_MODEL_VERSION = 'v2.5-20250123'

// 可用模型版本
export const AVAILABLE_MODEL_VERSIONS = [
  'Turbo-v1.0-20250506',
  'v3.0-20250812',
  'v2.5-20250123',
  'v2.0-20240919',
  'v1.4-20240625',
]
