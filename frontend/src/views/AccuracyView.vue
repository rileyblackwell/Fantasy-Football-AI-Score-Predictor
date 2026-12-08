<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { RouterLink } from 'vue-router'
import { api, type Accuracy, type AccuracyPick } from '../lib/api'
import { points, POSITION_NAMES, signedPoints } from '../lib/format'
import { loadSummary, summary } from '../lib/summary'
import PosChip from '../components/PosChip.vue'
import PageHero from '../components/PageHero.vue'
import StatTile from '../components/StatTile.vue'
import StateMessage from '../components/StateMessage.vue'

const data = ref<Accuracy | null>(null)
const error = ref('')
loadSummary()

onMounted(async () => {
  try {
    data.value = await api.accuracy()
  } catch (e) {
    error.value = (e as Error).message
  }
})

const overall = computed(() => data.value?.overall ?? null)
const edge = computed(() => {
  const o = overall.value
  if (!o?.baseline_mae) return null
  return (1 - o.mae / o.baseline_mae) * 100
})
// Weeks where our average miss beat the last-3-game baseline.
const beatBaseline = computed(() => {
  const weeks = (data.value?.weeks ?? []).filter((w) => w.baseline_mae != null && w.games > 0)
  return { won: weeks.filter((w) => w.mae < (w.baseline_mae ?? 0)).length, total: weeks.length }
})
function positionEdge(m: { mae: number; baseline_mae: number | null }) {
  return m.baseline_mae ? (1 - m.mae / m.baseline_mae) * 100 : null
}
const maxWeekMae = computed(() => Math.max(1, ...(data.value?.weeks ?? []).flatMap((w) => [w.mae, w.baseline_mae ?? 0])))

// Repeated class lists, kept here so the template stays readable.
const section = 'card mt-[18px] px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]'
const meta = 'mt-0.5 flex items-center gap-1.5 text-[12.5px] text-muted'
const pick =
  'group -mx-2.5 flex items-center justify-between gap-3 rounded-lg border-b border-line/70 p-2.5 text-fg no-underline transition-colors duration-[120ms] last:border-b-0 hover:bg-surface-2'
const pickName = 'group-hover:text-accent group-focus-visible:text-accent'
const barLabel = 'absolute left-[calc(100%+6px)] text-[11px] font-bold whitespace-nowrap text-muted'

function miss(p: AccuracyPick) {
  return signedPoints(p.actual - p.projected)
}

// The upcoming week can already have a few graded games (Thursday night), so it is marked as in progress.
function inProgress(week: number) {
  return !!summary.value && summary.value.season === data.value?.season && summary.value.week === week
}
</script>

<template>
  <section>
    <PageHero :eyebrow="`${data?.season ?? ''} season · PPR`">
      <template #title>The <span>scorecard</span></template>
      <p>
        <template v-if="overall?.baseline_mae && beatBaseline.total">
          {{ beatBaseline.total }} weeks in, the model has beaten the last-3-game baseline in
          <strong>{{ beatBaseline.won === beatBaseline.total ? 'every single week' : `${beatBaseline.won} of them` }}</strong>,
          missing by {{ overall.mae.toFixed(2) }} points on average against {{ overall.baseline_mae.toFixed(2) }}.
        </template>
        Every projection we publish is saved, then graded against the real box score. No cherry-picking: this is how
        close the model has been, week by week.
      </p>
    </PageHero>

    <div v-if="error" class="card mt-[18px]">
      <StateMessage kind="error" title="Couldn't load the scorecard">
        <span>{{ error }}</span>
      </StateMessage>
    </div>
    <div v-else-if="!data" class="mt-[18px] space-y-[18px]" aria-busy="true" aria-label="Loading the scorecard">
      <div class="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <div v-for="n in 3" :key="n" class="card grid gap-2.5 px-5 py-4">
          <span class="skeleton h-3 w-28" />
          <span class="skeleton h-9 w-24" />
          <span class="skeleton h-3 w-40" />
        </div>
      </div>
      <div class="card px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
        <span class="skeleton mb-5 h-5 w-36" />
        <div class="grid gap-3.5">
          <div v-for="n in 6" :key="n" class="flex items-center gap-3">
            <span class="skeleton h-4 w-10 shrink-0" />
            <span class="skeleton h-4" :style="{ width: `${45 + ((n * 17) % 38)}%` }" />
            <span class="skeleton ml-auto h-3.5 w-32 max-tab:hidden" />
          </div>
        </div>
      </div>
      <div class="card py-2">
        <div v-for="n in 5" :key="n" class="flex items-center gap-4 border-b border-line/70 px-5 py-3 last:border-b-0">
          <span class="skeleton h-5 w-12" />
          <span class="skeleton h-3.5 w-24 max-tab:hidden" />
          <span class="skeleton ml-auto h-4 w-12" />
          <span class="skeleton h-4 w-12" />
        </div>
      </div>
    </div>
    <div v-else-if="!overall" class="card mt-[18px]">
      <StateMessage icon="football" title="No graded games yet">
        <span>Check back after the first week of the season is played.</span>
      </StateMessage>
    </div>
    <template v-else>
      <div class="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <StatTile label="Average miss" :value="`±${overall.mae.toFixed(2)}`">Fantasy points per player-game</StatTile>
        <StatTile label="Within 5 points" :value="`${(overall.within_5 * 100).toFixed(0)}%`">
          of {{ overall.games.toLocaleString() }} graded games
        </StatTile>
        <StatTile
          label="Edge vs. recent average"
          :value="edge !== null ? `${edge > 0 ? '+' : ''}${edge.toFixed(1)}%` : '–'"
          :value-class="edge !== null && edge > 0 ? 'text-good' : 'text-bad'"
        >
          Lower error than each player's last-3-game average (±{{ overall.baseline_mae?.toFixed(2) }})
        </StatTile>
      </div>

      <div :class="section">
        <h2 class="section-title">Week by week</h2>
        <div class="grid gap-2.5">
          <div
            v-for="w in data.weeks"
            :key="w.week"
            class="grid grid-cols-[48px_1fr_190px] items-center gap-3 rounded-lg px-1.5 py-1 transition-colors hover:bg-surface-2 max-tab:grid-cols-[40px_1fr]"
          >
            <RouterLink
              :to="{ path: '/', query: { week: `${data.season}-${w.week}` } }"
              class="font-display text-[16px] leading-tight font-bold text-fg no-underline hover:text-accent"
              :title="`See every Week ${w.week} projection with its check or cross`"
            >
              Wk {{ w.week }}
              <span
                v-if="inProgress(w.week)"
                class="block font-sans text-[10px] font-bold tracking-[0.06em] text-accent uppercase"
                >In progress</span
              >
            </RouterLink>
            <span class="grid gap-[3px]" :class="{ 'opacity-60': inProgress(w.week) }">
              <span class="relative h-3.5 min-w-[2px] rounded-sm bg-bar transition-[width] duration-300" :style="{ width: `${(w.mae / maxWeekMae) * 82}%` }">
                <span :class="barLabel" class="-top-0.5">±{{ w.mae.toFixed(2) }}</span>
              </span>
              <span
                v-if="w.baseline_mae"
                class="relative h-2 min-w-[2px] rounded-sm bg-muted/35 transition-[width] duration-300"
                :style="{ width: `${(w.baseline_mae / maxWeekMae) * 82}%` }"
              >
                <span :class="barLabel" class="-top-1">±{{ w.baseline_mae.toFixed(2) }}</span>
              </span>
            </span>
            <span
              class="text-right text-[12.5px] text-muted tabular-nums max-tab:col-start-2 max-tab:-mt-1 max-tab:text-left"
              >{{ w.games }} games{{ inProgress(w.week) ? ' so far' : '' }} ·
              {{ w.hits }} within 5 ({{ (w.within_5 * 100).toFixed(0) }}%)</span
            >
          </div>
        </div>
        <div class="mt-4 flex flex-wrap gap-[18px] text-[13px] text-muted">
          <span><i class="mr-[5px] inline-block h-2.5 w-3 rounded-[3px] bg-bar" /> Our average miss</span>
          <span><i class="mr-[5px] inline-block h-2.5 w-3 rounded-[3px] bg-muted/35" /> Last-3-game average's miss</span>
          <span>Shorter is better.</span>
        </div>
      </div>

      <div class="card mt-[18px] pt-[22px] pb-1.5 max-tab:pt-[18px] max-tab:pb-1">
        <h2 class="section-title px-6 max-tab:px-4">By position</h2>
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Position</th>
                <th class="text-right">Games</th>
                <th class="text-right">Avg miss</th>
                <th class="text-right max-tab:hidden">Within 5 pts</th>
                <th class="text-right">Last-3 avg miss</th>
                <th class="max-tab:hidden">Edge vs. baseline</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="(m, pos) in data.by_position" :key="pos">
                <td>
                  <PosChip :pos="String(pos)" />
                  <span class="ml-2 text-muted max-tab:hidden">{{ POSITION_NAMES[pos] }}</span>
                </td>
                <td class="text-right">{{ m.games.toLocaleString() }}</td>
                <td class="text-right"><strong>±{{ m.mae.toFixed(2) }}</strong></td>
                <td class="text-right max-tab:hidden">{{ (m.within_5 * 100).toFixed(0) }}%</td>
                <td class="text-right text-muted">{{ m.baseline_mae ? `±${m.baseline_mae.toFixed(2)}` : '–' }}</td>
                <td class="max-tab:hidden">
                  <span v-if="positionEdge(m) !== null" class="flex items-center gap-2.5">
                    <span class="h-1.5 w-[120px] rounded-full bg-surface-3">
                      <span
                        class="block h-1.5 rounded-full"
                        :class="(positionEdge(m) ?? 0) > 0 ? 'bg-bar' : 'bg-bad'"
                        :style="{ width: `${Math.min(100, Math.abs(positionEdge(m) ?? 0) * 4)}%` }"
                      />
                    </span>
                    <span
                      class="text-[13px] font-semibold"
                      :class="(positionEdge(m) ?? 0) > 0 ? 'text-good' : 'text-bad'"
                      >{{ (positionEdge(m) ?? 0) > 0 ? '+' : '' }}{{ (positionEdge(m) ?? 0).toFixed(0) }}%</span
                    >
                  </span>
                  <span v-else class="text-muted">–</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      <div class="grid grid-cols-[repeat(auto-fit,minmax(300px,1fr))] gap-[18px]">
        <div :class="section">
          <h2 class="section-title">
            <span>Best calls</span>
            <svg
              viewBox="0 0 24 24"
              class="ml-auto size-[18px] text-good"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="m9 12 2 2 4-4" />
            </svg>
          </h2>
          <p v-if="!data.best_calls.length" class="text-muted">None yet.</p>
          <RouterLink
            v-for="p in data.best_calls"
            :key="`${p.player_id}-${p.week}`"
            :to="`/players/${p.player_id}`"
            :class="pick"
          >
            <span>
              <strong :class="pickName">{{ p.name }}</strong>
              <span :class="meta"><PosChip :pos="p.position" /> Week {{ p.week }} · {{ p.team }}</span>
            </span>
            <span class="flex flex-col items-end text-[13px] tabular-nums">
              <span class="text-muted">proj {{ points(p.projected) }}</span>
              <strong class="font-display text-[22px] leading-[1.1]">{{ points(p.actual) }}</strong>
            </span>
          </RouterLink>
        </div>
        <div :class="section">
          <h2 class="section-title">
            <span>Biggest misses</span>
            <svg
              viewBox="0 0 24 24"
              class="ml-auto size-[18px] text-bad"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              stroke-linejoin="round"
              aria-hidden="true"
            >
              <circle cx="12" cy="12" r="9" />
              <path d="M12 8v4M12 16h.01" />
            </svg>
          </h2>
          <RouterLink
            v-for="p in data.biggest_misses"
            :key="`${p.player_id}-${p.week}`"
            :to="`/players/${p.player_id}`"
            :class="pick"
          >
            <span>
              <strong :class="pickName">{{ p.name }}</strong>
              <span :class="meta"><PosChip :pos="p.position" /> Week {{ p.week }} · {{ p.team }}</span>
            </span>
            <span class="flex flex-col items-end text-[13px] tabular-nums">
              <span class="text-muted">proj {{ points(p.projected) }} → {{ points(p.actual) }}</span>
              <!-- Every row here is a miss, whichever way it went, so none of them show in green. -->
              <strong class="font-display text-[22px] leading-[1.1] text-bad">{{ miss(p) }}</strong>
            </span>
          </RouterLink>
        </div>
      </div>
      <p class="mt-[18px] max-w-[760px] text-[13px] leading-[1.6] text-muted">
        <template v-if="overall.live_games">
          {{ overall.live_games.toLocaleString() }} of these games were graded against projections published before
          kickoff.
        </template>
        Weeks played before the site went live are backtested by a model that never saw this season's data; from now
        on, every published projection is locked in before kickoff and graded here.
      </p>
    </template>
  </section>
</template>
