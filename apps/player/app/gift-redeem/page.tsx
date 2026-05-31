import { auth, currentUser } from "@clerk/nextjs/server"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@playkit/ui/card"
import { Gift } from "lucide-react"
import { GiftCodeRedeem } from "@/components/player/gift-code-redeem"

export default async function GiftRedeemPage() {
  const user = await currentUser()
  if (!user) {
    const { redirectToSignIn } = await auth()
    return redirectToSignIn()
  }

  return (
    <div className="container mx-auto max-w-md py-8">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Gift className="h-5 w-5 text-sky-500" />
            兑换Gift Code
          </CardTitle>
          <CardDescription>输入Gift Code获取额外积分</CardDescription>
        </CardHeader>
        <CardContent>
          <GiftCodeRedeem />
        </CardContent>
      </Card>
    </div>
  )
}
