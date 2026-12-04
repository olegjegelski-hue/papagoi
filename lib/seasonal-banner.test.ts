import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  getSeasonalBannerPeriod,
  shouldPromoteHomeGiftCardCta,
  tallinnDateTimeIso,
} from './seasonal-banner'

const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'messages')

function loadMessages(locale: 'et' | 'en' | 'ru') {
  return JSON.parse(readFileSync(join(messagesDir, `${locale}.json`), 'utf8')) as {
    SeasonalBanner: Record<string, string>
    KinkekaartPage: { instantNote: string }
  }
}

/** UTC hetk, mil Europe/Tallinn näitab antud seinaaega (talvel UTC+2). */
function atTallinnWinter(isoLocal: string): Date {
  return new Date(`${isoLocal}+02:00`)
}

describe('getSeasonalBannerPeriod', () => {
  it('24.12.2026 23:59 Tallinn → jõulutekst', () => {
    const now = atTallinnWinter('2026-12-24T23:59:59')
    assert.equal(tallinnDateTimeIso(now), '2026-12-24T23:59:59')
    assert.equal(getSeasonalBannerPeriod(now), 'christmas')
    assert.equal(shouldPromoteHomeGiftCardCta('christmas'), true)
  })

  it('25.12.2026 00:00 Tallinn → broneeri', () => {
    const now = atTallinnWinter('2026-12-25T00:00:00')
    assert.equal(tallinnDateTimeIso(now), '2026-12-25T00:00:00')
    assert.equal(getSeasonalBannerPeriod(now), 'after')
    assert.equal(shouldPromoteHomeGiftCardCta('after'), false)
  })

  it('10.01.2027 23:59 Tallinn → broneeri, 11.01 → midagi', () => {
    const lastAfter = atTallinnWinter('2027-01-10T23:59:59')
    const firstHidden = atTallinnWinter('2027-01-11T00:00:00')
    assert.equal(getSeasonalBannerPeriod(lastAfter), 'after')
    assert.equal(getSeasonalBannerPeriod(firstHidden), 'hidden')
    assert.equal(shouldPromoteHomeGiftCardCta('hidden'), false)
  })
})

describe('SeasonalBanner i18n', () => {
  it('võtmed on kõigis kolmes keeles olemas ja samad', () => {
    const et = loadMessages('et')
    const en = loadMessages('en')
    const ru = loadMessages('ru')
    const keys = Object.keys(et.SeasonalBanner).sort()
    assert.deepEqual(keys, ['afterCta', 'afterText', 'christmasCta', 'christmasText'])
    assert.deepEqual(Object.keys(en.SeasonalBanner).sort(), keys)
    assert.deepEqual(Object.keys(ru.SeasonalBanner).sort(), keys)
    assert.equal(
      et.SeasonalBanner.christmasText,
      'Jõulukink, mis jõuab kohe e-postile — kinkekaart papagoide juurde.'
    )
    assert.equal(et.SeasonalBanner.christmasCta, 'Osta kinkekaart')
    assert.equal(
      et.SeasonalBanner.afterText,
      'Said jõuludeks kinkekaardi? Broneeri aeg koolivaheajaks.'
    )
    assert.equal(et.SeasonalBanner.afterCta, 'Broneeri aeg')
    assert.ok(et.KinkekaartPage.instantNote)
    assert.ok(en.KinkekaartPage.instantNote)
    assert.ok(ru.KinkekaartPage.instantNote)
    assert.equal(
      et.KinkekaartPage.instantNote,
      'Kinkekaart jõuab kohe pärast makset e-postile — sobib ka viimasel minutil.'
    )
  })
})
