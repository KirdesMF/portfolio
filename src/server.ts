import handler from '@tanstack/react-start/server-entry'
import { getRedirectTarget } from './lib/redirects'
import { paraglideMiddleware } from './paraglide/server.js'

const CSP_DIRECTIVES = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' https://static.cloudflareinsights.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob: data:",
  "font-src 'self' data:",
  "connect-src 'self' ws: wss: https://cloudflareinsights.com",
  "worker-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join('; ')

function withSecurityHeaders(res: Response): Response {
  const headers = new Headers(res.headers)
  headers.set('X-Content-Type-Options', 'nosniff')
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin')
  headers.set('X-Frame-Options', 'DENY')
  headers.set(
    'Permissions-Policy',
    'camera=(), microphone=(), geolocation=(), payment=(), usb=()',
  )
  if (!headers.has('Content-Security-Policy')) {
    headers.set('Content-Security-Policy', CSP_DIRECTIVES)
  }
  const contentType = headers.get('Content-Type') ?? ''
  if (contentType.includes('text/html') && !headers.has('Cache-Control')) {
    headers.set('Cache-Control', 'private, no-cache')
  }
  return new Response(res.body, {
    status: res.status,
    statusText: res.statusText,
    headers,
  })
}

export default {
  async fetch(req: Request): Promise<Response> {
    const target = getRedirectTarget(new URL(req.url).pathname)
    if (target) {
      return withSecurityHeaders(Response.redirect(target, 302))
    }

    const res = await paraglideMiddleware(req, () => handler.fetch(req))
    return withSecurityHeaders(res)
  },
}
