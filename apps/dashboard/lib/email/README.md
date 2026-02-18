# 邮件服务模块

本模块使用 [Resend](https://resend.com) 提供邮件发送功能。

## 功能特性

- ✅ 发送邀请邮件
- ✅ 精美的 HTML 邮件模板
- ✅ 纯文本邮件兼容
- ✅ 批量发送支持
- ✅ 自动生成邀请链接

## 快速开始

### 1. 安装依赖

```bash
npm install resend
```

### 2. 配置环境变量

在 `.env` 文件中添加以下配置：

```env
# Resend API Key - 从 https://resend.com/api-keys 获取
RESEND_API_KEY=re_your_api_key

# 发件人邮箱（需要在 Resend 中验证域名）
RESEND_FROM_EMAIL=noreply@yourdomain.com

# 应用配置
NEXT_PUBLIC_APP_URL=https://yourdomain.com
NEXT_PUBLIC_APP_NAME=Your App Name
```

### 3. 验证域名

在 [Resend 控制台](https://resend.com/domains) 中添加并验证你的域名：

1. 点击 "Add Domain"
2. 输入你的域名（如 `yourdomain.com`）
3. 按照指引添加 DNS 记录
4. 等待验证完成（通常几分钟）

验证完成后，你就可以使用该域名下的邮箱地址作为发件人。

### 4. 开发环境测试

在开发环境中，你可以使用 Resend 的默认测试域名：

```env
RESEND_FROM_EMAIL=onboarding@resend.dev
```

**注意**：测试域名发送的邮件只能发送到你在 Resend 控制台添加的测试邮箱。

## 使用方法

### 发送单个邀请邮件

```typescript
import { sendInvitationEmail } from '@/lib/email'

// 创建邀请码后发送邮件
const invitationCode = await createInvitationCode({
  creatorUserId: 'user_123',
  targetRole: 'developer',
  targetContact: 'user@example.com',
  contactType: 'email'
})

// 发送邮件
const result = await sendInvitationEmail('user@example.com', invitationCode)

if (result.success) {
  console.log('邮件发送成功！Message ID:', result.messageId)
} else {
  console.error('邮件发送失败:', result.error)
}
```

### 批量发送邀请邮件

```typescript
import { sendInvitationEmailBatch } from '@/lib/email'

const emails = ['user1@example.com', 'user2@example.com', 'user3@example.com']

const result = await sendInvitationEmailBatch(emails, invitationCode)

console.log('发送结果:', result.results)
```

## API 集成

在创建邀请码的 API 中，如果提供了邮箱地址，会自动发送邀请邮件：

```typescript
// POST /api/admin/invitation-codes
{
  "targetRole": "developer",
  "targetContact": "user@example.com",
  "contactType": "email",
  "maxUses": 1,
  "expiresAt": "2024-12-31T23:59:59Z"
}
```

API 响应：

```json
{
  "success": true,
  "invitationCode": {
    "id": "...",
    "code": "INVABCD123",
    "target_role": "developer",
    // ...
  },
  "emailSent": true,
  "emailError": null
}
```

## 邮件模板

邮件模板包含：

- 🎨 精美的渐变色设计
- 📧 响应式布局，支持移动设备
- 🔒 安全的邀请码展示
- ⏰ 过期时间提醒
- 🔗 一键使用邀请码按钮
- 📱 手动输入引导

模板文件位置：`lib/email/templates.ts`

## 错误处理

如果未配置 `RESEND_API_KEY`，邮件发送会被跳过，但不会导致 API 失败：

```typescript
{
  "success": true,
  "invitationCode": { /* ... */ },
  "emailSent": false,
  "emailError": "RESEND_API_KEY not configured"
}
```

## 日志

邮件发送会产生以下日志：

```
[EMAIL] Invitation email sent successfully to user@example.com, messageId: xxx
[EMAIL] Failed to send invitation email: error message
[EMAIL] RESEND_API_KEY not configured, skipping email send
```

## 最佳实践

1. **域名验证**：在生产环境中务必使用已验证的域名
2. **发件人地址**：使用 `noreply@` 或 `no-reply@` 作为发件人前缀
3. **错误监控**：监控 `emailError` 字段，及时发现邮件发送问题
4. **速率限制**：注意 Resend 的发送速率限制（免费版每月 3000 封）
5. **模板维护**：根据品牌需求自定义邮件模板样式

## 文件结构

```
lib/email/
├── index.ts              # 导出入口
├── resend-client.ts      # Resend 客户端配置
├── templates.ts          # 邮件模板
├── send-invitation.ts    # 发送邀请邮件
└── README.md            # 本文档
```

## 相关链接

- [Resend 官方文档](https://resend.com/docs)
- [Resend Node.js SDK](https://github.com/resendlabs/resend-node)
- [邮件模板最佳实践](https://resend.com/docs/send-with-nodejs)

## 常见问题

### Q: 邮件发送失败，提示 "Domain not verified"？

A: 需要在 Resend 控制台验证你的域名。在验证完成前，可以使用测试域名 `onboarding@resend.dev`。

### Q: 可以自定义邮件模板吗？

A: 可以！在 `lib/email/templates.ts` 中修改 `generateInvitationEmailHTML` 函数即可。

### Q: 如何查看邮件发送状态？

A: 在 [Resend 控制台](https://resend.com/emails) 可以查看所有已发送邮件的状态和详细信息。

### Q: 支持附件吗？

A: 当前模板不包含附件功能。如需添加，可参考 [Resend 附件文档](https://resend.com/docs/api-reference/emails/send-email#body-parameters)。
