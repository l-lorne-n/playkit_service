import { Suspense } from "react"

export default function TransactionsPage() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold mb-6">Transaction History</h1>
      <Suspense fallback={<div>Loading transactions...</div>}>
        {/* Transaction list component will go here */}
        <p>Transaction history coming soon</p>
      </Suspense>
    </div>
  )
}
