<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { api, type PredictionRow, type Scoring } from '../lib/api'
import { injuryClass, injuryShort, points } from '../lib/format'
import { searchPlayers } from '../lib/startSit'
import { scoring } from '../lib/store'
import { team } from '../lib/summary'
import PlayerAvatar from './PlayerAvatar.vue'
import PosChip from './PosChip.vue'

interface PageItem {
  kind: 'page'
  id: string
  label: string
  hint: string
  to: string
  keywords: string
}

interface PlayerItem {
  kind: 'player'
  id: string
  row: PredictionRow
  to: string
}

type JumpItem = PageItem | PlayerItem

const PAGES: PageItem[] = [
  { kind: 'page', id: 'page-rankings', label: 'Projections', hint: 'Weekly player rankings', to: '/', keywords: 'projections rankings weekly' },
  { kind: 'page', id: 'page-start-sit', label: 'Start / Sit', hint: 'Compare up to 4 players', to: '/start-sit', keywords: 'start sit compare matchup' },
  { kind: 'page', id: 'page-trade', label: 'Trade Analyzer', hint: 'Rest-of-season trade value', to: '/trade', keywords: 'trade analyzer ros rest of season' },
  { kind: 'page', id: 'page-waivers', label: 'Waiver Wire', hint: 'Rising snap & target usage', to: '/waivers', keywords: 'waivers wire rising usage pickups' },
  { kind: 'page', id: 'page-accuracy', label: 'Scorecard', hint: 'Model accuracy week by week', to: '/accuracy', keywords: 'scorecard accuracy grades mae' },
  { kind: 'page', id: 'page-about', label: 'How it works', hint: 'Model & pipeline details', to: '/about', keywords: 'about model pipeline features' },
]

const open = defineModel<boolean>('open', { default: false })
const router = useRouter()

const query = ref('')
const active = ref(0)
const inputEl = ref<HTMLInputElement | null>(null)
const rows = ref<PredictionRow[]>([])
const loadedScoring = ref<Scoring | null>(null)
const loading = ref(false)
let previousFocus: HTMLElement | null = null

async function ensureRows() {
  if (loadedScoring.value === scoring.value && rows.value.length) return
  loading.value = true
  try {
    const res = await api.predictions({ scoring: scoring.value })
    rows.value = res.results
    loadedScoring.value = scoring.value
  } catch {
    /* keep existing rows if any */
  } finally {
    loading.value = false
  }
}

const matchingPages = computed<PageItem[]>(() => {
  const q = query.value.trim().toLowerCase()
  if (!q) return PAGES
  return PAGES.filter(
    (p) => p.label.toLowerCase().includes(q) || p.hint.toLowerCase().includes(q) || p.keywords.includes(q),
  )
})

const matchingPlayers = computed<PlayerItem[]>(() => {
  const q = query.value.trim()
  if (!q) {
    return rows.value.slice(0, 6).map((row) => ({
      kind: 'player',
      id: `player-${row.player_id}`,
      row,
      to: `/players/${row.player_id}`,
    }))
  }
  const lowered = q.toLowerCase()
  const base = searchPlayers(rows.value, q, [], 8)
  if (base.length >= 8) {
    return base.map((row) => ({ kind: 'player', id: `player-${row.player_id}`, row, to: `/players/${row.player_id}` }))
  }
  // Also match team nicknames (e.g. "lions", "chiefs") if not already in results.
  const seen = new Set(base.map((r) => r.player_id))
  const byNickname = rows.value
    .filter(
      (r) =>
        !seen.has(r.player_id) && (team(r.team)?.nickname ?? '').toLowerCase().includes(lowered),
    )
    .slice(0, 8 - base.length)
  return [...base, ...byNickname].map((row) => ({
    kind: 'player',
    id: `player-${row.player_id}`,
    row,
    to: `/players/${row.player_id}`,
  }))
})

// When searching, show players first; when empty, show quick pages then top players.
const items = computed<JumpItem[]>(() =>
  query.value.trim()
    ? [...matchingPlayers.value, ...matchingPages.value]
    : [...matchingPages.value, ...matchingPlayers.value],
)

watch(open, async (isOpen) => {
  if (isOpen) {
    previousFocus = document.activeElement as HTMLElement | null
    query.value = ''
    active.value = 0
    ensureRows()
    await nextTick()
    inputEl.value?.focus()
  } else {
    previousFocus?.focus?.()
    previousFocus = null
  }
})

watch(scoring, () => {
  if (open.value) ensureRows()
})

watch(query, () => {
  active.value = 0
})

function close() {
  open.value = false
}

function select(item: JumpItem | undefined) {
  if (!item) return
  close()
  router.push(item.to)
}

function onInputKeydown(e: KeyboardEvent) {
  const n = items.value.length
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
    e.preventDefault()
    if (n) active.value = (active.value + (e.key === 'ArrowDown' ? 1 : -1) + n) % n
  } else if (e.key === 'Enter') {
    if (n) {
      e.preventDefault()
      select(items.value[active.value])
    }
  } else if (e.key === 'Escape') {
    e.preventDefault()
    close()
  }
}

function isEditable(el: EventTarget | null): boolean {
  if (!(el instanceof HTMLElement)) return false
  const tag = el.tagName
  return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable
}

function onGlobalKeydown(e: KeyboardEvent) {
  if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault()
    open.value = !open.value
  } else if (e.key === '/' && !open.value && !e.metaKey && !e.ctrlKey && !e.altKey && !isEditable(e.target)) {
    e.preventDefault()
    open.value = true
  } else if (e.key === 'Escape' && open.value) {
    e.preventDefault()
    close()
  }
}

onMounted(() => window.addEventListener('keydown', onGlobalKeydown))
onBeforeUnmount(() => window.removeEventListener('keydown', onGlobalKeydown))
</script>

<template>
  <Teleport to="body">
    <Transition
      enter-active-class="transition-opacity duration-[160ms] ease-snap [&_[data-modal-panel]]:transition-[opacity,scale,translate] [&_[data-modal-panel]]:duration-[160ms] [&_[data-modal-panel]]:ease-snap"
      leave-active-class="transition-opacity duration-[160ms] ease-snap [&_[data-modal-panel]]:transition-[opacity,scale,translate] [&_[data-modal-panel]]:duration-[160ms] [&_[data-modal-panel]]:ease-snap"
      enter-from-class="opacity-0 [&_[data-modal-panel]]:opacity-0 [&_[data-modal-panel]]:scale-[0.97] [&_[data-modal-panel]]:-translate-y-1"
      leave-to-class="opacity-0 [&_[data-modal-panel]]:opacity-0 [&_[data-modal-panel]]:scale-[0.97] [&_[data-modal-panel]]:-translate-y-1"
    >
      <div
        v-if="open"
        class="fixed inset-0 z-50 flex items-start justify-center bg-black/50 px-4 pt-[12vh] backdrop-blur-xs max-tab:pt-6"
        role="dialog"
        aria-modal="true"
        aria-label="Quick jump"
        @mousedown.self="close"
      >
        <div data-modal-panel class="card w-full max-w-[540px] overflow-hidden shadow-card-hover">
          <div class="flex items-center gap-2.5 border-b border-line px-4 py-3">
            <svg
              viewBox="0 0 24 24"
              class="size-[18px] shrink-0 text-muted"
              fill="none"
              stroke="currentColor"
              stroke-width="2.2"
              stroke-linecap="round"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-3.5-3.5" />
            </svg>
            <input
              id="quick-jump-input"
              ref="inputEl"
              v-model="query"
              type="search"
              class="w-full border-0 bg-transparent text-[15px] text-fg outline-none placeholder:text-muted"
              placeholder="Jump to a player, team, or page…"
              aria-label="Jump to a player, team, or page"
              autocomplete="off"
              @keydown="onInputKeydown"
            />
            <button
              id="quick-jump-close"
              type="button"
              class="rounded-md border border-line bg-surface-2 px-1.5 py-0.5 text-[11px] font-bold text-muted hover:text-fg"
              @click="close"
            >
              ESC
            </button>
          </div>

        <div class="max-h-[60vh] overflow-y-auto p-2">
          <div v-if="loading && !rows.length && query.trim()" class="space-y-1.5 p-2" aria-busy="true">
            <div v-for="n in 4" :key="n" class="flex items-center gap-3 px-2 py-1.5">
              <span class="skeleton size-8 shrink-0 rounded-full!" />
              <span class="grid flex-1 gap-1.5">
                <span class="skeleton h-3 w-36" />
                <span class="skeleton h-2.5 w-20" />
              </span>
              <span class="skeleton h-4 w-10" />
            </div>
          </div>

          <div v-else-if="!items.length" class="px-3 py-8 text-center text-[14px] text-muted">
            No players or pages match "{{ query.trim() }}"
          </div>

          <ul v-else role="listbox" class="m-0 list-none p-0">
            <template v-for="(item, i) in items" :key="item.id">
              <li
                v-if="i === 0 || items[i - 1].kind !== item.kind"
                role="presentation"
                class="px-2.5 pt-2 pb-1 text-[11px] font-bold tracking-[0.08em] text-muted uppercase first:pt-1"
              >
                {{
                  item.kind === 'player'
                    ? query.trim()
                      ? 'Players'
                      : 'Top projected this week'
                    : 'Pages'
                }}
              </li>
              <li
                role="option"
                :aria-selected="i === active"
                class="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-2 transition-colors duration-100"
                :class="i === active ? 'bg-surface-3' : 'hover:bg-surface-2'"
                @mouseenter="active = i"
                @mousedown.prevent="select(item)"
              >
                <template v-if="item.kind === 'player'">
                  <PlayerAvatar
                    :src="item.row.headshot_url"
                    :name="item.row.name"
                    :team-abbr="item.row.team"
                    :size="32"
                  />
                  <span class="min-w-0 flex-1">
                    <span class="flex items-center gap-1.5">
                      <span class="truncate text-[14px] font-bold text-fg">{{ item.row.name }}</span>
                      <span
                        v-if="item.row.injury_status"
                        class="rounded-sm px-[5px] py-px text-[10px] font-extrabold tracking-[0.03em]"
                        :class="injuryClass(item.row.injury_status)"
                        >{{ injuryShort(item.row.injury_status) }}</span
                      >
                    </span>
                    <span class="flex items-center gap-1.5 text-[12px] text-muted">
                      <PosChip :pos="item.row.position" />
                      {{ item.row.team }} · {{ item.row.is_home ? 'vs' : '@' }} {{ item.row.opponent }}
                    </span>
                  </span>
                  <span class="font-display text-[19px] font-bold tabular-nums">{{ points(item.row.projected) }}</span>
                </template>
                <template v-else>
                  <span class="grid size-8 shrink-0 place-items-center rounded-lg bg-surface-2 text-[13px] font-bold text-accent">
                    →
                  </span>
                  <span class="min-w-0 flex-1">
                    <span class="block text-[14px] font-bold text-fg">{{ item.label }}</span>
                    <span class="block text-[12px] text-muted">{{ item.hint }}</span>
                  </span>
                </template>
              </li>
            </template>
          </ul>
        </div>

        <div
          class="flex items-center justify-between border-t border-line bg-surface-2 px-4 py-2 text-[12px] text-muted max-tab:hidden"
        >
          <span><kbd class="font-sans font-bold text-fg">↑↓</kbd> navigate · <kbd class="font-sans font-bold text-fg">↵</kbd> open</span>
          <span><kbd class="font-sans font-bold text-fg">⌘K</kbd> or <kbd class="font-sans font-bold text-fg">/</kbd> anytime</span>
        </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>
