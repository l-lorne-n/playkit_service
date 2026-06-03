/**
 * 3D Provider 工厂
 */

import { GenerationProvider, ProviderConfig } from '../generation/types'
import { TripoProvider } from './tripo'

/**
 * 创建 3D 生成 Provider
 * @param name Provider 名称
 * @param config Provider 配置
 */
export function create3DProvider(
  name: string,
  config: ProviderConfig
): GenerationProvider {
  switch (name) {
    case 'tripo':
    case '302ai-tripo':
      return new TripoProvider(config)
    // 未来可扩展其他 Provider
    // case 'meshy':
    //   return new MeshyProvider(config)
    // case 'stability':
    //   return new Stability3DProvider(config)
    default:
      throw new Error(`Unsupported 3D provider: ${name}`)
  }
}

// 导出类型和类
export { TripoProvider, TripoError } from './tripo'
export * from './types'
