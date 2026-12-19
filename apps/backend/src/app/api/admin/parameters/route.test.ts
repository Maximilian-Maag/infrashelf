import { describe, it, expect } from 'vitest'
import { NextRequest } from 'next/server'
import { GET, POST } from './route'
import { createUser, makeAuthHeader } from '@/test/helpers'

const makeReq = (method = 'GET', body?: unknown, auth?: string, query = '') =>
  new NextRequest(`http://localhost/api/admin/parameters${query}`, {
    method,
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    headers: {
      'content-type': 'application/json',
      ...(auth ? { authorization: auth } : {}),
    },
  })

const validPayload = { scope: 'global' as const, name: 'cpu_limit', type: 'string' as const }

describe('GET /api/admin/parameters', () => {
  it('returns 401 without auth', async () => {
    const res = await GET(makeReq())
    expect(res.status).toBe(401)
  })

  it('returns 403 for project_manager (requires admin)', async () => {
    const pm = await createUser({ role: 'project_manager' })
    const auth = await makeAuthHeader(pm)
    const res = await GET(makeReq('GET', undefined, auth))
    expect(res.status).toBe(403)
  })

  it('returns parameter list for admin', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth))
    expect(res.status).toBe(200)
    const body = await res.json()
    expect(Array.isArray(body)).toBe(true)
  })

  // `parseInt('abc')` was NaN, bound as a bigint it raised 22P02 and the route
  // answered 500 (#628).
  it('returns 400 for scopeId=abc', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth, '?scopeId=abc'))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Invalid scopeId')
  })

  // `parseInt('7abc')` read 7 and filtered on a record the caller never named.
  it('returns 400 for scopeId=7abc', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth, '?scopeId=7abc'))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Invalid scopeId')
  })

  it('returns 400 for a negative scopeId', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth, '?scopeId=-3'))
    expect(res.status).toBe(400)
  })

  it('returns 400 for a scope outside global|category|product', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth, '?scope=tenant'))
    expect(res.status).toBe(400)
    const body = await res.json()
    expect(body.error).toBe('Invalid scope')
  })

  it('accepts a valid scope and scopeId', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await GET(makeReq('GET', undefined, auth, '?scope=global&scopeId=1'))
    expect(res.status).toBe(200)
  })
})

describe('POST /api/admin/parameters', () => {
  it('returns 401 without auth', async () => {
    const res = await POST(makeReq('POST', validPayload))
    expect(res.status).toBe(401)
  })

  it('returns 403 for project_manager', async () => {
    const pm = await createUser({ role: 'project_manager' })
    const auth = await makeAuthHeader(pm)
    const res = await POST(makeReq('POST', validPayload, auth))
    expect(res.status).toBe(403)
  })

  it('creates parameter for admin', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await POST(makeReq('POST', validPayload, auth))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.name).toBe('cpu_limit')
  })

  it('stores label field when provided', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await POST(makeReq('POST', { scope: 'global' as const, name: 'hostname', label: 'Hostname', type: 'string' as const }, auth))
    expect(res.status).toBe(201)
    const body = await res.json()
    expect(body.label).toBe('Hostname')
  })

  it('returns 400 for invalid scope', async () => {
    const admin = await createUser({ role: 'admin' })
    const auth = await makeAuthHeader(admin)
    const res = await POST(makeReq('POST', { ...validPayload, scope: 'invalid' }, auth))
    expect(res.status).toBe(400)
  })
})
