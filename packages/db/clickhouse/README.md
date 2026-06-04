# ClickHouse 日志后端

PlayKit 的请求/游戏日志由自有 ClickHouse 实例承载（替代 Axiom）。适配层在
`packages/db/src/clickhouse.ts`，读写函数在 `packages/db/src/operations/logs.ts`。

## 一次性建表

在目标数据库执行 [`game_logs.sql`](./game_logs.sql)：

```bash
clickhouse-client --host <host> --database <db> < game_logs.sql
# 或经 HTTPS：
curl -sS "$CLICKHOUSE_URL/?database=$CLICKHOUSE_DATABASE" \
  --user "$CLICKHOUSE_USER:$CLICKHOUSE_PASSWORD" \
  --data-binary @game_logs.sql
```

## 环境变量

下列变量需配置在**所有读写日志的项目**上：写入侧 `apps/api`、`apps/dashboard`、
`apps/player`，读取侧 `apps/admin`。`CLICKHOUSE_URL` + `CLICKHOUSE_DATABASE` 两者
缺一，则日志读写整体被安全地禁用（`isClickhouseConfigured()` 返回 false，写入跳过、
查询返回空）。

| 变量 | 必填 | 说明 |
| --- | --- | --- |
| `CLICKHOUSE_URL` | ✅ | 形如 `https://host:8443`（HTTP 接口，serverless 友好） |
| `CLICKHOUSE_DATABASE` | ✅ | 目标数据库名 |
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
