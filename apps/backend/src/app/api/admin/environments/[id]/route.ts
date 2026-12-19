import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireRole, isAuth } from '@/lib/auth/middleware'
import { toResponse, parseRouteId, invalidId } from '@/lib/http'
import { getEnvironmentById, updateEnvironment, deleteEnvironment } from '@/lib/services/admin/environments'
import { integrationBaseUrl } from '@/lib/integrations/baseUrl'

const UpdateEnvironmentSchema = z.object({
  name: z.string().min(1).optional(),
  description: z.string().optional(),
  ciSourceId: z.number().int().positive().optional(),
  // #630: same refusal on update as on create — see the POST route.
  webhookUrl: integrationBaseUrl().optional(),
  webhookToken: z.string().min(1).optional(),
  // #330: whether an approved order for this environment waits for a window.
  respectsDeploymentWindows: z.boolean().optional(),
})

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireRole('admin')(req)
  if (!isAuth(session)) return session

  const { id } = await params
  const environmentId = parseRouteId(id)
  if (environmentId === null) return invalidId('environment id')
  return toResponse(await getEnvironmentById(environmentId))
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireRole('admin')(req)
  if (!isAuth(session)) return session

  const { id } = await params
  const environmentId = parseRouteId(id)
  if (environmentId === null) return invalidId('environment id')
  const body = await req.json().catch(() => null)
  const parsed = UpdateEnvironmentSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 })
  }

  return toResponse(await updateEnvironment(environmentId, parsed.data, session.id))
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const session = await requireRole('admin')(req)
  if (!isAuth(session)) return session

  const { id } = await params
  const environmentId = parseRouteId(id)
  if (environmentId === null) return invalidId('environment id')
  return toResponse(await deleteEnvironment(environmentId, session.id))
}
