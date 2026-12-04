import assert from 'node:assert/strict'
import { describe, it } from 'node:test'

import { HOMMIK_REDIRECT, hommikRedirect } from './hommik-redirect'

describe('hommikRedirect', () => {
  it('suunab /hommik broneerimislehele Papagoihommiku UTM-iga', () => {
    assert.deepEqual(hommikRedirect('/hommik'), {
      pathname: '/et/broneeri',
      search: '?group=beebihommik&utm_source=facebook&utm_medium=group&utm_campaign=papagoihommik',
      status: 301,
    })
    assert.deepEqual(hommikRedirect('/hommik/'), HOMMIK_REDIRECT)
  })

  it('ei puutu teisi teid ega lokaliseeritud hommikut', () => {
    assert.equal(hommikRedirect('/et/hommik'), null)
    assert.equal(hommikRedirect('/et/broneeri'), null)
    assert.equal(hommikRedirect('/hommik/foo'), null)
    assert.equal(hommikRedirect('/toetused'), null)
  })
})
