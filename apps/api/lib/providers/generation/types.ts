/**
 * 通用生成任务 Provider 接口
 * 支持 3D、音频、视频等异步生成任务
 */

// Provider 任务状态（与 Tripo 等 Provider 对齐）
export type ProviderTaskStatus =
  | 'queued'     // 排队中
  | 'running'    // 处理中
  | 'success'    // 成功
  | 'failed'     // 失败
  | 'banned'     // 内容违规
  | 'expired'    // 已过期
  | 'cancelled'  // 已取消

// Provider 任务结果
export interface ProviderTaskResult {
  providerTaskId: string
  status: ProviderTaskStatus
  progress: number                        // 0-100
  output?: Record<string, any>            // 任务输出（如模型 URL）
  errorCode?: string
  errorMessage?: string
}

// Provider 配置
export interface ProviderConfig {
  apiKey: string
  baseUrl?: string
  timeout?: number
}

// 通用生成 Provider 接口
export interface GenerationProvider {
  // Provider 名称
  name: string

  // 支持的任务类型（如 '3d', 'audio', 'video'）
  taskType: string

  // 创建任务
  createTask(input: Record<string, any>): Promise<{ taskId: string }>

  // 获取任务状态
  getTaskStatus(providerTaskId: string): Promise<ProviderTaskResult>
}
