import { type SVGProps } from "react"

type IconProps = SVGProps<SVGSVGElement> & { className?: string }

// ─── PxHome ── 像素风格小房子 ───────────────────────────────────
export function PxHome({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 屋顶尖 */}
      <rect x="7" y="1" width="2" height="1" />
      <rect x="6" y="2" width="4" height="1" />
      <rect x="5" y="3" width="6" height="1" />
      <rect x="4" y="4" width="8" height="1" />
      <rect x="3" y="5" width="10" height="1" />
      <rect x="2" y="6" width="12" height="1" />
      {/* 墙壁 */}
      <rect x="3" y="7" width="10" height="1" />
      <rect x="3" y="8" width="3" height="1" />
      <rect x="10" y="8" width="3" height="1" />
      <rect x="3" y="9" width="3" height="1" />
      <rect x="10" y="9" width="3" height="1" />
      <rect x="3" y="10" width="3" height="1" />
      <rect x="10" y="10" width="3" height="1" />
      <rect x="3" y="11" width="3" height="1" />
      <rect x="10" y="11" width="3" height="1" />
      <rect x="3" y="12" width="3" height="1" />
      <rect x="10" y="12" width="3" height="1" />
      <rect x="3" y="13" width="10" height="1" />
      {/* 门 */}
      <rect x="7" y="10" width="2" height="4" />
      {/* 窗户 */}
      <rect x="4" y="9" width="2" height="2" />
      <rect x="10" y="9" width="2" height="2" />
      {/* 烟囱 */}
      <rect x="10" y="2" width="2" height="1" />
      <rect x="10" y="3" width="2" height="1" />
    </svg>
  )
}

// ─── PxSparkles ── 像素风格魔法星星/火花 ────────────────────────
export function PxSparkles({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 大星星 - 中心 (5,5) */}
      <rect x="5" y="1" width="1" height="1" />
      <rect x="5" y="2" width="1" height="1" />
      <rect x="5" y="3" width="1" height="1" />
      <rect x="4" y="4" width="3" height="1" />
      <rect x="3" y="5" width="5" height="1" />
      <rect x="1" y="5" width="1" height="1" />
      <rect x="9" y="5" width="1" height="1" />
      <rect x="4" y="6" width="3" height="1" />
      <rect x="5" y="7" width="1" height="1" />
      <rect x="5" y="8" width="1" height="1" />
      <rect x="5" y="9" width="1" height="1" />
      {/* 小星星 - 右上 (12,2) */}
      <rect x="12" y="0" width="1" height="1" />
      <rect x="11" y="1" width="3" height="1" />
      <rect x="12" y="2" width="1" height="1" />
      {/* 小星星 - 右下 (11,11) */}
      <rect x="11" y="9" width="1" height="1" />
      <rect x="10" y="10" width="3" height="1" />
      <rect x="11" y="11" width="1" height="1" />
      <rect x="11" y="12" width="1" height="1" />
      <rect x="9" y="10" width="1" height="1" />
      <rect x="13" y="10" width="1" height="1" />
      {/* 散落的火花点 */}
      <rect x="14" y="5" width="1" height="1" />
      <rect x="2" y="12" width="1" height="1" />
      <rect x="8" y="13" width="1" height="1" />
    </svg>
  )
}

// ─── PxKey ── 像素风格钥匙 ──────────────────────────────────────
export function PxKey({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 钥匙头 - 圆环 */}
      <rect x="9" y="1" width="4" height="1" />
      <rect x="8" y="2" width="1" height="1" />
      <rect x="12" y="2" width="2" height="1" />
      <rect x="8" y="3" width="1" height="1" />
      <rect x="10" y="3" width="2" height="1" />
      <rect x="13" y="3" width="1" height="1" />
      <rect x="8" y="4" width="1" height="1" />
      <rect x="10" y="4" width="2" height="1" />
      <rect x="13" y="4" width="1" height="1" />
      <rect x="8" y="5" width="1" height="1" />
      <rect x="13" y="5" width="1" height="1" />
      <rect x="9" y="6" width="4" height="1" />
      {/* 钥匙柄 */}
      <rect x="7" y="5" width="2" height="1" />
      <rect x="6" y="6" width="2" height="1" />
      <rect x="5" y="7" width="2" height="1" />
      <rect x="4" y="8" width="2" height="1" />
      <rect x="3" y="9" width="2" height="1" />
      <rect x="2" y="10" width="2" height="1" />
      <rect x="1" y="11" width="2" height="1" />
      <rect x="1" y="12" width="2" height="1" />
      {/* 钥匙齿 */}
      <rect x="1" y="13" width="4" height="1" />
      <rect x="1" y="14" width="1" height="1" />
      <rect x="3" y="14" width="1" height="1" />
    </svg>
  )
}

// ─── PxShield ── 像素风格盾牌 ───────────────────────────────────
export function PxShield({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 盾牌轮廓 */}
      <rect x="3" y="1" width="10" height="1" />
      <rect x="2" y="2" width="12" height="1" />
      <rect x="2" y="3" width="12" height="1" />
      <rect x="2" y="4" width="12" height="1" />
      <rect x="2" y="5" width="12" height="1" />
      <rect x="2" y="6" width="12" height="1" />
      <rect x="3" y="7" width="10" height="1" />
      <rect x="3" y="8" width="10" height="1" />
      <rect x="4" y="9" width="8" height="1" />
      <rect x="4" y="10" width="8" height="1" />
      <rect x="5" y="11" width="6" height="1" />
      <rect x="6" y="12" width="4" height="1" />
      <rect x="7" y="13" width="2" height="1" />
      {/* 盾牌上的十字标记 (镂空效果 - 用背景色不可行，改用实心盾牌+小标记) */}
      {/* 盾牌中心星标 */}
    </svg>
  )
}

// ─── PxBell ── 像素风格铃铛 ─────────────────────────────────────
export function PxBell({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 铃铛顶部小圆点 */}
      <rect x="7" y="1" width="2" height="1" />
      {/* 铃铛顶部 */}
      <rect x="6" y="2" width="4" height="1" />
      <rect x="5" y="3" width="6" height="1" />
      <rect x="4" y="4" width="8" height="1" />
      <rect x="4" y="5" width="8" height="1" />
      <rect x="4" y="6" width="8" height="1" />
      <rect x="4" y="7" width="8" height="1" />
      <rect x="3" y="8" width="10" height="1" />
      <rect x="3" y="9" width="10" height="1" />
      <rect x="2" y="10" width="12" height="1" />
      {/* 铃铛底边 */}
      <rect x="1" y="11" width="14" height="1" />
      {/* 铃舌 */}
      <rect x="7" y="13" width="2" height="1" />
      <rect x="6" y="14" width="4" height="1" />
    </svg>
  )
}

// ─── PxChart ── 像素风格柱状图 ──────────────────────────────────
export function PxChart({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* Y 轴 */}
      <rect x="1" y="1" width="1" height="13" />
      {/* X 轴 */}
      <rect x="1" y="14" width="14" height="1" />
      {/* 柱子1 */}
      <rect x="3" y="10" width="2" height="4" />
      {/* 柱子2 */}
      <rect x="6" y="6" width="2" height="8" />
      {/* 柱子3 */}
      <rect x="9" y="3" width="2" height="11" />
      {/* 柱子4 */}
      <rect x="12" y="7" width="2" height="7" />
    </svg>
  )
}

// ─── PxPackage ── 像素风格包裹/礼物盒 ──────────────────────────
export function PxPackage({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 蝴蝶结 */}
      <rect x="6" y="1" width="4" height="1" />
      <rect x="5" y="2" width="2" height="1" />
      <rect x="9" y="2" width="2" height="1" />
      <rect x="4" y="3" width="2" height="1" />
      <rect x="10" y="3" width="2" height="1" />
      {/* 盒盖 */}
      <rect x="2" y="4" width="12" height="1" />
      <rect x="2" y="5" width="5" height="1" />
      <rect x="9" y="5" width="5" height="1" />
      <rect x="2" y="6" width="12" height="1" />
      {/* 盒身 */}
      <rect x="3" y="7" width="4" height="1" />
      <rect x="9" y="7" width="4" height="1" />
      <rect x="3" y="8" width="4" height="1" />
      <rect x="9" y="8" width="4" height="1" />
      <rect x="3" y="9" width="4" height="1" />
      <rect x="9" y="9" width="4" height="1" />
      <rect x="3" y="10" width="4" height="1" />
      <rect x="9" y="10" width="4" height="1" />
      <rect x="3" y="11" width="4" height="1" />
      <rect x="9" y="11" width="4" height="1" />
      <rect x="3" y="12" width="4" height="1" />
      <rect x="9" y="12" width="4" height="1" />
      <rect x="3" y="13" width="10" height="1" />
      {/* 竖条丝带 */}
      <rect x="7" y="4" width="2" height="10" />
    </svg>
  )
}

// ─── PxScroll ── 像素风格卷轴 ───────────────────────────────────
export function PxScroll({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 顶部卷轴头 */}
      <rect x="3" y="1" width="11" height="1" />
      <rect x="2" y="2" width="12" height="1" />
      <rect x="3" y="3" width="11" height="1" />
      {/* 卷轴纸面 */}
      <rect x="3" y="4" width="1" height="1" />
      <rect x="3" y="5" width="1" height="1" />
      <rect x="3" y="6" width="1" height="1" />
      <rect x="3" y="7" width="1" height="1" />
      <rect x="3" y="8" width="1" height="1" />
      <rect x="3" y="9" width="1" height="1" />
      <rect x="3" y="10" width="1" height="1" />
      <rect x="3" y="11" width="1" height="1" />
      <rect x="12" y="4" width="1" height="8" />
      {/* 文字行 */}
      <rect x="5" y="5" width="6" height="1" />
      <rect x="5" y="7" width="5" height="1" />
      <rect x="5" y="9" width="6" height="1" />
      {/* 底部卷轴头 */}
      <rect x="2" y="12" width="11" height="1" />
      <rect x="1" y="13" width="12" height="1" />
      <rect x="2" y="14" width="11" height="1" />
    </svg>
  )
}

// ─── PxGift ── 像素风格礼物 ────────────────────────────────────
export function PxGift({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 蝴蝶结 - 左 */}
      <rect x="4" y="1" width="1" height="1" />
      <rect x="5" y="2" width="1" height="1" />
      <rect x="6" y="3" width="1" height="1" />
      {/* 蝴蝶结 - 右 */}
      <rect x="11" y="1" width="1" height="1" />
      <rect x="10" y="2" width="1" height="1" />
      <rect x="9" y="3" width="1" height="1" />
      {/* 蝴蝶结 - 中心 */}
      <rect x="7" y="2" width="2" height="2" />
      {/* 盖子 */}
      <rect x="1" y="4" width="14" height="1" />
      <rect x="1" y="5" width="6" height="1" />
      <rect x="9" y="5" width="6" height="1" />
      <rect x="1" y="6" width="14" height="1" />
      {/* 盒身 - 左半 */}
      <rect x="2" y="7" width="5" height="7" />
      {/* 盒身 - 右半 */}
      <rect x="9" y="7" width="5" height="7" />
      {/* 中间丝带 */}
      <rect x="7" y="4" width="2" height="10" />
    </svg>
  )
}

// ─── PxActivity ── 像素风格心电图 ──────────────────────────────
export function PxActivity({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 心电图脉搏线 */}
      <rect x="0" y="8" width="3" height="1" />
      <rect x="3" y="7" width="1" height="1" />
      <rect x="4" y="6" width="1" height="1" />
      <rect x="5" y="4" width="1" height="1" />
      <rect x="5" y="5" width="1" height="1" />
      <rect x="6" y="2" width="1" height="2" />
      <rect x="7" y="1" width="1" height="1" />
      <rect x="7" y="2" width="1" height="1" />
      <rect x="8" y="3" width="1" height="2" />
      <rect x="9" y="5" width="1" height="3" />
      <rect x="9" y="8" width="1" height="3" />
      <rect x="10" y="11" width="1" height="2" />
      <rect x="11" y="10" width="1" height="1" />
      <rect x="11" y="8" width="1" height="2" />
      <rect x="12" y="7" width="1" height="1" />
      <rect x="13" y="8" width="3" height="1" />
    </svg>
  )
}

// ─── PxCode ── 像素风格代码符号 </> ────────────────────────────
export function PxCode({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 左尖括号 < */}
      <rect x="5" y="3" width="1" height="1" />
      <rect x="4" y="4" width="1" height="1" />
      <rect x="3" y="5" width="1" height="1" />
      <rect x="2" y="6" width="1" height="1" />
      <rect x="1" y="7" width="1" height="2" />
      <rect x="2" y="9" width="1" height="1" />
      <rect x="3" y="10" width="1" height="1" />
      <rect x="4" y="11" width="1" height="1" />
      <rect x="5" y="12" width="1" height="1" />
      {/* 斜杠 / */}
      <rect x="9" y="2" width="1" height="1" />
      <rect x="9" y="3" width="1" height="1" />
      <rect x="8" y="4" width="1" height="1" />
      <rect x="8" y="5" width="1" height="1" />
      <rect x="7" y="6" width="2" height="1" />
      <rect x="7" y="7" width="1" height="1" />
      <rect x="7" y="8" width="1" height="1" />
      <rect x="7" y="9" width="1" height="1" />
      <rect x="6" y="10" width="1" height="1" />
      <rect x="6" y="11" width="1" height="1" />
      <rect x="6" y="12" width="1" height="1" />
      {/* 右尖括号 > */}
      <rect x="10" y="3" width="1" height="1" />
      <rect x="11" y="4" width="1" height="1" />
      <rect x="12" y="5" width="1" height="1" />
      <rect x="13" y="6" width="1" height="1" />
      <rect x="14" y="7" width="1" height="2" />
      <rect x="13" y="9" width="1" height="1" />
      <rect x="12" y="10" width="1" height="1" />
      <rect x="11" y="11" width="1" height="1" />
      <rect x="10" y="12" width="1" height="1" />
    </svg>
  )
}

// ─── PxLifebuoy ── 像素风格救生圈 ──────────────────────────────
export function PxLifebuoy({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 外圈 - 顶部 */}
      <rect x="5" y="1" width="6" height="1" />
      <rect x="3" y="2" width="2" height="1" />
      <rect x="11" y="2" width="2" height="1" />
      {/* 外圈 - 左右 */}
      <rect x="2" y="3" width="1" height="2" />
      <rect x="13" y="3" width="1" height="2" />
      <rect x="1" y="5" width="1" height="6" />
      <rect x="14" y="5" width="1" height="6" />
      <rect x="2" y="11" width="1" height="2" />
      <rect x="13" y="11" width="1" height="2" />
      {/* 外圈 - 底部 */}
      <rect x="3" y="13" width="2" height="1" />
      <rect x="11" y="13" width="2" height="1" />
      <rect x="5" y="14" width="6" height="1" />
      {/* 内圈 */}
      <rect x="6" y="5" width="4" height="1" />
      <rect x="5" y="6" width="1" height="4" />
      <rect x="10" y="6" width="1" height="4" />
      <rect x="6" y="10" width="4" height="1" />
      {/* 十字条纹 - 上 */}
      <rect x="7" y="2" width="2" height="3" />
      {/* 十字条纹 - 下 */}
      <rect x="7" y="11" width="2" height="3" />
      {/* 十字条纹 - 左 */}
      <rect x="2" y="7" width="3" height="2" />
      {/* 十字条纹 - 右 */}
      <rect x="11" y="7" width="3" height="2" />
    </svg>
  )
}

// ─── PxWallet ── 像素风格钱包 ───────────────────────────────────
export function PxWallet({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 钱包翻盖 */}
      <rect x="2" y="2" width="10" height="1" />
      <rect x="2" y="3" width="12" height="1" />
      {/* 钱包主体 */}
      <rect x="1" y="4" width="13" height="1" />
      <rect x="1" y="5" width="1" height="8" />
      <rect x="14" y="5" width="1" height="1" />
      <rect x="1" y="13" width="14" height="1" />
      <rect x="14" y="11" width="1" height="2" />
      {/* 钱包口袋 */}
      <rect x="14" y="5" width="1" height="1" />
      <rect x="10" y="6" width="5" height="1" />
      <rect x="10" y="7" width="1" height="3" />
      <rect x="14" y="7" width="1" height="3" />
      <rect x="10" y="10" width="5" height="1" />
      <rect x="14" y="10" width="1" height="1" />
      {/* 扣子 */}
      <rect x="12" y="8" width="2" height="1" />
      {/* 底边 */}
      <rect x="2" y="5" width="8" height="1" />
      <rect x="2" y="12" width="12" height="1" />
    </svg>
  )
}

// ─── PxBuilding ── 像素风格城堡/建筑 ───────────────────────────
export function PxBuilding({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 城垛 */}
      <rect x="2" y="1" width="2" height="2" />
      <rect x="5" y="1" width="2" height="2" />
      <rect x="9" y="1" width="2" height="2" />
      <rect x="12" y="1" width="2" height="2" />
      {/* 城墙顶 */}
      <rect x="2" y="3" width="12" height="1" />
      {/* 塔身 */}
      <rect x="2" y="4" width="12" height="1" />
      <rect x="2" y="5" width="3" height="1" />
      <rect x="7" y="5" width="2" height="1" />
      <rect x="11" y="5" width="3" height="1" />
      <rect x="2" y="6" width="3" height="1" />
      <rect x="7" y="6" width="2" height="1" />
      <rect x="11" y="6" width="3" height="1" />
      <rect x="2" y="7" width="12" height="1" />
      <rect x="2" y="8" width="12" height="1" />
      {/* 窗户层 */}
      <rect x="2" y="9" width="2" height="1" />
      <rect x="6" y="9" width="1" height="1" />
      <rect x="9" y="9" width="1" height="1" />
      <rect x="12" y="9" width="2" height="1" />
      <rect x="2" y="10" width="2" height="1" />
      <rect x="6" y="10" width="1" height="1" />
      <rect x="9" y="10" width="1" height="1" />
      <rect x="12" y="10" width="2" height="1" />
      <rect x="2" y="11" width="12" height="1" />
      <rect x="2" y="12" width="5" height="1" />
      <rect x="9" y="12" width="5" height="1" />
      <rect x="2" y="13" width="5" height="1" />
      <rect x="9" y="13" width="5" height="1" />
      {/* 城门 */}
      <rect x="7" y="11" width="2" height="3" />
      {/* 地基 */}
      <rect x="1" y="14" width="14" height="1" />
    </svg>
  )
}

// ─── PxSettings ── 像素风格齿轮 ────────────────────────────────
export function PxSettings({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 上齿 */}
      <rect x="6" y="1" width="4" height="1" />
      {/* 右上齿 */}
      <rect x="12" y="3" width="1" height="2" />
      {/* 右下齿 */}
      <rect x="12" y="11" width="1" height="2" />
      {/* 下齿 */}
      <rect x="6" y="14" width="4" height="1" />
      {/* 左下齿 */}
      <rect x="3" y="11" width="1" height="2" />
      {/* 左上齿 */}
      <rect x="3" y="3" width="1" height="2" />
      {/* 齿轮主体 - 用 path 绘制带中心孔的齿轮 */}
      <path d="M5,2h6v1h-6z M4,3h8v1h-8z M4,4h8v1h-8z M3,5h3v1h-3z M10,5h3v1h-3z M2,6h2v1h-2z M5,6h2v1h-2z M9,6h2v1h-2z M12,6h2v1h-2z M2,7h2v1h-2z M5,7h1v1h-1z M10,7h1v1h-1z M12,7h2v1h-2z M2,8h2v1h-2z M5,8h1v1h-1z M10,8h1v1h-1z M12,8h2v1h-2z M2,9h2v1h-2z M5,9h2v1h-2z M9,9h2v1h-2z M12,9h2v1h-2z M3,10h3v1h-3z M10,10h3v1h-3z M4,11h8v1h-8z M4,12h8v1h-8z M5,13h6v1h-6z" />
    </svg>
  )
}

// ─── PxGamepad ── 像素风格游戏手柄 ─────────────────────────────
export function PxGamepad({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 手柄主体 */}
      <rect x="4" y="4" width="8" height="1" />
      <rect x="3" y="5" width="10" height="1" />
      <rect x="2" y="6" width="12" height="1" />
      <rect x="2" y="7" width="12" height="1" />
      <rect x="2" y="8" width="12" height="1" />
      <rect x="1" y="9" width="14" height="1" />
      <rect x="1" y="10" width="14" height="1" />
      <rect x="1" y="11" width="5" height="1" />
      <rect x="10" y="11" width="5" height="1" />
      <rect x="2" y="12" width="3" height="1" />
      <rect x="11" y="12" width="3" height="1" />
      {/* 十字键 - 横 */}
      <rect x="3" y="7" width="3" height="1" />
      {/* 十字键 - 竖 */}
      <rect x="4" y="6" width="1" height="3" />
      {/* 按钮 A B */}
      <rect x="11" y="6" width="1" height="1" />
      <rect x="12" y="7" width="1" height="1" />
      {/* 中间按钮 */}
      <rect x="7" y="8" width="2" height="1" />
    </svg>
  )
}

// ─── PxStore ── 像素风格商店橱窗 ──────────────────────────────────
export function PxStore({ className, ...props }: IconProps) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" fill="currentColor" className={className} {...props}>
      {/* 遮阳棚 */}
      <rect x="2" y="2" width="12" height="1" />
      <rect x="2" y="3" width="3" height="2" />
      <rect x="5" y="3" width="3" height="2" />
      <rect x="8" y="3" width="3" height="2" />
      <rect x="11" y="3" width="3" height="2" />
      <rect x="3" y="4" width="1" height="1" fill="none" />
      <rect x="6" y="4" width="1" height="1" fill="none" />
      <rect x="9" y="4" width="1" height="1" fill="none" />
      <rect x="12" y="4" width="1" height="1" fill="none" />
      {/* 店面 */}
      <rect x="2" y="5" width="1" height="8" />
      <rect x="13" y="5" width="1" height="8" />
      <rect x="2" y="13" width="12" height="1" />
      {/* 橱窗 */}
      <rect x="4" y="6" width="4" height="4" />
      <rect x="5" y="7" width="2" height="2" fill="none" />
      {/* 门 */}
      <rect x="9" y="8" width="3" height="5" />
      <rect x="10" y="9" width="1" height="3" fill="none" />
    </svg>
  )
}
