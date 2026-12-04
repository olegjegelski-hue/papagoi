import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  bookingGroupTypeLabel,
  groupTypeToNotionSelect,
  reviewDonateVariant,
  reviewFundingVariant,
  reviewInviteBoxKind,
  shouldShowReviewDonationLine,
} from './email-i18n'
import { applyVisitSlotCheckboxes } from './notion-booking'
import { minGroupSizeForBooking } from './booking-min-people'
import { HOMMIK_REDIRECT, hommikRedirect } from './hommik-redirect'
import { SPECIAL_NEEDS_GROUP_TYPE } from './special-needs-group'
import { VIP_GROUP_TYPE, groupTypeFromQuery, isVipGroupType, vipVisitPrice } from './vip-visit'
import {
  BABY_MORNING_GROUP_TYPE,
  BABY_MORNING_MIN_PEOPLE,
  BABY_MORNING_NOTION_SELECT,
  isBabyMorningGroupType,
} from './baby-morning-group'

const visitsDbProperties = {
  'VIP külastus': { type: 'checkbox' },
  'Suletud slot': { type: 'checkbox' },
}

describe('isBabyMorningGroupType', () => {
  it('tunneb vormi väärtuse, Notioni Selecti ja sildid', () => {
    assert.equal(isBabyMorningGroupType(BABY_MORNING_GROUP_TYPE), true)
    assert.equal(isBabyMorningGroupType('Beebihommik'), true)
    assert.equal(isBabyMorningGroupType('Baby morning'), true)
    assert.equal(isBabyMorningGroupType('Утро для малышей'), true)
    assert.equal(isBabyMorningGroupType('perevisit'), false)
    assert.equal(isBabyMorningGroupType(SPECIAL_NEEDS_GROUP_TYPE), false)
    assert.equal(isBabyMorningGroupType(VIP_GROUP_TYPE), false)
    assert.equal(isBabyMorningGroupType(''), false)
    assert.equal(isBabyMorningGroupType(null), false)
  })
})

describe('groupTypeToNotionSelect Beebihommik', () => {
  it('kirjutab Külastajad „Grupi tüüp“ = Beebihommik', () => {
    assert.equal(groupTypeToNotionSelect(BABY_MORNING_GROUP_TYPE), BABY_MORNING_NOTION_SELECT)
    assert.equal(groupTypeToNotionSelect('Beebihommik'), BABY_MORNING_NOTION_SELECT)
    assert.equal(groupTypeToNotionSelect('perevisit'), 'Perevisit')
  })
})

describe('bookingGroupTypeLabel Beebihommik', () => {
  it('annab ET/EN/RU sildid kinnituskirjale, ilma Perevisitit muutmata', () => {
    assert.equal(bookingGroupTypeLabel('et', BABY_MORNING_GROUP_TYPE), 'Beebihommik')
    assert.equal(bookingGroupTypeLabel('en', BABY_MORNING_GROUP_TYPE), 'Baby morning')
    assert.equal(bookingGroupTypeLabel('ru', BABY_MORNING_GROUP_TYPE), 'Утро для малышей')
    assert.equal(bookingGroupTypeLabel('et', 'perevisit'), 'Perevisit')
  })
})

describe('Beebihommik ei ole VIP ega suletud slot', () => {
  it('ei rakenda VIP hinnaastmeid; hind = inimesed × 10 €', () => {
    assert.equal(isVipGroupType(BABY_MORNING_GROUP_TYPE), false)
    const people = 6
    assert.equal(people * 10, 60)
    assert.equal(vipVisitPrice(people), 100)
    assert.notEqual(people * 10, vipVisitPrice(people))
  })

  it('Külastused properties ei saa „Suletud slot“ ega „VIP külastus“ linnukest', () => {
    const visitProps: Record<string, unknown> = {}
    applyVisitSlotCheckboxes(visitProps, visitsDbProperties, { closedSlot: false, vip: false })
    assert.equal('Suletud slot' in visitProps, false)
    assert.equal('VIP külastus' in visitProps, false)
  })
})

describe('minGroupSizeForBooking Beebihommik (API)', () => {
  it('lükkab alla 6 inimese tagasi ka liitumisel', () => {
    assert.equal(minGroupSizeForBooking(BABY_MORNING_GROUP_TYPE), BABY_MORNING_MIN_PEOPLE)
    assert.equal(minGroupSizeForBooking(BABY_MORNING_GROUP_TYPE, true), 6)
    assert.equal(minGroupSizeForBooking(BABY_MORNING_GROUP_TYPE, false) > 5, true)
    assert.equal(minGroupSizeForBooking('perevisit', false), 3)
    assert.equal(minGroupSizeForBooking('perevisit', true), 1)
    assert.equal(minGroupSizeForBooking(VIP_GROUP_TYPE), 1)
    assert.equal(minGroupSizeForBooking(SPECIAL_NEEDS_GROUP_TYPE), 6)
  })
})

describe('groupTypeFromQuery Beebihommik', () => {
  it('?group=beebihommik eelvalib Beebihommiku; VIP jääb VIP-iks', () => {
    assert.equal(groupTypeFromQuery('beebihommik'), BABY_MORNING_GROUP_TYPE)
    assert.equal(groupTypeFromQuery('Beebihommik'), BABY_MORNING_GROUP_TYPE)
    assert.equal(groupTypeFromQuery('vip'), VIP_GROUP_TYPE)
    assert.equal(groupTypeFromQuery('kool'), '')
    assert.equal(groupTypeFromQuery(undefined), '')
  })
})

describe('arvustuskiri: Beebihommik nagu Perevisit', () => {
  it('annetuse rida + lapsevanema toetuste variant', () => {
    for (const groupType of [BABY_MORNING_GROUP_TYPE, 'Beebihommik', 'Baby morning']) {
      assert.equal(shouldShowReviewDonationLine(groupType), true, groupType)
      assert.equal(reviewDonateVariant(groupType), 'default', groupType)
      assert.equal(reviewFundingVariant(groupType), 'parent', groupType)
      assert.equal(reviewInviteBoxKind(groupType), 'parent', groupType)
    }
  })
})

describe('hommikRedirect Beebihommik', () => {
  it('suunab /hommik koos group=beebihommik ja olemasolevate UTM-idega', () => {
    assert.deepEqual(hommikRedirect('/hommik'), {
      pathname: '/et/broneeri',
      search: '?group=beebihommik&utm_source=facebook&utm_medium=group&utm_campaign=papagoihommik',
      status: 301,
    })
    assert.equal(HOMMIK_REDIRECT.search.includes('group=beebihommik'), true)
    assert.equal(HOMMIK_REDIRECT.search.includes('utm_source=facebook'), true)
    assert.equal(HOMMIK_REDIRECT.search.includes('utm_medium=group'), true)
    assert.equal(HOMMIK_REDIRECT.search.includes('utm_campaign=papagoihommik'), true)
  })
})
