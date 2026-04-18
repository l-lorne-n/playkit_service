"use client"

import * as React from "react"
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@playkit/ui"

type DetailSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: React.ReactNode
  description?: React.ReactNode
  side?: "right" | "left"
  className?: string
  footer?: React.ReactNode
  children: React.ReactNode
}

export function DetailSheet({
  open,
  onOpenChange,
  title,
  description,
  side = "right",
  className,
  footer,
  children,
}: DetailSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side={side}
        className={className ?? "sm:max-w-xl w-full"}
      >
        <SheetHeader>
          <SheetTitle>{title}</SheetTitle>
          {description ? <SheetDescription>{description}</SheetDescription> : null}
        </SheetHeader>
        <SheetBody>{children}</SheetBody>
        {footer ? (
          <div className="flex shrink-0 items-center justify-end gap-2 pt-2">
            {footer}
          </div>
        ) : null}
      </SheetContent>
    </Sheet>
  )
}
