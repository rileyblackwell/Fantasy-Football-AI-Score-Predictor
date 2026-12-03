<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import { copyText } from '../lib/clipboard'
import { injuryClass, injuryShort, points, SCORING_NAMES, signedPoints } from '../lib/format'
import { scoring } from '../lib/store'
import {
  basisNote,
  fetchRestOfSeason,
  filterPlayersToWeeks,
  isPlayoffWeek,
  judgeTrade,
  MAX_PER_SIDE,
  parseSide,
  PLAYOFF_END,
  PLAYOFF_START,
  type RosPlayer,
  type RosResponse,
  sampleTrades,
  weekByWeek,
} from '../lib/trade'
import PageHero from '../components/PageHero.vue'
import PlayerAvatar from '../components/PlayerAvatar.vue'
import PosChip from '../components/PosChip.vue'
import StateMessage from '../components/StateMessage.vue'
import TradeBalanceChart from '../components/TradeBalanceChart.vue'
import TradePicker from '../components/TradePicker.vue'

type Side = 'give' | 'get'

const route = useRoute()
const router = useRouter()

// Both sides, through-week, and playoffs preset live in the URL so a trade can be shared.
const give = ref<string[]>(parseSide(route.query.give))
const get = ref<string[]>(parseSide(route.query.get, give.value))
const through = ref<number | undefined>(Number(route.query.through) || undefined)
const playoffsOnly = ref(route.query.playoffs === '1')

const meta = ref<Omit<RosResponse, 'players'> | null>(null)
const pool = ref<RosPlayer[]>([])
const details = ref<Record<string, RosPlayer>>({})
const loading = ref(true)
const error = ref('')
const copied = ref(false)
let copyTimer: ReturnType<typeof setTimeout> | undefined

onBeforeUnmount(() => clearTimeout(copyTimer))

async function share() {
  if (await copyText(window.location.href)) {
    copied.value = true
    clearTimeout(copyTimer)
    copyTimer = setTimeout(() => {
      copied.value = false
    }, 2000)
  }
}

const poolById = computed(() => new Map(pool.value.map((p) => [p.player_id, p])))
const rowsFor = (ids: string[]) =>
  ids.flatMap((id) => {
    const p = details.value[id] ?? poolById.value.get(id)
    return p ? [p] : []
  })
const giveRows = computed(() => rowsFor(give.value))
const getRows = computed(() => rowsFor(get.value))
const picked = computed(() => [...give.value, ...get.value])

const canShowPlayoffs = computed(
  () => (meta.value?.from_week ?? 99) <= PLAYOFF_END && (meta.value?.last_week ?? 0) >= PLAYOFF_START,
)
const activePlayoffs = computed(() => playoffsOnly.value && canShowPlayoffs.value)
const activeGiveRows = computed(() =>
  activePlayoffs.value ? filterPlayersToWeeks(giveRows.value, PLAYOFF_START, PLAYOFF_END) : giveRows.value,
)
const activeGetRows = computed(() =>
  activePlayoffs.value ? filterPlayersToWeeks(getRows.value, PLAYOFF_START, PLAYOFF_END) : getRows.value,
)
const ready = computed(() => activeGiveRows.value.length > 0 && activeGetRows.value.length > 0)
const verdict = computed(() => judgeTrade(activeGiveRows.value, activeGetRows.value))

const weeks = computed(() => {
  if (
    !ready.value ||
    !meta.value?.from_week ||
    !meta.value.through_week ||
    ![...giveRows.value, ...getRows.value].every((p) => p.games)
  ) {
    return []
  }
  const all = weekByWeek(giveRows.value, getRows.value, meta.value.from_week, meta.value.through_week)
  return activePlayoffs.value ? all.filter((w) => isPlayoffWeek(w.week)) : all
})
const throughOptions = computed(() => {
  const m = meta.value
  if (!m?.from_week || !m.last_week) return []
  return Array.from({ length: m.last_week - m.from_week + 1 }, (_, i) => m.from_week! + i)
})
const examples = computed(() => sampleTrades(pool.value))

function togglePlayoffsOnly() {
  playoffsOnly.value = !playoffsOnly.value
  if (
    playoffsOnly.value &&
    through.value &&
    meta.value?.last_week &&
    through.value < Math.min(PLAYOFF_END, meta.value.last_week)
  ) {
    through.value = undefined
  }
}

function onThroughChange(e: Event) {
  playoffsOnly.value = false
  through.value = Number((e.target as HTMLSelectElement).value)
}

async function loadPool() {
  loading.value = true
  error.value = ''
  try {
    const data = await fetchRestOfSeason({ scoring: scoring.value, through: through.value })
    const { players, ...rest } = data
    meta.value = rest
    pool.value = players
    details.value = {}
    await loadDetails()
  } catch (e) {
    error.value = (e as Error).message
  } finally {
    loading.value = false
  }
}

// Week-by-week games are only fetched for the players in the trade.
async function loadDetails() {
  const missing = picked.value.filter((id) => !details.value[id]?.games)
  if (!missing.length) return
  try {
    const data = await fetchRestOfSeason({ scoring: scoring.value, through: through.value, ids: missing })
    const next = { ...details.value }
    for (const p of data.players) next[p.player_id] = p
    details.value = next
  } catch {
    /* totals from the pool still work; the week table waits for the next change */
  }
}

watch([scoring, through], loadPool, { immediate: true })
watch(picked, loadDetails)

watch([give, get, through, playoffsOnly], () => {
  const query: Record<string, string> = {}
  if (give.value.length) query.give = give.value.join(',')
  if (get.value.length) query.get = get.value.join(',')
  if (through.value && through.value !== meta.value?.last_week) query.through = String(through.value)
  if (playoffsOnly.value) query.playoffs = '1'
  router.replace({ query })
})

function add(side: Side, p: RosPlayer) {
  const list = side === 'give' ? give : get
  if (list.value.length < MAX_PER_SIDE && !picked.value.includes(p.player_id)) list.value = [...list.value, p.player_id]
}

function remove(side: Side, id: string) {
  const list = side === 'give' ? give : get
  list.value = list.value.filter((p) => p !== id)
}

function swap() {
  ;[give.value, get.value] = [get.value, give.value]
}

const sides = computed(() => [
  { key: 'give' as Side, title: 'You give', rows: activeGiveRows.value, total: verdict.value.giveTotal },
  { key: 'get' as Side, title: 'You get', rows: activeGetRows.value, total: verdict.value.getTotal },
])

const headline = computed(() => {
  const v = verdict.value
  if (v.outcome === 'even') return 'Even trade'
  if (v.outcome === 'gain') return v.lean === 'clear' ? 'You win this trade' : 'Slight edge to you'
  return v.lean === 'clear' ? 'You lose this trade' : 'Slight edge to them'
})

const heroEyebrow = computed(() => {
  const m = meta.value
  if (!m?.from_week) return `${SCORING_NAMES[scoring.value]} scoring`
  if (activePlayoffs.value) {
    const start = Math.max(m.from_week, PLAYOFF_START)
    const end = Math.min(m.through_week ?? PLAYOFF_END, PLAYOFF_END)
    return `Weeks ${start}–${end} (Playoffs) · ${SCORING_NAMES[scoring.value]} scoring`
  }
  return `Weeks ${m.from_week}–${m.through_week} · ${SCORING_NAMES[scoring.value]} scoring`
})

const statLabel = 'text-[11px] font-bold tracking-[0.08em] text-muted uppercase'
</script>

<template>
  <section>
    <PageHero :eyebrow="heroEyebrow">
      <template #title>Trade <span>analyzer</span></template>
      <p>
        Put the players you'd give up on one side and the ones you'd get on the other. Each player's projected
        points for the rest of the season count their remaining games, opponents and bye weeks.
      </p>
    </PageHero>

    <div class="mt-4 mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-2">
      <label v-if="throughOptions.length > 1" for="trade-through" class="flex items-center gap-2 text-[14px] font-semibold text-muted">
        Through
        <select
          id="trade-through"
          :value="meta?.through_week"
          class="control control-select"
          aria-label="Count games through week"
          @change="onThroughChange"
        >
          <option v-for="w in throughOptions" :key="w" :value="w">
            Week {{ w }}{{ w === meta?.last_week ? ' (season end)' : '' }}
          </option>
        </select>
      </label>
      <button
        v-if="canShowPlayoffs"
        id="trade-playoffs-toggle"
        type="button"
        class="pill"
        :class="{ 'pill-on': activePlayoffs }"
        :aria-pressed="activePlayoffs"
        @click="togglePlayoffsOnly"
      >
        Playoffs only (Wks {{ PLAYOFF_START }}–{{ PLAYOFF_END }})
      </button>
      <button v-if="picked.length" id="trade-swap" type="button" class="pill" @click="swap">Swap sides</button>
      <button
        v-if="picked.length"
        id="trade-share"
        type="button"
        class="pill inline-flex items-center gap-1.5"
        @click="share"
      >
        <svg
          v-if="copied"
          viewBox="0 0 24 24"
          class="size-3.5 text-good"
          fill="none"
          stroke="currentColor"
          stroke-width="2.5"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M5 13l4 4L19 7" />
        </svg>
        <svg
          v-else
          viewBox="0 0 24 24"
          class="size-3.5"
          fill="none"
          stroke="currentColor"
          stroke-width="2.2"
          stroke-linecap="round"
          stroke-linejoin="round"
          aria-hidden="true"
        >
          <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71" />
          <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />
        </svg>
        {{ copied ? 'Copied!' : 'Copy link' }}
      </button>
      <button v-if="picked.length" id="trade-clear" type="button" class="pill" @click="(give = []), (get = [])">Clear all</button>
    </div>

    <div v-if="error" class="card">
      <StateMessage kind="error" title="Couldn't load projections">
        <span>{{ error }}</span>
      </StateMessage>
    </div>
    <div v-else-if="loading && !pool.length" class="space-y-4" aria-busy="true" aria-label="Loading rest-of-season projections">
      <div class="card grid gap-2.5 px-6 py-5 max-tab:px-4 max-tab:py-4">
        <span class="skeleton h-3 w-28" />
        <span class="skeleton h-9 w-48" />
        <span class="skeleton h-3.5 w-72 max-w-full" />
      </div>
      <div class="grid grid-cols-2 gap-4 max-tab:grid-cols-1">
        <div v-for="n in 2" :key="n" class="card">
          <div class="flex items-center justify-between border-b border-line px-5 py-3.5">
            <span class="skeleton h-5 w-24" />
            <span class="skeleton h-5 w-16" />
          </div>
          <div class="px-5 py-4">
            <span class="skeleton h-9 w-full rounded-control!" />
          </div>
        </div>
      </div>
    </div>
    <div v-else-if="!meta?.from_week" class="card">
      <StateMessage kind="empty" icon="calendar" title="No games left">
        <span>The season is over, so there is nothing left to project.</span>
      </StateMessage>
    </div>
    <template v-else>
      <!-- The verdict -->
      <div
        class="mb-4 px-6 py-5 max-tab:px-4 max-tab:py-4"
        :class="
          ready
            ? verdict.outcome === 'gain'
              ? 'rounded-card border border-line bg-surface bg-linear-to-r from-good/10 via-surface via-46% to-surface shadow-[inset_4px_0_0_var(--good),var(--shadow)]'
              : verdict.outcome === 'lose'
                ? 'rounded-card border border-line bg-surface bg-linear-to-r from-bad/10 via-surface via-46% to-surface shadow-[inset_4px_0_0_var(--bad),var(--shadow)]'
                : 'verdict-card'
            : 'card'
        "
        aria-live="polite"
      >
        <template v-if="ready">
          <div :class="statLabel">{{ headline }}</div>
          <div class="mt-1 flex flex-wrap items-baseline gap-x-3">
            <div
              class="font-display text-[40px] leading-none font-extrabold tracking-[-0.02em] tabular-nums max-tab:text-[32px]"
              :class="verdict.outcome === 'gain' ? 'text-good' : verdict.outcome === 'lose' ? 'text-bad' : ''"
            >
              {{ signedPoints(verdict.net) }} pts
            </div>
            <div class="text-[14.5px] text-muted">
              {{ activePlayoffs ? `during fantasy playoffs (Weeks ${PLAYOFF_START}–${PLAYOFF_END})` : 'for the rest of the season' }}
            </div>
          </div>
          <p class="mt-2.5 mb-0 text-[14.5px] text-muted">
            You'd get {{ points(verdict.getTotal) }} projected points and give up {{ points(verdict.giveTotal) }}<template
              v-if="verdict.outcome === 'even'"
              >, close enough that fit and depth should decide it.</template
            ><template v-else>.</template>
            <template v-if="activeGetRows.length !== activeGiveRows.length">
              It's {{ activeGetRows.length }} for {{ activeGiveRows.length }}, so the side with more players only gets their
              points if they'd make the starting lineup, and someone needs a roster spot.
            </template>
          </p>
        </template>
        <template v-else>
          <div class="font-bold">
            {{ picked.length ? 'Add a player to the other side.' : 'Add players to both sides to compare.' }}
          </div>
          <p class="mt-1 mb-0 text-[14px] text-muted">
            Search by name or team, like "Bijan" or "DET". Up to {{ MAX_PER_SIDE }} players a side.
          </p>
          <div v-if="!picked.length && examples.length" class="mt-3 flex flex-wrap items-center gap-2">
            <span class="text-[12.5px] font-semibold text-muted">Try an example:</span>
            <button
              v-for="ex in examples"
              :key="ex.label"
              type="button"
              class="rounded-full border border-line bg-surface-2 px-3 py-1 text-[12.5px] font-semibold text-fg transition duration-150 hover:border-accent/50 hover:text-accent active:scale-[0.98]"
              @click="(give = ex.give), (get = ex.get)"
            >
              {{ ex.label }}
            </button>
          </div>
        </template>
      </div>

      <!-- The two sides -->
      <div class="grid grid-cols-2 gap-4 max-tab:grid-cols-1">
        <div v-for="side in sides" :key="side.key" class="card flex flex-col">
          <div class="flex items-baseline justify-between border-b border-line px-5 py-3.5 max-tab:px-4">
            <h2 class="m-0 font-display text-[20px] font-bold tracking-[0.02em] uppercase">{{ side.title }}</h2>
            <div v-if="side.rows.length" class="font-display text-[22px] font-bold tabular-nums">
              {{ points(side.total) }} <span class="text-[13px] font-semibold text-muted">pts</span>
            </div>
          </div>
          <ul class="m-0 list-none p-0">
            <li
              v-for="p in side.rows"
              :key="p.player_id"
              class="flex items-start gap-3 border-b border-line/70 px-5 py-3 max-tab:px-4"
            >
              <PlayerAvatar :src="p.headshot_url" :name="p.name" :team-abbr="p.team" :size="40" />
              <div class="min-w-0 flex-1">
                <RouterLink
                  :to="`/players/${p.player_id}`"
                  class="block truncate text-[15px] font-bold text-fg no-underline hover:text-accent"
                  >{{ p.name }}</RouterLink
                >
                <div class="mt-0.5 flex flex-wrap items-center gap-1.5 text-[12.5px] text-muted">
                  <PosChip :pos="p.position" />
                  {{ p.team || 'FA' }}
                  <span
                    v-if="p.injury_status"
                    class="rounded-sm px-[5px] py-px text-[10.5px] font-extrabold tracking-[0.03em]"
                    :class="injuryClass(p.injury_status)"
                    >{{ injuryShort(p.injury_status) }}</span
                  >
                  <span
                    v-if="p.bye_week"
                    class="rounded-sm bg-surface-2 px-[6px] py-px text-[10.5px] font-extrabold tracking-[0.03em] uppercase"
                    >Bye wk {{ p.bye_week }}</span
                  >
                </div>
                <div class="mt-1 text-[12.5px] text-muted">
                  {{ p.games_left }} game{{ p.games_left === 1 ? '' : 's' }} left · {{ points(p.per_game) }} per game
                </div>
                <div v-if="basisNote(p)" class="mt-0.5 text-[12px] text-muted italic">{{ basisNote(p) }}</div>
              </div>
              <div class="text-right">
                <div class="font-display text-[24px] leading-none font-extrabold tabular-nums">{{ points(p.total) }}</div>
                <button
                  type="button"
                  class="mt-1 text-[12px] font-semibold text-muted hover:text-fg"
                  :aria-label="`Remove ${p.name}`"
                  @click="remove(side.key, p.player_id)"
                >
                  Remove
                </button>
              </div>
            </li>
          </ul>
          <div class="mt-auto px-5 py-4 max-tab:px-4">
            <TradePicker
              v-if="side.rows.length < MAX_PER_SIDE"
              :pool="pool"
              :exclude="picked"
              :placeholder="side.key === 'give' ? 'Add a player you give' : 'Add a player you get'"
              @pick="(p) => add(side.key, p)"
            />
            <div v-else class="text-[13px] text-muted">That's the most for one side.</div>
          </div>
        </div>
      </div>

      <!-- Week-by-week balance chart -->
      <div v-if="weeks.length" class="card mt-4 px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
        <h2 class="section-title">Weekly trade balance</h2>
        <TradeBalanceChart :weeks="weeks" />
      </div>

      <!-- Week by week -->
      <div v-if="weeks.length" class="card mt-4 overflow-x-auto">
        <table class="data-table">
          <thead>
            <tr>
              <th>Week</th>
              <th class="text-right">You give</th>
              <th class="text-right">You get</th>
              <th class="text-right">Difference</th>
              <th>No game</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="w in weeks" :key="w.week" :class="isPlayoffWeek(w.week) ? 'bg-accent-soft/35' : ''">
              <td class="font-semibold">
                <span class="inline-flex items-center gap-1.5">
                  {{ w.week }}
                  <span
                    v-if="isPlayoffWeek(w.week)"
                    class="rounded-sm bg-accent-soft px-1.5 py-px text-[10px] font-extrabold tracking-[0.04em] text-accent uppercase"
                  >
                    Playoffs
                  </span>
                </span>
              </td>
              <td class="text-right">{{ points(w.give) }}</td>
              <td class="text-right">{{ points(w.get) }}</td>
              <td
                class="text-right font-bold"
                :class="w.get - w.give > 0.05 ? 'text-good' : w.get - w.give < -0.05 ? 'text-bad' : 'text-muted'"
              >
                {{ signedPoints(w.get - w.give) }}
              </td>
              <td class="text-[13px] text-muted">{{ [...w.giveIdle, ...w.getIdle].join(', ') || '–' }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <p class="mt-4 mb-0 text-[13px] leading-[1.6] text-muted">
        How it works: each player starts from the model's projection for the upcoming week, then every remaining
        game is adjusted for how many points that opponent has allowed to the position this season. Bye weeks
        add nothing. A player ruled out this week scores 0 for it. Later weeks are estimates, so treat a gap of a
        few points as a coin flip.
      </p>
    </template>
  </section>
</template>
