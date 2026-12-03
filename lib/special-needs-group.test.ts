import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { bookingGroupTypeLabel, groupTypeToNotionSelect } from './email-i18n'
import {
  applyVisitSlotCheckboxes,
  visitSlotConflict,
} from './notion-booking'
import {
  CLOSED_SLOT_NOTION_CHECKBOX,
  SPECIAL_NEEDS_GROUP_TYPE,
  SPECIAL_NEEDS_MIN_PEOPLE,
  SPECIAL_NEEDS_NOTION_SELECT,
  extractClosedSlotFlag,
  isSpecialNeedsGroupType,
} from './special-needs-group'
import { extractVipFlag, isVipGroupType, vipVisitPrice } from './vip-visit'

const visitsDbProperties = {
  'VIP külastus': { type: 'checkbox' },
  'Suletud slot': { type: 'checkbox' },
}

describe('isSpecialNeedsGroupType', () => {
  it('tunneb vormi väärtuse ja Notioni Selecti nime', () => {
    assert.equal(isSpecialNeedsGroupType(SPECIAL_NEEDS_GROUP_TYPE), true)
    assert.equal(isSpecialNeedsGroupType('Erivajadustega grupp'), true)
    assert.equal(isSpecialNeedsGroupType('Special needs group'), true)
    assert.equal(isSpecialNeedsGroupType('Группа с особыми потребностями'), true)
    assert.equal(isSpecialNeedsGroupType('perevisit'), false)
    assert.equal(isSpecialNeedsGroupType('vip-kulastus'), false)
    assert.equal(isSpecialNeedsGroupType(''), false)
    assert.equal(isSpecialNeedsGroupType(null), false)
  })
})

describe('groupTypeToNotionSelect special needs', () => {
  it('kirjutab Külastajad „Grupi tüüp“ = Erivajadustega grupp', () => {
    assert.equal(groupTypeToNotionSelect(SPECIAL_NEEDS_GROUP_TYPE), SPECIAL_NEEDS_NOTION_SELECT)
    assert.equal(groupTypeToNotionSelect('Erivajadustega grupp'), SPECIAL_NEEDS_NOTION_SELECT)
    assert.equal(groupTypeToNotionSelect('Special needs group'), SPECIAL_NEEDS_NOTION_SELECT)
    assert.equal(groupTypeToNotionSelect('vip-kulastus'), 'VIP külastus')
    assert.equal(groupTypeToNotionSelect('perevisit'), 'Perevisit')
  })
})

describe('bookingGroupTypeLabel special needs', () => {
  it('annab ET/EN/RU sildid', () => {
    assert.equal(bookingGroupTypeLabel('et', SPECIAL_NEEDS_GROUP_TYPE), 'Erivajadustega grupp')
    assert.equal(bookingGroupTypeLabel('en', SPECIAL_NEEDS_GROUP_TYPE), 'Special needs group')
    assert.equal(bookingGroupTypeLabel('ru', SPECIAL_NEEDS_GROUP_TYPE), 'Группа с особыми потребностями')
  })
})

describe('special needs ei ole VIP', () => {
  it('ei rakenda VIP hinnaastmeid', () => {
    assert.equal(isVipGroupType(SPECIAL_NEEDS_GROUP_TYPE), false)
    assert.equal(vipVisitPrice(SPECIAL_NEEDS_MIN_PEOPLE), 100)
    const people = 6
    const regularPrice = people * 10
    assert.equal(regularPrice, 60)
    assert.notEqual(regularPrice, vipVisitPrice(people))
  })
})

describe('erivajadustega broneering → Suletud slot, mitte VIP külastus', () => {
  it('Külastused properties sisaldab „Suletud slot“ ja EI sisalda „VIP külastus“', () => {
    const visitProps: Record<string, unknown> = {}
    applyVisitSlotCheckboxes(visitProps, visitsDbProperties, { closedSlot: true, vip: false })
    assert.deepEqual(visitProps[CLOSED_SLOT_NOTION_CHECKBOX], { checkbox: true })
    assert.equal('VIP külastus' in visitProps, false)
    const pageProps = {
      'VIP külastus': { type: 'checkbox', checkbox: false },
      'Suletud slot': { type: 'checkbox', checkbox: true },
    }
    assert.equal(extractClosedSlotFlag(pageProps), true)
    assert.equal(extractVipFlag(pageProps), false)
  })

  it('VIP broneering paneb VIP linnukese, mitte Suletud slot', () => {
    const visitProps: Record<string, unknown> = {}
    applyVisitSlotCheckboxes(visitProps, visitsDbProperties, { vip: true, closedSlot: false })
    assert.deepEqual(visitProps['VIP külastus'], { checkbox: true })
    assert.equal(CLOSED_SLOT_NOTION_CHECKBOX in visitProps, false)
    const pageProps = {
      'VIP külastus': { type: 'checkbox', checkbox: true },
      'Suletud slot': { type: 'checkbox', checkbox: false },
    }
    assert.equal(extractVipFlag(pageProps), true)
    assert.equal(extractClosedSlotFlag(pageProps), false)
  })
})

describe('suletud slot lükkab teise broneeringu samale ajale tagasi', () => {
  it('Suletud slot (ilma VIP linnukeseta) on teistele suletud', () => {
    const closedVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 6 } },
        'VIP külastus': { type: 'checkbox', checkbox: false },
        'Suletud slot': { type: 'checkbox', checkbox: true },
      },
    }
    assert.equal(visitSlotConflict([closedVisit], false), 'SLOT_VIP')
    assert.equal(visitSlotConflict([closedVisit], true), 'SLOT_VIP')
    assert.equal(visitSlotConflict([closedVisit], false, true), 'SLOT_VIP')
  })

  it('wantClosedSlot=true tühjale slotti on lubatud; hõivatud slot on SLOT_OCCUPIED', () => {
    const emptyVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 0 } },
        'VIP külastus': { type: 'checkbox', checkbox: false },
        'Suletud slot': { type: 'checkbox', checkbox: false },
      },
    }
    const occupiedVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 5 } },
        'VIP külastus': { type: 'checkbox', checkbox: false },
        'Suletud slot': { type: 'checkbox', checkbox: false },
      },
    }
    assert.equal(visitSlotConflict([emptyVisit], false, true), null)
    assert.equal(visitSlotConflict([occupiedVisit], false, true), 'SLOT_OCCUPIED')
    assert.equal(visitSlotConflict([occupiedVisit], false), null)
  })
})
