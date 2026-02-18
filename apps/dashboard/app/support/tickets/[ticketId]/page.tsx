import { Suspense } from "react"
import { TicketDetail } from "@/components/support/ticket-detail"
import { LoadingSpinner } from "@playkit/ui/spinner"

interface TicketDetailPageProps {
  params: Promise<{ ticketId: string }>
}

export default async function TicketDetailPage({ params }: TicketDetailPageProps) {
  const { ticketId } = await params

  return (
    <div className="min-h-screen bg-gray-50">
      <Suspense fallback={
        <div className="flex items-center justify-center min-h-screen">
          <LoadingSpinner text="加载中..." />
        </div>
      }>
        <TicketDetail ticketId={ticketId} />
      </Suspense>
    </div>
  )
}