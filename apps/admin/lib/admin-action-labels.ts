// Shared friendly labels for admin_actions audit records.
//
// Single source of truth for action_type / target_type display strings, used by
// both the logs audit viewer (table + filter dropdown) and the overview
// dashboard's recent-activity panel. Add a new label here whenever a new
// createAdminAction(...) action type is introduced.

export const ADMIN_ACTION_LABELS: Record<string, string> = {
  user_role_update: "修改用户角色",
  user_ban: "封禁用户",
  user_unban: "解封用户",
  wallet_adjust: "调整钱包",
  wallet_activate: "激活钱包",
  wallet_suspend: "停用钱包",
  game_suspend: "暂停游戏",
  game_unsuspend: "恢复游戏",
  game_delete: "删除游戏",
  game_discount_update: "更新折扣",
  game_transfer: "转移游戏",
  user_wallet_adjust: "调整用户余额",
  user_wallet_status: "用户钱包启停",
  org_wallet_adjust: "调整组织余额",
  org_overdraft_update: "更新透支额度",
  registered_client_create: "创建注册客户端",
  registered_client_update: "更新注册客户端",
  registered_client_delete: "删除注册客户端",
  registered_client_regenerate_secret: "重置客户端密钥",
  sdk_version_create: "创建 SDK 版本",
  sdk_version_update: "更新 SDK 版本",
  sdk_version_delete: "删除 SDK 版本",
  sdk_version_publish: "发布 SDK 版本",
  sdk_version_republish: "重新发布 SDK 版本",
  sdk_version_deprecate: "弃用 SDK 版本",
  sdk_version_set_recommended: "设为推荐版本",
  sdk_version_unset_recommended: "取消推荐版本",
  notification_create: "创建通知",
  notification_update: "更新通知",
  notification_delete: "删除通知",
  notification_toggle: "切换通知状态",
  recharge_promotion_create: "创建充值活动",
  recharge_promotion_update: "更新充值活动",
  recharge_promotion_delete: "删除充值活动",
  recharge_promotion_toggle: "切换充值活动",
  gift_type_create: "创建礼物类型",
  gift_type_update: "更新礼物类型",
  gift_type_disable: "禁用礼物类型",
  gift_type_delete: "删除礼物类型",
  gift_code_create: "创建礼品码",
  gift_code_deactivate: "停用礼品码",
  ticket_category_create: "创建工单分类",
  ticket_category_create_defaults: "创建默认工单分类",
  ticket_category_update: "更新工单分类",
  ticket_category_disable: "禁用工单分类",
  ticket_category_delete: "删除工单分类",
  ticket_assign: "指派工单",
  provider_health_reset: "重置 Provider 健康",
  simulation_enable: "开启故障模拟",
  simulation_disable: "关闭故障模拟",
  simulation_clear_all: "清除全部模拟",
  failover_config_update: "更新故障转移配置",
  model_reroute_create: "创建重路由",
  model_reroute_update: "更新重路由",
  model_reroute_delete: "删除重路由",
  model_reroute_toggle: "切换重路由状态",
  model_reroute_activate: "启用重路由",
  model_reroute_deactivate: "停用重路由",
  failover_circuit_breaker_update: "更新熔断配置",
  failover_circuit_reset: "重置单个熔断",
  failover_circuit_reset_all: "重置全部熔断",
  failover_global_last_resort_toggle: "切换全局兜底",
  failover_global_last_resort_set: "设置兜底模型",
  logs_view: "查看日志",
}

export const TARGET_TYPE_LABELS: Record<string, string> = {
  user: "用户",
  game: "游戏",
  wallet: "钱包",
  organization: "组织",
  registered_client: "注册客户端",
  sdk_version: "SDK 版本",
  notification: "通知",
  recharge_promotion: "充值活动",
  gift_type: "礼物类型",
  gift_code: "礼品码",
  ticket_category: "工单分类",
  ticket: "工单",
  model_template: "模型模板",
  model_group: "模型分组",
  simulation: "故障模拟",
  model_reroute: "重路由",
  failover_config: "熔断配置",
  failover_circuit: "熔断状态",
  logs: "日志",
}

/** Friendly label for an action_type, falling back to the raw value. */
export const actionLabel = (type: string): string =>
  ADMIN_ACTION_LABELS[type] ?? type

/** Friendly label for a target_type, falling back to the raw value. */
export const targetLabel = (type: string): string =>
  TARGET_TYPE_LABELS[type] ?? type
