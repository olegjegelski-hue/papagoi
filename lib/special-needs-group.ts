/**
 * Grupi tüüp „Erivajadustega grupp“ — suletud slot (Külastused „Suletud slot“), tavahind.
 * VIP hinnaastmeid, VIP linnukest ja VIP kirju ei rakendata.
 */

export const SPECIAL_NEEDS_GROUP_TYPE = 'erivajadustega-grupp'
export const SPECIAL_NEEDS_NOTION_SELECT = 'Erivajadustega grupp'
export const SPECIAL_NEEDS_MIN_PEOPLE = 6
export const CLOSED_SLOT_NOTION_CHECKBOX = 'Suletud slot'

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

export function isClosedSlotPropertyName(key: string): boolean {
  const n = key
    .toLowerCase()
    .replace(/ä/g, 'a')
    .replace(/ö/g, 'o')
    .replace(/ü/g, 'u')
    .replace(/õ/g, 'o')
    .replace(/\s+/g, '')
  return n === 'suletudslot'
}

export function extractClosedSlotFlag(properties: Record<string, any> | null | undefined): boolean {
  if (!properties) return false
  for (const key of Object.keys(properties)) {
    if (!isClosedSlotPropertyName(key)) continue
    const prop = properties[key]
    if (prop?.type === 'checkbox') return Boolean(prop.checkbox)
    if (prop?.type === 'formula' && typeof prop.formula?.boolean === 'boolean') {
      return prop.formula.boolean
    }
    if (prop?.type === 'rollup') {
      if (prop.rollup?.type === 'checkbox') return Boolean(prop.rollup.checkbox)
      if (typeof prop.rollup?.boolean === 'boolean') return prop.rollup.boolean
    }
  }
  return false
}
