# PlayKit SDK Automated Tests

自动化测试套件，用于测试 PlayKit SDK 的完整流程：认证 → 获取模型 → AI 推理。

## 快速开始

### 1. 安装依赖

```bash
cd qa-tests
npm install
```

### 2. 配置环境变量

复制环境变量模板并填写你的配置：

```bash
cp .env.example .env
```

编辑 `.env` 文件，填写必要的配置：

```bash
# 测试目标环境
TEST_BASE_URL=http://localhost:15601

# 游戏ID（必需）
TEST_GAME_ID=your-game-id

# 开发者Token（必需）
TEST_DEVELOPER_TOKEN=your-developer-token

# AI模型配置
TEST_TEXT_MODEL=gpt-4o-mini
TEST_IMAGE_MODEL=gpt-image-1
```

### 3. 运行测试

```bash
# 运行所有测试
npm test

# 交互式UI模式
npm run test:ui

# 监视模式（文件变化时自动重跑）
npm run test:watch

# 运行特定模块
npm run test:auth      # 仅认证测试
npm run test:ai        # 仅AI端点测试
npm run test:params    # 仅参数组合测试
npm run test:e2e       # 仅E2E测试
```

## 测试目录结构

```
qa-tests/
├── config/                     # 配置文件
│   ├── setup.ts               # 全局测试设置
│   ├── env.ts                 # 环境变量加载
│   └── fixtures.ts            # 测试数据
│
├── utils/                      # 工具函数
│   ├── api-client.ts          # API客户端
│   ├── pkce.ts                # PKCE实现
│   └── wait.ts                # 等待/重试工具
│
├── integration/                # 集成测试
│   ├── auth/                  # 认证测试
│   │   └── device-auth.test.ts
│   ├── ai/                    # AI端点测试
│   │   ├── models.test.ts
│   │   ├── chat-v1.test.ts
│   │   ├── chat-v2.test.ts
│   │   ├── image.test.ts
│   │   └── transcription.test.ts
│   └── parameters/            # 参数组合测试
│       ├── chat-params.test.ts
│       ├── structured-output.test.ts
│       ├── tool-calling.test.ts
│       └── thinking.test.ts
│
├── e2e/                        # 端到端测试
│   └── full-flow.test.ts
│
├── package.json
├── vitest.config.ts
└── .env.example
```

## 测试覆盖范围

### 认证模块
- 设备认证流程（Device Auth）
- PKCE 验证
- Session 管理

### AI 端点
- **模型列表** - 获取可用模型、按类型过滤
- **Chat v1** - 基础聊天、参数控制、错误处理
- **Chat v2** - 结构化输出、工具调用、思考模式
- **图片生成** - 多种尺寸、批量生成
- **音频转录** - 多语言支持

### 参数组合
- 温度、最大令牌数、TopP、惩罚参数
- JSON Schema 结构化输出
- 工具/函数调用
- 思考/推理模式

### E2E 流程
- 完整的开发者流程
- 多轮对话
- 错误恢复
- 性能测试

## 环境变量说明

| 变量 | 必需 | 说明 |
|------|------|------|
| `TEST_BASE_URL` | 是 | API 服务器地址 |
| `TEST_GAME_ID` | 是 | 测试游戏 ID |
| `TEST_DEVELOPER_TOKEN` | 是 | 开发者 Token |
| `TEST_PLAYER_TOKEN` | 否 | 预置的玩家 Token |
| `TEST_TEXT_MODEL` | 否 | 文本模型（默认: gpt-4o-mini）|
| `TEST_IMAGE_MODEL` | 否 | 图片模型（默认: gpt-image-1）|
| `TEST_VERBOSE` | 否 | 详细日志（默认: false）|
| `TEST_SKIP_MANUAL_AUTH` | 否 | 跳过手动认证测试（默认: false）|

## 切换测试环境

```bash
# 测试本地开发服务器
TEST_BASE_URL=http://localhost:15601 npm test

# 测试生产环境
TEST_BASE_URL=https://developerworks.agentlandlab.com npm test
```

## 注意事项

1. **AI 调用产生费用** - 测试会调用真实的 AI 模型，请确保账户有足够余额
2. **设备认证需要手动** - 部分测试需要在浏览器中手动授权
3. **串行执行** - 测试串行执行以避免 API 限流
4. **超时设置** - AI 调用的默认超时为 2 分钟

## 添加新测试

1. 在相应目录创建 `.test.ts` 文件
2. 使用 `createDeveloperClient()` 或 `createClient()` 创建客户端
3. 使用 `fixtures.ts` 中的测试数据
4. 遵循现有的命名规范（如 `C1-001`、`MD-001`）

```typescript
import { describe, it, expect, beforeAll } from 'vitest'
import { createDeveloperClient, SDKTestClient } from '../utils/api-client'

describe('My New Tests', () => {
  let client: SDKTestClient

  beforeAll(() => {
    client = createDeveloperClient()
  })

  it('MY-001: should do something', async () => {
    const response = await client.chatV1({
      model: 'gpt-4o-mini',
      messages: [{ role: 'user', content: 'Hello' }]
    })
    expect(response.status).toBe(200)
  })
})
```
