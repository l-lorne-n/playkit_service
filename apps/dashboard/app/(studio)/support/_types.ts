import type {
  Ticket,
  TicketReply,
  TicketCategory,
  TicketWithDetails,
} from "@playkit/db"

/** Flat row fed to the DataTable. */
export type TicketRow = Pick<
  TicketWithDetails,
  | "id"
  | "ticket_number"
  | "title"
  | "priority"
  | "status"
  | "created_at"
  | "last_reply_at"
  | "category_name"
>

/** Full detail bundle for the ticket detail sheet. */
export type TicketDetailBundle = TicketWithDetails & {
  replies: TicketReply[]
}

/** A single reply row in the thread. */
export type ReplyRow = Pick<
  TicketReply,
  | "id"
  | "content"
  | "author_name"
  | "author_email"
  | "author_role"
  | "created_at"
>

/** Top-level bundle passed from the RSC page to the client. */
export type SupportBundle = {
  categories: TicketCategory[]
  tickets: TicketRow[]
  stats: {
    total: number
    byStatus: Record<string, number>
    byCategory: Record<string, number>
    byPriority: Record<string, number>
  }
  isAdmin: boolean
}
