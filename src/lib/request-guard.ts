import { getRequestHeader } from '@tanstack/react-start/server'

const ALLOWED_HOSTS = new Set(['kirdes.dev', 'www.kirdes.dev'])

export function getClientIp(): string {
  const cfIp = getRequestHeader('cf-connecting-ip')?.trim()
  if (cfIp) return cfIp
  const xff = getRequestHeader('x-forwarded-for')?.split(',')[0]?.trim()
  if (xff) return xff
  return 'local'
}

export async function hashClientKey(
  scope: string,
  ip: string,
): Promise<string> {
  const data = new TextEncoder().encode(`${scope}:${ip}`)
  const digest = await crypto.subtle.digest('SHA-256', data)
  const bytes = new Uint8Array(digest)
  let hex = ''
  for (let i = 0; i < 8; i++) {
    hex += bytes[i].toString(16).padStart(2, '0')
  }
  return hex
}

function isAllowedHostname(hostname: string): boolean {
  const host = hostname.toLowerCase()
  if (ALLOWED_HOSTS.has(host)) return true
  if (host === 'localhost' || host === '127.0.0.1') return true
  if (host.endsWith('.kirdes.dev') || host.endsWith('.workers.dev')) return true
  return false
}

export function isAllowedMutationOrigin(): boolean {
  const secFetchSite = getRequestHeader('sec-fetch-site')?.toLowerCase()
  if (secFetchSite === 'same-origin') return true

  const origin = getRequestHeader('origin')
  if (origin) {
    try {
      return isAllowedHostname(new URL(origin).hostname)
    } catch {
      return false
    }
  }

  const referer = getRequestHeader('referer')
  if (referer) {
    try {
      return isAllowedHostname(new URL(referer).hostname)
    } catch {
      return false
    }
  }

  return false
}
