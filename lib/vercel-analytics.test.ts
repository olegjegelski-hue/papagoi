import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { describe, it } from 'node:test'
import { fileURLToPath } from 'node:url'

import {
  isVercelAnalyticsInternalPath,
  vercelAnalyticsBeforeSend,
} from './vercel-analytics'

const messagesDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'messages')

function loadMessages(locale: 'et' | 'en' | 'ru') {
  return JSON.parse(readFileSync(join(messagesDir, `${locale}.json`), 'utf8')) as {
    PrivaatsusPage: { s8VercelAnalytics: string }
  }
}

function pageview(url: string) {
  return { type: 'pageview' as const, url }
}

describe('isVercelAnalyticsInternalPath', () => {
  it('tunnistab /api, töötajate vaate, trüki ja /dev sisemiseks', () => {
    assert.equal(isVercelAnalyticsInternalPath('/api'), true)
    assert.equal(isVercelAnalyticsInternalPath('/api/bookings'), true)
    assert.equal(isVercelAnalyticsInternalPath('/api/gift-card-staff/login'), true)
    assert.equal(isVercelAnalyticsInternalPath('/et/kinkekaart/keskus'), true)
    assert.equal(isVercelAnalyticsInternalPath('/en/kinkekaart/keskus/'), true)
    assert.equal(isVercelAnalyticsInternalPath('/ru/kinkekaart/truki'), true)
    assert.equal(isVercelAnalyticsInternalPath('/kinkekaart/truki'), true)
    assert.equal(isVercelAnalyticsInternalPath('/dev'), true)
    assert.equal(isVercelAnalyticsInternalPath('/dev/kinkekaart-eelvaade'), true)
  })

  it('jätab avalikud lehed sisse, sh lunastuse', () => {
    assert.equal(isVercelAnalyticsInternalPath('/et'), false)
    assert.equal(isVercelAnalyticsInternalPath('/et/broneeri'), false)
    assert.equal(isVercelAnalyticsInternalPath('/en/kinkekaart'), false)
    assert.equal(isVercelAnalyticsInternalPath('/et/kinkekaart/lunasta'), false)
    assert.equal(isVercelAnalyticsInternalPath('/et/kinkekaart/aitah'), false)
    assert.equal(isVercelAnalyticsInternalPath('/et/privaatsus'), false)
  })
})

describe('vercelAnalyticsBeforeSend', () => {
  it('sisemine tee → null', () => {
    assert.equal(
      vercelAnalyticsBeforeSend(pageview('https://papagoi.ee/et/kinkekaart/keskus')),
      null
    )
    assert.equal(
      vercelAnalyticsBeforeSend(pageview('https://papagoi.ee/api/gift-card-staff/login')),
      null
    )
    assert.equal(
      vercelAnalyticsBeforeSend(pageview('https://papagoi.ee/en/kinkekaart/truki?code=PK-ABC')),
      null
    )
    assert.equal(
      vercelAnalyticsBeforeSend(pageview('https://papagoi.ee/dev/kinkekaart-eelvaade')),
      null
    )
  })

  it('jätab päringust ainult utm_* ja eemaldab e-posti, koodi ja muu', () => {
    const result = vercelAnalyticsBeforeSend(
      pageview(
        'https://papagoi.ee/et/broneeri?utm_source=facebook&utm_medium=group&utm_campaign=papagoihommik&utm_content=ad1&utm_term=papagoi&email=a@b.ee&code=PK-WN4K4VXV&gclid=xyz'
      )
    )
    assert.ok(result)
    assert.equal(result.type, 'pageview')
    const url = new URL(result.url)
    assert.equal(url.pathname, '/et/broneeri')
    assert.equal(url.searchParams.get('utm_source'), 'facebook')
    assert.equal(url.searchParams.get('utm_medium'), 'group')
    assert.equal(url.searchParams.get('utm_campaign'), 'papagoihommik')
    assert.equal(url.searchParams.get('utm_content'), 'ad1')
    assert.equal(url.searchParams.get('utm_term'), 'papagoi')
    assert.equal(url.searchParams.get('email'), null)
    assert.equal(url.searchParams.get('code'), null)
    assert.equal(url.searchParams.get('gclid'), null)
    assert.equal([...url.searchParams.keys()].sort().join(','), 'utm_campaign,utm_content,utm_medium,utm_source,utm_term')
  })

  it('lunastuse kood ei lähe kaasa, leht ise jääb sisse', () => {
    const result = vercelAnalyticsBeforeSend(
      pageview('https://papagoi.ee/et/kinkekaart/lunasta?code=PK-SECRET')
    )
    assert.ok(result)
    const url = new URL(result.url)
    assert.equal(url.pathname, '/et/kinkekaart/lunasta')
    assert.equal(url.search, '')
  })
})

describe('privaatsuslehe Vercel Analyticsi lause', () => {
  it('on olemas et/en/ru', () => {
    const et = loadMessages('et').PrivaatsusPage.s8VercelAnalytics
    const en = loadMessages('en').PrivaatsusPage.s8VercelAnalytics
    const ru = loadMessages('ru').PrivaatsusPage.s8VercelAnalytics
    assert.equal(
      et,
      'Külastuste anonüümseks loendamiseks kasutame Vercel Web Analyticsit, mis ei kasuta küpsiseid ega salvesta isikut tuvastavaid andmeid.'
    )
    assert.equal(
      en,
      'We use Vercel Web Analytics to count visits anonymously; it does not use cookies or store personally identifying data.'
    )
    assert.equal(
      ru,
      'Для анонимного подсчёта посещений мы используем Vercel Web Analytics, который не использует cookie и не сохраняет данные, позволяющие идентифицировать личность.'
    )
  })
})
