export type DefaultModelRow = {
  rerouteId: string
  virtualName: string
  templateName: string
  provider: string
  correspondingModelName: string
  modelType: string | null
  groupId: string | null
  icon: string | null
}

export type TemplateOption = {
  id: string
  modelName: string
  correspondingModelName: string
  provider: string
  modelType: string | null
  hasGroup: boolean
  isActive: boolean
  icon: string | null
}

export type GroupOption = {
  id: string
  modelName: string
  modelType: string | null
  description: string | null
  icon: string | null
}

export type DefaultModelsLoadResult = {
  rows: DefaultModelRow[]
  groups: GroupOption[]
}

export function getModelTypeLabel(t: string | null | undefined): string {
  switch (t) {
    case "text":
      return "文本对话"
    case "image":
      return "图像生成"
    case "transcription":
      return "语音转录"
    case "3d":
      return "3D 生成"
    default:
      return t ?? "未知"
  }
}
