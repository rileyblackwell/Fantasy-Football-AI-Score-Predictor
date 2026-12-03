import { ref, watch } from 'vue'
import type { Scoring } from './api'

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

