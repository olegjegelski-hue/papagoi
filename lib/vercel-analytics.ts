const ALLOWED_QUERY_PARAMS = [
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
] as const

const LOCALE_PREFIX = /^\/(et|en|ru)(?=\/|$)/

/**
 * Sisemised / töötajate teed (locale prefiksita).
 * Avalik lunastus `/kinkekaart/lunasta` jääb sisse (kood eemaldatakse päringust).
 */
const INTERNAL_PATH_PREFIXES = [
  '/api',
  '/dev',
  '/kinkekaart/keskus',
  '/kinkekaart/truki',
] as const

export type VercelAnalyticsBeforeSendEvent = {
  type: 'pageview' | 'event'
  url: string
}

export function stripLocalePrefix(pathname: string): string {
  const stripped = pathname.replace(LOCALE_PREFIX, '')
  return stripped === '' ? '/' : stripped
}

export function isVercelAnalyticsInternalPath(pathname: string): boolean {
  const path = stripLocalePrefix(pathname)
  const normalized = path.length > 1 && path.endsWith('/') ? path.slice(0, -1) : path
  return INTERNAL_PATH_PREFIXES.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  )
}

function parseEventUrl(raw: string): URL | null {
  try {
    return new URL(raw)
  } catch {
    try {
      return new URL(raw, 'https://papagoi.ee')
    } catch {
      return null
    }
  }
}

/** Enne Vercelile saatmist: sisemised teed välja; päringust jäävad ainult utm_*. */
export function vercelAnalyticsBeforeSend<T extends { url: string }>(event: T): T | null {
  const parsed = parseEventUrl(event.url)
  if (!parsed) return null
  if (isVercelAnalyticsInternalPath(parsed.pathname)) return null

  const kept = new URLSearchParams()
  for (const key of ALLOWED_QUERY_PARAMS) {
    const value = parsed.searchParams.get(key)
    if (value) kept.set(key, value)
  }
  parsed.search = kept.toString()
  return { ...event, url: parsed.toString() }
}
