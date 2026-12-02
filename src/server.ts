import handler from '@tanstack/react-start/server-entry'
import { getRedirectTarget } from './lib/redirects'
import { paraglideMiddleware } from './paraglide/server.js'

export default {
  fetch(req: Request): Response | Promise<Response> {
    const target = getRedirectTarget(new URL(req.url).pathname)
    if (target) {
      return Response.redirect(target, 302)
    }

    return paraglideMiddleware(req, () => handler.fetch(req))
  },
}
