import { type NextRequest, NextResponse } from 'next/server'
import { z } from 'zod'
import { requireRole, isAuth } from '@/lib/auth/middleware'
import { toResponse, invalidId, parseRouteId } from '@/lib/http'
import { listParameters, createParameter } from '@/lib/services/admin/parameters'

const CreateParameterSchema = z.object({
  scope: z.enum(['global', 'category', 'product']),
  scopeId: z.number().int().default(0),
  environmentId: z.number().int().positive().nullable().optional(),
  // Which projects this parameter is narrowed to; absent means "leave alone" on
  // an update and "all projects" on a create, and `[]` clears the narrowing
  // (#275). `positive()` because a project id is a bigserial and 0 is the
  // "no scope" sentinel `scopeId` uses.
  projectIds: z.array(z.number().int().positive()).optional(),
  name: z.string().min(1),
  label: z.string().default(''),
  type: z.enum(['string', 'number', 'bool', 'dropdown', 'size']),
  description: z.string().default(''),
  defaultValue: z.string().default(''),
  required: z.boolean().default(false),
  sizeValues: z.record(z.string(), z.string()).optional(),
  sensitive: z.boolean().default(false),
})

const SCOPES = ['global', 'category', 'product'] as const
type Scope = (typeof SCOPES)[number]

const isScope = (raw: string): raw is Scope => (SCOPES as readonly string[]).includes(raw)

export async function GET(req: NextRequest) {
  const session = await requireRole('admin')(req)
  if (!isAuth(session)) return session

  const { searchParams } = new URL(req.url)

  // Casting the raw query value let an unknown scope through to a filter that
  // matched nothing, which reads as "no parameters" rather than as a bad request.
  const rawScope = searchParams.get('scope')
  if (rawScope !== null && !isScope(rawScope)) return invalidId('scope')
  const scope = rawScope ?? undefined

  // `parseInt` read a leading number and discarded the rest: `7abc` filtered on
  // 7, and `abc` became `NaN`, which was bound as a bigint, raised 22P02 and
  // surfaced as a 500 (#628). `parseRouteId` is digits-first, so a value that
  // cannot be an id is a 400 instead of a query against one nobody named.
  const rawScopeId = searchParams.get('scopeId')
  let scopeId: number | undefined
  if (rawScopeId !== null) {
    const parsed = parseRouteId(rawScopeId)
    if (parsed === null) return invalidId('scopeId')
    scopeId = parsed
  }

  return toResponse(await listParameters({ scope, scopeId }))
}

export async function POST(req: NextRequest) {
  const session = await requireRole('admin')(req)
  if (!isAuth(session)) return session

  const body = await req.json().catch(() => null)
  const parsed = CreateParameterSchema.safeParse(body)
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid request', details: parsed.error.flatten() }, { status: 400 })
  }

  return toResponse(await createParameter(parsed.data, session.id), 201)
}
