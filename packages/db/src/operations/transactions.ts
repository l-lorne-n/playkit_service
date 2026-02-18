// 交易记录相关功能
import { eq, and, desc } from "drizzle-orm"
import { db } from "../drizzle"
import { credit_transactions, games } from "../schema/schema"
import { CreditTransaction } from "../types"

// Credit Transaction functions
export async function createCreditTransaction(data: {
  userId: string
  amount: number
  transactionType: string
  description: string
  gameId?: string
  tokenId?: string
  relatedData?: any
}): Promise<CreditTransaction> {
  const { userId, amount, transactionType, description, gameId, tokenId, relatedData } = data

  const result = await db
    .insert(credit_transactions)
    .values({
      user_id: userId,
      amount: String(amount),
      transaction_type: transactionType,
      description,
      game_id: gameId || null,
      token_id: tokenId || null,
      related_data: relatedData ?? null,
    })
    .returning()

  return result[0] as unknown as CreditTransaction
}

export async function getCreditTransactions(
  userId: string,
  limit = 50,
  offset = 0
): Promise<CreditTransaction[]> {
  const result = await db
    .select({
      id: credit_transactions.id,
      user_id: credit_transactions.user_id,
      amount: credit_transactions.amount,
      transaction_type: credit_transactions.transaction_type,
      description: credit_transactions.description,
      game_id: credit_transactions.game_id,
      token_id: credit_transactions.token_id,
      related_data: credit_transactions.related_data,
      created_at: credit_transactions.created_at,
      game_name: games.name,
    })
    .from(credit_transactions)
    .leftJoin(games, eq(credit_transactions.game_id, games.id))
    .where(eq(credit_transactions.user_id, userId))
    .orderBy(desc(credit_transactions.created_at))
    .limit(limit)
    .offset(offset)

  return result as unknown as CreditTransaction[]
}

export async function getCreditTransactionsByType(
  userId: string,
  transactionType: string,
  limit = 50,
  offset = 0
): Promise<CreditTransaction[]> {
  const result = await db
    .select({
      id: credit_transactions.id,
      user_id: credit_transactions.user_id,
      amount: credit_transactions.amount,
      transaction_type: credit_transactions.transaction_type,
      description: credit_transactions.description,
      game_id: credit_transactions.game_id,
      token_id: credit_transactions.token_id,
      related_data: credit_transactions.related_data,
      created_at: credit_transactions.created_at,
      game_name: games.name,
    })
    .from(credit_transactions)
    .leftJoin(games, eq(credit_transactions.game_id, games.id))
    .where(
      and(
        eq(credit_transactions.user_id, userId),
        eq(credit_transactions.transaction_type, transactionType)
      )
    )
    .orderBy(desc(credit_transactions.created_at))
    .limit(limit)
    .offset(offset)

  return result as unknown as CreditTransaction[]
}
