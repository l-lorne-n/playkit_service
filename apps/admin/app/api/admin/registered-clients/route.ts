import { NextRequest, NextResponse } from 'next/server'
import { requirePlatformRole } from "@playkit/auth/server"
import { db, createAdminAction } from "@playkit/db"
import { registered_clients } from "@playkit/db/schema"
import { eq } from '@playkit/db/orm'
import { hashClientSecret } from '@/lib/registered-clients'
import { randomBytes } from 'crypto'

// GET - 获取所有 registered clients
export async function GET(request: NextRequest) {
  try {
    await requirePlatformRole(['administrator', 'super_admin', 'creator'])

    const clients = await db
      .select({
        id: registered_clients.id,
        client_id: registered_clients.client_id,
        client_name: registered_clients.client_name,
        auto_consent: registered_clients.auto_consent,
        allowed_scopes: registered_clients.allowed_scopes,
        allowed_game_ids: registered_clients.allowed_game_ids,
        is_active: registered_clients.is_active,
        created_at: registered_clients.created_at,
        notes: registered_clients.notes,
        // 不返回 client_secret_hash
      })
      .from(registered_clients)
      .orderBy(registered_clients.created_at)

    return NextResponse.json({ clients })
  } catch (error) {
    console.error('[admin/registered-clients] GET error:', error)
    return NextResponse.json({ error: 'Failed to fetch clients' }, { status: 500 })
  }
}

// POST - 创建新 client
export async function POST(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(['administrator', 'super_admin', 'creator'])

    const body = await request.json()
    const { client_id, client_name, auto_consent, allowed_scopes, allowed_game_ids, notes } = body

    if (!client_id || !client_name) {
      return NextResponse.json({ error: 'client_id and client_name are required' }, { status: 400 })
    }

    // 生成随机 secret
    const clientSecret = randomBytes(32).toString('hex')
    const secretHash = await hashClientSecret(clientSecret)

    const [newClient] = await db
      .insert(registered_clients)
      .values({
        client_id,
        client_name,
        client_secret_hash: secretHash,
        auto_consent: auto_consent || false,
        allowed_scopes: allowed_scopes || ['player:play'],
        allowed_game_ids: allowed_game_ids || null,
        notes: notes || null,
      })
      .returning()

    await createAdminAction(adminUserId, "registered_client_create", "registered_client", newClient.id, {
      actorRole: adminRole,
      clientId: client_id,
      clientName: client_name,
      autoConsent: auto_consent || false,
    })

    // 返回 secret（仅此一次）
    return NextResponse.json({
      success: true,
      client: newClient,
      client_secret: clientSecret,  // 只在创建时返回
    })
  } catch (error: any) {
    console.error('[admin/registered-clients] POST error:', error)
    if (error.code === '23505') {  // unique violation
      return NextResponse.json({ error: 'client_id already exists' }, { status: 400 })
    }
    return NextResponse.json({ error: 'Failed to create client' }, { status: 500 })
  }
}

// PATCH - 更新 client
export async function PATCH(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(['administrator', 'super_admin', 'creator'])

    const body = await request.json()
    const { id, ...updates } = body

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    // 不允许直接更新 secret_hash
    delete updates.client_secret_hash

    await db
      .update(registered_clients)
      .set({
        ...updates,
        updated_at: new Date().toISOString(),
      })
      .where(eq(registered_clients.id, id))

    await createAdminAction(adminUserId, "registered_client_update", "registered_client", id, {
      actorRole: adminRole,
      updatedFields: Object.keys(updates),
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/registered-clients] PATCH error:', error)
    return NextResponse.json({ error: 'Failed to update client' }, { status: 500 })
  }
}

// DELETE - 删除 client
export async function DELETE(request: NextRequest) {
  try {
    const { userId: adminUserId, userRole: adminRole } = await requirePlatformRole(['administrator', 'super_admin', 'creator'])

    const body = await request.json()
    const { id } = body

    if (!id) {
      return NextResponse.json({ error: 'id is required' }, { status: 400 })
    }

    await db
      .delete(registered_clients)
      .where(eq(registered_clients.id, id))

    await createAdminAction(adminUserId, "registered_client_delete", "registered_client", id, {
      actorRole: adminRole,
    })

    return NextResponse.json({ success: true })
  } catch (error) {
    console.error('[admin/registered-clients] DELETE error:', error)
    return NextResponse.json({ error: 'Failed to delete client' }, { status: 500 })
  }
}
