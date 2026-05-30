"use client"

import * as React from "react"
import type { z } from "zod"
import { useTranslations } from "next-intl"
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import { Pencil, Tag } from "lucide-react"
import type { AuthBundle } from "../_types"
import {
  UpdateAuthBasicsSchema,
  type UpdateAuthBasicsInput,
} from "../_schemas"
import { updateAuthBasicsAction } from "../_actions"

/**
 * 显示 / 编辑 Build 的身份信息：name / short_name / description / channel。
 * channel_type 只读：channel 是结构属性，改动意味着搬家 channel。
 */
export function BasicsCard({ bundle }: { bundle: AuthBundle }) {
  const t = useTranslations("dashboard.configure.auth.basics")
  const [open, setOpen] = React.useState(false)

  const defaults: UpdateAuthBasicsInput = {
    channelId: bundle.channelId,
    name: bundle.basics.name,
    shortName: bundle.basics.shortName ?? "",
    description: bundle.basics.description ?? "",
  }

  return (
    <Card id="basics" tabIndex={-1}>
      <CardHeader className="flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle className="flex items-center gap-2 text-base">
            <Tag className="h-5 w-5" />
            {t("title")}
          </CardTitle>
          <CardDescription>{t("description")}</CardDescription>
        </div>
        {bundle.isModifiable ? (
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>
            <Pencil className="mr-2 h-3.5 w-3.5" />
            {t("edit")}
          </Button>
        ) : null}
      </CardHeader>
      <CardContent className="grid gap-3 text-sm sm:grid-cols-2">
        <Field label={t("nameLabel")} value={bundle.basics.name} />
        <Field
          label={t("shortNameLabel")}
          value={bundle.basics.shortName ?? "—"}
          mono
        />
        <Field
          label={t("channelLabel")}
          value={
            <Badge variant="outline" className="uppercase">
              {bundle.basics.channelType}
            </Badge>
          }
        />
        <Field
          label={t("descriptionLabel")}
          value={bundle.basics.description ?? "—"}
          fullWidth
        />
      </CardContent>

      {open ? (
        <FormDialog<UpdateAuthBasicsInput, { id: string }>
          open={open}
          onOpenChange={setOpen}
          title={t("dialog.title")}
          description={t("dialog.description")}
          schema={
            UpdateAuthBasicsSchema as unknown as z.ZodType<
              UpdateAuthBasicsInput,
              z.ZodTypeDef,
              UpdateAuthBasicsInput
            >
          }
          defaultValues={defaults}
          action={updateAuthBasicsAction}
          submitLabel={t("dialog.save")}
          cancelLabel={t("dialog.cancel")}
          successToast={t("dialog.success")}
        >
          {(form) => {
            const control = form.control as never
            return (
              <>
                <FormField
                  control={control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("nameLabel")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          placeholder={t("namePlaceholder")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name="shortName"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("shortNameLabel")}</FormLabel>
                      <FormControl>
                        <Input
                          {...field}
                          value={field.value ?? ""}
                          placeholder={t("shortNamePlaceholder")}
                          onChange={(e) =>
                            field.onChange(e.target.value.toLowerCase())
                          }
                        />
                      </FormControl>
                      <FormDescription>{t("shortNameHelp")}</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={control}
                  name="description"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("descriptionLabel")}</FormLabel>
                      <FormControl>
                        <Textarea
                          {...field}
                          value={field.value ?? ""}
                          rows={3}
                          placeholder={t("descriptionPlaceholder")}
                        />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </>
            )
          }}
        </FormDialog>
      ) : null}
    </Card>
  )
}

function Field({
  label,
  value,
  mono,
  fullWidth,
}: {
  label: string
  value: React.ReactNode
  mono?: boolean
  fullWidth?: boolean
}) {
  return (
    <div
      className={`space-y-1 rounded-md border bg-muted/30 p-3 ${
        fullWidth ? "sm:col-span-2" : ""
      }`}
    >
      <div className="text-xs uppercase tracking-wide text-muted-foreground">
        {label}
      </div>
      <div className={mono ? "font-mono text-sm" : "text-sm"}>{value}</div>
    </div>
  )
}
