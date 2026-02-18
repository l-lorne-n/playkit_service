// 支付相关功能
import { eq, desc, sql as drizzleSql } from "drizzle-orm"
import { db } from "../drizzle"
import { stripe_payments } from "../schema/schema"
import { StripePayment } from "../types"

export async function recordStripePayment(paymentData: {
  userId: string
  sessionId: string
  paymentIntentId?: string | null
  packageId: string
  credits: number
  amount: number
  currency: string
  status: string
}): Promise<StripePayment> {
  const result = await db
    .insert(stripe_payments)
    .values({
      user_id: paymentData.userId,
      stripe_session_id: paymentData.sessionId,
      stripe_payment_intent: paymentData.paymentIntentId || null,
      package_id: paymentData.packageId,
      credits_purchased: paymentData.credits,
      amount_paid: paymentData.amount,
      currency: paymentData.currency,
      status: paymentData.status,
    })
    .returning()

  return result[0] as StripePayment
}

export async function updateStripePayment(
  sessionId: string,
  updates: {
    paymentIntent?: string
    status?: string
  },
): Promise<StripePayment> {
  const updateData: Record<string, any> = {
    updated_at: drizzleSql`CURRENT_TIMESTAMP`,
  }

  if (updates.paymentIntent !== undefined) {
    updateData.stripe_payment_intent = updates.paymentIntent
  }

  if (updates.status !== undefined) {
    updateData.status = updates.status
  }

  const result = await db
    .update(stripe_payments)
    .set(updateData)
    .where(eq(stripe_payments.stripe_session_id, sessionId))
    .returning()

  return result[0] as StripePayment
}

export async function getStripePaymentBySessionId(sessionId: string): Promise<StripePayment | null> {
  const result = await db
    .select()
    .from(stripe_payments)
    .where(eq(stripe_payments.stripe_session_id, sessionId))

  return (result[0] as StripePayment) || null
}

export async function getStripePaymentsByUser(userId: string): Promise<StripePayment[]> {
  const result = await db
    .select()
    .from(stripe_payments)
    .where(eq(stripe_payments.user_id, userId))
    .orderBy(desc(stripe_payments.created_at))

  return result as StripePayment[]
}