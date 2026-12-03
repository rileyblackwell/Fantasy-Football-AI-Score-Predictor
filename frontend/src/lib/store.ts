import { ref, watch } from 'vue'
import type { Scoring } from './api'
import { MAX_PICKS } from './startSit'

function readScoring(): Scoring {
  try {
    const saved = localStorage.getItem('scoring')
    if (saved === 'ppr' || saved === 'half' || saved === 'std') return saved
  } catch {
    /* storage unavailable */
  }
  return 'ppr'
}

/** The scoring format is shared across pages and remembered between visits. */
export const scoring = ref<Scoring>(readScoring())

watch(scoring, (value) => {
  try {
    localStorage.setItem('scoring', value)
  } catch {
    /* storage unavailable */
  }
})

export type Theme = 'system' | 'light' | 'dark'
const THEME_ORDER: Theme[] = ['system', 'light', 'dark']

function readTheme(): Theme {
  try {
    const saved = localStorage.getItem('theme')
    if (saved === 'light' || saved === 'dark') return saved
  } catch {
    /* storage unavailable */
  }
  return 'system'
}

function applyTheme(value: Theme) {
  if (typeof document === 'undefined') return
  if (value === 'system') delete document.documentElement.dataset.theme
  else document.documentElement.dataset.theme = value
}

/** Site color theme: follows OS preference by default, or can be pinned to light or dark. */
export const theme = ref<Theme>(readTheme())
applyTheme(theme.value)

watch(theme, (value) => {
  applyTheme(value)
  try {
    if (value === 'system') localStorage.removeItem('theme')
    else localStorage.setItem('theme', value)
  } catch {
    /* storage unavailable */
  }
})

export function cycleTheme() {
  theme.value = THEME_ORDER[(THEME_ORDER.indexOf(theme.value) + 1) % THEME_ORDER.length]
}

function readRoster(): string[] {
  try {
    const raw = localStorage.getItem('roster')
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    if (!Array.isArray(parsed)) return []
    const seen = new Set<string>()
    for (const id of parsed) {
      if (typeof id === 'string' && id.trim()) seen.add(id.trim())
    }
    return [...seen]
  } catch {
    return []
  }
}

/** Local "My Roster" watchlist remembered across visits in localStorage. */
export const roster = ref<string[]>(readRoster())

watch(
  roster,
  (ids) => {
    try {
      localStorage.setItem('roster', JSON.stringify(ids))
    } catch {
      /* storage unavailable */
    }
  },
  { deep: true },
)

export function isOnRoster(id: string): boolean {
  return roster.value.includes(id)
}

export function toggleRoster(id: string): void {
  roster.value = roster.value.includes(id) ? roster.value.filter((p) => p !== id) : [...roster.value, id]
}

export function clearRoster(): void {
  roster.value = []
}

export interface ComparePick {
  player_id: string
  name: string
  team: string
  position: string
  headshot_url: string
}

/** Cross-page Quick-Compare tray for sending players from Projections or Waivers into Start/Sit. */
export const compareList = ref<ComparePick[]>([])

export function isComparing(id: string): boolean {
  return compareList.value.some((p) => p.player_id === id)
}

export function toggleCompare(pick: ComparePick): void {
  if (isComparing(pick.player_id)) {
    compareList.value = compareList.value.filter((p) => p.player_id !== pick.player_id)
  } else if (compareList.value.length < MAX_PICKS) {
    compareList.value = [...compareList.value, pick]
  }
}

export function removeCompare(id: string): void {
  compareList.value = compareList.value.filter((p) => p.player_id !== id)
}

export function clearCompare(): void {
  compareList.value = []
}

