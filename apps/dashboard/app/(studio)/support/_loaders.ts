import "server-only"

import { auth } from "@clerk/nextjs/server"
import { hasMinimumRole } from "@playkit/auth/server"
import {
  getTicketCategories,
  getTickets,
  getTicketStats,
} from "@playkit/db"
import type { SupportBundle, TicketRow } from "./_types"

export async function loadSupportBundle(): Promise<SupportBundle> {
  const { userId } = await auth()
  if (!userId) throw new Error("Unauthorized")

  const isAdmin = await hasMinimumRole("administrator")

  const [categories, rawTickets, stats] = await Promise.all([
    getTicketCategories(),
    getTickets(isAdmin ? {} : { submitterId: userId }),
    getTicketStats(isAdmin ? {} : { submitterId: userId }),
  ])

  const tickets: TicketRow[] = rawTickets.map((t) => ({
    id: t.id,
    ticket_number: t.ticket_number,
    title: t.title,
    priority: t.priority,
    status: t.status,
    created_at: t.created_at,
    last_reply_at: t.last_reply_at,
    category_name: t.category_name,
  }))

  return {
    categories,
    tickets,
    stats,
    isAdmin,
  }
}
