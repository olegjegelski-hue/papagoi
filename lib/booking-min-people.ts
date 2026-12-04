/**
 * Broneeringu minimaalne grupi suurus tüübi järgi (vorm ja API).
 */

import { BABY_MORNING_MIN_PEOPLE, isBabyMorningGroupType } from '@/lib/baby-morning-group'
import { SPECIAL_NEEDS_MIN_PEOPLE, isSpecialNeedsGroupType } from '@/lib/special-needs-group'
import { VIP_MIN_PEOPLE, isVipGroupType } from '@/lib/vip-visit'

export function minGroupSizeForBooking(
  groupType?: string | null,
  isJoinRequest = false
): number {
  if (isVipGroupType(groupType)) return VIP_MIN_PEOPLE
  if (isSpecialNeedsGroupType(groupType)) return SPECIAL_NEEDS_MIN_PEOPLE
  if (isBabyMorningGroupType(groupType)) return BABY_MORNING_MIN_PEOPLE
  return isJoinRequest ? 1 : 3
}
