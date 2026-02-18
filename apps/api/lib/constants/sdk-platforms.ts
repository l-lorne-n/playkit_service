export interface SDKPlatform {
  id: string
  name: string
  description: string
  available: boolean
  icon: string
  version: string
  features?: string[]
  instructions?: string[]
}

export const SDK_PLATFORMS: SDKPlatform[] = [
  {
    id: 'javascript',
    name: 'JavaScript',
    description: 'Web',
    available: true,
    icon: '/JS_Logo.svg',
    version: 'v1.0.0',
    features: [],
    instructions: [
      '下载SDK包(以.zip结尾的压缩文件)',
      '解压 ZIP 压缩包到你的项目目录',
      '查看示例代码，学习SDK使用方法'
    ]
  },
  {
    id: 'unity',
    name: 'Unity',
    description: 'C#',
    available: true,
    icon: '/Unity_logo.svg',
    version: 'v0.1.5-beta',
    features: [
    ],
    instructions: [
      '下载SDK包(以.unitypackage结尾的文件)',
      '将SDK包拖到Unity编辑器中加载',
      '查看Example文件夹，学习示例'
    ]
  },
  {
    id: 'godot',
    name: 'Godot',
    description: 'GDScript',
    available: false,
    icon: '/Godot_icon.svg',
    version: 'Coming Soon'
  },
  {
    id: 'unreal',
    name: 'Unreal Engine',
    description: 'Blueprint',
    available: true,
    icon: '/UE-Icon-2023-Black.svg',
    version: 'GitHub'
  }
]

// 获取可用的SDK平台
export const getAvailableSDKPlatforms = () => SDK_PLATFORMS.filter(platform => platform.available)

// 根据ID获取SDK平台信息
export const getSDKPlatformById = (id: string) => SDK_PLATFORMS.find(platform => platform.id === id)