# PlayKit Services 本地启动与环境配置工作总结

日期：2026-06-04  
项目路径：`L:\\\\intern\\\_26\\\\playkit\\\_service\\\_main\\\_26\\\_6\\\_3\\\\PlayKit-Services`

## 目标

本次工作的目标是把 PlayKit Services 项目在本地跑起来，优先启动 dashboard 与 account 登录链路，并使用本地 Postgres 作为主库。根据要求，本阶段不配置 MongoDB 和 Redis，不启动完整 microbackend 链路。

当前进度：dashboard 与 account 已可本地启动。登录后新建作品 `lorne\\\_test`，dashboard 已能进入完整作品概览界面，左侧出现“概览 / 模型 / 观测 / 设置 / 变现 / 微后端 / 协作者 / 游戏设置 / API Tokens / SDK / 我的钱包”等菜单。

## 当前服务状态

本地主要使用以下端口：

|服务|端口|作用|当前阶段|
|-|-|-|-|
|homepage|`15600`|营销首页和登录后分流|非必须|
|dashboard|`15601`|开发者控制台|已启动|
|admin|`15602`|平台管理后台|未启动|
|api|`15603`|核心 API|按需启动|
|player|`15604`|玩家门户|未启动|
|account|`15605`|Clerk 登录中心 / 认证入口|已启动|
|microbackend|`15608`|workflow / microbackend|本阶段跳过|

当前最小可用启动组合：

```powershell
pnpm dev:dashboard
pnpm --filter @playkit/account dev
```

如果需要测试 dashboard 调 API、SDK 或模型调用，再额外启动：

```powershell
pnpm dev:api
```

## 工具链与包管理

本地使用 Node.js、pnpm、npx 作为主要工具链。

已确认或使用过的工具：

```powershell
node -v
pnpm -v
npx vercel --version
```

Vercel CLI 没有全局安装，实际通过 `npx vercel ...` 调用。Codex 里出现的 `$vercel:vercel-cli` 是 Vercel 插件/技能说明，不等同于系统里已经安装了一个可直接执行的 `vercel` 命令，所以本地操作时使用 `npx vercel` 更稳妥。

依赖安装：

```powershell
pnpm install --frozen-lockfile
```

后续因为 account app 启动时报缺包：

```text
Module not found: Can't resolve 'tailwindcss-animate'
```

已补充依赖：

```powershell
pnpm --filter @playkit/account add -D tailwindcss-animate
```

涉及文件：

* `apps/account/package.json`
* `pnpm-lock.yaml`

## 本地 Postgres 主库

本阶段只使用本地 Postgres，不使用 MongoDB 和 Redis。

本地 Postgres 通过 Docker 启动，容器信息：

|项|值|
|-|-|
|容器名|`playkit-postgres`|
|镜像|`postgres:16`|
|端口|`localhost:5432`|
|用户|`playkit`|
|数据库|`playkit`|
|连接串|`postgresql://playkit:playkit@localhost:5432/playkit`|
|数据卷|`playkit-postgres-data`|

如果需要重新创建主库容器，可使用：

```powershell
docker run --name playkit-postgres `
  -e POSTGRES\\\_USER=playkit `
  -e POSTGRES\\\_PASSWORD=playkit `
  -e POSTGRES\\\_DB=playkit `
  -p 5432:5432 `
  -v playkit-postgres-data:/var/lib/postgresql/data `
  -d postgres:16
```

如果容器已经存在，只需要启动：

```powershell
docker start playkit-postgres
```

检查连接：

```powershell
docker exec playkit-postgres psql -U playkit -d playkit -c "select version();"
```

当前本地库关键数据状态：

|表|当前记录数|说明|
|-|-:|-|
|`users`|1|Clerk 用户镜像|
|`titles`|1|已新建作品|
|`games`|1|作品对应 channel|
|`game\\\_members`|1|当前用户为 owner|
|`unified\\\_wallet`|1|钱包记录|
|`model\\\_usage`|0|暂无模型调用|
|`unified\\\_transactions`|0|暂无消费/充值交易|

注意：Clerk 登录本身仍走 Clerk 云端 test 环境。本地 Postgres 只保存 PlayKit 自己的用户镜像、角色、作品、渠道、成员、钱包和业务记录，不保存 Google 密码、Clerk session 等认证敏感数据。

## schema 推进本地库

主库 schema 使用 `packages/db` 下的 Drizzle 配置，读取根目录 `.env` 中的 `DATABASE\\\_URL`。

根目录 `.env` 里当前主库连接目标为本地：

```env
DATABASE\\\_URL=postgresql://playkit:playkit@localhost:5432/playkit
```

推进 schema 的命令：

```powershell
pnpm --filter @playkit/db db:push
```

如果从 `packages/db` 目录执行，也可以使用：

```powershell
cd packages/db
pnpm db:push
```

### 遇到的问题与解决

第一次推进 schema 时遇到 Drizzle/Postgres 不兼容问题，主要有两类：

1. `schema.ts` 中大量索引字段带了 `.op("...")` operator class，例如 `text\\\_ops`、`uuid\\\_ops`、`timestamp\\\_ops` 等。本地 Postgres/Drizzle 推送时会生成不兼容 SQL，导致 schema push 失败。
2. `ticket\\\_subscriptions.notification\\\_types` 的默认值被生成坏了，原内容类似 `\\\["RAY\\\['reply'::text", ...]`，不是合法 Postgres array 默认值。

已在 `packages/db/src/schema/schema.ts` 中修正：

* 移除不必要的 `.op(...)`，让 Postgres 使用默认 operator class。
* 将 `ticket\\\_subscriptions.notification\\\_types` 默认值修正为：

```ts
sql`ARRAY\\\['reply'::text, 'status\\\_change'::text, 'assignment'::text]`
```

修正后，主库 schema 已成功推入本地 Postgres。

## Vercel 环境变量拉取

Vercel CLI 登录：

```powershell
npx vercel login
```

本地项目已 link 到 Vercel 团队/项目，并生成：

```text
.vercel/project.json
```

Vercel 项目：

```text
playkit-ai / playkit-services-dashboard
```

拉取过的环境变量备份文件：

```text
.env.vercel.staging
.env.vercel.preview
.env.vercel.development
```

示例命令：

```powershell
npx vercel env pull .env.vercel.preview --environment=preview --yes
npx vercel env pull .env.vercel.development --environment=development --yes
```

说明：Vercel 默认环境是 `production`、`preview`、`development`。项目页面中的 `staging` 属于 Custom Environment。Custom Environment 可以有自己的变量，也可以继承或导入其他环境变量。本地调试时保留 `.env.vercel.staging` 作为参考，但当前活跃 `.env` / `.env.local` 不再以 staging-only 值为准。

## 本地环境变量落点

当前本地使用的环境变量文件：

```text
.env
apps/dashboard/.env.local
apps/account/.env.local
apps/api/.env.local
apps/player/.env.local
apps/homepage/.env.local
```

Vercel 拉下来的参考文件：

```text
.env.vercel.staging
.env.vercel.preview
.env.vercel.development
```

这些文件均为本地环境文件或 gitignored 文件，不应提交到 Git。文档中不记录任何 secret 明文。

当前 active env 经过两轮备份和清理：

```text
history/env-backup-20260604-222530
history/env-backup-20260604-225830-before-example-prune
```

当前策略是：尽量忠于远端最终版 `.env.example`，只保留本地启动确实需要的额外项。

保留规则：

* 本地 Postgres、本地 account、本地 dashboard/api/player/homepage URL 保持 local override。
* `NEXT_PUBLIC_CLERK_FRONTEND_API=` 保持空，用来避免本地误绑定生产 Clerk 域名。
* Clerk 使用 preview/development 的 test key。
* 非本地变量优先使用 development；development 没有但 preview 有时使用 preview。
* 只存在 staging 的变量已从 active env 中删除。
* 对应 app 的 `.env.example` 没写、且不是本地启动必要项的变量已删除。

关键本地化配置：

| 变量 | 当前本地用途 |
| --- | --- |
| `DATABASE_URL` | 指向本地 Postgres |
| `CLERK_SECRET_KEY` | 使用 preview/development 的 Clerk test secret key |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | 使用 preview/development 的 Clerk test publishable key |
| `NEXT_PUBLIC_CLERK_FRONTEND_API` | 本地清空，避免绑定生产域名 |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | 指向本地 account |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | 指向本地 account |
| `NEXT_PUBLIC_API_URL` | 指向本地 API 端口 |
| `NEXT_PUBLIC_MICROBACKEND_URL` | 指向本地 microbackend 端口，当前未实际启动 |
| `NEXT_PUBLIC_HOMEPAGE_URL` | 本地调试时从 account 登录后可回 dashboard |

## production / preview / development / staging 变量区分

根据拉下来的环境变量对比：

* `production`：线上生产环境，不应在本地使用，避免误连生产资源。
* `staging`：Vercel Custom Environment，和 production 关系更近，部分变量可能使用生产域名或 live key，本地直接使用会出错。
* `preview` / `development`：本地调试更适合使用，Clerk 相关变量是 test key。
* `All Custom Environments`：Vercel UI 中表示所有自定义环境，例如当前项目里的 `staging`。它不等于默认的 `Preview` 或 `Development`。

重点观察：

| 变量 | staging 情况 | preview/development 情况 | 当前本地选择 |
| --- | --- | --- | --- |
| `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` | live key | test key | 使用 preview/development test key |
| `CLERK_SECRET_KEY` | staging 不适合 localhost | test secret key | 使用 preview/development test key |
| `NEXT_PUBLIC_CLERK_FRONTEND_API` | 生产域名相关 | 本地不需要 | 保持空值 |
| `NEXT_PUBLIC_CLERK_SIGN_IN_URL` | staging/线上 URL | 本地需要 localhost | 改为本地 account |
| `NEXT_PUBLIC_CLERK_SIGN_UP_URL` | staging/线上 URL | 本地需要 localhost | 改为本地 account |
| `NEXT_PUBLIC_API_URL` | staging 远程 URL | 本地应走 localhost | 改为本地 API |
| `NEXT_PUBLIC_MICROBACKEND_URL` | staging 远程 URL | 本地应走 localhost | 保留本地 URL，但未启动 |

当前 active env 已经移除 staging-only 或非最小启动变量，例如：

```text
MACHINE_VERIFICATION_TOKEN
VERCEL_TEAM_ID
AXIOM_GAME_LOGS_TOKEN
STRIPE_SECRET_KEY
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY
CLERK_WEBHOOK_SECRET
STRIPE_WEBHOOK_SECRET
RESEND_API_KEY
NEXT_PUBLIC_SHOW_MICROBACKEND_UI
VVEAI_MODERATION_API_KEY
apps/dashboard/.env.local 中额外的 EDGE_CONFIG
apps/api/.env.local 中额外的 EDGE_CONFIG
apps/api/.env.local 中额外的 AXIOM_GAME_LOGS_DATASET
```

保留的例外项主要是本地启动需要的 local override，例如 account/dashboard/api/player/homepage 之间的 localhost URL，以及本地 Postgres `DATABASE_URL`。

### 一开始使用 staging 出错的原因

一开始把 staging 变量用于本地时，Clerk 报错：

```text
Production Keys are only allowed for domain "playkit.ai"
```

原因是 staging 中的 Clerk publishable key 属于 live/production 域名体系，本地 `localhost` 不能使用。

修正方式：

1. 将 `NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY` 改为 preview/development 的 `pk_test_...`。
2. 将 `CLERK_SECRET_KEY` 改为对应的 `sk_test_...`。
3. 清空本地 `NEXT_PUBLIC_CLERK_FRONTEND_API`，避免强制使用 `clerk.playkit.ai`。
4. 将登录和注册 URL 改成本地 account：

```env
NEXT_PUBLIC_CLERK_SIGN_IN_URL=http://localhost:15605/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=http://localhost:15605/sign-up
```

5. account 登录成功后的本地回跳改到 dashboard，避免跳到未启动的 homepage：

```env
NEXT_PUBLIC_HOMEPAGE_URL=http://localhost:15601
```
## dev server 启动方式

dashboard：

```powershell
pnpm dev:dashboard
```

对应端口：

```text
http://localhost:15601
```

account：

```powershell
pnpm --filter @playkit/account dev
```

对应端口：

```text
http://localhost:15605
```

登录链路说明：

1. 访问 dashboard。
2. 未登录时跳转到 account 的 `/sign-in`。
3. Clerk test 环境完成 Google 登录。
4. 登录后回到 dashboard。

如果只启动 dashboard，不启动 account，登录跳转到 `localhost:15605` 时会出现连接被拒绝。

## dashboard 界面为什么一开始不完整

最开始 dashboard 只能看到账号级页面，例如钱包、模型、API Tokens 等，看不到截图里完整的“概览”工作台。

原因不是 dev server 没启动全，而是本地 Postgres 当时没有作品作用域数据：

```text
titles=0
games=0
game\\\_members=0
```

dashboard 左侧的“概览 / 观测 / 设置 / 变现 / 微后端 / 协作者 / 游戏设置”依赖当前用户有至少一个 title 和 channel/game。

解决方式：

1. 启动 dashboard 和 account。
2. 登录 dashboard。
3. 点击顶部“新建作品”。
4. 新建作品 `lorne\\\_test`。
5. 本地 Postgres 生成：

   * 1 条 `titles`
   * 1 条 `games`
   * 1 条 `game\\\_members`
6. 页面进入：

```text
http://localhost:15601/?title=...\\\&channel=...
```

之后完整 dashboard 菜单和概览页即可显示。

## 其他代码修正

### dashboard i18n key

dashboard 启动时报过：

```text
INVALID\\\_KEY: Namespace keys cannot contain the character "."
```

原因是 `next-intl` 不允许 message key 中包含点号，例如：

```json
"game.read": "View game settings"
```

已将 dashboard 的三份语言文件改成嵌套结构：

```text
apps/dashboard/messages/en.json
apps/dashboard/messages/zh-CN.json
apps/dashboard/messages/zh-TW.json
```

例如：

```json
"game": {
  "read": "View game settings"
}
```

## 当前已知边界

* 本地登录依赖 Clerk test 环境，因此需要联网。
* 当前没有配置 MongoDB 和 Redis。
* 当前没有启动 microbackend，dashboard 中 microbackend 相关页面可能只能看到入口或空状态。
* 当前没有真实模型调用记录，所以概览中的请求数、花费、日志、分析均为 0。
* Vercel 只用于 CLI 登录、项目 link、环境变量读取；目前没有部署，也没有使用 Vercel Functions/Preview Deployment 的计算资源。

## 下次继续工作的建议入口

1. 启动 Docker Desktop。
2. 启动本地 Postgres：

```powershell
docker start playkit-postgres
```

3. 启动 dashboard：

```powershell
pnpm dev:dashboard
```

4. 启动 account：

```powershell
pnpm --filter @playkit/account dev
```

5. 打开：

```text
http://localhost:15601
```

6. 使用已有本地作品 `lorne\\\_test` 继续调试 dashboard。

## 附录：当前活跃环境变量清单

更新时间：2026-06-04 晚间按 `.env.example` 再清理后。

标记说明：

* `local`：本地覆盖，指向 `localhost` 或本地 Postgres。
* `empty`：本地刻意清空。
* `set`：有值但不在文档中展示。
* `preview+development`：当前值和 `.env.vercel.preview`、`.env.vercel.development` 一致。
* `staging+preview`：当前值和 staging、preview 一致，因为包含 preview，所以保留。
* `staging+preview+development`：三个参考环境中的值一致。
* `local override`：本地开发专用覆盖值，不使用 Vercel 远程值。

### `.env`

```text
DATABASE_URL — local — local override，本地 Postgres
ENCRYPTION_KEY — set — staging+preview
EDGE_CONFIG — set — staging+preview+development
```

### `apps/dashboard/.env.local`

```text
DATABASE_URL — local — local override，本地 Postgres
CLERK_SECRET_KEY — set — preview+development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY — set — preview+development
NEXT_PUBLIC_CLERK_FRONTEND_API — empty — local empty override
NEXT_PUBLIC_CLERK_SIGN_IN_URL — local — local account
NEXT_PUBLIC_CLERK_SIGN_UP_URL — local — local account
ENCRYPTION_KEY — set — staging+preview
AXIOM_GAME_LOGS_DATASET — set — staging+preview+development
NEXT_PUBLIC_API_URL — local — local API
NEXT_PUBLIC_MICROBACKEND_URL — local — local microbackend URL，服务未启动
NEXT_PUBLIC_HOMEPAGE_URL — local — local dashboard/homepage 跳转
```

### `apps/account/.env.local`

```text
DATABASE_URL — local — local override，本地 Postgres
CLERK_SECRET_KEY — set — preview+development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY — set — preview+development
NEXT_PUBLIC_CLERK_FRONTEND_API — empty — local empty override
NEXT_PUBLIC_HOMEPAGE_URL — local — local dashboard 跳转
NEXT_PUBLIC_API_URL — local — local API
```

### `apps/api/.env.local`

```text
DATABASE_URL — local — local override，本地 Postgres
CLERK_SECRET_KEY — set — preview+development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY — set — preview+development
NEXT_PUBLIC_CLERK_FRONTEND_API — empty — local empty override
NEXT_PUBLIC_CLERK_SIGN_IN_URL — local — local account
NEXT_PUBLIC_CLERK_SIGN_UP_URL — local — local account
RESEND_FROM_EMAIL — set — staging+preview+development
SMS_SERVICE_URL — set — staging+preview+development
SMS_API_KEY — set — staging+preview
ENCRYPTION_KEY — set — staging+preview
NEXT_PUBLIC_APP_URL — local — local app URL
NEXT_PUBLIC_API_URL — local — local API
NEXT_PUBLIC_MICROBACKEND_URL — local — local microbackend URL，服务未启动
NEXT_PUBLIC_AUTHENTICATOR_URL — local — local account
```

### `apps/player/.env.local`

```text
DATABASE_URL — local — local override，本地 Postgres
CLERK_SECRET_KEY — set — preview+development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY — set — preview+development
NEXT_PUBLIC_CLERK_FRONTEND_API — empty — local empty override
NEXT_PUBLIC_CLERK_SIGN_IN_URL — local — local account
NEXT_PUBLIC_CLERK_SIGN_UP_URL — local — local account
ENCRYPTION_KEY — set — staging+preview
NEXT_PUBLIC_API_URL — local — local API
```

### `apps/homepage/.env.local`

```text
CLERK_SECRET_KEY — set — preview+development
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY — set — preview+development
NEXT_PUBLIC_CLERK_FRONTEND_API — empty — local empty override
NEXT_PUBLIC_CLERK_SIGN_IN_URL — local — local account
NEXT_PUBLIC_CLERK_SIGN_UP_URL — local — local account
NEXT_PUBLIC_AUTHENTICATOR_URL — local — local account
NEXT_PUBLIC_API_URL — local — local API
NEXT_PUBLIC_DASHBOARD_URL — local — local dashboard
NEXT_PUBLIC_PLAYER_URL — local — local player
```