<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { api, type Accuracy, type PredictionRow } from '../lib/api'
import { consistencyInfo, rangeBar } from '../lib/consistency'
import { byeFlag, injuryClass, injuryShort, matchesPosition, points, SCORING_NAMES } from '../lib/format'
import { hitRate } from '../lib/grade'
import { MAX_PICKS } from '../lib/startSit'
import { compareList, isComparing, isOnRoster, roster, scoring, toggleCompare, toggleRoster } from '../lib/store'
import { loadSummary, summary, summaryError, team } from '../lib/summary'
import PlayerAvatar from '../components/PlayerAvatar.vue'
import PosChip from '../components/PosChip.vue'
import TeamLogo from '../components/TeamLogo.vue'
import PageHero from '../components/PageHero.vue'
import StateMessage from '../components/StateMessage.vue'
import GradeMark from '../components/GradeMark.vue'

type SortKey = 'projected' | 'floor' | 'ceiling' | 'recent' | 'name' | 'team' | 'actual'
type SortDir = 'asc' | 'desc'
const SORT_KEYS: SortKey[] = ['projected', 'floor', 'ceiling', 'recent', 'name', 'team', 'actual']
const DEFAULT_DIR: Record<SortKey, SortDir> = {
  projected: 'desc',
  floor: 'desc',
  ceiling: 'desc',
  recent: 'desc',
  name: 'asc',
  team: 'asc',
  actual: 'desc',
}
const PAGE_SIZE = 50

const route = useRoute()
const router = useRouter()

// Filters start from the URL (?week=2026-9&pos=WR&q=chase&sort=name&dir=desc) so refresh and Back keep them.
function queryValue(key: string): string {
  const value = route.query[key]
  return typeof value === 'string' ? value : ''
}
const initialSort = queryValue('sort') as SortKey
const resolvedSort: SortKey = SORT_KEYS.includes(initialSort) ? initialSort : 'projected'
const initialDir = queryValue('dir')

const rows = ref<PredictionRow[]>([])
const loading = ref(true)
const error = ref('')
const position = ref(queryValue('pos').toUpperCase() || 'ALL')
const search = ref(queryValue('q'))
const onlyRoster = ref(queryValue('roster') === '1')
const hideOut = ref(true)
const sortKey = ref<SortKey>(resolvedSort)
const sortDir = ref<SortDir>(initialDir === 'asc' || initialDir === 'desc' ? initialDir : DEFAULT_DIR[resolvedSort])
const selectedWeek = ref('')
const limit = ref(PAGE_SIZE)
const filtersOpen = ref(false)

const targetKey = computed(() => (summary.value?.season ? `${summary.value.season}-${summary.value.week}` : ''))

const positionTabs = computed(() => {
  const base = summary.value?.positions?.length ? summary.value.positions : ['QB', 'RB', 'WR', 'TE', 'DST']
  return ['ALL', ...base.filter((p) => p !== 'DST'), 'FLEX', ...base.filter((p) => p === 'DST')]
})

const weekOptions = computed(() => {
  const seen = new Set<string>()
  return (summary.value?.weeks ?? [])
    .map((w) => `${w.season}-${w.week}`)
    .filter((key) => (seen.has(key) ? false : (seen.add(key), true)))
    .map((key) => ({ value: key, label: `Week ${key.split('-')[1]}${key === targetKey.value ? ' · upcoming' : ''}` }))
})

const current = computed(() => {
  const [season, week] = selectedWeek.value.split('-').map(Number)
  return { season, week }
})
const isPastWeek = computed(() => !!targetKey.value && selectedWeek.value !== targetKey.value)
const showActual = computed(() => rows.value.some((r) => r.actual !== null))
const hasRanges = computed(() => rows.value.some((r) => r.floor != null && r.ceiling != null))
// How many of this week's projections landed within 5 points of the real score.
const weekHits = computed(() => hitRate(rows.value))
// Weeks played before the site went live are graded against a backtest, not a projection shown at the time.
const isBacktestWeek = computed(() => rows.value.length > 0 && rows.value.every((r) => r.is_backtest))

const sorters: Record<SortKey, (a: PredictionRow, b: PredictionRow) => number> = {
  projected: (a, b) => a.projected - b.projected,
  floor: (a, b) => (a.floor ?? -1) - (b.floor ?? -1),
  ceiling: (a, b) => (a.ceiling ?? -1) - (b.ceiling ?? -1),
  recent: (a, b) => (a.recent_avg_ppr ?? -1) - (b.recent_avg_ppr ?? -1),
  name: (a, b) => a.name.localeCompare(b.name),
  team: (a, b) => a.team.localeCompare(b.team) || b.projected - a.projected,
  actual: (a, b) => (a.actual ?? -99) - (b.actual ?? -99),
}

function toggleSort(key: SortKey) {
  if (sortKey.value === key) {
    sortDir.value = sortDir.value === 'asc' ? 'desc' : 'asc'
  } else {
    sortKey.value = key
    sortDir.value = DEFAULT_DIR[key]
  }
}

function onSortSelect(e: Event) {
  const next = (e.target as HTMLSelectElement).value as SortKey
  if (SORT_KEYS.includes(next)) {
    sortKey.value = next
    sortDir.value = DEFAULT_DIR[next]
  }
}

function ariaSort(key: SortKey): 'ascending' | 'descending' | 'none' {
  if (sortKey.value !== key) return 'none'
  return sortDir.value === 'asc' ? 'ascending' : 'descending'
}

const activeMobileFilters = computed(
  () =>
    Number(sortKey.value !== 'projected' || sortDir.value !== 'desc') +
    Number(isPastWeek.value) +
    Number(!hideOut.value),
)

const filtered = computed(() => {
  const q = search.value.trim().toLowerCase()
  return rows.value.filter(
    (r) =>
      matchesPosition(r.position, position.value) &&
      (!onlyRoster.value || isOnRoster(r.player_id)) &&
      (!hideOut.value || r.injury_status !== 'Out') &&
      (!q ||
        r.name.toLowerCase().includes(q) ||
        r.team.toLowerCase() === q ||
        (team(r.team)?.nickname ?? '').toLowerCase().includes(q)),
  )
})

// Positional rank (e.g. WR7) is always by projection, whatever the table is sorted by.
const positionRank = computed(() => {
  const counters: Record<string, number> = {}
  const ranks = new Map<string, number>()
  for (const r of [...rows.value].sort((a, b) => b.projected - a.projected)) {
    counters[r.position] = (counters[r.position] ?? 0) + 1
    ranks.set(r.player_id, counters[r.position])
  }
  return ranks
})

const visible = computed(() => {
  const factor = sortDir.value === 'asc' ? 1 : -1
  const cmp = sorters[sortKey.value]
  return [...filtered.value].sort((a, b) => cmp(a, b) * factor || b.projected - a.projected)
})
const shown = computed(() => visible.value.slice(0, limit.value))
const remaining = computed(() => visible.value.length - shown.value.length)
// Upcoming bye weeks for the rows on screen, keyed by player.
const byes = computed(() => new Map(shown.value.map((r) => [r.player_id, byeFlag(r.bye_week, current.value.week)])))
const maxProjection = computed(() => Math.max(1, ...rows.value.map((r) => r.projected)))
const maxCeiling = computed(() => Math.max(1, ...rows.value.map((r) => r.ceiling ?? r.projected)))
const spreads = computed(() => {
  const map = new Map<
    string,
    {
      floor: number
      ceiling: number
      info: ReturnType<typeof consistencyInfo>
      bar: ReturnType<typeof rangeBar>
    }
  >()
  for (const r of shown.value) {
    if (r.floor != null && r.ceiling != null) {
      map.set(r.player_id, {
        floor: r.floor,
        ceiling: r.ceiling,
        info: consistencyInfo(r),
        bar: rangeBar(r.floor, r.projected, r.ceiling, maxCeiling.value),
      })
    }
  }
  return map
})

async function loadRows() {
  if (!selectedWeek.value) return
  loading.value = true
  error.value = ''
  try {
    rows.value = (await api.predictions({ ...current.value, scoring: scoring.value })).results
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

loadSummary().then((s) => {
  if (!s?.season || !s.week) {
    loading.value = false
    return
  }
  const fromUrl = queryValue('week')
  const known = (s.weeks ?? []).some((w) => `${w.season}-${w.week}` === fromUrl)
  selectedWeek.value = known ? fromUrl : `${s.season}-${s.week}`
  if (position.value !== 'ALL' && position.value !== 'FLEX' && !(s.positions ?? []).includes(position.value)) {
    position.value = 'ALL'
  }
})

watch([selectedWeek, scoring], loadRows)

// Mirror the filters into the URL without adding history entries.
watch([selectedWeek, position, search, onlyRoster, sortKey, sortDir], () => {
  if (!selectedWeek.value) return
  const query: Record<string, string> = {}
  if (selectedWeek.value !== targetKey.value) query.week = selectedWeek.value
  if (position.value !== 'ALL') query.pos = position.value
  if (search.value.trim()) query.q = search.value.trim()
  if (onlyRoster.value) query.roster = '1'
  if (sortKey.value !== 'projected') query.sort = sortKey.value
  if (sortDir.value !== DEFAULT_DIR[sortKey.value]) query.dir = sortDir.value
  router.replace({ query })
})

// Start from the top of the list whenever the filters change.
watch([selectedWeek, position, search, onlyRoster, sortKey, sortDir, hideOut, scoring], () => {
  limit.value = PAGE_SIZE
})
watch(isPastWeek, (past) => {
  if (!past && sortKey.value === 'actual') {
    sortKey.value = 'projected'
    sortDir.value = 'desc'
  }
})
watch(hasRanges, (ok) => {
  if (!ok && (sortKey.value === 'floor' || sortKey.value === 'ceiling')) {
    sortKey.value = 'projected'
    sortDir.value = 'desc'
  }
})

function clearFilters() {
  search.value = ''
  position.value = 'ALL'
  onlyRoster.value = false
}

function diffClass(row: PredictionRow) {
  if (row.actual === null) return ''
  return row.actual >= row.projected ? 'text-good' : 'text-bad'
}

// Season-to-date grading, for the score tiles in the banner.
const accuracy = ref<Accuracy | null>(null)
api
  .accuracy()
  .then((a) => (accuracy.value = a))
  .catch(() => {
    /* the tiles fall back to the model's test-season numbers */
  })
const beatBaseline = computed(() => {
  const weeks = (accuracy.value?.weeks ?? []).filter((w) => w.baseline_mae != null && w.games > 0)
  if (!weeks.length) return null
  return { won: weeks.filter((w) => w.mae < (w.baseline_mae ?? 0)).length, total: weeks.length }
})

// The three highest projections this week (players ruled out are skipped), shown as cards above the table.
const leaders = computed(() =>
  [...rows.value]
    .filter((r) => r.injury_status !== 'Out')
    .sort((a, b) => b.projected - a.projected)
    .slice(0, 3),
)

/** Whether the projection is at or above the player's last-3-game average. */
function trend(row: PredictionRow): 'up' | 'down' | null {
  if (row.recent_avg_ppr === null) return null
  return row.projected >= row.recent_avg_ppr ? 'up' : 'down'
}

// Repeated class lists, kept here so the template stays readable.
const tile = 'min-w-0 bg-[rgb(5_7_6/0.9)] px-4 py-3.5'
const statValue = 'text-[32px] leading-[1.1] font-bold tracking-[0.01em] tabular-nums text-white'
const statLabel = 'text-[11px] font-semibold tracking-[0.08em] text-hero-muted uppercase'
const meta = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted max-tab:flex-wrap max-tab:gap-y-0'
const rankCell = 'w-11 font-display text-[17px] font-bold text-muted max-tab:w-[30px] max-tab:text-[15px]'
const projection = 'font-display text-[24px] leading-none font-extrabold tabular-nums max-tab:text-[20px]'
const heroSkeleton = 'inline-block animate-pulse rounded-md bg-white/15 align-middle'
</script>

<template>
  <section>
    <PageHero :eyebrow="current.season ? `${current.season} season · ${SCORING_NAMES[scoring]} scoring` : `${SCORING_NAMES[scoring]} scoring`">
      <template #title>
        Week
        <span v-if="current.week">{{ current.week }}</span>
        <span v-else :class="heroSkeleton" class="h-[0.75em] w-[1.1em]" aria-label="Loading week" />
        projections
      </template>
      <p v-if="isPastWeek">
        This week is in the books. Here's what we projected next to what actually happened.
        <template v-if="isBacktestWeek">
          This week was played before the site went live, so it's graded on a backtest by a model that hadn't seen this
          season.
        </template>
      </p>
      <p v-else>
        <template v-if="leaders.length >= 2">
          <strong>{{ leaders[0].name }}</strong> leads the board at {{ points(leaders[0].projected) }}, a
          {{ points(leaders[0].projected - leaders[1].projected) }}-point gap over {{ leaders[1].name }}.
        </template>
        AI projections for every QB, RB, WR, TE and defense, rebuilt every morning with the latest stats, Vegas lines
        and injury reports.
      </p>
      <template #aside>
        <div
          class="grid w-[440px] max-w-full grid-cols-2 gap-px overflow-hidden rounded-xl border border-white/12 bg-white/10 shadow-[0_12px_32px_rgb(0_0_0/0.45)]"
        >
          <div :class="tile">
            <div :class="statLabel">Players</div>
            <div :class="statValue">
              <span v-if="!loading">{{ rows.length || '–' }}</span>
              <span v-else :class="heroSkeleton" class="h-[30px] w-14" />
            </div>
          </div>
          <template v-if="isPastWeek && weekHits">
            <div :class="tile">
              <div :class="statLabel">Within 5 pts</div>
              <div :class="statValue" class="text-highlight!">{{ Math.round(weekHits.share * 100) }}%</div>
            </div>
            <div :class="tile" class="col-span-2">
              <div :class="statLabel">Accurate this week</div>
              <div :class="statValue">{{ weekHits.hits }}<span class="text-hero-muted"> / {{ weekHits.graded }}</span></div>
            </div>
          </template>
          <template v-else-if="accuracy?.overall">
            <div :class="tile">
              <div :class="statLabel">Season avg miss</div>
              <div :class="statValue" class="text-highlight!">{{ accuracy.overall.mae.toFixed(2) }}</div>
            </div>
            <div :class="tile">
              <div :class="statLabel">Within 5 pts</div>
              <div :class="statValue" class="text-[#ffb020]!">{{ (accuracy.overall.within_5 * 100).toFixed(1) }}%</div>
            </div>
            <div v-if="beatBaseline" :class="tile" title="Weeks where our average miss beat each player's last-3-game average">
              <div :class="statLabel">Beat baseline</div>
              <div :class="statValue">
                {{ beatBaseline.won }}<span class="text-hero-muted">/{{ beatBaseline.total }}</span
                ><span class="ml-1.5 text-[13px] font-semibold text-hero-muted">wks</span>
              </div>
            </div>
          </template>
          <div v-else-if="summary?.model?.metrics?.model_mae" :class="tile">
            <div :class="statLabel">Avg miss, {{ summary.model.metrics.holdout_season }} test</div>
            <div :class="statValue" class="text-highlight!">±{{ summary.model.metrics.model_mae.toFixed(1) }}</div>
          </div>
        </div>
      </template>
    </PageHero>

    <div
      v-if="!isPastWeek && !loading && leaders.length === 3"
      class="mt-4 grid grid-cols-3 gap-3 max-tab:hidden"
      aria-label="Top projections"
    >
      <RouterLink
        v-for="row in leaders"
        :key="row.player_id"
        :to="`/players/${row.player_id}`"
        class="card card-interactive group flex flex-col gap-3 px-4 py-3.5 text-fg no-underline"
        :style="{ boxShadow: `inset 3px 0 0 ${team(row.team)?.color || 'var(--accent)'}, var(--shadow)` }"
      >
        <span class="flex items-center gap-3">
          <PlayerAvatar :src="row.headshot_url" :name="row.name" :team-abbr="row.team" :size="40" />
          <span class="min-w-0 flex-1">
            <span class="block truncate text-[16px] font-semibold group-hover:text-accent">{{ row.name }}</span>
            <span class="text-[12px] text-muted">
              <span class="font-bold" :style="{ color: `var(--pos-${row.position.toLowerCase()})` }"
                >{{ row.position === 'DST' ? 'D/ST' : row.position }}{{ positionRank.get(row.player_id) }}</span
              >
              · {{ row.team }} {{ row.is_home ? 'vs' : '@' }} {{ row.opponent }}
            </span>
          </span>
          <span class="text-[30px] leading-none font-bold text-accent tabular-nums">{{ points(row.projected) }}</span>
        </span>
        <span class="flex justify-between text-[12px] text-muted tabular-nums">
          <span>Floor {{ row.floor != null ? points(row.floor) : '–' }}</span>
          <span>Last 3 {{ row.recent_avg_ppr !== null ? points(row.recent_avg_ppr) : '–' }}</span>
          <span>Ceiling {{ row.ceiling != null ? points(row.ceiling) : '–' }}</span>
        </span>
      </RouterLink>
    </div>


    <div
      class="sticky top-(--header-h,60px) z-10 -mx-2 mt-4 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-bg/88 px-2 py-2.5 backdrop-blur-md max-tab:gap-y-2 max-tab:py-2"
    >
      <div
        class="inline-flex flex-wrap gap-1.5 max-tab:max-w-full max-tab:flex-nowrap max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
        role="tablist"
        aria-label="Position"
      >
        <button
          v-for="pos in positionTabs"
          :key="pos"
          type="button"
          role="tab"
          class="pill"
          :class="{ 'pill-on': position === pos }"
          :aria-selected="position === pos"
          @click="position = pos"
        >
          {{ pos === 'ALL' ? 'All' : pos === 'DST' ? 'D/ST' : pos }}
        </button>
      </div>
      <button
        v-if="roster.length || onlyRoster"
        id="rankings-my-team"
        type="button"
        class="pill inline-flex items-center gap-1.5"
        :class="{ 'pill-on': onlyRoster }"
        :aria-pressed="onlyRoster"
        @click="onlyRoster = !onlyRoster"
      >
        <svg viewBox="0 0 24 24" class="size-3.5" fill="currentColor" aria-hidden="true">
          <path d="m12 2.5 2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.1 1.2-6.5-4.8-4.6 6.6-.9Z" />
        </svg>
        My team
        <span class="text-[11px] opacity-80 tabular-nums">({{ roster.length }})</span>
      </button>
      <div class="contents max-tab:order-first max-tab:flex max-tab:basis-full max-tab:items-center max-tab:gap-2">
        <input
          id="rankings-search"
          v-model="search"
          class="control control-search max-w-[300px] min-w-[170px] flex-1 max-tab:max-w-none max-tab:min-w-0"
          type="search"
          placeholder="Search players or teams"
          aria-label="Search"
        />
        <button
          id="rankings-filters-toggle"
          type="button"
          class="hidden h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-[13px] font-bold transition-colors max-tab:inline-flex"
          :class="
            filtersOpen || activeMobileFilters
              ? 'border-accent/50 bg-accent-soft text-accent'
              : 'border-line bg-surface text-muted hover:text-fg'
          "
          :aria-expanded="filtersOpen"
          aria-controls="rankings-more-filters"
          @click="filtersOpen = !filtersOpen"
        >
          <svg
            viewBox="0 0 24 24"
            class="size-3.5"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filters
          <span
            v-if="activeMobileFilters"
            class="grid size-[18px] place-items-center rounded-full bg-accent text-[11px] font-extrabold text-on-accent tabular-nums"
            >{{ activeMobileFilters }}</span
          >
        </button>
      </div>
      <div
        id="rankings-more-filters"
        class="contents"
        :class="
          filtersOpen
            ? 'max-tab:flex max-tab:basis-full max-tab:flex-wrap max-tab:items-center max-tab:gap-x-3 max-tab:gap-y-2 max-tab:border-t max-tab:border-line/80 max-tab:pt-2'
            : 'max-tab:hidden'
        "
      >
        <select
          id="rankings-sort"
          :value="sortKey"
          class="control control-select max-tab:flex-1"
          aria-label="Sort by"
          @change="onSortSelect"
        >
          <option value="projected">Sort: Projection</option>
          <option v-if="hasRanges" value="ceiling">Sort: Highest ceiling</option>
          <option v-if="hasRanges" value="floor">Sort: Safest floor</option>
          <option value="recent">Sort: Last 3 games</option>
          <option value="name">Sort: Name</option>
          <option value="team">Sort: Team</option>
          <option v-if="showActual" value="actual">Sort: Actual</option>
        </select>
        <select
          v-if="weekOptions.length > 1"
          id="rankings-week"
          v-model="selectedWeek"
          class="control control-select max-tab:flex-1"
          aria-label="Week"
        >
          <option v-for="w in weekOptions" :key="w.value" :value="w.value">{{ w.label }}</option>
        </select>
        <label
          for="rankings-hide-out"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
        >
          <input id="rankings-hide-out" v-model="hideOut" type="checkbox" class="m-0 size-4 cursor-pointer accent-accent" /> Hide players ruled
          out
        </label>
        <span
          v-if="!loading && !error && rows.length"
          class="ml-auto text-[13px] font-semibold whitespace-nowrap text-muted tabular-nums"
          aria-live="polite"
        >
          {{ visible.length }} of {{ rows.length }} players
        </span>
      </div>
    </div>

    <div class="card">
      <StateMessage v-if="error || summaryError" kind="error" title="Couldn't load projections">
        <span>{{ error || summaryError }}</span>
      </StateMessage>
      <div v-else-if="loading" class="py-2" aria-busy="true" aria-label="Loading projections">
        <div
          v-for="n in 8"
          :key="n"
          class="flex items-center gap-3.5 border-b border-line/70 px-5 py-3 last:border-b-0 max-tab:px-3"
        >
          <span class="skeleton h-4 w-[18px]" />
          <span class="skeleton size-[38px] shrink-0 rounded-full!" />
          <span class="grid flex-1 gap-[7px]">
            <span class="skeleton h-3 max-w-full" :style="{ width: `${150 - (n % 3) * 22}px` }" />
            <span class="skeleton h-2.5 w-20" />
          </span>
          <span class="skeleton h-[22px] w-[46px]" />
        </div>
      </div>
      <StateMessage
        v-else-if="!visible.length"
        :icon="rows.length ? 'search' : 'football'"
        :title="rows.length ? 'No players match those filters' : 'No projections yet'"
      >
        <span>{{ rows.length ? 'Try another position or clear the search.' : 'The first data refresh may still be running.' }}</span>
        <button
          v-if="rows.length && (search || position !== 'ALL' || onlyRoster)"
          type="button"
          class="pill mt-2.5"
          @click="clearFilters"
        >
          Clear filters
        </button>
      </StateMessage>
      <div v-else class="relative overflow-x-auto rounded-[inherit]">
        <table class="data-table">
          <thead>
            <tr>
              <th :class="rankCell">#</th>
              <th :aria-sort="ariaSort('name')">
                <button
                  type="button"
                  class="inline-flex items-center gap-1 uppercase transition-colors hover:text-fg"
                  :class="sortKey === 'name' ? 'text-fg' : ''"
                  @click="toggleSort('name')"
                >
                  Player
                  <span v-if="sortKey === 'name'" class="text-accent" aria-hidden="true">{{
                    sortDir === 'asc' ? '↑' : '↓'
                  }}</span>
                </button>
              </th>
              <th class="max-tab:hidden">Matchup</th>
              <th class="text-right max-tab:hidden" :aria-sort="ariaSort('recent')">
                <button
                  type="button"
                  class="ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg"
                  :class="sortKey === 'recent' ? 'text-fg' : ''"
                  @click="toggleSort('recent')"
                >
                  <span v-if="sortKey === 'recent'" class="text-accent" aria-hidden="true">{{
                    sortDir === 'asc' ? '↑' : '↓'
                  }}</span>
                  Last 3 avg
                </button>
              </th>
              <th class="text-right" :aria-sort="ariaSort('projected')">
                <button
                  type="button"
                  class="ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg"
                  :class="sortKey === 'projected' ? 'text-fg' : ''"
                  @click="toggleSort('projected')"
                >
                  <span v-if="sortKey === 'projected'" class="text-accent" aria-hidden="true">{{
                    sortDir === 'asc' ? '↑' : '↓'
                  }}</span>
                  <span class="max-tab:hidden">Projected</span>
                  <span class="hidden max-tab:inline" title="Projected">Proj</span>
                </button>
              </th>
              <th
                v-if="hasRanges"
                class="text-right max-tab:hidden"
                :aria-sort="ariaSort('ceiling')"
                title="10th to 90th percentile outcome"
              >
                <button
                  type="button"
                  class="ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg"
                  :class="sortKey === 'ceiling' || sortKey === 'floor' ? 'text-fg' : ''"
                  @click="toggleSort('ceiling')"
                >
                  <span v-if="sortKey === 'ceiling' || sortKey === 'floor'" class="text-accent" aria-hidden="true">{{
                    sortDir === 'asc' ? '↑' : '↓'
                  }}</span>
                  Range
                </button>
              </th>
              <th v-if="showActual" class="text-right" :aria-sort="ariaSort('actual')">
                <button
                  type="button"
                  class="ml-auto inline-flex items-center gap-1 uppercase transition-colors hover:text-fg"
                  :class="sortKey === 'actual' ? 'text-fg' : ''"
                  @click="toggleSort('actual')"
                >
                  <span v-if="sortKey === 'actual'" class="text-accent" aria-hidden="true">{{
                    sortDir === 'asc' ? '↑' : '↓'
                  }}</span>
                  Actual
                </button>
              </th>
              <th v-if="showActual" class="text-center max-tab:hidden" title="Within 5 points of the projection">
                Accurate
              </th>
              <th class="w-[72px] text-right max-tab:w-[62px]"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="(row, i) in shown"
              :key="row.player_id"
              class="group/row"
              :style="{ '--team': team(row.team)?.color || 'transparent' }"
            >
              <td :class="rankCell" class="shadow-[inset_4px_0_0_var(--team)] group-hover/row:text-fg">{{ i + 1 }}</td>
              <td>
                <RouterLink
                  :to="`/players/${row.player_id}`"
                  class="group/player flex items-center gap-3 rounded-md text-fg no-underline focus-visible:outline-offset-4 max-tab:gap-[9px]"
                >
                  <PlayerAvatar :src="row.headshot_url" :name="row.name" :team-abbr="row.team" :size="38" />
                  <span>
                    <span
                      class="font-bold transition-colors duration-[120ms] group-hover/player:text-accent group-focus-visible/player:text-accent"
                      >{{ row.name }}</span
                    >
                    <span
                      v-if="row.injury_status"
                      class="ml-1.5 inline-block rounded-sm px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em]"
                      :class="injuryClass(row.injury_status)"
                      :title="`${row.injury_status}${row.injury ? ` (${row.injury})` : ''}`"
                      >{{ injuryShort(row.injury_status) }}</span
                    >
                    <span
                      v-if="byes.get(row.player_id)?.soon"
                      class="ml-1.5 inline-block rounded-sm bg-accent-soft px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em] text-accent uppercase"
                      :title="byes.get(row.player_id)?.title"
                      >{{ byes.get(row.player_id)?.label }}</span
                    >
                    <span :class="meta">
                      <PosChip :pos="row.position" />
                      <span>{{ row.position }}{{ positionRank.get(row.player_id) }}</span>
                      <span>· {{ row.team }}</span>
                      <span class="hidden max-tab:inline">· {{ row.is_home ? 'vs' : '@' }} {{ row.opponent }}</span>
                      <span
                        v-if="byes.get(row.player_id) && !byes.get(row.player_id)?.soon"
                        class="max-tab:hidden"
                        :title="byes.get(row.player_id)?.title"
                        >· {{ byes.get(row.player_id)?.label }}</span
                      >
                    </span>
                  </span>
                </RouterLink>
              </td>
              <td class="max-tab:hidden">
                <span class="inline-flex items-center gap-2 font-semibold text-muted">
                  <span>{{ row.is_home ? 'vs' : '@' }}</span>
                  <TeamLogo :abbr="row.opponent" :size="24" />
                  {{ row.opponent }}
                </span>
              </td>
              <td class="text-right text-muted max-tab:hidden">
                {{ row.recent_avg_ppr !== null ? points(row.recent_avg_ppr) : '–' }}
                <span
                  v-if="trend(row)"
                  class="ml-0.5 text-[10px]"
                  :class="trend(row) === 'up' ? 'text-good' : 'text-doubtful'"
                  :title="trend(row) === 'up' ? 'Projection is at or above the last-3-game average' : 'Projection is below the last-3-game average'"
                  >{{ trend(row) === 'up' ? '▲' : '▼' }}</span
                >
              </td>
              <td class="text-right" :class="{ 'opacity-45': row.injury_status === 'Out' }">
                <div :class="projection" :title="row.injury_status === 'Out' ? 'Ruled out this week' : undefined">
                  {{ points(row.projected) }}
                </div>
                <!-- The bar is 72px at full scale, 44px on phones so the row fits without sideways scrolling. -->
                <div
                  class="mt-1.5 ml-auto h-1 rounded-xs bg-bar [--bar-max:72px] max-tab:[--bar-max:44px]"
                  :style="{ width: `calc(var(--bar-max) * ${row.projected / maxProjection})` }"
                />
                <div
                  v-if="row.floor != null && row.ceiling != null"
                  class="mt-1 hidden text-[11px] font-semibold text-muted tabular-nums max-tab:block"
                >
                  {{ points(row.floor) }}–{{ points(row.ceiling) }}
                </div>
              </td>
              <td v-if="hasRanges" class="text-right max-tab:hidden" :class="{ 'opacity-45': row.injury_status === 'Out' }">
                <template v-if="row.floor != null && row.ceiling != null">
                  <div class="text-[13px] font-semibold tabular-nums">
                    {{ points(row.floor) }}–{{ points(row.ceiling) }}
                  </div>
                  <div
                    class="range-track relative mt-1.5 ml-auto h-1.5 w-[84px] rounded-full"
                    :title="spreads.get(row.player_id)?.info?.blurb"
                  >
                    <div
                      class="absolute inset-y-0 rounded-full bg-bar"
                      :style="{
                        left: `${spreads.get(row.player_id)?.bar.left ?? 0}%`,
                        width: `${spreads.get(row.player_id)?.bar.width ?? 0}%`,
                      }"
                    />
                    <div
                      class="absolute -inset-y-0.5 w-[2px] -translate-x-1/2 rounded-full bg-fg"
                      :style="{ left: `${spreads.get(row.player_id)?.bar.marker ?? 0}%` }"
                    />
                  </div>
                  <div
                    v-if="spreads.get(row.player_id)?.info"
                    class="mt-1 text-[10.5px] font-bold text-muted"
                    :title="spreads.get(row.player_id)?.info?.blurb"
                  >
                    {{ spreads.get(row.player_id)?.info?.label }}
                  </div>
                </template>
                <span v-else class="text-muted">–</span>
              </td>
              <td v-if="showActual" class="text-right">
                <span v-if="row.actual !== null" class="inline-flex items-center justify-end gap-1.5">
                  <span :class="[projection, diffClass(row)]">{{ points(row.actual) }}</span>
                </span>
                <span v-else class="text-muted">{{ isPastWeek ? 'DNP' : '–' }}</span>
              </td>
              <td v-if="showActual" class="text-center max-tab:hidden">
                <GradeMark :projected="row.projected" :actual="row.actual" class="align-middle" />
              </td>
              <td class="text-right">
                <div class="inline-flex items-center justify-end gap-1">
                  <button
                    type="button"
                    class="icon-btn"
                    :class="
                      isOnRoster(row.player_id)
                        ? 'border-accent/40 bg-accent-soft text-accent'
                        : 'border-line bg-surface-2 text-muted hover:text-fg'
                    "
                    :aria-pressed="isOnRoster(row.player_id)"
                    :aria-label="isOnRoster(row.player_id) ? `Remove ${row.name} from my team` : `Add ${row.name} to my team`"
                    :title="isOnRoster(row.player_id) ? 'On my team' : 'Add to my team'"
                    @click="toggleRoster(row.player_id)"
                  >
                    <svg class="size-3.5" viewBox="0 0 24 24" :fill="isOnRoster(row.player_id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z" />
                    </svg>
                  </button>
                  <button
                    type="button"
                    class="icon-btn"
                    :class="
                      isComparing(row.player_id)
                        ? 'border-accent bg-accent text-on-accent'
                        : 'border-line bg-surface-2 text-muted hover:text-fg'
                    "
                    :aria-pressed="isComparing(row.player_id)"
                    :disabled="!isComparing(row.player_id) && compareList.length >= MAX_PICKS"
                    :aria-label="isComparing(row.player_id) ? `Remove ${row.name} from Start/Sit compare` : `Add ${row.name} to Start/Sit compare`"
                    :title="
                      isComparing(row.player_id)
                        ? 'In Start/Sit compare tray'
                        : compareList.length >= MAX_PICKS
                          ? `Max ${MAX_PICKS} players in compare`
                          : 'Add to Start/Sit compare'
                    "
                    @click="
                      toggleCompare({
                        player_id: row.player_id,
                        name: row.name,
                        team: row.team,
                        position: row.position,
                        headshot_url: row.headshot_url,
                      })
                    "
                  >
                    <svg v-if="isComparing(row.player_id)" class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                    <svg v-else class="size-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" d="M12 5v14M5 12h14" />
                    </svg>
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
        <div v-if="remaining > 0" class="flex justify-center border-t border-line/70 px-5 py-4">
          <button type="button" class="pill" @click="limit += PAGE_SIZE">
            Show {{ Math.min(PAGE_SIZE, remaining) }} more
            <span class="font-semibold text-muted">· {{ remaining }} left</span>
          </button>
        </div>
      </div>
    </div>
  </section>
</template>
