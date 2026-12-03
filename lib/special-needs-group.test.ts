import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { bookingGroupTypeLabel, groupTypeToNotionSelect } from './email-i18n'
import {
  SPECIAL_NEEDS_GROUP_TYPE,
  SPECIAL_NEEDS_MIN_PEOPLE,
  SPECIAL_NEEDS_NOTION_SELECT,
  confirmationUsesVipCopy,
  isSpecialNeedsGroupType,
} from './special-needs-group'
import { visitSlotConflict } from './notion-booking'
import { isVipGroupType, vipVisitPrice } from './vip-visit'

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
  it('ei rakenda VIP hinnaastmeid ega VIP kinnituskirja', () => {
    assert.equal(isVipGroupType(SPECIAL_NEEDS_GROUP_TYPE), false)
    assert.equal(vipVisitPrice(SPECIAL_NEEDS_MIN_PEOPLE), 100)
    const people = 6
    const regularPrice = people * 10
    assert.equal(regularPrice, 60)
    assert.notEqual(regularPrice, vipVisitPrice(people))
    assert.equal(confirmationUsesVipCopy(true, SPECIAL_NEEDS_GROUP_TYPE), false)
    assert.equal(confirmationUsesVipCopy(true, 'Erivajadustega grupp'), false)
    assert.equal(confirmationUsesVipCopy(true, 'vip-kulastus'), true)
    assert.equal(confirmationUsesVipCopy(true, 'perevisit'), true)
    assert.equal(confirmationUsesVipCopy(false, SPECIAL_NEEDS_GROUP_TYPE), false)
  })
})

describe('special needs slot sulgub VIP linnukese kaudu', () => {
  it('wantVip=true tühjale slotti on lubatud; hõivatud slot on SLOT_OCCUPIED; VIP slot on SLOT_VIP', () => {
    const emptyVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 0 } },
        'VIP külastus': { type: 'checkbox', checkbox: false },
      },
    }
    const occupiedVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 5 } },
        'VIP külastus': { type: 'checkbox', checkbox: false },
      },
    }
    const vipVisit = {
      properties: {
        Külalised: { type: 'rollup', rollup: { type: 'number', number: 2 } },
        'VIP külastus': { type: 'checkbox', checkbox: true },
      },
    }
    assert.equal(visitSlotConflict([emptyVisit], true), null)
    assert.equal(visitSlotConflict([occupiedVisit], true), 'SLOT_OCCUPIED')
    assert.equal(visitSlotConflict([vipVisit], false), 'SLOT_VIP')
    assert.equal(visitSlotConflict([vipVisit], true), 'SLOT_VIP')
  })
})
