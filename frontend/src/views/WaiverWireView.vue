<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { injuryClass, injuryShort, points, SCORING_NAMES, signedPoints } from '../lib/format'
import { MAX_PICKS } from '../lib/startSit'
import { compareList, isComparing, isOnRoster, scoring, toggleCompare, toggleRoster } from '../lib/store'
import { loadSummary, summaryError, team } from '../lib/summary'
import {
  fetchWaivers,
  filterWaivers,
  pct,
  pctChange,
  sortWaivers,
  STARTER_RANK,
  WAIVER_POSITIONS,
  WAIVER_SORT_KEYS,
  whyFlagged,
  type WaiverRow,
  type WaiverSortKey,
} from '../lib/waivers'
import PageHero from '../components/PageHero.vue'
import PlayerAvatar from '../components/PlayerAvatar.vue'
import PosChip from '../components/PosChip.vue'
import StateMessage from '../components/StateMessage.vue'

const route = useRoute()
const router = useRouter()

// Position, search and sort live in the URL (?pos=WR&q=det&sort=snaps) so refresh and Back keep them.
const fromUrl = typeof route.query.pos === 'string' ? route.query.pos.toUpperCase() : ''
const allowedPositions = ['ALL', ...WAIVER_POSITIONS, 'FLEX']
const position = ref(allowedPositions.includes(fromUrl) ? fromUrl : 'ALL')
const search = ref(typeof route.query.q === 'string' ? route.query.q : '')
const initialSort = typeof route.query.sort === 'string' ? (route.query.sort as WaiverSortKey) : 'trend'
const sortBy = ref<WaiverSortKey>(WAIVER_SORT_KEYS.includes(initialSort) ? initialSort : 'trend')
const hideStarters = ref(true)
const hideOut = ref(true)
const filtersOpen = ref(false)

const rows = ref<WaiverRow[]>([])
const meta = ref<{ season: number | null; week: number | null; through: number | null }>({
  season: null,
  week: null,
  through: null,
})
const loading = ref(true)
const error = ref('')

const activeMobileFilters = computed(
  () => Number(sortBy.value !== 'trend') + Number(!hideStarters.value) + Number(!hideOut.value),
)

const filtered = computed(() =>
  filterWaivers(rows.value, {
    position: position.value,
    hideStarters: hideStarters.value,
    hideOut: hideOut.value,
    search: search.value,
    teamNickname: (abbr) => team(abbr)?.nickname,
  }),
)
const visible = computed(() => sortWaivers(filtered.value, sortBy.value))
const hiddenCount = computed(() => rows.value.length - visible.value.length)
const starterNote = Object.entries(STARTER_RANK)
  .map(([pos, rank]) => `${pos}${rank}`)
  .join(', ')

function clearFilters() {
  search.value = ''
  position.value = 'ALL'
}

async function load() {
  loading.value = true
  error.value = ''
  try {
    const data = await fetchWaivers({ scoring: scoring.value })
    rows.value = data.results
    meta.value = { season: data.season, week: data.week, through: data.through_week }
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

loadSummary()
load()
watch(scoring, load)
watch([position, search, sortBy], () => {
  const query: Record<string, string> = {}
  if (position.value !== 'ALL') query.pos = position.value
  if (search.value.trim()) query.q = search.value.trim()
  if (sortBy.value !== 'trend') query.sort = sortBy.value
  router.replace({ query })
})

function historyTitle(h: WaiverRow['history'][number]): string {
  const parts: string[] = []
  if (h.snap_share !== null) parts.push(`${pct(h.snap_share)} of snaps`)
  if (h.target_share !== null) parts.push(`${pct(h.target_share)} of targets`)
  return `Week ${h.week}: ${parts.join(', ') || 'no usage data'}`
}

function barHeight(h: WaiverRow['history'][number]): string {
  const share = h.snap_share ?? h.target_share ?? 0
  return `${Math.max(8, Math.round(share * 100))}%`
}

const meta2 = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted'
const shareValue = 'font-display text-[20px] leading-none font-bold tabular-nums'
const projection = 'font-display text-[24px] leading-none font-extrabold tabular-nums max-tab:text-[20px]'
</script>

<template>
  <section>
    <PageHero :eyebrow="meta.season ? `${meta.season} season · ${SCORING_NAMES[scoring]} scoring` : 'Waiver wire'">
      <template #title>Rising <span>usage</span></template>
      <p>
        Players whose share of snaps or targets has jumped over their last three games compared with earlier in the
        season. Usage tends to climb a week or two before the points do, which is the time to put in a claim.
      </p>
      <p v-if="meta.through" class="mt-2 text-[13.5px]">
        Through Week {{ meta.through }}, with Week {{ meta.week }} projections.
      </p>
    </PageHero>

    <div
      class="sticky top-(--header-h,60px) z-10 -mx-2 mt-4 mb-1.5 flex flex-wrap items-center gap-x-3 gap-y-2.5 bg-bg/88 px-2 py-2.5 backdrop-blur-md max-tab:gap-y-2 max-tab:py-2"
    >
      <div
        class="inline-flex flex-wrap gap-1.5 max-tab:max-w-full max-tab:flex-nowrap max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
        role="tablist"
        aria-label="Position"
      >
        <button
          v-for="pos in ['ALL', ...WAIVER_POSITIONS, 'FLEX']"
          :key="pos"
          type="button"
          role="tab"
          class="pill"
          :class="{ 'pill-on': position === pos }"
          :aria-selected="position === pos"
          @click="position = pos"
        >
          {{ pos === 'ALL' ? 'All' : pos }}
        </button>
      </div>
      <div class="contents max-tab:order-first max-tab:flex max-tab:basis-full max-tab:items-center max-tab:gap-2">
        <input
          id="waivers-search"
          v-model="search"
          class="control control-search max-w-[260px] min-w-[160px] flex-1 max-tab:max-w-none max-tab:min-w-0"
          type="search"
          placeholder="Search players or teams"
          aria-label="Search waiver wire"
        />
        <button
          id="waivers-filters-toggle"
          type="button"
          class="hidden h-9 shrink-0 items-center gap-1.5 rounded-control border px-3 text-[13px] font-bold transition-colors max-tab:inline-flex"
          :class="
            filtersOpen || activeMobileFilters
              ? 'border-accent/50 bg-accent-soft text-accent'
              : 'border-line bg-surface text-muted hover:text-fg'
          "
          :aria-expanded="filtersOpen"
          aria-controls="waivers-more-filters"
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
        id="waivers-more-filters"
        class="contents"
        :class="
          filtersOpen
            ? 'max-tab:flex max-tab:basis-full max-tab:flex-wrap max-tab:items-center max-tab:gap-x-3 max-tab:gap-y-2 max-tab:border-t max-tab:border-line/80 max-tab:pt-2'
            : 'max-tab:hidden'
        "
      >
        <select id="waivers-sort" v-model="sortBy" class="control control-select max-tab:flex-1" aria-label="Sort waivers by">
          <option value="trend">Sort: Overall trend</option>
          <option value="snaps">Sort: Biggest snap jump</option>
          <option value="targets">Sort: Biggest target jump</option>
          <option value="projected">Sort: Week projection</option>
        </select>
        <label
          for="waivers-hide-starters"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
          :title="`Hides players whose projection already ranks them ${starterNote} or better`"
        >
          <input id="waivers-hide-starters" v-model="hideStarters" type="checkbox" class="m-0 size-4 cursor-pointer accent-accent" /> Hide likely
          starters
        </label>
        <label
          for="waivers-hide-out"
          class="inline-flex min-h-9 cursor-pointer items-center gap-2 text-[14px] font-medium text-muted select-none hover:text-fg"
        >
          <input id="waivers-hide-out" v-model="hideOut" type="checkbox" class="m-0 size-4 cursor-pointer accent-accent" /> Hide players ruled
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
      <StateMessage v-if="error || summaryError" kind="error" title="Couldn't load the waiver wire">
        <span>{{ error || summaryError }}</span>
      </StateMessage>
      <div v-else-if="loading" class="py-2" aria-busy="true" aria-label="Looking for rising players">
        <div
          v-for="n in 8"
          :key="n"
          class="flex items-center gap-4 border-b border-line/70 px-5 py-3.5 last:border-b-0 max-tab:px-3"
        >
          <span class="skeleton size-[38px] shrink-0 rounded-full!" />
          <span class="grid flex-1 gap-[7px]">
            <span class="skeleton h-3 max-w-full" :style="{ width: `${155 - (n % 3) * 20}px` }" />
            <span class="skeleton h-2.5 w-24" />
            <span class="skeleton h-2.5 w-40" />
          </span>
          <span class="flex h-8 items-end gap-[3px] max-tab:hidden">
            <span v-for="b in 6" :key="b" class="skeleton w-[7px] rounded-t-[2px]!" :style="{ height: `${30 + ((n + b) % 4) * 18}%` }" />
          </span>
          <span class="grid justify-items-end gap-1.5">
            <span class="skeleton h-4 w-11" />
            <span class="skeleton h-2.5 w-9" />
          </span>
          <span class="grid justify-items-end gap-1.5 max-tab:hidden">
            <span class="skeleton h-4 w-11" />
            <span class="skeleton h-2.5 w-9" />
          </span>
          <span class="skeleton h-[22px] w-[42px]" />
        </div>
      </div>
      <StateMessage
        v-else-if="!visible.length"
        :icon="rows.length ? 'search' : 'trend'"
        :title="rows.length ? 'No players match those filters' : 'No rising players yet'"
      >
        <span v-if="rows.length">
          {{ hiddenCount }} flagged {{ hiddenCount === 1 ? 'player is' : 'players are' }} hidden. Try another position
          or turn off a filter.
        </span>
        <span v-else>Trends need at least five games this season, so the list fills in after the first few weeks.</span>
        <button
          v-if="rows.length && (search || position !== 'ALL')"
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
              <th>Player</th>
              <th class="max-tab:hidden">Trend</th>
              <th class="text-right">Snaps</th>
              <th class="text-right max-tab:hidden">Targets</th>
              <th class="text-right max-tab:hidden">Points, last 3</th>
              <th class="text-right">Wk {{ meta.week }}</th>
              <th class="w-[72px] text-right max-tab:w-[62px]"><span class="sr-only">Actions</span></th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="row in visible"
              :key="row.player_id"
              :style="{ '--team': team(row.team)?.color || 'transparent' }"
            >
              <td class="shadow-[inset_4px_0_0_var(--team)]">
                <RouterLink
                  :to="`/players/${row.player_id}`"
                  class="group/player flex items-center gap-3 rounded-md text-fg no-underline focus-visible:outline-offset-4 max-tab:gap-[9px]"
                >
                  <PlayerAvatar :src="row.headshot_url" :name="row.name" :team-abbr="row.team" :size="38" />
                  <span>
                    <span class="font-bold transition-colors duration-[120ms] group-hover/player:text-accent">{{
                      row.name
                    }}</span>
                    <span
                      v-if="row.injury_status"
                      class="ml-1.5 inline-block rounded-sm px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em]"
                      :class="injuryClass(row.injury_status)"
                      :title="`${row.injury_status}${row.injury ? ` (${row.injury})` : ''}`"
                      >{{ injuryShort(row.injury_status) }}</span
                    >
                    <span :class="meta2">
                      <PosChip :pos="row.position" />
                      <span
                        v-if="row.position_rank"
                        :title="row.rank_from_week ? `No game this week; rank from the Week ${row.rank_from_week} projection` : undefined"
                        >{{ row.position }}{{ row.position_rank }}<template v-if="row.rank_from_week"> · bye</template></span
                      >
                      <span>· {{ row.team }}</span>
                      <span v-if="row.opponent">· {{ row.is_home ? 'vs' : '@' }} {{ row.opponent }}</span>
                    </span>
                    <span class="mt-0.5 block text-[12.5px] font-semibold text-accent">{{ whyFlagged(row) }}</span>
                    <span
                      v-if="row.history.length || row.position !== 'QB'"
                      class="mt-1.5 hidden items-center gap-2 max-tab:flex"
                    >
                      <span v-if="row.history.length" class="flex h-5 items-end gap-[2px]" aria-hidden="true">
                        <span
                          v-for="(h, i) in row.history"
                          :key="h.week"
                          class="w-[5px] rounded-t-[1px]"
                          :class="i >= row.history.length - row.games_recent ? 'bg-accent' : 'bg-surface-3'"
                          :style="{ height: barHeight(h) }"
                        />
                      </span>
                      <span
                        v-if="row.position !== 'QB'"
                        class="rounded-sm bg-surface-2 px-1.5 py-0.5 text-[11px] font-semibold tabular-nums"
                        :class="row.rising_targets ? 'text-good' : 'text-muted'"
                      >
                        Tgts {{ pct(row.target_share.recent) }} ({{ pctChange(row.target_share.change) }})
                      </span>
                    </span>
                  </span>
                </RouterLink>
              </td>
              <td class="max-tab:hidden">
                <div class="flex h-9 items-end gap-[3px]" role="img" :aria-label="`Weekly usage for ${row.name}`">
                  <span
                    v-for="(h, i) in row.history"
                    :key="h.week"
                    class="w-[7px] rounded-t-[2px]"
                    :class="i >= row.history.length - row.games_recent ? 'bg-accent' : 'bg-surface-3'"
                    :style="{ height: barHeight(h) }"
                    :title="historyTitle(h)"
                  />
                </div>
              </td>
              <td class="text-right">
                <div :class="shareValue">{{ pct(row.snap_share.recent) }}</div>
                <div class="mt-1 text-[12px] font-semibold" :class="row.rising_snaps ? 'text-good' : 'text-muted'">
                  {{ pctChange(row.snap_share.change) }}
                </div>
              </td>
              <td class="text-right max-tab:hidden">
                <template v-if="row.position === 'QB'"><span class="text-muted">–</span></template>
                <template v-else>
                  <div :class="shareValue">{{ pct(row.target_share.recent) }}</div>
                  <div class="mt-1 text-[12px] font-semibold" :class="row.rising_targets ? 'text-good' : 'text-muted'">
                    {{ pctChange(row.target_share.change) }}
                  </div>
                </template>
              </td>
              <td class="text-right max-tab:hidden">
                <div :class="shareValue">{{ points(row.points_recent) }}</div>
                <div class="mt-1 text-[12px] font-semibold text-muted">
                  {{ signedPoints(row.points_recent - row.points_prior) }} vs before
                </div>
              </td>
              <td class="text-right" :class="{ 'opacity-45': row.injury_status === 'Out' }">
                <span v-if="row.projected !== null" :class="projection">{{ points(row.projected) }}</span>
                <span v-else class="text-muted" title="No game or no projection this week">–</span>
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
      </div>
    </div>
    <p class="mt-3 text-[13px] text-muted">
      This app doesn't see your league's rosters, so "Hide likely starters" hides anyone projected as a {{ starterNote }}
      or better this week. Those players are almost always already taken.
    </p>
  </section>
</template>
