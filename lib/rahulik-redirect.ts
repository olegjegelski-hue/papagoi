/**
 * Kampaania lühilink /rahulik → broneerimisleht Rahuliku tunni UTM-iga.
 * Muid teid ei puutu.
 */

export const RAHULIK_REDIRECT = {
  pathname: '/et/broneeri',
  search: '?utm_source=facebook&utm_medium=group&utm_campaign=rahulik_tund',
  status: 301 as const,
}

export function rahulikRedirect(pathname: string): {
  pathname: string
  search: string
  status: 301
} | null {
  if (pathname === '/rahulik' || pathname === '/rahulik/') {
    return { ...RAHULIK_REDIRECT }
  }
  return null
}
