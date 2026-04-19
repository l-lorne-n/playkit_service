import { type SVGProps } from "react"

type IconProps = SVGProps<SVGSVGElement> & { className?: string }

// ─── PxHome ── 像素风格小房子 ───────────────────────────────────
export function PxHome({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 屋顶尖 */}
      <rect x="4" y="0" width="1" height="1" />
      <rect x="3" y="1" width="3" height="1" />
      <rect x="2" y="2" width="5" height="1" />
      <rect x="1" y="3" width="7" height="1" />
      {/* 墙壁 */}
      <rect x="2" y="4" width="1" height="4" />
      <rect x="6" y="4" width="1" height="4" />
      <rect x="2" y="4" width="5" height="1" />
      {/* 窗户 */}
      <rect x="3" y="5" width="1" height="1" />
      <rect x="5" y="5" width="1" height="1" />
      {/* 门 */}
      <rect x="4" y="6" width="1" height="2" />
      {/* 地基 */}
      <rect x="1" y="8" width="7" height="1" />
      {/* 烟囱 */}
      <rect x="6" y="1" width="1" height="2" />
    </svg>
  )
}

// ─── PxSparkles ── 像素风格魔法星星/火花 ────────────────────────
export function PxSparkles({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 大星星 - 中心 (3,3) */}
      <rect x="3" y="0" width="1" height="1" />
      <rect x="3" y="1" width="1" height="1" />
      <rect x="1" y="3" width="1" height="1" />
      <rect x="2" y="2" width="3" height="1" />
      <rect x="2" y="3" width="3" height="1" />
      <rect x="2" y="4" width="3" height="1" />
      <rect x="5" y="3" width="1" height="1" />
      <rect x="3" y="5" width="1" height="1" />
      <rect x="3" y="6" width="1" height="1" />
      {/* 小星星 - 右上 */}
      <rect x="7" y="0" width="1" height="1" />
      <rect x="6" y="1" width="3" height="1" />
      <rect x="7" y="2" width="1" height="1" />
      {/* 散落的火花点 */}
      <rect x="7" y="6" width="1" height="1" />
      <rect x="1" y="7" width="1" height="1" />
      <rect x="5" y="8" width="1" height="1" />
    </svg>
  )
}

// ─── PxKey ── 像素风格钥匙 ──────────────────────────────────────
export function PxKey({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 钥匙头 - 圆环 */}
      <rect x="5" y="0" width="2" height="1" />
      <rect x="4" y="1" width="1" height="1" />
      <rect x="7" y="1" width="1" height="1" />
      <rect x="4" y="2" width="1" height="1" />
      <rect x="7" y="2" width="1" height="1" />
      <rect x="5" y="3" width="2" height="1" />
      {/* 钥匙柄 */}
      <rect x="4" y="3" width="1" height="1" />
      <rect x="3" y="4" width="1" height="1" />
      <rect x="2" y="5" width="1" height="1" />
      <rect x="1" y="6" width="1" height="1" />
      <rect x="1" y="7" width="1" height="1" />
      {/* 钥匙齿 */}
      <rect x="0" y="8" width="3" height="1" />
      <rect x="0" y="7" width="1" height="1" />
    </svg>
  )
}

// ─── PxShield ── 像素风格盾牌 ───────────────────────────────────
export function PxShield({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 盾牌轮廓 */}
      <rect x="2" y="0" width="5" height="1" />
      <rect x="1" y="1" width="7" height="1" />
      <rect x="1" y="2" width="7" height="1" />
      <rect x="1" y="3" width="7" height="1" />
      <rect x="2" y="4" width="5" height="1" />
      <rect x="2" y="5" width="5" height="1" />
      <rect x="3" y="6" width="3" height="1" />
      <rect x="4" y="7" width="1" height="1" />
    </svg>
  )
}

// ─── PxBell ── 像素风格铃铛 ─────────────────────────────────────
export function PxBell({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 铃铛顶部小圆点 */}
      <rect x="4" y="0" width="1" height="1" />
      {/* 铃铛身体 */}
      <rect x="3" y="1" width="3" height="1" />
      <rect x="2" y="2" width="5" height="1" />
      <rect x="2" y="3" width="5" height="1" />
      <rect x="2" y="4" width="5" height="1" />
      <rect x="1" y="5" width="7" height="1" />
      {/* 铃铛底边 */}
      <rect x="0" y="6" width="9" height="1" />
      {/* 铃舌 */}
      <rect x="4" y="8" width="1" height="1" />
    </svg>
  )
}

// ─── PxChart ── 像素风格柱状图 ──────────────────────────────────
export function PxChart({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* Y 轴 */}
      <rect x="1" y="0" width="1" height="8" />
      {/* X 轴 */}
      <rect x="1" y="8" width="7" height="1" />
      {/* 柱子1 */}
      <rect x="3" y="5" width="1" height="3" />
      {/* 柱子2 */}
      <rect x="5" y="2" width="1" height="6" />
      {/* 柱子3 */}
      <rect x="7" y="4" width="1" height="4" />
    </svg>
  )
}

// ─── PxPackage ── 像素风格包裹/礼物盒 ──────────────────────────
export function PxPackage({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 蝴蝶结 */}
      <rect x="3" y="0" width="3" height="1" />
      <rect x="2" y="1" width="2" height="1" />
      <rect x="5" y="1" width="2" height="1" />
      {/* 盒盖 */}
      <rect x="1" y="2" width="3" height="1" />
      <rect x="5" y="2" width="3" height="1" />
      <rect x="1" y="3" width="7" height="1" />
      {/* 盒身 */}
      <rect x="1" y="4" width="3" height="1" />
      <rect x="5" y="4" width="3" height="1" />
      <rect x="1" y="5" width="3" height="1" />
      <rect x="5" y="5" width="3" height="1" />
      <rect x="1" y="6" width="3" height="1" />
      <rect x="5" y="6" width="3" height="1" />
      <rect x="1" y="7" width="7" height="1" />
      {/* 竖条丝带 */}
      <rect x="4" y="2" width="1" height="6" />
    </svg>
  )
}

// ─── PxScroll ── 像素风格卷轴 ───────────────────────────────────
export function PxScroll({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 顶部卷轴头 */}
      <rect x="2" y="0" width="6" height="1" />
      <rect x="1" y="1" width="7" height="1" />
      {/* 卷轴纸面边框 */}
      <rect x="2" y="2" width="1" height="4" />
      <rect x="7" y="2" width="1" height="4" />
      {/* 文字行 */}
      <rect x="3" y="2" width="4" height="1" />
      <rect x="3" y="4" width="3" height="1" />
      {/* 底部卷轴头 */}
      <rect x="1" y="6" width="7" height="1" />
      <rect x="0" y="7" width="8" height="1" />
    </svg>
  )
}

// ─── PxGift ── 像素风格礼物 ────────────────────────────────────
export function PxGift({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 蝴蝶结 - 左 */}
      <rect x="2" y="0" width="1" height="1" />
      <rect x="3" y="1" width="1" height="1" />
      {/* 蝴蝶结 - 右 */}
      <rect x="6" y="0" width="1" height="1" />
      <rect x="5" y="1" width="1" height="1" />
      {/* 蝴蝶结 - 中心 */}
      <rect x="4" y="1" width="1" height="1" />
      {/* 盖子 */}
      <rect x="1" y="2" width="3" height="1" />
      <rect x="5" y="2" width="3" height="1" />
      <rect x="1" y="3" width="7" height="1" />
      {/* 盒身 */}
      <rect x="1" y="4" width="3" height="1" />
      <rect x="5" y="4" width="3" height="1" />
      <rect x="1" y="5" width="3" height="1" />
      <rect x="5" y="5" width="3" height="1" />
      <rect x="1" y="6" width="3" height="1" />
      <rect x="5" y="6" width="3" height="1" />
      <rect x="1" y="7" width="7" height="1" />
      {/* 中间丝带 */}
      <rect x="4" y="2" width="1" height="6" />
    </svg>
  )
}

// ─── PxActivity ── 像素风格心电图 ──────────────────────────────
export function PxActivity({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 心电图脉搏线 */}
      <rect x="0" y="4" width="2" height="1" />
      <rect x="2" y="3" width="1" height="1" />
      <rect x="3" y="1" width="1" height="2" />
      <rect x="4" y="0" width="1" height="1" />
      <rect x="4" y="2" width="1" height="2" />
      <rect x="5" y="4" width="1" height="3" />
      <rect x="6" y="5" width="1" height="1" />
      <rect x="6" y="3" width="1" height="1" />
      <rect x="7" y="4" width="2" height="1" />
    </svg>
  )
}

// ─── PxCode ── 像素风格代码符号 </> ────────────────────────────
export function PxCode({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 左尖括号 < */}
      <rect x="2" y="2" width="1" height="1" />
      <rect x="1" y="3" width="1" height="1" />
      <rect x="0" y="4" width="1" height="1" />
      <rect x="1" y="5" width="1" height="1" />
      <rect x="2" y="6" width="1" height="1" />
      {/* 斜杠 / */}
      <rect x="5" y="1" width="1" height="1" />
      <rect x="4" y="3" width="1" height="1" />
      <rect x="4" y="4" width="1" height="1" />
      <rect x="3" y="6" width="1" height="1" />
      <rect x="3" y="7" width="1" height="1" />
      {/* 右尖括号 > */}
      <rect x="6" y="2" width="1" height="1" />
      <rect x="7" y="3" width="1" height="1" />
      <rect x="8" y="4" width="1" height="1" />
      <rect x="7" y="5" width="1" height="1" />
      <rect x="6" y="6" width="1" height="1" />
    </svg>
  )
}

// ─── PxLifebuoy ── 像素风格救生圈 ──────────────────────────────
export function PxLifebuoy({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 外圈 - 顶部 */}
      <rect x="3" y="0" width="3" height="1" />
      {/* 外圈 - 左右上 */}
      <rect x="1" y="1" width="1" height="1" />
      <rect x="7" y="1" width="1" height="1" />
      {/* 外圈 - 左右 */}
      <rect x="0" y="3" width="1" height="3" />
      <rect x="8" y="3" width="1" height="3" />
      {/* 外圈 - 左右下 */}
      <rect x="1" y="7" width="1" height="1" />
      <rect x="7" y="7" width="1" height="1" />
      {/* 外圈 - 底部 */}
      <rect x="3" y="8" width="3" height="1" />
      {/* 十字条纹 - 上 */}
      <rect x="4" y="1" width="1" height="2" />
      {/* 十字条纹 - 下 */}
      <rect x="4" y="6" width="1" height="2" />
      {/* 十字条纹 - 左 */}
      <rect x="1" y="4" width="2" height="1" />
      {/* 十字条纹 - 右 */}
      <rect x="6" y="4" width="2" height="1" />
      {/* 内圈 */}
      <rect x="4" y="3" width="1" height="1" />
      <rect x="3" y="4" width="1" height="1" />
      <rect x="5" y="4" width="1" height="1" />
      <rect x="4" y="5" width="1" height="1" />
    </svg>
  )
}

// ─── PxWallet ── 像素风格钱包 ───────────────────────────────────
export function PxWallet({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 钱包翻盖 */}
      <rect x="1" y="1" width="6" height="1" />
      {/* 钱包主体 */}
      <rect x="1" y="2" width="7" height="1" />
      <rect x="1" y="3" width="1" height="4" />
      <rect x="1" y="7" width="7" height="1" />
      {/* 钱包口袋 */}
      <rect x="5" y="3" width="3" height="1" />
      <rect x="5" y="4" width="1" height="2" />
      <rect x="7" y="4" width="1" height="2" />
      <rect x="5" y="6" width="3" height="1" />
      {/* 扣子 */}
      <rect x="7" y="5" width="1" height="1" />
      {/* 上下边 */}
      <rect x="2" y="3" width="3" height="1" />
    </svg>
  )
}

// ─── PxBuilding ── 像素风格城堡/建筑 ───────────────────────────
export function PxBuilding({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 城垛 */}
      <rect x="1" y="0" width="1" height="1" />
      <rect x="3" y="0" width="1" height="1" />
      <rect x="5" y="0" width="1" height="1" />
      <rect x="7" y="0" width="1" height="1" />
      {/* 城墙顶 */}
      <rect x="1" y="1" width="7" height="1" />
      {/* 塔身 */}
      <rect x="1" y="2" width="7" height="1" />
      {/* 窗户层 */}
      <rect x="1" y="3" width="1" height="1" />
      <rect x="3" y="3" width="1" height="1" />
      <rect x="5" y="3" width="1" height="1" />
      <rect x="7" y="3" width="1" height="1" />
      <rect x="1" y="4" width="1" height="1" />
      <rect x="7" y="4" width="1" height="1" />
      <rect x="1" y="5" width="3" height="1" />
      <rect x="5" y="5" width="3" height="1" />
      <rect x="1" y="6" width="3" height="1" />
      <rect x="5" y="6" width="3" height="1" />
      {/* 城门 */}
      <rect x="4" y="5" width="1" height="2" />
      {/* 地基 */}
      <rect x="0" y="7" width="9" height="1" />
    </svg>
  )
}

// ─── PxSettings ── 像素风格齿轮 ────────────────────────────────
export function PxSettings({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 上齿 */}
      <rect x="3" y="0" width="3" height="1" />
      {/* 齿轮顶部 */}
      <rect x="2" y="1" width="5" height="1" />
      {/* 左齿 */}
      <rect x="0" y="2" width="2" height="1" />
      <rect x="0" y="3" width="1" height="1" />
      <rect x="0" y="5" width="1" height="1" />
      <rect x="0" y="6" width="2" height="1" />
      {/* 右齿 */}
      <rect x="7" y="2" width="2" height="1" />
      <rect x="8" y="3" width="1" height="1" />
      <rect x="8" y="5" width="1" height="1" />
      <rect x="7" y="6" width="2" height="1" />
      {/* 齿轮主体 - 外环 */}
      <rect x="2" y="2" width="5" height="1" />
      <rect x="1" y="3" width="2" height="1" />
      <rect x="6" y="3" width="2" height="1" />
      <rect x="1" y="4" width="1" height="1" />
      <rect x="7" y="4" width="1" height="1" />
      <rect x="1" y="5" width="2" height="1" />
      <rect x="6" y="5" width="2" height="1" />
      <rect x="2" y="6" width="5" height="1" />
      {/* 中心孔 */}
      <rect x="4" y="4" width="1" height="1" />
      {/* 下齿 */}
      <rect x="2" y="7" width="5" height="1" />
      <rect x="3" y="8" width="3" height="1" />
    </svg>
  )
}

// ─── PxWorkflow ── 像素风格流程/分支 ──────────────────────────────
export function PxWorkflow({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 起点节点 */}
      <rect x="1" y="0" width="2" height="2" />
      {/* 连接线 - 下 */}
      <rect x="2" y="2" width="1" height="1" />
      {/* 分支节点 */}
      <rect x="1" y="3" width="3" height="1" />
      {/* 左分支线 */}
      <rect x="1" y="4" width="1" height="1" />
      {/* 右分支线 */}
      <rect x="3" y="4" width="1" height="1" />
      <rect x="4" y="4" width="1" height="1" />
      {/* 左终点节点 */}
      <rect x="0" y="5" width="2" height="2" />
      {/* 右终点节点 */}
      <rect x="5" y="5" width="2" height="2" />
      {/* 右连线 */}
      <rect x="5" y="4" width="1" height="1" />
    </svg>
  )
}

// ─── PxDatabase ── 像素风格数据库/圆柱体 ──────────────────────────
export function PxDatabase({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 顶部椭圆 */}
      <rect x="2" y="0" width="5" height="1" />
      <rect x="1" y="1" width="7" height="1" />
      <rect x="2" y="2" width="5" height="1" />
      {/* 柱体 */}
      <rect x="1" y="3" width="1" height="3" />
      <rect x="7" y="3" width="1" height="3" />
      {/* 中间分隔线 */}
      <rect x="2" y="4" width="5" height="1" />
      {/* 底部椭圆 */}
      <rect x="2" y="6" width="5" height="1" />
      <rect x="1" y="7" width="7" height="1" />
      <rect x="2" y="8" width="5" height="1" />
    </svg>
  )
}

// ─── PxGauge ── 像素风格仪表盘 ─────────────────────────────────
export function PxGauge({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 外弧顶部 */}
      <rect x="3" y="0" width="3" height="1" />
      <rect x="1" y="1" width="2" height="1" />
      <rect x="6" y="1" width="2" height="1" />
      {/* 左右弧 */}
      <rect x="0" y="2" width="1" height="3" />
      <rect x="8" y="2" width="1" height="3" />
      {/* 底部 */}
      <rect x="0" y="5" width="9" height="1" />
      {/* 指针 */}
      <rect x="4" y="4" width="1" height="1" />
      <rect x="5" y="3" width="1" height="1" />
      <rect x="6" y="2" width="1" height="1" />
      {/* 中心点 */}
      <rect x="4" y="5" width="1" height="1" />
      {/* 刻度 */}
      <rect x="1" y="4" width="1" height="1" />
      <rect x="4" y="1" width="1" height="1" />
      <rect x="7" y="4" width="1" height="1" />
    </svg>
  )
}

// ─── PxGamepad ── 像素风格游戏手柄 ─────────────────────────────
export function PxGamepad({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 手柄主体 */}
      <rect x="2" y="2" width="5" height="1" />
      <rect x="1" y="3" width="7" height="1" />
      <rect x="1" y="4" width="7" height="1" />
      <rect x="0" y="5" width="9" height="1" />
      <rect x="0" y="6" width="3" height="1" />
      <rect x="6" y="6" width="3" height="1" />
      <rect x="0" y="7" width="2" height="1" />
      <rect x="7" y="7" width="2" height="1" />
      {/* 十字键 - 横 */}
      <rect x="1" y="4" width="3" height="1" />
      {/* 十字键 - 竖 */}
      <rect x="2" y="3" width="1" height="3" />
      {/* 按钮 A B */}
      <rect x="6" y="3" width="1" height="1" />
      <rect x="7" y="4" width="1" height="1" />
      {/* 中间按钮 */}
      <rect x="4" y="5" width="1" height="1" />
    </svg>
  )
}

// ─── PxStore ── 像素风格商店橱窗 ──────────────────────────────────
export function PxStore({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9" fill="currentColor" className={className} {...props}>
      {/* 遮阳棚 */}
      <rect x="1" y="0" width="7" height="1" />
      <rect x="1" y="1" width="2" height="1" />
      <rect x="4" y="1" width="1" height="1" />
      <rect x="6" y="1" width="2" height="1" />
      {/* 店面墙壁 */}
      <rect x="1" y="2" width="1" height="5" />
      <rect x="7" y="2" width="1" height="5" />
      {/* 橱窗 */}
      <rect x="2" y="3" width="2" height="2" />
      {/* 门 */}
      <rect x="5" y="4" width="2" height="3" />
      {/* 地基 */}
      <rect x="1" y="7" width="7" height="1" />
    </svg>
  )
}
