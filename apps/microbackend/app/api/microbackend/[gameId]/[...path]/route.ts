import { NextRequest, NextResponse } from "next/server"
import { verifyBearerToken } from "@/lib/auth/token-middleware"
import { canRequestDeveloperToken } from "@playkit/db"
import { createCorsHeaders, handleCorsOptions } from "@/lib/cors"
import { loadWorkflow } from "@/lib/microbackend/engine/workflow-loader"
import { executeWorkflow } from "@/lib/microbackend/engine/workflow-executor"
import { checkRateLimit } from "@/lib/microbackend/rate-limiter"
import { mbDb, workflow_executions } from "@playkit/microbackend-db"
import { eq } from "@playkit/db/orm"
import type { InputField, VariablePool } from "@/lib/microbackend/types"
import * as Sentry from "@sentry/nextjs"

// Validate UUID format
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// Max request body size: 1MB (files should go through Blob storage, not document store)
const MAX_REQUEST_BODY_BYTES = 1 * 1024 * 1024

export async function OPTIONS(request: NextRequest) {
  return handleCorsOptions(request, true)
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; path: string[] }> }
) {
  return handleMicrobackendRequest(request, await params, 'GET')
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; path: string[] }> }
) {
  return handleMicrobackendRequest(request, await params, 'POST')
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; path: string[] }> }
) {
  return handleMicrobackendRequest(request, await params, 'PUT')
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ gameId: string; path: string[] }> }
) {
  return handleMicrobackendRequest(request, await params, 'DELETE')
}

// ============================================================
// Core request handler
// ============================================================

async function handleMicrobackendRequest(
  request: NextRequest,
  params: { gameId: string; path: string[] },
  method: string
) {
  const corsHeaders = createCorsHeaders(undefined, request, true)

  try {
    const { gameId, path } = params
    const slug = path.join('/')

    // 1. Validate gameId format
    if (!UUID_RE.test(gameId)) {
      return NextResponse.json(
        { success: false, error: { code: 'INVALID_GAME_ID', message: 'Invalid game ID format' } },
        { status: 400, headers: corsHeaders }
      )
    }

    // 2. Load workflow definition (Redis-cached)
    const workflow = await loadWorkflow(gameId, slug)
    if (!workflow) {
      return NextResponse.json(
        { success: false, error: { code: 'ENDPOINT_NOT_FOUND', message: 'Endpoint not found' } },
        { status: 404, headers: corsHeaders }
      )
    }

    // 3. Check HTTP method
    if (workflow.httpMethod !== method) {
      return NextResponse.json(
        { success: false, error: { code: 'METHOD_NOT_ALLOWED', message: `This endpoint only accepts ${workflow.httpMethod} requests` } },
        { status: 405, headers: corsHeaders }
      )
    }

    // 4. Authenticate based on auth_mode
    let userId = ''
    let tokenType = 'public'

    if (workflow.authMode !== 'public') {
      const authResult = await verifyBearerToken(request)
      if (!authResult.success) {
        return NextResponse.json(
          { success: false, error: { code: 'UNAUTHORIZED', message: authResult.error ?? 'Invalid or missing token' } },
          { status: 401, headers: corsHeaders }
        )
      }
      userId = authResult.userId ?? ''

      // Close the cross-game gap: a game-bound token must match THIS game.
      // (A Clerk JWT or a global token carries no game binding and is allowed.)
      const tok = authResult.token
      if (tok && tok.type !== 'jwt' && tok.game_id != null && tok.game_id !== gameId) {
        return NextResponse.json(
          { success: false, error: { code: 'TOKEN_GAME_MISMATCH', message: 'Token is not authorized for this game' } },
          { status: 403, headers: corsHeaders }
        )
      }

      // Developer-context iff the caller owns/collaborates on THIS game — drives
      // the billing node's charge target (developer → owner wallet, player →
      // caller wallet). Derived from ownership, not token_type, so a global key
      // only counts as developer for games it actually owns.
      tokenType = (await canRequestDeveloperToken(userId, gameId)) ? 'developer' : 'player'
    }

    // 5. Rate limiting
    const callerId = userId || request.headers.get('x-forwarded-for') || 'anonymous'
    const rateCheck = await checkRateLimit(gameId, slug, callerId, workflow.rateLimitRpm)
    if (!rateCheck.allowed) {
      return NextResponse.json(
        { success: false, error: { code: 'RATE_LIMIT_EXCEEDED', message: 'Too many requests' } },
        {
          status: 429,
          headers: {
            ...corsHeaders,
            'Retry-After': String(rateCheck.retryAfterSeconds ?? 60),
          },
        }
      )
    }

    // 6. Check request body size
    const contentLength = request.headers.get('content-length')
    if (contentLength && parseInt(contentLength, 10) > MAX_REQUEST_BODY_BYTES) {
      return NextResponse.json(
        { success: false, error: { code: 'PAYLOAD_TOO_LARGE', message: `Request body exceeds maximum size of ${MAX_REQUEST_BODY_BYTES / 1024 / 1024}MB. Use Blob storage for large files.` } },
        { status: 413, headers: corsHeaders }
      )
    }

    // 7. Parse inputs and files
    const { inputs, files } = await parseRequestInputs(request, method)

    // 8. Validate inputs against Start node variables
    const startNode = workflow.definitionJson.nodes.find(n => n.type === 'start')
    const variables = (startNode?.data.config.variables as InputField[]) ?? []
    const validationError = validateInputs(inputs, files, variables)
    if (validationError) {
      return NextResponse.json(
        { success: false, error: { code: 'VALIDATION_ERROR', message: validationError } },
        { status: 400, headers: corsHeaders }
      )
    }

    // 9. Assemble initial variable pool
    const pool: VariablePool = {
      start: {
        ...inputs,
        ...files,
        sys: {
          userId,
          gameId,
          timestamp: Date.now(),
          tokenType,
        },
      },
    }

    // 10. Create execution record
    const [execRecord] = await mbDb.insert(workflow_executions).values({
      workflow_id: workflow.id,
      game_id: gameId,
      caller_user_id: userId || null,
      status: 'running',
      input: inputs as Record<string, unknown>,
    }).returning({ id: workflow_executions.id })

    // 11. Execute workflow
    const result = await executeWorkflow(workflow.definitionJson, {
      gameId,
      ownerId: workflow.ownerId,
      workflowId: workflow.id,
      executionId: execRecord.id,
      pool,
    })

    // 12. Update execution record
    await mbDb.update(workflow_executions)
      .set({
        status: result.success ? 'completed' : 'failed',
        output: result.data as Record<string, unknown> ?? null,
        error_message: result.error ?? null,
        duration_ms: result.durationMs,
        steps_executed: result.stepsExecuted,
        completed_at: new Date().toISOString(),
      })
      .where(eq(workflow_executions.id, execRecord.id))

    // 13. Return response
    if (!result.success) {
      return NextResponse.json(
        { success: false, error: { code: 'EXECUTION_FAILED', message: result.error } },
        { status: 500, headers: corsHeaders }
      )
    }

    return NextResponse.json(
      { success: true, data: result.data ?? {} },
      { status: result.statusCode ?? 200, headers: corsHeaders }
    )
  } catch (error) {
    Sentry.captureException(error)
    return NextResponse.json(
      { success: false, error: { code: 'INTERNAL_ERROR', message: 'Internal server error' } },
      { status: 500, headers: corsHeaders }
    )
  }
}

// ============================================================
// Input parsing
// ============================================================

async function parseRequestInputs(
  request: NextRequest,
  method: string
): Promise<{ inputs: Record<string, unknown>; files: Record<string, Blob> }> {
  const inputs: Record<string, unknown> = {}
  const files: Record<string, Blob> = {}

  if (method === 'GET') {
    // Parse query params as inputs
    for (const [key, value] of request.nextUrl.searchParams.entries()) {
      inputs[key] = value
    }
    return { inputs, files }
  }

  const contentType = request.headers.get('content-type') ?? ''

  if (contentType.includes('multipart/form-data')) {
    const formData = await request.formData()
    for (const [key, value] of formData.entries()) {
      if (value instanceof Blob) {
        files[key] = value
      } else {
        // Try parsing JSON strings
        try {
          inputs[key] = JSON.parse(value)
        } catch {
          inputs[key] = value
        }
      }
    }
    // Also check for a top-level "inputs" field in form data
    if (typeof inputs['inputs'] === 'object' && inputs['inputs'] !== null) {
      const nested = inputs['inputs'] as Record<string, unknown>
      delete inputs['inputs']
      Object.assign(inputs, nested)
    }
  } else {
    // JSON body
    try {
      const body = await request.json()
      if (body && typeof body === 'object') {
        if ('inputs' in body && typeof body.inputs === 'object') {
          Object.assign(inputs, body.inputs)
        } else {
          Object.assign(inputs, body)
        }
        // Extract files field if present
        if ('files' in body && typeof body.files === 'object') {
          Object.assign(files, body.files)
        }
      }
    } catch {
      // Empty body is fine for some methods
    }
  }

  return { inputs, files }
}

// ============================================================
// Input validation
// ============================================================

function validateInputs(
  inputs: Record<string, unknown>,
  files: Record<string, Blob>,
  variables: InputField[]
): string | null {
  for (const field of variables) {
    const value = field.type === 'file' || field.type === 'audio'
      ? files[field.variable]
      : inputs[field.variable]

    // Check required
    if (field.required && (value === undefined || value === null || value === '')) {
      return `Missing required field: ${field.variable}`
    }

    if (value === undefined || value === null) continue

    // Type validation
    switch (field.type) {
      case 'text':
        if (typeof value !== 'string') {
          return `Field "${field.variable}" must be a string`
        }
        if (field.maxLength && (value as string).length > field.maxLength) {
          return `Field "${field.variable}" exceeds maximum length of ${field.maxLength}`
        }
        break
      case 'number':
        if (typeof value !== 'number' && isNaN(Number(value))) {
          return `Field "${field.variable}" must be a number`
        }
        // Coerce string numbers
        if (typeof value === 'string') {
          inputs[field.variable] = Number(value)
        }
        break
      case 'bool':
        if (typeof value !== 'boolean' && value !== 'true' && value !== 'false') {
          return `Field "${field.variable}" must be a boolean`
        }
        if (typeof value === 'string') {
          inputs[field.variable] = value === 'true'
        }
        break
      case 'json':
        if (typeof value !== 'object') {
          return `Field "${field.variable}" must be a JSON object`
        }
        break
      case 'file':
      case 'audio':
        if (!(value instanceof Blob)) {
          return `Field "${field.variable}" must be a file`
        }
        break
    }
  }

  return null
}
