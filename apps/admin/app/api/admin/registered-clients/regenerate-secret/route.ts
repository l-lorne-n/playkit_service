import { NextRequest, NextResponse } from 'next/server'
import { requirePlatformRole } from "@playkit/auth/server"
import { db, createAdminAction } from "@playkit/db"
import { registered_clients } from "@playkit/db/schema"
import { eq } from '@playkit/db/orm'
import { hashClientSecret } from '@/lib/registered-clients'
import { randomBytes } from 'crypto'

// POST - 重新生成 secret
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(['administrator', 'super_admin', 'creator'])

    const body = await request.json()
    const { id } = body

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    // 生成新 secret
    const newSecret = randomBytes(32).toString('hex')
    const secretHash = await hashClientSecret(newSecret)

    await db
      .update(registered_clients)
      .set({
        client_secret_hash: secretHash,
        updated_at: new Date().toISOString(),
      })
      .where(eq(registered_clients.id, id))

    await createAdminAction(adminUserId, "registered_client_regenerate_secret", "registered_client", id, {
      actorRole: adminRole,
    })

    return NextResponse.json({
      success: true,
      client_secret: newSecret,  // 只在此时返回
    })
  } catch (error) {
    console.error('[admin/registered-clients/regenerate-secret] error:', error)
    return NextResponse.json({ error: 'Failed to regenerate secret' }, { status: 500 })
  }
}
