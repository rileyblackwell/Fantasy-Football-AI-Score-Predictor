import { describe, expect, it, vi } from 'vitest'
import { createStore, isComparing, isOnRoster, removeCompare, toggleCompare, toggleRoster } from './store'
import { MAX_PICKS } from './startSit'

const pick = (id: string) => ({ player_id: id, name: id, team: 'DET', position: 'WR', headshot_url: '' })

describe('createStore', () => {
  it('tells listeners about changes only', () => {
    const store = createStore('a')
    const listener = vi.fn()
    const stop = store.subscribe(listener)
    store.set('a')
    expect(listener).not.toHaveBeenCalled()
    store.set('b')
    expect(store.get()).toBe('b')
    expect(listener).toHaveBeenCalledTimes(1)
    stop()
    store.set('c')
    expect(listener).toHaveBeenCalledTimes(1)
  })
})

describe('roster and compare tray', () => {
  it('toggles a player on and off my team', () => {
    toggleRoster('x')
    expect(isOnRoster('x')).toBe(true)
    toggleRoster('x')
    expect(isOnRoster('x')).toBe(false)
  })

  it('caps the compare tray', () => {
    for (let i = 0; i <= MAX_PICKS; i++) toggleCompare(pick(`p${i}`))
    expect(isComparing('p0')).toBe(true)
    expect(isComparing(`p${MAX_PICKS}`)).toBe(false)
    removeCompare('p0')
    expect(isComparing('p0')).toBe(false)
  })
})
