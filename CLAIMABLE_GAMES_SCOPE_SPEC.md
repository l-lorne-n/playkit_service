# 组织成员 Claimable Games Scope 技术规格（Spec）

版本: v1.0  
状态: Draft for Implementation  
日期: 2026-04-27

## 1. 背景与目标

当前 `developer:full` 权限是粗粒度模型，无法表达组织内“成员仅可操作部分游戏”的需求，导致以下问题：

- 权限边界不清晰，组织成员可能被放大授权。
- Dashboard 与 SDK 在组织场景下可能出现权限判定不一致。
- 无法在 Authenticator 授权阶段显式展示“可 claim 游戏”并做最小授权。

本规格目标：

- 将组织开发权限升级为“`scope + claimable games`”模型。
- 采用 Hybrid 模型：`org:admin` 默认全量，`org:member` 默认本人创建 + ACL 额外授予。
- 保持与现有 `player:play` / `developer:full` 兼容，使用渐进式收敛策略。

非目标（v1 不做）：

- 不引入“global token 交换 per-game 短期 token”双阶段授权。
- 不改 SDK 主调用路径（仍为单 token + 请求携带 gameId）。
- 不做实时 token 权限回收（v1 为签发时快照）。

## 2. 关键术语

- Owner: 资源归属主体，`org_xxx` 或 `user_xxx`。
- Subject User: 当前 token 对应的用户（`subject_user_id`）。
- Claimable Games: 某用户在某 Owner 下可使用 developer 能力的游戏集合。
- Claim Mode:
  - `all`: 对 owner 下全部游戏生效。
  - `subset`: 仅对 `game_ids[]` 生效。

## 3. 权限模型

### 3.1 统一求解函数

新增统一函数：

- `resolveClaimableGames(ownerId, userId, orgRole): ClaimableGame[]`

规则固定：

- 个人 workspace（`orgRole = null` 且 owner 为 user）: owner 下全部 game。
- 组织 `org:admin`: owner 下全部 game。
- 组织 `org:member`: 本人创建 game + ACL 授予且有效 game。

### 3.2 统一访问判定

新增统一判定函数：

- `canAccessGameByClaim(tokenClaims, gameId, action): boolean`

规则：

- `claim_mode = all` 直接允许（仍需保留资源状态检查，如 suspended/hosted）。
- `claim_mode = subset` 仅当 `gameId in game_ids` 时允许。
- 缺失 claims 的旧 token 走兼容判定分支（见第 8 节）。

## 4. 数据模型

### 4.1 新增 ACL 表

表名建议：`org_game_claims`

字段：

- `id` (uuid, pk)
- `owner_id` (varchar/text, not null)
- `user_id` (varchar/text, not null)
- `game_id` (uuid/text, not null)
- `status` (varchar, not null, enum: `active|revoked|expired`)
- `granted_by` (varchar/text, not null)
- `granted_at` (timestamptz, not null)
- `expires_at` (timestamptz, nullable)
- `revoked_at` (timestamptz, nullable)

索引与约束：

- 唯一约束: `owner_id + user_id + game_id`。
- 组合索引: `owner_id + user_id + status`。
- 组合索引: `owner_id + game_id + status`。

### 4.2 Developer Token Claims 结构

developer token 增加结构化 claims（建议存储于 token 元数据 JSON 字段，或新增专用列）：

```json
{
  "owner_id": "org_xxx",
  "subject_user_id": "user_xxx",
  "claim_mode": "subset",
  "game_ids": ["game_uuid_1", "game_uuid_2"],
  "issued_at": "2026-04-27T10:00:00Z"
}
```

约束：

- `claim_mode=subset` 时 `game_ids` 必须非空。
- `claim_mode=all` 时 `game_ids` 可为空或省略。

## 5. Scope 与签发策略

### 5.1 Scope 保持不变

保持现有 scope 字符串：

- `player:play`
- `developer:full`

v1 不新增 scope 字符串，避免 SDK 破坏式升级。

### 5.2 Developer Token 签发规则

- 个人 workspace: `claim_mode=all`。
- 组织 `org:admin`: `claim_mode=all`。
- 组织 `org:member`: `claim_mode=subset`，`game_ids` 来自：
  - `resolveClaimableGames` 结果
  - 与用户在授权页勾选 `selected_game_ids` 取交集

签发前校验：

- `selected_game_ids ⊆ resolveClaimableGames`。
- 若组织成员最终为空集合，拒绝签发并返回明确错误。

## 6. Authenticator / Device Auth 流程

### 6.1 `POST /api/device-auth/initiate`

- 保持入口与参数兼容。
- `developer:full` 继续支持无 `game_id` 的全局 developer 授权流程。

### 6.2 授权页面新增交互

仅 developer 流程显示：

- 可 claim 游戏列表（名称、渠道、来源标识：默认/ACL）。
- 多选勾选框。
- 默认行为：
  - admin 默认全选（可禁用编辑，取决于产品策略）。
  - member 默认全选其 claimable 集合，允许缩减。

提交载荷新增：

- `selected_game_ids: string[]`

### 6.3 `POST /api/device-auth/consent`

处理步骤：

1. 识别 owner + user + orgRole。
2. 计算 `resolveClaimableGames`。
3. 校验 `selected_game_ids`。
4. 生成 claims 并写入 token。
5. 完成 session 授权。

### 6.4 `GET /api/device-auth/poll` 与 token 交换返回

developer token 成功响应新增：

- `accessible_games: [{ id, name, channel }]`

player token 不返回该字段。

## 7. API 统一改造要求

### 7.1 `GET /api/external/developer-games`

从“按 `token.user_uuid` 查询游戏”改为“按 token claims 返回可访问游戏”。

目标行为：

- `claim_mode=all`: 返回 owner 下全部游戏。
- `claim_mode=subset`: 返回 `game_ids` 对应游戏。

### 7.2 AI 入口鉴权

对于 `/ai/{gameId}/...` developer 请求，新增 claim 判定：

- `claim_mode=all` 通过。
- `claim_mode=subset` 必须包含该 `gameId`。

### 7.3 Dashboard 侧一致性要求

以下能力必须复用同一 claim 判定层，避免分裂：

- authenticator（keys/auth）
- IAP/game item 管理
- token 管理
- 其他 developer 写操作

## 8. 兼容与开关策略（渐进式）

新增 feature flag（示例）：

- `ENABLE_DEVELOPER_CLAIMABLE_GAMES`
- `ENFORCE_CLAIMS_ON_AI_PATH`
- `ENFORCE_CLAIMS_ON_DASHBOARD_WRITE`

阶段建议：

1. 阶段 A（观测）: 写入 claims，不强制拦截。
2. 阶段 B（增量）: 新签发 token 强制 claims，旧 token 兼容。
3. 阶段 C（收敛）: 逐步下线旧 token 兼容分支。

兼容原则：

- 旧 token 无 claims 时，不应立即全量中断。
- 刷新 token 后必须继承原 claims，不允许静默提权。

## 9. SDK 对齐规范

### 9.1 JS SDK

- 保持单 token 模式。
- 新增可选接口：`listAccessibleGames()`。
- 调用路径不变，服务端按 claims + gameId 判定。

### 9.2 Unity SDK

- 编辑器 Device Auth 保持 `developer:full` 全局流程。
- 登录后游戏下拉改为读取 `accessible_games` 或新版 `/api/external/developer-games`。
- 展示权限来源标签（默认/ACL）。

## 10. 公共接口定义

### 10.1 新增/变更字段

- `device-auth/consent` 请求：`selected_game_ids: string[]`（developer 流程）。
- `device-auth/poll` 成功响应：`accessible_games`（developer token）。
- developer token 内部 claims: `DeveloperTokenClaims`。

### 10.2 ACL 管理接口（admin only）

- `POST /api/org/claims/grant`
- `POST /api/org/claims/revoke`
- `GET /api/org/claims?user_id=...`

鉴权：

- 仅 `org:admin` 可授予/撤销。
- 查询可支持 admin 全量、member 仅自查（按产品策略确定）。

## 11. 一致性与安全约束

- `selected_game_ids` 必须是 `resolveClaimableGames` 子集。
- token claims 解析失败按“最小权限”拒绝（fail closed），但可通过兼容开关回退。
- refresh token 轮转必须保留 claims。
- 所有 claims 拒绝事件打审计日志（包含 owner/user/game/action）。

## 12. 测试与验收

### 12.1 功能用例

1. `org:admin` developer 登录，返回 `claim_mode=all`，可访问组织任意 game。
2. `org:member` 无 ACL，仅可访问本人创建 game；访问他人 game 返回 403。
3. 授予 ACL 后重登，`accessible_games` 与实际可访问集合一致。
4. 授权页取消某 game 后，签发 token 对该 game 请求返回 403。
5. `/api/external/developer-games` 返回严格等于 token claims 可访问集合。
6. Dashboard 写操作与 AI 访问权限一致。
7. 旧 token 在兼容阶段可用，新 token 强制 claims 生效。
8. refresh 后 claims 不丢失且无提权。

### 12.2 非功能验收

- 授权页加载可 claim 列表在可接受时延范围内（目标 < 300ms，P95）。
- 关键接口在 claims 校验后的错误码一致（401/403 语义明确）。
- 关键路径具备审计日志与可观测性埋点。

## 13. 风险与后续

主要风险：

- 历史逻辑中 `owner` 与 `creator` 字段使用不一致。
- 多入口权限逻辑散落，统一接入可能引发回归。

后续（v2）方向：

- 引入“global developer token -> per-game 短期 token”交换机制。
- 支持 claims 实时撤权（token introspection 或短 TTL + 轮转）。

---

本规格为实现依据。实现阶段需按本文件逐项落地，并在 PR 中映射每条需求与测试用例。
