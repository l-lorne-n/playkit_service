import Image from "next/image"

interface PlatformIconProps {
  icon: string
  name: string
  size?: number
  className?: string
  grayscale?: boolean
}

export function PlatformIcon({
  icon,
  name,
  size = 24,
  className = "",
  grayscale = false
}: PlatformIconProps) {
  if (icon.startsWith('/')) {
    return (
      <Image
        src={icon}
        alt={`${name} logo`}
        width={size}
        height={size}
        className={`${className} ${grayscale ? 'grayscale' : ''}`}
      />
    )
  }

  return (
    <span className={`text-[${size}px] ${className} ${grayscale ? 'grayscale' : ''}`}>
      {icon}
    </span>
  )
}
