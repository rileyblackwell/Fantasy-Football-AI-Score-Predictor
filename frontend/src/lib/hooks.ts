import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { api, type PredictionRow, type Scoring } from './api'
import { copyText } from './clipboard'
import { useSummary } from './summary'

/** The result of loading something, keeping the last value on screen while a new one loads. */
export interface Loaded<T> {
  data: T | null
  loading: boolean
  error: string
}

/**
 * Load data whenever `key` changes. A slow answer for an old key is ignored, so switching weeks or
 * scoring quickly never shows the wrong numbers. A null key loads nothing.
 */
export function useLoad<T>(key: string | null, load: () => Promise<T>): Loaded<T> {
  const [state, setState] = useState<Loaded<T> & { key: string | null }>({
    data: null,
    loading: true,
    error: '',
    key: null,
  })
  const loader = useRef(load)
  loader.current = load
  useEffect(() => {
    if (key === null) return
    let live = true
    loader
      .current()
      .then((data) => live && setState({ data, loading: false, error: '', key }))
      .catch((e: Error) => live && setState((s) => ({ ...s, loading: false, error: e.message, key })))
    return () => {
      live = false
    }
  }, [key])
  // Until the answer for this key arrives, what we have belongs to the previous one.
  return state.key === key ? state : { data: state.data, loading: true, error: '' }
}

/** The week being viewed ("2026-16"): the one asked for if it exists, otherwise the upcoming week. */
export function useWeek(initial: string) {
  const { summary } = useSummary()
  const [chosen, setSelectedWeek] = useState(initial)
  const targetKey = summary?.season ? `${summary.season}-${summary.week}` : ''
  const keys = [...new Set((summary?.weeks ?? []).map((w) => `${w.season}-${w.week}`))]
  const selectedWeek = summary?.season && summary.week ? (keys.includes(chosen) ? chosen : targetKey) : ''
  const [season, week] = selectedWeek.split('-').map(Number)
  return {
    selectedWeek,
    setSelectedWeek,
    targetKey,
    season,
    week,
    isPastWeek: !!targetKey && selectedWeek !== targetKey,
    weekOptions: keys.map((key) => ({
      value: key,
      label: `Week ${key.split('-')[1]}${key === targetKey ? ' · upcoming' : ''}`,
    })),
    /** The summary loaded, but no week has been projected yet. */
    noWeeks: !!summary && !selectedWeek,
  }
}

const NO_ROWS: PredictionRow[] = []

/** Every projection for one week in one scoring format. */
export function usePredictions(
  { season, week, noWeeks }: { season: number; week: number; noWeeks: boolean },
  scoring: Scoring,
) {
  const { data, loading, error } = useLoad(week ? `${season}-${week}-${scoring}` : null, () =>
    api.predictions({ season, week, scoring }).then((r) => r.results),
  )
  return { rows: data ?? NO_ROWS, loading: loading && !noWeeks, error }
}

/** Mirror filters into the URL without adding history entries, so refresh, Back and sharing keep them. */
export function useUrlSync(query: Record<string, string>, ready = true) {
  const [params, setParams] = useSearchParams()
  const next = new URLSearchParams(query).toString()
  const now = params.toString()
  useEffect(() => {
    if (ready && next !== now) setParams(next, { replace: true })
    // Only a filter change writes to the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [next, ready])
}

/** Copies the page's address, with a "copied" flag that clears after two seconds. */
export function useShareLink() {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 2000)
    return () => clearTimeout(timer)
  }, [copied])
  return { copied, share: async () => setCopied(await copyText(window.location.href)) }
}
