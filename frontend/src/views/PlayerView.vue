<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { api, type PlayerDetail, type PlayerWeek } from '../lib/api'
import { consistencyInfo } from '../lib/consistency'
import { formatStatLine, injuryClass, matchup, points, SCORING_NAMES } from '../lib/format'
import { hitRate } from '../lib/grade'
import { isOnRoster, scoring, toggleRoster } from '../lib/store'
import { loadSummary, team } from '../lib/summary'
import PlayerAvatar from '../components/PlayerAvatar.vue'
import PosChip from '../components/PosChip.vue'
import TeamLogo from '../components/TeamLogo.vue'
import WeekChart from './WeekChart.vue'
import StatTile from '../components/StatTile.vue'
import StateMessage from '../components/StateMessage.vue'
import GradeMark from '../components/GradeMark.vue'

const route = useRoute()
const player = ref<PlayerDetail | null>(null)
const error = ref('')
loadSummary()

async function load() {
  error.value = ''
  try {
    player.value = await api.player(String(route.params.id), scoring.value)
    document.title = `${player.value.name} Projection · Fantasy Football Score Predictor`
    const desc = `${player.value.name} (${player.value.position}, ${player.value.team}) weekly fantasy football projections, game log, and accuracy.`
    document.querySelector('meta[name="description"]')?.setAttribute('content', desc)
    document.querySelector('meta[property="og:description"]')?.setAttribute('content', desc)
  } catch (e) {
    error.value = (e as Error).message
  }
}

watch([() => route.params.id, scoring], load, { immediate: true })

const teamInfo = computed(() => (player.value ? team(player.value.team) : undefined))
const upcoming = computed(() => player.value?.weeks.find((w) => w.actual === null && w.projected !== null) ?? null)
const upcomingSpread = computed(() => (upcoming.value ? consistencyInfo(upcoming.value) : null))
const played = computed(() => (player.value?.weeks ?? []).filter((w) => w.actual !== null && w.projected !== null))
const avgMiss = computed(() =>
  played.value.length
    ? played.value.reduce((sum, w) => sum + Math.abs((w.actual ?? 0) - (w.projected ?? 0)), 0) / played.value.length
    : null,
)
const hits = computed(() => hitRate(player.value?.weeks ?? []))
const best = computed(() => Math.max(...(player.value?.weeks ?? []).map((w) => w.actual ?? -Infinity)))

function deltaClass(w: PlayerWeek) {
  if (w.actual === null || w.projected === null) return ''
  return w.actual >= w.projected ? 'text-good' : 'text-bad'
}

function line(w: PlayerWeek): string {
  return player.value ? formatStatLine(w.line, player.value.position) : ''
}
</script>

<template>
  <section>
    <RouterLink
      to="/"
      class="mb-3.5 inline-flex items-center gap-1.5 text-[14px] font-semibold text-muted no-underline transition-[color,gap] duration-150 hover:gap-[9px] hover:text-accent"
      >← All projections</RouterLink
    >
    <div v-if="error" class="card">
      <StateMessage kind="error" title="Couldn't load this player">
        <span>{{ error }}</span>
      </StateMessage>
    </div>
    <div v-else-if="!player" class="space-y-[18px]" aria-busy="true" aria-label="Loading player">
      <div class="card flex items-center gap-[22px] rounded-hero! px-8 py-7 max-tab:gap-3.5 max-tab:px-[18px] max-tab:py-5">
        <span class="skeleton size-[92px] shrink-0 rounded-full! max-tab:size-16" />
        <div class="grid flex-1 gap-2.5">
          <span class="skeleton h-3 w-36" />
          <span class="skeleton h-10 w-64 max-w-full" />
          <span class="skeleton h-3.5 w-44" />
        </div>
        <span class="skeleton size-[76px] shrink-0 rounded-xl! max-tab:hidden" />
      </div>
      <div class="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <div v-for="n in 4" :key="n" class="card grid gap-2.5 px-5 py-4">
          <span class="skeleton h-3 w-24" />
          <span class="skeleton h-8 w-20" />
          <span class="skeleton h-3 w-32" />
        </div>
      </div>
      <div class="card px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
        <span class="skeleton mb-5 h-5 w-44" />
        <div class="flex h-[200px] items-end gap-3 pt-4">
          <span
            v-for="n in 10"
            :key="n"
            class="skeleton flex-1 rounded-t-sm!"
            :style="{ height: `${32 + ((n * 19) % 62)}%` }"
          />
        </div>
      </div>
      <div class="card py-2">
        <div v-for="n in 6" :key="n" class="flex items-center gap-4 border-b border-line/70 px-5 py-3 last:border-b-0">
          <span class="skeleton h-4 w-7" />
          <span class="skeleton h-4 w-24" />
          <span class="skeleton ml-auto h-4 w-12" />
          <span class="skeleton h-4 w-12" />
          <span class="skeleton h-3.5 w-44 max-tab:hidden" />
        </div>
      </div>
    </div>
    <template v-else>
      <div
        class="hero-surface flex items-center gap-[22px] px-8 py-7 text-white shadow-card max-tab:gap-3.5 max-tab:px-[18px] max-tab:py-5 *:relative *:z-1"
        :style="{
          '--hero-from': `color-mix(in srgb, ${teamInfo?.color || 'var(--hero-to)'} 92%, #000)`,
          '--hero-to': `color-mix(in srgb, ${teamInfo?.color || 'var(--hero-to)'} 55%, #000)`,
        }"
      >
        <PlayerAvatar :src="player.headshot_url" :name="player.name" :team-abbr="player.team" :size="92" />
        <div class="min-w-0 flex-1">
          <div class="eyebrow flex items-center gap-2 text-white/80!">
            <PosChip :pos="player.position" on-dark />
            {{ teamInfo?.name ?? player.team }}
          </div>
          <h1 class="my-1.5 font-display text-[clamp(34px,6vw,54px)] leading-[0.98] font-extrabold tracking-[-0.01em] uppercase">
            {{ player.name }}
          </h1>
          <div class="text-[14px] text-white/75">{{ player.season }} season · {{ SCORING_NAMES[scoring] }}</div>
          <div class="mt-3 flex flex-wrap items-center gap-2">
            <button
              id="player-roster-toggle"
              type="button"
              class="inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12.5px] font-bold transition-all active:scale-[0.98]"
              :class="
                isOnRoster(player.player_id)
                  ? 'border-highlight/60 bg-highlight/20 text-highlight'
                  : 'border-white/25 bg-white/10 text-white hover:bg-white/20'
              "
              :aria-pressed="isOnRoster(player.player_id)"
              @click="toggleRoster(player.player_id)"
            >
              <svg class="size-3.5" viewBox="0 0 24 24" :fill="isOnRoster(player.player_id) ? 'currentColor' : 'none'" stroke="currentColor" stroke-width="2" aria-hidden="true">
                <path stroke-linecap="round" stroke-linejoin="round" d="M12 3.5l2.7 5.5 6.1.9-4.4 4.3 1 6.1L12 17.4 6.6 20.3l1-6.1L3.2 9.9l6.1-.9L12 3.5z" />
              </svg>
              {{ isOnRoster(player.player_id) ? 'On my team' : 'Add to my team' }}
            </button>
            <RouterLink
              id="player-compare-link"
              :to="{ path: '/start-sit', query: { p: player.player_id } }"
              class="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12.5px] font-bold text-white no-underline transition-all hover:bg-white/20 active:scale-[0.98]"
            >
              Compare (Start/Sit)
            </RouterLink>
            <RouterLink
              id="player-trade-link"
              :to="{ path: '/trade', query: { give: player.player_id } }"
              class="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-3 py-1 text-[12.5px] font-bold text-white no-underline transition-all hover:bg-white/20 active:scale-[0.98]"
            >
              Add to Trade
            </RouterLink>
          </div>
        </div>
        <TeamLogo
          :abbr="player.team"
          :size="84"
          class="relative z-1 drop-shadow-[0_4px_12px_rgb(0_0_0/30%)] max-tab:hidden"
        />
      </div>

      <div class="mt-[18px] grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-3.5">
        <StatTile
          accent
          :label="`Week ${upcoming?.week ?? '–'} projection`"
          :value="upcoming?.projected != null ? points(upcoming.projected) : '–'"
        >
          <template v-if="upcoming">
            <div>
              {{ matchup(upcoming.opponent, upcoming.is_home) }}
              <span
                v-if="upcoming.injury_status"
                class="ml-1.5 inline-block rounded-sm px-[5px] py-px align-[1px] text-[10.5px] font-extrabold tracking-[0.03em]"
                :class="injuryClass(upcoming.injury_status)"
                >{{ upcoming.injury_status }}</span
              >
            </div>
            <div v-if="upcoming.floor != null && upcoming.ceiling != null" class="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span class="font-semibold text-fg tabular-nums">
                Range {{ points(upcoming.floor) }}–{{ points(upcoming.ceiling) }}
              </span>
              <span
                v-if="upcomingSpread"
                class="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold"
                :class="upcomingSpread.tone"
                :title="upcomingSpread.blurb"
              >
                <svg
                  viewBox="0 0 24 24"
                  class="size-3"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.5"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  aria-hidden="true"
                >
                  <path :d="upcomingSpread.icon" />
                </svg>
                {{ upcomingSpread.label }}
              </span>
            </div>
          </template>
          <template v-else>No game projected this week</template>
        </StatTile>
        <StatTile label="Season average" :value="player.season_avg != null ? points(player.season_avg) : '–'">
          {{ player.games_played }} games played
        </StatTile>
        <StatTile label="Best game" :value="Number.isFinite(best) ? points(best) : '–'">
          Fantasy points this season
        </StatTile>
        <StatTile label="Our avg miss" :value="avgMiss !== null ? `±${avgMiss.toFixed(1)}` : '–'">
          Projection vs actual this season<template v-if="hits"> · {{ hits.hits }} of {{ hits.graded }} within 5</template>
        </StatTile>
      </div>

      <div class="card mt-[18px] px-6 py-[22px] max-tab:px-4 max-tab:py-[18px]">
        <h2 class="section-title">Projected vs actual</h2>
        <WeekChart :weeks="player.weeks" :position="player.position" />
      </div>

      <div class="card mt-[18px] pt-[22px] pb-1.5 max-tab:pt-[18px] max-tab:pb-1">
        <h2 class="section-title px-6 max-tab:px-4">Game log</h2>
        <div class="overflow-x-auto">
          <table class="data-table">
            <thead>
              <tr>
                <th>Wk</th>
                <th>Opponent</th>
                <th class="text-right">Proj</th>
                <th class="text-right">Actual</th>
                <th class="text-center max-tab:hidden" title="Within 5 points of the projection">Accurate</th>
                <th class="max-tab:hidden">Stat line</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="w in player.weeks" :key="w.week">
                <td class="w-11 font-display text-[17px] font-bold text-muted max-tab:w-[30px] max-tab:text-[15px]">
                  {{ w.week }}
                </td>
                <td>
                  <span class="inline-flex items-center gap-2 font-semibold text-muted">
                    <span>{{ w.is_home === null ? '' : w.is_home ? 'vs' : '@' }}</span>
                    <TeamLogo :abbr="w.opponent" :size="22" />
                    {{ w.opponent }}
                  </span>
                </td>
                <td class="text-right">{{ w.projected !== null ? points(w.projected) : '–' }}</td>
                <td class="text-right">
                  <span v-if="w.actual !== null" class="inline-flex items-center justify-end gap-1.5">
                    <strong :class="deltaClass(w)">{{ points(w.actual) }}</strong>
                  </span>
                  <span v-else class="text-muted">{{ w.projected !== null ? 'Upcoming' : '–' }}</span>
                </td>
                <td class="text-center max-tab:hidden">
                  <GradeMark :projected="w.projected" :actual="w.actual" class="align-middle" />
                </td>
                <td class="text-[13px] text-muted max-tab:hidden">{{ line(w) }}</td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>
    </template>
  </section>
</template>
