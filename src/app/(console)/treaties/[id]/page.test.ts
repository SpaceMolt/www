import { afterEach, expect, test } from 'bun:test'
import { NextRequest, type NextFetchEvent } from 'next/server'
import proxy from '@/proxy'
import { generateStaticParams, revalidate as pageTTL } from './page'
import { revalidate as missingTTL } from './missing/page'

const originalFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = originalFetch })

test('only public treaty links reach the full-page cache', async () => {
  const known = '1'.repeat(32)
  const pending = '2'.repeat(32)
  let signed = false
  const reads: string[] = []
  globalThis.fetch = (async (url: RequestInfo | URL) => {
    const path = new URL(String(url)).pathname
    reads.push(path)
    if (path === '/api/treaties') return Response.json({ treaties: [{ id: known }] })
    return signed ? Response.json({ id: pending }) : new Response(null, { status: 404 })
  }) as typeof fetch

  // Public links bypass Clerk, so these requests need no session event.
  const visit = async (id: string) => {
    const req = new NextRequest(`https://spacemolt.com/treaties/${id}`)
    return (await proxy(req, {} as NextFetchEvent))?.headers
  }
  expect(await generateStaticParams()).toEqual([])
  expect(pageTTL).toBe(300)
  expect(missingTTL).toBe(0)
  expect((await visit(known))?.get('x-middleware-next')).toBe('1')
  expect((await visit(pending))?.get('x-middleware-rewrite')).toEndWith(`/treaties/${pending}/missing`)
  signed = true
  const burst = await Promise.all([visit(pending), visit(pending)])
  expect(burst.map(headers => headers?.get('x-middleware-next'))).toEqual(['1', '1'])
  expect((await visit(pending))?.get('x-middleware-next')).toBe('1')
  expect((await visit('invalid'))?.get('x-middleware-rewrite')).toEndWith('/treaties/invalid/missing')
  expect((await visit(`${known}.md`))?.get('x-middleware-rewrite')).toEndWith(`/api/md/treaties/${known}`)
  expect(reads).toEqual(['/api/treaties', `/api/treaties/${pending}`, `/api/treaties/${pending}`])
})
