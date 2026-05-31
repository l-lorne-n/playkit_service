import { auth, currentUser } from "@clerk/nextjs/server"
import { TransactionsClient } from "./_components/transactions-client"

export default async function TransactionsPage() {
  const user = await currentUser()
  if (!user) {
    const { redirectToSignIn } = await auth()
    return redirectToSignIn()
  }

  return (
    <div className="container mx-auto max-w-3xl py-8">
      <TransactionsClient />
    </div>
  )
}
