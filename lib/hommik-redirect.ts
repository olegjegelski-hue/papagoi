/**
 * Kampaania lühilink /hommik → broneerimisleht Papagoihommiku UTM-iga.
 * Muid teid ei puutu.
 */

export const HOMMIK_REDIRECT = {
  pathname: '/et/broneeri',
  search: '?group=beebihommik&utm_source=facebook&utm_medium=group&utm_campaign=papagoihommik',
  status: 301 as const,
}

export function hommikRedirect(pathname: string): {
  pathname: string
  search: string
  status: 301
} | null {
  if (pathname === '/hommik' || pathname === '/hommik/') {
    return { ...HOMMIK_REDIRECT }
  }
  return null
}
