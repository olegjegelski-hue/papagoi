/**
 * Grupi tüüp „Beebihommik“ — tavahind (10 € / inimene), min 6 inimest.
 * Slotti ei suleta: VIP linnukest ega „Suletud slot“ ei panda.
 */

export const BABY_MORNING_GROUP_TYPE = 'beebihommik'
export const BABY_MORNING_NOTION_SELECT = 'Beebihommik'
export const BABY_MORNING_MIN_PEOPLE = 6

export function isBabyMorningGroupType(groupType?: string | null): boolean {
  if (!groupType) return false
  const n = groupType.trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, '')
  const compact = n.replace(/-/g, '')
  return (
    n === BABY_MORNING_GROUP_TYPE ||
    compact === 'beebihommik' ||
    compact === 'babymorning' ||
    compact === 'утродлямалышей'
  )
}
