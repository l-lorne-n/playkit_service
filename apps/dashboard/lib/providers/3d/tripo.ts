/**
 * Tripo 3D 生成 Provider 实现
 * API 文档：https://platform.tripo3d.ai/docs/api
 */

import {
  GenerationProvider,
  ProviderConfig,
  ProviderTaskResult,
  ProviderTaskStatus,
} from '../generation/types'
import {
  Text2ModelInput,
  TripoSuccessResponse,
  TripoCreateTaskData,
  TripoTaskStatusData,
  TRIPO_ERROR_CODES,
  DEFAULT_MODEL_VERSION,
} from './types'

// Tripo API 错误
export class TripoError extends Error {
  code: number
  errorCode: string

  constructor(code: number, message?: string) {
    const errorCode = TRIPO_ERROR_CODES[code] || 'TRIPO_UNKNOWN_ERROR'
    super(message || `Tripo API error: ${code}`)
    this.name = 'TripoError'
    this.code = code
    this.errorCode = errorCode
  }
}

export class TripoProvider implements GenerationProvider {
  name = 'tripo'
  taskType = '3d'

  private apiKey: string
  private baseUrl: string
  private timeout: number

  constructor(config: ProviderConfig) {
    this.apiKey = config.apiKey
    this.baseUrl = config.baseUrl || 'https://api.tripo3d.ai/v2/openapi'
    this.timeout = config.timeout || 30000
  }

  /**
   * 创建 3D 生成任务
   */
  async createTask(input: Text2ModelInput): Promise<{ taskId: string }> {
    // 设置默认值
    const requestBody: Text2ModelInput = {
      ...input,
      type: 'text_to_model',
      model_version: input.model_version || DEFAULT_MODEL_VERSION,
    }

    const response = await fetch(`${this.baseUrl}/task`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
      },
      body: JSON.stringify(requestBody),
      signal: AbortSignal.timeout(this.timeout),
    })

    const result = await response.json()

    if (result.code !== 0) {
      throw new TripoError(result.code, result.message)
    }

    const successResult = result as TripoSuccessResponse<TripoCreateTaskData>
    return { taskId: successResult.data.task_id }
  }

  /**
   * 获取任务状态
   */
  async getTaskStatus(providerTaskId: string): Promise<ProviderTaskResult> {
    const response = await fetch(`${this.baseUrl}/task/${providerTaskId}`, {
      headers: {
        'Authorization': `Bearer ${this.apiKey}`,
      },
      signal: AbortSignal.timeout(this.timeout),
    })

    const result = await response.json()

    if (result.code !== 0) {
      throw new TripoError(result.code, result.message)
    }

    const successResult = result as TripoSuccessResponse<TripoTaskStatusData>
    const data = successResult.data

    // 映射状态
    let status: ProviderTaskStatus = 'queued'
    switch (data.status) {
      case 'queued':
        status = 'queued'
        break
      case 'running':
        status = 'running'
        break
      case 'success':
        status = 'success'
        break
      case 'failed':
        status = 'failed'
        break
      case 'banned':
        status = 'banned'
        break
      case 'expired':
        status = 'expired'
        break
      case 'cancelled':
        status = 'cancelled'
        break
      default:
        status = 'failed'  // unknown 状态视为失败
    }

    return {
      providerTaskId: data.task_id,
      status,
      progress: data.progress || 0,
      output: data.output,
    }
  }
}
