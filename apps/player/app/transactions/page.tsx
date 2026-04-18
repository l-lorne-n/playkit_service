import { currentUser } from "@clerk/nextjs/server"
import { redirect } from "next/navigation"
import { TransactionsClient } from "./_components/transactions-client"

export default async function TransactionsPage() {
  const user = await currentUser()
  if (!user) redirect("/sign-in")

  return (
    <div className="container mx-auto max-w-3xl py-8">
      <TransactionsClient />
    </div>
  )
}
