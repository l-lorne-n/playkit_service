interface SectionHeaderProps {
  title: string
  subtitle?: string
}

export function SectionHeader({ title, subtitle }: SectionHeaderProps) {
  return (
    <div>
      <h2 className="text-2xl font-bold font-pixel text-gray-900">{title}</h2>
      {subtitle && <p className="text-gray-600 mt-1">{subtitle}</p>}
    </div>
  )
}

interface SubSectionHeaderProps {
  title: string
}

export function SubSectionHeader({ title }: SubSectionHeaderProps) {
  return (
    <h2 className="text-lg font-semibold font-pixel mb-4">{title}</h2>
  )
}
