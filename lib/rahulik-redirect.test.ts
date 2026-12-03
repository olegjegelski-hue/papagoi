import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { RAHULIK_REDIRECT, rahulikRedirect } from './rahulik-redirect'

describe('rahulikRedirect', () => {
  it('suunab /rahulik broneerimislehele Rahuliku tunni UTM-iga', () => {
    assert.deepEqual(rahulikRedirect('/rahulik'), {
      pathname: '/et/broneeri',
      search: '?utm_source=facebook&utm_medium=group&utm_campaign=rahulik_tund',
      status: 301,
    })
    assert.deepEqual(rahulikRedirect('/rahulik/'), RAHULIK_REDIRECT)
  })

  it('ei puutu teisi teid ega lokaliseeritud /rahulik teed', () => {
    assert.equal(rahulikRedirect('/et/rahulik'), null)
    assert.equal(rahulikRedirect('/et/broneeri'), null)
    assert.equal(rahulikRedirect('/rahulik/foo'), null)
    assert.equal(rahulikRedirect('/hommik'), null)
    assert.equal(rahulikRedirect('/toetused'), null)
  })
})
