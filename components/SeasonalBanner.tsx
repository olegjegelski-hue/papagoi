import { Gift } from 'lucide-react'
import { getTranslations } from 'next-intl/server'
import { Link } from '@/i18n/navigation'
import { KINKEKAART_PATH } from '@/lib/site-links'
import type { SeasonalBannerPeriod } from '@/lib/seasonal-banner'

/**
 * Avalehe hooajaline riba. Kuupäevad ühes konstandis:
 * `SEASONAL_BANNER_DATES` failis `lib/seasonal-banner.ts` (Europe/Tallinn).
 */
export default async function SeasonalBanner({ period }: { period: SeasonalBannerPeriod }) {
  if (period === 'hidden') return null

  const t = await getTranslations('SeasonalBanner')
  const christmas = period === 'christmas'

  return (
    <div className="bg-gradient-to-r from-papagoi-orange to-papagoi-red text-white">
      <div className="mx-auto flex max-w-7xl flex-col items-center justify-center gap-2 px-4 py-2.5 sm:flex-row sm:gap-4 sm:px-6 md:h-16 md:py-0 lg:px-8">
        <p className="flex items-center gap-2 text-center text-sm font-medium leading-snug md:text-base">
          <Gift className="h-5 w-5 shrink-0" aria-hidden />
          <span>{christmas ? t('christmasText') : t('afterText')}</span>
        </p>
        <Link
          href={christmas ? KINKEKAART_PATH : '/broneeri'}
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-white/20 px-4 py-1.5 text-sm font-semibold text-white hover:bg-white/30 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
        >
          {christmas ? t('christmasCta') : t('afterCta')}
        </Link>
      </div>
    </div>
  )
}
