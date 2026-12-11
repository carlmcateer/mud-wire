import { describe, expect, it } from 'vitest'
import { resolveUiMode } from './store'

describe('Simple / Advanced on load', () => {
  it('new visitors start Simple, existing users keep Advanced, a saved choice is kept', () => {
    expect(resolveUiMode(undefined)).toBe('simple')
    expect(resolveUiMode({ project: {}, theme: 'dark' })).toBe('advanced')
    expect(resolveUiMode({ uiMode: 'simple' })).toBe('simple')
    expect(resolveUiMode({ uiMode: 'advanced' })).toBe('advanced')
    expect(resolveUiMode({ uiMode: 'weird' })).toBe('advanced')
  })
})
