import assert from 'node:assert/strict'
import { describe, it } from 'node:test'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

import { applyVisitorNewsletterProperty, isNewsletterConsent } from './notion-booking'

const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'messages')

function loadMessages(locale: 'et' | 'en' | 'ru') {
  return JSON.parse(readFileSync(join(messagesDir, `${locale}.json`), 'utf8')) as {
    StaticBookingInfo: { newsletterConsent: string }
    PrivaatsusPage: { s4Li: string[] }
  }
}

const visitorDbProperties = {
  Nimi: { type: 'title' },
  Uudiskiri: { type: 'checkbox' },
  Kinnitatud: { type: 'checkbox' },
}

describe('isNewsletterConsent', () => {
  it('ainult boolean true on nõusolek', () => {
    assert.equal(isNewsletterConsent(true), true)
    assert.equal(isNewsletterConsent(false), false)
    assert.equal(isNewsletterConsent(undefined), false)
    assert.equal(isNewsletterConsent(null), false)
    assert.equal(isNewsletterConsent('true'), false)
    assert.equal(isNewsletterConsent(1), false)
    assert.equal(isNewsletterConsent({}), false)
  })
})

describe('applyVisitorNewsletterProperty', () => {
  it('märgitud ruut kirjutab Uudiskiri = true', () => {
    const visitorProps: Record<string, unknown> = { Nimi: { title: [] } }
    applyVisitorNewsletterProperty(visitorProps, visitorDbProperties, true)
    assert.deepEqual(visitorProps.Uudiskiri, { checkbox: true })
    assert.equal('Kinnitatud' in visitorProps, false)
  })

  it('märkimata ruut ei kirjuta Uudiskiri välja', () => {
    const visitorProps: Record<string, unknown> = { Nimi: { title: [] } }
    applyVisitorNewsletterProperty(visitorProps, visitorDbProperties, false)
    assert.equal('Uudiskiri' in visitorProps, false)
  })

  it('puuduv nõusolek ei kirjuta Uudiskiri välja', () => {
    const visitorProps: Record<string, unknown> = { Nimi: { title: [] } }
    applyVisitorNewsletterProperty(visitorProps, visitorDbProperties, undefined)
    assert.equal('Uudiskiri' in visitorProps, false)
  })

  it('ilma Uudiskiri checkboxita ei kirjuta midagi', () => {
    const visitorProps: Record<string, unknown> = { Nimi: { title: [] } }
    applyVisitorNewsletterProperty(visitorProps, { Nimi: { type: 'title' } }, true)
    assert.deepEqual(visitorProps, { Nimi: { title: [] } })
  })
})

describe('uudiskirja tekstid ET/EN/RU', () => {
  it('vormi rida on kõigis keeltes ja ruut ei ole kohustuslik tekst', () => {
    const et = loadMessages('et')
    const en = loadMessages('en')
    const ru = loadMessages('ru')
    assert.equal(
      et.StaticBookingInfo.newsletterConsent,
      'Saadame paar korda aastas uudiseid, loobuda saab igal ajal.'
    )
    assert.equal(
      en.StaticBookingInfo.newsletterConsent,
      'We send news a few times a year; you can unsubscribe at any time.'
    )
    assert.equal(
      ru.StaticBookingInfo.newsletterConsent,
      'Несколько раз в год присылаем новости; отписаться можно в любой момент.'
    )
    for (const copy of [
      et.StaticBookingInfo.newsletterConsent,
      en.StaticBookingInfo.newsletterConsent,
      ru.StaticBookingInfo.newsletterConsent,
    ]) {
      assert.equal(copy.includes('*'), false)
    }
  })

  it('privaatsuspoliitika s4Li sisaldab uudiskirja lõiku', () => {
    const et = loadMessages('et').PrivaatsusPage.s4Li.at(-1)
    const en = loadMessages('en').PrivaatsusPage.s4Li.at(-1)
    const ru = loadMessages('ru').PrivaatsusPage.s4Li.at(-1)
    assert.equal(
      et,
      'Kui märgite broneerimisel nii, saadame teile paar korda aastas Papagoi Keskuse uudiseid e-postiga. Igas kirjas on loobumise võimalus; loobuda saab ka meile kirjutades. Õiguslik alus on teie nõusolek.'
    )
    assert.equal(
      en,
      'If you tick the box when booking, we will email you Papagoi Keskus news a few times a year. Every email includes an unsubscribe option; you can also unsubscribe by writing to us. The legal basis is your consent.'
    )
    assert.equal(
      ru,
      'Если при бронировании вы отметите согласие, мы будем несколько раз в год присылать вам новости Papagoi Keskus по электронной почте. В каждом письме есть возможность отписаться; отписаться можно также, написав нам. Правовым основанием является ваше согласие.'
    )
  })
})
