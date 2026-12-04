'use client'

import { Analytics } from '@vercel/analytics/next'
import { vercelAnalyticsBeforeSend } from '@/lib/vercel-analytics'

/** Client wrapper: App Routeri server-layout ei saa beforeSend funktsiooni otse anda. */
export default function VercelAnalytics() {
  return <Analytics beforeSend={vercelAnalyticsBeforeSend} />
}
