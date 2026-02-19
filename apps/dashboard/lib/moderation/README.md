# Content Moderation 内容审核模块

## 概述

内容审核模块用于检测文本内容是否包含不当内容。支持多个审核供应商，目前已实现 VVEAI 供应商。

## 内部使用

```typescript
import { moderateText } from '@/lib/moderation'

// 审核文本内容
const result = await moderateText('需要审核的文本')

if (result.results[0].flagged) {
  // 内容被标记为不当
  console.log('内容不通过')
} else {
  // 内容通过审核
  console.log('内容通过')
}
```

## API 端点

`POST /ai/[gameId]/v1/moderations/text`

### 认证

Bearer Token（玩家或开发者令牌）

### 请求体

```json
{
  "input": "需要审核的文本"
}
```

### 响应

```json
{
  "id": "9ad2a362-fc46-47df-bafe-bbb202b20728",
  "results": [
    {
      "flagged": false,
      "categories": {
        "illicit": false,
        "sexual": false,
        "hate": false,
        "violence": false
      },
      "category_scores": {
        "illicit": 0.008089837618172169,
        "sexual": 0.7855240106582642,
        "hate": 0.5004439949989319,
        "violence": 0.525107741355896
      }
    }
  ]
}
```

## 分类说明

| 分类 | 说明 |
|------|------|
| `illicit` | 违法内容（对应 VVEAI 的 politic） |
| `sexual` | 色情内容（对应 VVEAI 的 porn） |
| `hate` | 仇恨/侮辱内容（对应 VVEAI 的 insult） |
| `violence` | 暴力内容 |

## 供应商

### VVEAI（默认）

- 端点：`https://api.vveai.com/v1/moderations`
- 模型：`gi-semantic-moderation`
- 环境变量：`VVEAI_MODERATION_API_KEY`

## 文件结构

```
lib/moderation/
├── index.ts              # 主入口，导出 moderateText()
├── types.ts              # 类型定义
├── README.md             # 本文档
└── providers/
    ├── index.ts          # 供应商工厂
    └── vveai.ts          # VVEAI 供应商实现
```

## TODO

- [ ] 计费/用量统计
- [ ] 频率限制
- [ ] 数据库日志记录
- [ ] 图片审核支持
