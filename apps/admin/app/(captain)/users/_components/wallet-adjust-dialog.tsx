"use client"

import * as React from "react"
import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Textarea,
} from "@playkit/ui"
import { FormDialog } from "@playkit/console/components"
import {
  AdjustWalletSchema,
  type AdjustWalletInput,
} from "../_schemas"
import { adjustUserWallet } from "../_actions"

type Props = {
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string
  balance: number
}

export function WalletAdjustDialog({
  open,
  onOpenChange,
  userId,
  balance,
}: Props) {
  return (
    <FormDialog<AdjustWalletInput, { balanceUsd: number }>
      open={open}
      onOpenChange={onOpenChange}
      title="调整钱包余额"
      description={`当前余额：$${balance.toFixed(4)}`}
      schema={AdjustWalletSchema}
      defaultValues={{
        userId,
        operation: "add",
        amount: "" as unknown as number,
        reason: "",
      }}
      action={adjustUserWallet}
      successToast="余额已更新"
      submitLabel="提交"
    >
      {(form) => (
        <>
          <FormField
            control={form.control}
            name="operation"
            render={({ field }) => (
              <FormItem>
                <FormLabel>操作类型</FormLabel>
                <Select value={field.value} onValueChange={field.onChange}>
                  <FormControl>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                  </FormControl>
                  <SelectContent>
                    <SelectItem value="add">充值(加款)</SelectItem>
                    <SelectItem value="subtract">扣减(扣款)</SelectItem>
                  </SelectContent>
                </Select>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="amount"
            render={({ field }) => (
              <FormItem>
                <FormLabel>金额 (USD)</FormLabel>
                <FormControl>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    placeholder="例如 10.00"
                    {...field}
                  />
                </FormControl>
                <FormDescription>请输入正数，单位为美元。</FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="reason"
            render={({ field }) => (
              <FormItem>
                <FormLabel>操作原因</FormLabel>
                <FormControl>
                  <Textarea
                    rows={3}
                    placeholder="例如：补偿工单 #42"
                    {...field}
                  />
                </FormControl>
                <FormDescription>
                  操作原因会与审计日志一同保存，便于事后追溯。
                </FormDescription>
                <FormMessage />
              </FormItem>
            )}
          />
        </>
      )}
    </FormDialog>
  )
}
