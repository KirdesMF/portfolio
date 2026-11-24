export const REDIRECTS: Record<string, string> = {
  '/github': 'https://github.com/KirdesMF',
  '/x': 'https://x.com/kirdes_me',
  '/linkedin': 'https://www.linkedin.com/in/cedric-gourville/',
}

export function getRedirectTarget(pathname: string): string | undefined {
  const normalized =
    pathname.length > 1 && pathname.endsWith('/')
      ? pathname.slice(0, -1)
      : pathname
  return REDIRECTS[normalized]
}
