import { useEffect } from 'react'
import { api, type Summary, type TeamInfo } from './api'
import { createStore, useStore } from './store'

/** Site-wide summary (current week, teams, model info), fetched once and shared by every page. */
const summaryStore = createStore<Summary | null>(null)
const errorStore = createStore('')
let pending: Promise<Summary | null> | null = null

export function loadSummary(): Promise<Summary | null> {
  if (!pending) {
    pending = api
      .summary()
      .then((s) => {
        summaryStore.set(s)
        errorStore.set('')
        return s
      })
      .catch((e: Error) => {
        errorStore.set(e.message)
        pending = null
        return null
      })
  }
  return pending
}

/** The summary, loading it if no page has yet. */
export function useSummary(): { summary: Summary | null; summaryError: string } {
  useEffect(() => {
    loadSummary()
  }, [])
  return { summary: useStore(summaryStore), summaryError: useStore(errorStore) }
}

/** A team's details. Components that call this should also call useSummary, so they redraw once it loads. */
export function team(abbr: string): TeamInfo | undefined {
  return summaryStore.get()?.teams?.[abbr]
}
