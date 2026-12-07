import { describe, expect, it } from 'vitest'
import { pageHash, readPageLink } from './pageLink'

const isPage = (p: string): p is 'bank' | 'refs' => p === 'bank' || p === 'refs'

describe('pageLink', () => {
  it('lit un lien de page', () => {
    expect(readPageLink('#/scaleflow/refs', isPage)).toEqual({ space: 'scaleflow', page: 'refs' })
    expect(readPageLink('#/scaleflow/bank/', isPage)).toEqual({ space: 'scaleflow', page: 'bank' })
  })
  it('refuse le reste', () => {
    expect(readPageLink('', isPage)).toBeNull()
    expect(readPageLink('#access_token=abc', isPage)).toBeNull()
    expect(readPageLink('#/inconnu/bank', isPage)).toBeNull()
    expect(readPageLink('#/scaleflow/pasunepage', isPage)).toBeNull()
  })
  it('écrit un lien relu à l’identique', () => {
    expect(readPageLink(pageHash('iremotech', 'refs'), isPage)).toEqual({ space: 'iremotech', page: 'refs' })
  })
})
