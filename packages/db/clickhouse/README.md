# ClickHouse 日志后端

PlayKit 的请求/游戏日志由自有 ClickHouse 实例承载（替代 Axiom）。适配层在
`packages/db/src/clickhouse.ts`，读写函数在 `packages/db/src/operations/logs.ts`。

## 一次性建表

推荐用专用库（而非 `default`）。先建库，再带 `?database=playkit_logs` 执行
[`game_logs.sql`](./game_logs.sql)（建表语句不写死库名，跟随连接所选库）：

```bash
# 1) 建专用库（仅一次）
curl -sS "$CLICKHOUSE_URL/" \
  -H "CF-Access-Client-Id: $CLICKHOUSE_CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CLICKHOUSE_CF_ACCESS_CLIENT_SECRET" \
  --user "$CLICKHOUSE_USER:$CLICKHOUSE_PASSWORD" \
  --data-binary "CREATE DATABASE IF NOT EXISTS playkit_logs"

# 2) 在该库建表
curl -sS "$CLICKHOUSE_URL/?database=playkit_logs" \
  -H "CF-Access-Client-Id: $CLICKHOUSE_CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CLICKHOUSE_CF_ACCESS_CLIENT_SECRET" \
  --user "$CLICKHOUSE_USER:$CLICKHOUSE_PASSWORD" \
  --data-binary @game_logs.sql

# 3) 验证
curl -sS "$CLICKHOUSE_URL/?database=playkit_logs" \
  -H "CF-Access-Client-Id: $CLICKHOUSE_CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CLICKHOUSE_CF_ACCESS_CLIENT_SECRET" \
  --user "$CLICKHOUSE_USER:$CLICKHOUSE_PASSWORD" \
  --data-binary "SHOW TABLES FROM playkit_logs"   # 期望输出: game_logs
```

> 不要 `DROP DATABASE default`——它是 ClickHouse 的隐式默认库，删了无益且可能引发问题；
> 留空不用即可。若 `default` 里有误建的旧表，单独 `DROP TABLE IF EXISTS default.game_logs;`。

## 环境变量

下列变量需配置在**所有读写日志的项目**上：写入侧 `apps/api`、`apps/dashboard`、
`apps/player`，读取侧 `apps/admin`。`CLICKHOUSE_URL` + `CLICKHOUSE_DATABASE` 两者
缺一，则日志读写整体被安全地禁用（`isClickhouseConfigured()` 返回 false，写入跳过、
查询返回空）。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `CLICKHOUSE_URL` | ✅ | 形如 `https://host:8443`（HTTP 接口，serverless 友好） |
| `CLICKHOUSE_DATABASE` | ✅ | 目标数据库名，推荐 `playkit_logs`（勿用 `default`） |
| `CLICKHOUSE_USER` | 否 | 默认 `default` |
| `CLICKHOUSE_PASSWORD` | 否 | 无认证可留空 |
| `CLICKHOUSE_LOGS_TABLE` | 否 | 默认 `game_logs` |
| `CLICKHOUSE_CF_ACCESS_CLIENT_ID` | 条件 | Cloudflare Access service token，形如 `xxx.access` |
| `CLICKHOUSE_CF_ACCESS_CLIENT_SECRET` | 条件 | 对应的 service token secret |

> 前提：自有 ClickHouse 需能被 Vercel serverless 经公网 HTTPS 访问到（私有 VPC
> 需公网端点或代理）。

### Cloudflare Access

实例位于 Cloudflare Access 之后。配置 `CLICKHOUSE_CF_ACCESS_CLIENT_ID` +
`CLICKHOUSE_CF_ACCESS_CLIENT_SECRET` 后，客户端会给每个请求自动附带
`CF-Access-Client-Id` / `CF-Access-Client-Secret` 头（service token，非交互式）。
两者需同时设置才生效。一次性建表的 `curl` 也要带上同样两个头：

```bash
curl -sS "$CLICKHOUSE_URL/?database=$CLICKHOUSE_DATABASE" \
  -H "CF-Access-Client-Id: $CLICKHOUSE_CF_ACCESS_CLIENT_ID" \
  -H "CF-Access-Client-Secret: $CLICKHOUSE_CF_ACCESS_CLIENT_SECRET" \
  --user "$CLICKHOUSE_USER:$CLICKHOUSE_PASSWORD" \
  --data-binary @game_logs.sql
```

## 行为说明

- **写入**用 async insert（`async_insert=1, wait_for_async_insert=0`）——服务端攒批，
  高频小写入不产生海量小 part；失败不阻塞业务（仅 `console.error`）。
- **查询**全部走参数化 SQL（`{name:Type}` 占位符），无字符串拼接注入风险。
- `details` 以 JSON 文本存于 `String` 列，应用层负责 stringify / parse。
- `_time` 为 `DateTime64(3, 'UTC')`，应用层写入朴素 UTC 串、读取还原为 ISO。
