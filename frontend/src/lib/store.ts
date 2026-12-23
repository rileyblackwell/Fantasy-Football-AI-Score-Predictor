import { useSyncExternalStore } from 'react'
import type { Scoring } from './api'
import { MAX_PICKS } from './startSit'

/** A value shared across pages. Components read it with a hook, and anything can set it. */
export interface Store<T> {
  get: () => T
  set: (value: T) => void
  subscribe: (listener: () => void) => () => void
}

export function createStore<T>(initial: T, onChange?: (value: T) => void): Store<T> {
  let value = initial
  const listeners = new Set<() => void>()
  return {
    get: () => value,
    set(next) {
      if (Object.is(next, value)) return
      value = next
      onChange?.(next)
      for (const listener of listeners) listener()
    },
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

export function useStore<T>(store: Store<T>): T {
  return useSyncExternalStore(store.subscribe, store.get)
}

function read(key: string): string | null {
  try {
    return localStorage.getItem(key)
  } catch {
    return null // storage unavailable
  }
}

function save(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* storage unavailable */
  }
}

function readScoring(): Scoring {
  const saved = read('scoring')
  return saved === 'half' || saved === 'std' ? saved : 'ppr'
}

/** The scoring format is shared across pages and remembered between visits. */
const scoringStore = createStore<Scoring>(readScoring(), (value) => save('scoring', value))
export const useScoring = () => useStore(scoringStore)
export const setScoring = scoringStore.set

export type Theme = 'system' | 'light' | 'dark'
const THEME_ORDER: Theme[] = ['dark', 'light', 'system']

function readTheme(): Theme {
  const saved = read('theme')
  return saved === 'light' || saved === 'system' ? saved : 'dark'
}

function applyTheme(value: Theme) {
  if (typeof document === 'undefined') return
  if (value === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = value
}

/** Site color theme: dark by default; can be switched to light or to follow the OS. */
const themeStore = createStore<Theme>(readTheme(), (value) => {
  applyTheme(value)
  save('theme', value)
})
applyTheme(themeStore.get())
export const useTheme = () => useStore(themeStore)

export function cycleTheme() {
  themeStore.set(THEME_ORDER[(THEME_ORDER.indexOf(themeStore.get()) + 1) % THEME_ORDER.length])
}

function readRoster(): string[] {
  try {
    const parsed: unknown = JSON.parse(read('roster') ?? '[]')
    if (!Array.isArray(parsed)) return []
    return [...new Set(parsed.filter((id): id is string => typeof id === 'string' && !!id.trim()).map((id) => id.trim()))]
  } catch {
    return []
  }
}

/** Local "My team" watchlist remembered across visits in localStorage. */
const rosterStore = createStore<string[]>(readRoster(), (ids) => save('roster', JSON.stringify(ids)))
export const useRoster = () => useStore(rosterStore)

export function isOnRoster(id: string): boolean {
  return rosterStore.get().includes(id)
}

export function toggleRoster(id: string): void {
  const ids = rosterStore.get()
  rosterStore.set(ids.includes(id) ? ids.filter((p) => p !== id) : [...ids, id])
}

export interface ComparePick {
  player_id: string
  name: string
  team: string
  position: string
  headshot_url: string
}

/** Cross-page Quick-Compare tray for sending players from Projections or Waivers into Start/Sit. */
const compareStore = createStore<ComparePick[]>([])
export const useCompareList = () => useStore(compareStore)

export function isComparing(id: string): boolean {
  return compareStore.get().some((p) => p.player_id === id)
}

export function toggleCompare(pick: ComparePick): void {
  const list = compareStore.get()
  if (isComparing(pick.player_id)) removeCompare(pick.player_id)
  else if (list.length < MAX_PICKS) compareStore.set([...list, pick])
}

export function removeCompare(id: string): void {
  compareStore.set(compareStore.get().filter((p) => p.player_id !== id))
}

export function clearCompare(): void {
  compareStore.set([])
}
