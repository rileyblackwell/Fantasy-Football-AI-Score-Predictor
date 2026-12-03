<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { RouterLink, RouterView, useRoute } from 'vue-router'
import { cycleTheme, scoring, theme, type Theme } from './lib/store'
import { SCORING_LABELS } from './lib/format'
import { loadSummary } from './lib/summary'
import type { Scoring } from './lib/api'
import QuickJump from './components/QuickJump.vue'

const formats = Object.entries(SCORING_LABELS) as [Scoring, string][]
const navLink =
  'whitespace-nowrap rounded-lg px-3 py-[7px] text-[14px] font-semibold text-muted no-underline transition-colors duration-150 hover:bg-surface-2 hover:text-fg'
const navActive = 'bg-surface-3! text-fg!'
const route = useRoute()

const quickJumpOpen = ref(false)
const THEME_LABELS: Record<Theme, string> = {
  system: 'System theme',
  light: 'Light theme',
  dark: 'Dark theme',
}
const themeLabel = computed(() => `${THEME_LABELS[theme.value]} (click to switch)`)

// Publish the top bar's height so sticky toolbars can sit right under it, even when it wraps on phones.
const header = ref<HTMLElement | null>(null)
let observer: ResizeObserver | null = null
onMounted(() => {
  if (!header.value || typeof ResizeObserver === 'undefined') return
  observer = new ResizeObserver(([entry]) => {
    const height = Math.round(entry.target.getBoundingClientRect().height)
    document.documentElement.style.setProperty('--header-h', `${height}px`)
  })
  observer.observe(header.value)
})
onBeforeUnmount(() => observer?.disconnect())

loadSummary()
</script>

<template>
  <header
    ref="header"
    class="sticky top-0 z-20 border-b border-line bg-surface/82 backdrop-blur-md backdrop-saturate-[160%]"
  >
    <div
      class="mx-auto flex min-h-[60px] max-w-[1160px] flex-wrap items-center gap-4 px-5 py-2.5 max-tab:justify-between max-tab:gap-x-3 max-tab:gap-y-2 max-tab:px-4 max-tab:pt-2.5 max-tab:pb-2"
    >
      <RouterLink
        to="/"
        class="flex items-center gap-2.5 text-fg no-underline"
        aria-label="Fantasy Football Score Predictor home"
      >
        <img src="/favicon.svg" alt="" class="size-[34px] shrink-0" />
        <span
          class="font-display text-[21px] leading-none font-extrabold tracking-[0.01em] uppercase max-tab:text-[18px]"
          >Fantasy Football <em class="text-accent not-italic">Score Predictor</em></span
        >
      </RouterLink>
      <nav
        class="flex flex-1 gap-0.5 max-tab:order-3 max-tab:-mx-1.5 max-tab:basis-full max-tab:overflow-x-auto max-tab:[scrollbar-width:none]"
        aria-label="Main"
      >
        <RouterLink to="/" :class="navLink" :exact-active-class="navActive">Projections</RouterLink>
        <RouterLink to="/start-sit" :class="navLink" :active-class="navActive">Start/Sit</RouterLink>
        <RouterLink to="/trade" :class="navLink" :active-class="navActive">Trade</RouterLink>
        <RouterLink to="/waivers" :class="navLink" :active-class="navActive">Waivers</RouterLink>
        <RouterLink to="/accuracy" :class="navLink" :active-class="navActive">Scorecard</RouterLink>
        <RouterLink to="/about" :class="navLink" :active-class="navActive">How it works</RouterLink>
      </nav>
      <div class="flex items-center gap-2">
        <button
          type="button"
          class="inline-flex h-9 items-center gap-2 rounded-control border border-line bg-surface-2 px-2.5 text-[13px] font-semibold text-muted transition-colors duration-150 hover:border-fg/25 hover:text-fg"
          aria-label="Quick jump to a player or page"
          title="Quick jump (⌘K or /)"
          @click="quickJumpOpen = true"
        >
          <svg
            viewBox="0 0 24 24"
            class="size-4 shrink-0"
            fill="none"
            stroke="currentColor"
            stroke-width="2.2"
            stroke-linecap="round"
            aria-hidden="true"
          >
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <kbd class="rounded-sm border border-line bg-surface px-1.5 py-px font-sans text-[11px] font-bold max-tab:hidden">
            ⌘K
          </kbd>
        </button>
        <button
          type="button"
          class="grid size-9 place-items-center rounded-control border border-line bg-surface-2 text-muted transition-colors duration-150 hover:border-fg/25 hover:text-fg"
          :aria-label="themeLabel"
          :title="themeLabel"
          @click="cycleTheme"
        >
          <!-- Sun icon for light -->
          <svg
            v-if="theme === 'light'"
            viewBox="0 0 24 24"
            class="size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <circle cx="12" cy="12" r="4" />
            <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41" />
          </svg>
          <!-- Moon icon for dark -->
          <svg
            v-else-if="theme === 'dark'"
            viewBox="0 0 24 24"
            class="size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
          </svg>
          <!-- Monitor icon for system -->
          <svg
            v-else
            viewBox="0 0 24 24"
            class="size-4"
            fill="none"
            stroke="currentColor"
            stroke-width="2.1"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <rect x="2" y="3" width="20" height="14" rx="2" />
            <path d="M8 21h8M12 17v4" />
          </svg>
        </button>
        <!-- The scorecard and model pages only use PPR, so the scoring switch is hidden there. -->
        <div
          v-if="!route.meta.pprOnly"
          class="inline-flex rounded-control border border-line bg-surface-2 p-[3px]"
          role="radiogroup"
          aria-label="Scoring format"
        >
          <button
            v-for="[value, label] in formats"
            :key="value"
            type="button"
            role="radio"
            :aria-checked="scoring === value"
            class="rounded-[7px] px-3 py-[5px] text-[13px] font-bold transition-[color,background-color,box-shadow] duration-150 max-tab:px-2"
            :class="
              scoring === value
                ? 'bg-accent text-on-accent shadow-[0_1px_3px_color-mix(in_srgb,var(--accent)_40%,transparent)]'
                : 'text-muted hover:text-fg'
            "
            @click="scoring = value"
          >
            {{ label }}
          </button>
        </div>
      </div>
    </div>
  </header>
  <main class="mx-auto w-full max-w-[1160px] flex-1 px-5 pt-7 pb-14 max-tab:px-3.5 max-tab:pt-5 max-tab:pb-11">
    <RouterView />
  </main>
  <footer
    class="border-t border-line px-5 pt-6 pb-8 text-center text-[13px] leading-[1.6] text-balance text-muted"
  >
    Projections are generated by a machine-learning model trained on every NFL game since 2016. Data from
    <a href="https://github.com/nflverse" target="_blank" rel="noopener" class="font-semibold">nflverse</a>. For
    entertainment, not betting advice.
  </footer>
  <QuickJump v-model:open="quickJumpOpen" />
</template>
