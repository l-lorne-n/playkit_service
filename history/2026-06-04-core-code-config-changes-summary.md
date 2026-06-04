# 2026-06-04 核心代码与配置改动说明

本文只总结当前 `git status --short` 中除环境变量以外的核心变动，便于后续复盘本地启动过程中哪些改动是必要修复、哪些是工具自动生成。

## 总体结论

当前 `.env`、`.env.local`、`.env.vercel.\*` 都被 git ignore，不会出现在普通 `git status --short` 中，也不应提交到仓库。

除 `history/` 外，当前可见变动主要分为三类：

* 报错后手动修复：`apps/account/package.json`、`apps/dashboard/messages/\*.json`、`packages/db/src/schema/schema.ts`
* 工具自动生成：`pnpm-lock.yaml`
* 用户要求生成：`history/` 下的总结文档和环境变量备份

## 文件级说明

|文件|改动内容|触发原因|类型|
|-|-|-|-|
|`apps/account/package.json`|新增 dev dependency：`tailwindcss-animate`|启动 account dev server 后，Next.js 报错 `Module not found: Can't resolve 'tailwindcss-animate'`，而 `apps/account/tailwind.config.ts` 中确实引用了该插件。|报错后手动修复|
|`pnpm-lock.yaml`|跟随依赖安装更新 lockfile|执行 pnpm 安装 `tailwindcss-animate` 后自动更新。除新增依赖外，pnpm 也自动写入了一些 peer dependency 解析信息。|pnpm 自动生成|
|`apps/dashboard/messages/en.json`|将 `game.read`、`token.create` 等带点号的 i18n key 改为嵌套对象结构|dashboard 启动时报 `INVALID\_KEY: Namespace keys cannot contain "."`。`next-intl` 不允许 namespace key 中包含 `.`。|报错后手动修复|
|`apps/dashboard/messages/zh-CN.json`|同步修复中文简体文案 key 结构|同上，避免切换语言时出现同类 `next-intl` key 错误。|报错后手动修复|
|`apps/dashboard/messages/zh-TW.json`|同步修复中文繁体文案 key 结构|同上，避免切换语言时出现同类 `next-intl` key 错误。|报错后手动修复|
|`packages/db/src/schema/schema.ts`|去掉大量 index 上的显式 `.op("text\_ops")`、`.op("uuid\_ops")`、`.op("timestamptz\_ops")` 等 operator class；修复一个数组默认值格式|本地 Postgres 执行 `db:push` 时，Drizzle 生成的 schema 中部分 operator class/默认值格式不兼容当前本地推送路径，导致 schema 无法推进本地数据库。去掉显式 operator class 后由 Postgres 使用默认类型索引规则。|报错后手动修复|
|`history/`|新增本地开发总结、环境变量备份目录|按要求记录本地环境搭建、环境变量清理和本次核心改动。|用户要求生成|

## 哪些不是自动加载产生的

这些 tracked 文件不会因为单纯打开页面或启动 dev server 自动改动：

* `apps/account/package.json`
* `apps/dashboard/messages/\*.json`
* `packages/db/src/schema/schema.ts`

它们都是本地启动、登录、推 schema 过程中遇到明确报错后，为了让项目能继续跑起来而做的修复。

## 哪些属于自动生成或本地状态

以下内容属于工具或本地运行状态，不代表业务代码逻辑变更：

* `pnpm-lock.yaml`：pnpm 安装依赖后自动更新。
* `.next/`：Next.js dev server 启动和编译时自动生成，已忽略。
* `node\_modules/`：pnpm 安装依赖后生成，已忽略。
* `.env`、`.env.local`、`.env.vercel.\*`：本地环境变量和从 Vercel 拉取的环境变量，已忽略。
* `.vercel/project.json`：Vercel CLI link 后生成的本地项目绑定信息，通常不作为业务代码提交。
* 本地 Postgres 数据：登录用户、作品、钱包等运行数据写入 Docker 中的本地 Postgres，不在 git 中。

## 当前建议

如果后续要提交代码，建议把提交拆清楚：

* 依赖修复：`apps/account/package.json` + `pnpm-lock.yaml`
* dashboard i18n 修复：`apps/dashboard/messages/\*.json`
* 本地 db schema push 修复：`packages/db/src/schema/schema.ts`
* 文档记录：`history/\*.md`

环境变量文件和环境变量备份目录保持忽略，不提交。

