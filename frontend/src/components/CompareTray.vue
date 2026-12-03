<script setup lang="ts">
import { computed } from 'vue'
import { RouterLink, useRoute } from 'vue-router'
import { clearCompare, compareList, removeCompare } from '../lib/store'
import PlayerAvatar from './PlayerAvatar.vue'

const route = useRoute()
const visible = computed(() => compareList.value.length > 0 && route.name !== 'start-sit')
const compareTo = computed(() => ({
  path: '/start-sit',
  query: { p: compareList.value.map((p) => p.player_id).join(',') },
}))

function shortName(name: string): string {
  const parts = name.trim().split(/\s+/)
  return parts.length >= 2 ? `${parts[0][0]}. ${parts.slice(1).join(' ')}` : name
}
</script>

<template>
  <Transition
    enter-active-class="transition-[opacity,translate] duration-[180ms] ease-snap"
    enter-from-class="opacity-0 translate-y-3.5"
    leave-active-class="transition-[opacity,translate] duration-[180ms] ease-snap"
    leave-to-class="opacity-0 translate-y-3.5"
  >
    <div
      v-if="visible"
      class="pointer-events-none fixed inset-x-0 bottom-4 z-30 flex justify-center px-4 max-tab:bottom-3 max-tab:px-3"
    >
      <div
        class="card pointer-events-auto flex w-full max-w-[740px] flex-wrap items-center gap-2 bg-surface/95 px-4 py-2.5 shadow-card-hover backdrop-blur-md max-tab:px-3"
        role="region"
        aria-label="Quick compare tray"
      >
        <div class="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
          <span
            v-for="p in compareList"
            :key="p.player_id"
            class="inline-flex items-center gap-1.5 rounded-full border border-line bg-surface-2 py-0.5 pr-1.5 pl-1 text-[12.5px] font-semibold"
          >
            <PlayerAvatar :src="p.headshot_url" :name="p.name" :team-abbr="p.team" :size="22" />
            <span class="max-w-[125px] truncate">{{ shortName(p.name) }}</span>
            <button
              type="button"
              class="grid size-5 place-items-center rounded-full text-[14px] text-muted transition-colors hover:bg-surface-3 hover:text-fg"
              :aria-label="`Remove ${p.name} from compare`"
              @click="removeCompare(p.player_id)"
            >
              ×
            </button>
          </span>
        </div>
        <div class="ml-auto flex items-center gap-2">
          <button
            id="compare-tray-clear"
            type="button"
            class="rounded-full px-2.5 py-1 text-[12.5px] font-semibold text-muted transition-colors hover:bg-surface-2 hover:text-fg"
            @click="clearCompare"
          >
            Clear
          </button>
          <RouterLink
            id="compare-tray-open"
            :to="compareTo"
            class="inline-flex items-center gap-1 rounded-full bg-accent px-3.5 py-1.5 text-[13px] font-bold text-on-accent no-underline shadow-sm shadow-accent/40 transition duration-150 hover:opacity-90 active:scale-[0.98]"
          >
            {{
              compareList.length === 1
                ? 'Open Start/Sit →'
                : `Compare ${compareList.length} players →`
            }}
          </RouterLink>
        </div>
      </div>
    </div>
  </Transition>
</template>
