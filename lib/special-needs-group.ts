/**
 * Grupi tüüp „Erivajadustega grupp“ — suletud slot (VIP linnuke), tavahind.
 * VIP hinnaastmeid ja VIP kirju ei rakendata.
 */

export const SPECIAL_NEEDS_GROUP_TYPE = 'erivajadustega-grupp'
export const SPECIAL_NEEDS_NOTION_SELECT = 'Erivajadustega grupp'
export const SPECIAL_NEEDS_MIN_PEOPLE = 6

export function isSpecialNeedsGroupType(groupType?: string | null): boolean {
  if (!groupType) return false
  const n = groupType.trim().toLowerCase().replace(/_/g, '-').replace(/\s+/g, '')
  const compact = n.replace(/-/g, '')
  return (
    n === SPECIAL_NEEDS_GROUP_TYPE ||
    compact === 'erivajadustegagrupp' ||
    compact === 'specialneedsgroup' ||
    compact === 'specialneeds' ||
    compact === 'группасособымипотребностями'
  )
}

/** Külastused „VIP külastus“ linnuke sulgeb slotti; kinnituskiri jääb tavaliseks. */
export function confirmationUsesVipCopy(
  visitVipFlag: boolean,
  groupType?: string | null
): boolean {
  if (isSpecialNeedsGroupType(groupType)) return false
  return visitVipFlag
}
