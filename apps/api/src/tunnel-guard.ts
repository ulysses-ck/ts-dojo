import { Elysia } from 'elysia'

/** Learner-facing POST routes; everything else that writes is authoring-only. */
const PUBLIC_WRITE_PATHS = [
  /^\/api\/exercises\/[^/]+\/(?:run|submissions)$/,
  /^\/api\/puzzles\/[^/]+\/(?:run|submissions)$/,
] as const

function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.toLowerCase().replace(/^\[|\]$/g, '')
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1'
}

/** True when the request arrived through Cloudflare Tunnel instead of loopback. */
export function isTunnelRequest(request: Request): boolean {
  if (request.headers.has('cf-ray')) return true

  const host = request.headers.get('host')
  if (host && !isLocalHostname(host.replace(/:\d+$/, ''))) return true

  return !isLocalHostname(new URL(request.url).hostname)
}

export function isAdminWrite(method: string, pathname: string): boolean {
  if (method === 'GET' || method === 'HEAD' || method === 'OPTIONS') return false
  if (method === 'POST' && PUBLIC_WRITE_PATHS.some((pattern) => pattern.test(pathname))) {
    return false
  }
  return true
}

// shortcut: authoring writes are local-only through the tunnel until real admin auth exists; extend PUBLIC_WRITE_PATHS for new learner-facing POST routes.
export const tunnelGuard = new Elysia({ name: 'tunnel-guard' }).onRequest(
  ({ request, set }) => {
    if (!isTunnelRequest(request)) return
    if (!isAdminWrite(request.method, new URL(request.url).pathname)) return

    set.status = 403
    return { error: 'Authoring endpoints are only available from the local machine.' }
  },
)
