import { cn } from "@/lib/utils"
import { Badge } from "@playkit/ui/badge"
import { CheckCircle2, Lock, type LucideIcon } from "lucide-react"

interface StatusInfoCardProps {
  icon: LucideIcon
  title: string
  description: string
  enabled: boolean
  badge?: string
}

export function StatusInfoCard({ icon: Icon, title, description, enabled, badge }: StatusInfoCardProps) {
  return (
    <div className={cn(
      "flex items-start gap-3 p-4",
      enabled
        ? "bg-primary/5 border border-primary"
        : "bg-muted/30 border border-border opacity-60"
    )}>
      {enabled ? (
        <CheckCircle2 className="size-5 text-green-600 shrink-0 mt-0.5" />
      ) : (
        <Lock className="size-5 text-muted-foreground shrink-0 mt-0.5" />
      )}
      <div className="flex-1">
        <div className="flex items-center gap-2">
          <Icon className="size-4 text-muted-foreground" />
          <p className={cn("font-medium text-sm", !enabled && "text-muted-foreground")}>{title}</p>
          {badge && <Badge variant="outline" className="text-xs">{badge}</Badge>}
        </div>
        <p className="text-xs text-muted-foreground mt-1">{description}</p>
      </div>
    </div>
  )
}
