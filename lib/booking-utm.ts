/**
 * Broneeringu kampaania-UTM: loetakse lehe URL-ist, salvestatakse Külastajad „Allikas (UTM)“.
 * Küpsiseid ega localStorage'it ei kasutata.
 */

export const UTM_VALUE_MAX = 100

const UTM_UNSAFE = /[^a-zA-Z0-9_.-]/g

export type UtmQueryParams = {
  utm_source?: string
  utm_medium?: string
  utm_campaign?: string
}

export function sanitizeUtmValue(raw: unknown): string {
  if (typeof raw !== 'string') return ''
  return raw.replace(UTM_UNSAFE, '').slice(0, UTM_VALUE_MAX)
}

/** Võtab URL-i query'st ainult utm_source / utm_medium / utm_campaign. Tühjad jätab välja. */
export function utmParamsFromSearch(search: string): UtmQueryParams {
  const qs = search.startsWith('?') ? search.slice(1) : search
  const params = new URLSearchParams(qs)
  const out: UtmQueryParams = {}
  const source = params.get('utm_source')
  const medium = params.get('utm_medium')
  const campaign = params.get('utm_campaign')
  if (source) out.utm_source = source
  if (medium) out.utm_medium = medium
  if (campaign) out.utm_campaign = campaign
  return out
}

/** Notionisse: `source / medium / campaign`. Kõik tühjad → undefined (välja ei kirjutata). */
export function formatUtmSource(params: {
  utm_source?: unknown
  utm_medium?: unknown
  utm_campaign?: unknown
}): string | undefined {
  const source = sanitizeUtmValue(params.utm_source)
  const medium = sanitizeUtmValue(params.utm_medium)
  const campaign = sanitizeUtmValue(params.utm_campaign)
  if (!source && !medium && !campaign) return undefined
  return `${source} / ${medium} / ${campaign}`
}
