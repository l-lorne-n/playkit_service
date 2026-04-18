"use client"

import * as React from "react"
import { useTranslations } from "next-intl"
import { Check, Copy } from "lucide-react"
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { toast } from "sonner"
import {
  CreateGiftCodeSchema,
  type CreateGiftCodeInput,
} from "../_schemas"
import { createGiftCodeAction } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

export function CreateGiftCodeDialog({ open, onOpenChange }: Props) {
  const t = useTranslations("studio.monetize.gifts.codes")
  const [createdCode, setCreatedCode] = React.useState<string | null>(null)

  async function copy() {
    if (!createdCode) return
    await navigator.clipboard.writeText(createdCode).catch(() => undefined)
    toast.success(t("copied"))
  }

  return (
    <>
      <FormDialog<CreateGiftCodeInput, { id: string; code: string }>
        open={open && createdCode === null}
        onOpenChange={(v) => {
          if (!v) setCreatedCode(null)
          onOpenChange(v)
        }}
        title={t("dialog.title")}
        description={t("dialog.desc")}
        schema={
          CreateGiftCodeSchema as unknown as import("zod").ZodType<
            CreateGiftCodeInput,
            import("zod").ZodTypeDef,
            CreateGiftCodeInput
          >
        }
        defaultValues={{ creditsUsd: 1, maxUses: 1, expiresInDays: 0 }}
        action={createGiftCodeAction}
        submitLabel={t("dialog.submit")}
        onSuccess={(data) => {
          setCreatedCode(data.code)
          toast.success(t("created"))
        }}
      >
        {(form) => (
          <>
            <FormField
              control={form.control}
              name="creditsUsd"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("fields.credits")}</FormLabel>
                  <FormControl>
                    <Input type="number" step="0.01" min="0.01" {...field} />
                  </FormControl>
                  <FormDescription>{t("fields.creditsHint")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="maxUses"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("fields.maxUses")}</FormLabel>
                  <FormControl>
                    <Input type="number" min="1" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="expiresInDays"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("fields.expires")}</FormLabel>
                  <FormControl>
                    <Input type="number" min="0" max="3650" {...field} />
                  </FormControl>
                  <FormDescription>{t("fields.expiresHint")}</FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </>
        )}
      </FormDialog>

      {/* Success reveal dialog: shows the newly-created code once. */}
      <Dialog
        open={createdCode !== null}
        onOpenChange={(v) => {
          if (!v) {
            setCreatedCode(null)
            onOpenChange(false)
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Check className="h-4 w-4 text-green-600" />
              {t("revealTitle")}
            </DialogTitle>
            <DialogDescription>{t("revealHint")}</DialogDescription>
          </DialogHeader>
          <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2 font-mono text-base">
            <code className="flex-1 tracking-wider">{createdCode}</code>
            <Button variant="outline" size="sm" onClick={copy}>
              <Copy className="h-3.5 w-3.5" />
            </Button>
          </div>
          <DialogFooter>
            <Button
              onClick={() => {
                setCreatedCode(null)
                onOpenChange(false)
              }}
            >
              {t("revealClose")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
