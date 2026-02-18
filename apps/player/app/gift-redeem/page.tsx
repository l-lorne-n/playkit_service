import { Suspense } from "react"

export default function GiftRedeemPage() {
  return (
    <div className="container mx-auto py-8">
      <h1 className="text-3xl font-bold mb-6">Redeem Gift Code</h1>
      <Suspense fallback={<div>Loading...</div>}>
        {/* Gift code redeem component will go here */}
        <p>Gift code redemption coming soon</p>
      </Suspense>
    </div>
  )
}
