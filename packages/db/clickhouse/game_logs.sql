-- PlayKit 请求/游戏日志表（自有 ClickHouse 实例，替代 Axiom）
--
-- 由 packages/db/src/operations/logs.ts 写入与查询：
--   写入：apps/api、apps/dashboard、apps/player（createLog → insertEvents，async insert）
--   查询：apps/admin（getLogs / getLogsCount / getLogsByBilledTo）
--
-- 在目标数据库（CLICKHOUSE_DATABASE，例如 playkit_logs）中执行一次即可。
-- 表名需与 CLICKHOUSE_LOGS_TABLE 一致（默认 game_logs）。
-- 推荐用专用库而非 default：
--   CREATE DATABASE IF NOT EXISTS playkit_logs;
-- 然后带 ?database=playkit_logs（或 --database playkit_logs）执行下面的建表语句，
-- 表会建在 playkit_logs 里（语句本身不写死库名，跟随连接所选库）。

CREATE TABLE IF NOT EXISTS game_logs
(
    id            String,
    action        LowCardinality(String),
    user_id       String,
    game_id       String,
    details       String,                       -- JSON 文本（应用层 JSON.stringify / parse）
    ip_address    String,
    user_agent    String,
    billed_to     String,
    billing_mode  LowCardinality(String),
    sdk_type      LowCardinality(String),
    sdk_version   LowCardinality(String),
    _time         DateTime64(3, 'UTC')
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(_time)
ORDER BY (game_id, _time)
TTL toDateTime(_time) + INTERVAL 90 DAY        -- 保留期，按需调整
SETTINGS index_granularity = 8192;

-- 可选：若 admin 常按 user_id / action 过滤，可加跳数索引加速：
-- ALTER TABLE game_logs ADD INDEX idx_user_id user_id TYPE bloom_filter GRANULARITY 4;
-- ALTER TABLE game_logs ADD INDEX idx_action  action  TYPE set(0)        GRANULARITY 4;
