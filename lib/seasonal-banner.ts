/**
 * Avalehe hooajaline bänner (jõulukampaania).
 * Kuupäevad ühes konstandis — Europe/Tallinn, kergesti muudetavad.
 */

export const SEASONAL_BANNER_TIMEZONE = 'Europe/Tallinn'

/**
 * Perioodide lõpud (välistav): jõulud kuni 24.12.2026 23:59,
 * pärast jõule kuni 10.01.2027 23:59.
 */
export const SEASONAL_BANNER_DATES = {
  /** Jõulukingi bänner kuni selle hetkeni (25.12.2026 00:00 Tallinn). */
  christmasUntil: '2026-12-25T00:00:00',
  /** Pärast-jõule bänner kuni selle hetkeni (11.01.2027 00:00 Tallinn). */
  afterUntil: '2027-01-11T00:00:00',
} as const

export type SeasonalBannerPeriod = 'christmas' | 'after' | 'hidden'

function pad2(value: string): string {
  return value.padStart(2, '0')
}

/** Kohalik kuupäev-kellaaeg Europe/Tallinn tsoonis, võrreldav ISO-kujul. */
export function tallinnDateTimeIso(date: Date): string {
  const fmt = new Intl.DateTimeFormat('en-US', {
    timeZone: SEASONAL_BANNER_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  })
  const map: Record<string, string> = {}
  for (const part of fmt.formatToParts(date)) {
    if (part.type !== 'literal') map[part.type] = part.value
  }
  const hour = map.hour === '24' ? '00' : pad2(map.hour)
  return `${map.year}-${pad2(map.month)}-${pad2(map.day)}T${hour}:${pad2(map.minute)}:${pad2(map.second)}`
}

export function getSeasonalBannerPeriod(now: Date = new Date()): SeasonalBannerPeriod {
  const local = tallinnDateTimeIso(now)
  if (local < SEASONAL_BANNER_DATES.christmasUntil) return 'christmas'
  if (local < SEASONAL_BANNER_DATES.afterUntil) return 'after'
  return 'hidden'
}

/** Kinkekaardi CTA avalehel WhyVisit järel ainult jõuluperioodil. */
export function shouldPromoteHomeGiftCardCta(period: SeasonalBannerPeriod = getSeasonalBannerPeriod()): boolean {
  return period === 'christmas'
}
