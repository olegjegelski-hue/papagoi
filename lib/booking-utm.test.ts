import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import {
  UTM_VALUE_MAX,
  formatUtmSource,
  sanitizeUtmValue,
  utmParamsFromSearch,
} from './booking-utm'

describe('sanitizeUtmValue', () => {
  it('jätab tähed, numbrid, _, - ja .', () => {
    assert.equal(sanitizeUtmValue('kinnituskiri'), 'kinnituskiri')
    assert.equal(sanitizeUtmValue('papagoi_keskus'), 'papagoi_keskus')
    assert.equal(sanitizeUtmValue('facebook.group-1'), 'facebook.group-1')
  })

  it('eemaldab tühikud, kaldkriipsud ja süstimise', () => {
    assert.equal(sanitizeUtmValue('foo bar'), 'foobar')
    assert.equal(sanitizeUtmValue('a/b'), 'ab')
    assert.equal(sanitizeUtmValue("facebook';alert(1)//"), 'facebookalert1')
    assert.equal(sanitizeUtmValue('<script>'), 'script')
  })

  it('kärbib ~100 märgini ja tühjendab mitte-stringi', () => {
    assert.equal(sanitizeUtmValue('a'.repeat(UTM_VALUE_MAX + 20)).length, UTM_VALUE_MAX)
    assert.equal(sanitizeUtmValue(undefined), '')
    assert.equal(sanitizeUtmValue(null), '')
    assert.equal(sanitizeUtmValue(1), '')
  })
})

describe('utmParamsFromSearch', () => {
  it('võtab kolm UTM välja URL-ist', () => {
    assert.deepEqual(
      utmParamsFromSearch(
        '?utm_source=facebook&utm_medium=group&utm_campaign=papagoihommik&other=x'
      ),
      {
        utm_source: 'facebook',
        utm_medium: 'group',
        utm_campaign: 'papagoihommik',
      }
    )
  })

  it('ilma UTM-ita on objekt tühi', () => {
    assert.deepEqual(utmParamsFromSearch('?group=vip'), {})
    assert.deepEqual(utmParamsFromSearch(''), {})
  })

  it('saadab kaasa ainult olemasolevad UTM-väljad', () => {
    assert.deepEqual(utmParamsFromSearch('utm_source=kinnituskiri'), {
      utm_source: 'kinnituskiri',
    })
  })
})

describe('formatUtmSource', () => {
  it('vormib source / medium / campaign', () => {
    assert.equal(
      formatUtmSource({
        utm_source: 'kinnituskiri',
        utm_medium: 'email',
        utm_campaign: 'papagoi_keskus',
      }),
      'kinnituskiri / email / papagoi_keskus'
    )
    assert.equal(
      formatUtmSource({
        utm_source: 'facebook',
        utm_medium: 'group',
        utm_campaign: 'papagoihommik',
      }),
      'facebook / group / papagoihommik'
    )
  })

  it('ilma UTM-ita ei tagasta väärtust (välja ei kirjutata)', () => {
    assert.equal(formatUtmSource({}), undefined)
    assert.equal(
      formatUtmSource({ utm_source: '', utm_medium: '', utm_campaign: '' }),
      undefined
    )
    assert.equal(formatUtmSource({ utm_source: '!!!' }), undefined)
  })

  it('puhastab osad ja jätab tühja koha, kui mõni puudub', () => {
    assert.equal(
      formatUtmSource({ utm_source: 'facebook<script>' }),
      'facebookscript /  / '
    )
  })
})
