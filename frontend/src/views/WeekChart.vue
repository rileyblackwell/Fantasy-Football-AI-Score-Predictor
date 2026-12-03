<script setup lang="ts">
import { computed, ref } from 'vue'
import type { PlayerWeek } from '../lib/api'
import { formatStatLine, matchup, points, signedPoints } from '../lib/format'
import TeamLogo from '../components/TeamLogo.vue'

const props = withDefaults(defineProps<{ weeks: PlayerWeek[]; position?: string }>(), {
  position: '',
})

const swatch = 'mr-[5px] inline-block size-3 rounded-[3px] align-[-1px]'

const W = 720
const H = 240
const PAD = { top: 14, right: 12, bottom: 30, left: 36 }

const hoveredIdx = ref<number | null>(null)

const minY = computed(() =>
  Math.min(0, ...props.weeks.map((w) => Math.min(w.actual ?? 0, w.projected ?? 0, w.floor ?? 0))),
)
const maxY = computed(() => {
  const values = props.weeks.flatMap((w) => [w.actual ?? 0, w.projected ?? 0, w.ceiling ?? 0])
  return Math.max(10, Math.ceil(Math.max(...values, 0) / 5) * 5)
})

const slot = computed(() => (W - PAD.left - PAD.right) / Math.max(props.weeks.length, 1))
const x = (i: number) => PAD.left + slot.value * i + slot.value / 2
const y = (v: number) => PAD.top + (H - PAD.top - PAD.bottom) * (1 - (v - minY.value) / Math.max(1, maxY.value - minY.value))
const barW = computed(() => Math.min(34, slot.value * 0.62))
const hasAnyRange = computed(() => props.weeks.some((w) => w.floor != null && w.ceiling != null))

const ticks = computed(() => {
  const step = maxY.value > 30 ? 10 : 5
  const out: number[] = []
  for (let t = Math.ceil(minY.value / step) * step; t <= maxY.value; t += step) out.push(t)
  return out
})

const hoveredWeek = computed(() => (hoveredIdx.value !== null ? props.weeks[hoveredIdx.value] ?? null : null))
const hoveredStatLine = computed(() =>
  hoveredWeek.value && props.position ? formatStatLine(hoveredWeek.value.line, props.position) : '',
)
const popoverLeft = computed(() => {
  if (hoveredIdx.value === null) return '50%'
  const pct = (x(hoveredIdx.value) / W) * 100
  return `${Math.min(82, Math.max(18, pct))}%`
})
</script>

<template>
  <div class="relative" @mouseleave="hoveredIdx = null">
    <div
      v-if="hoveredWeek"
      class="pointer-events-none absolute top-1 z-20 min-w-[190px] max-w-[260px] -translate-x-1/2 rounded-control border border-line bg-surface/96 px-3 py-2.5 text-[12.5px] shadow-card-hover backdrop-blur-sm"
      :style="{ left: popoverLeft }"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="font-bold text-fg">Week {{ hoveredWeek.week }}</span>
        <span class="inline-flex items-center gap-1.5 font-semibold text-muted">
          <TeamLogo :abbr="hoveredWeek.opponent" :size="16" />
          {{ matchup(hoveredWeek.opponent, hoveredWeek.is_home) }}
        </span>
      </div>
      <div class="mt-1.5 flex items-baseline justify-between gap-3 tabular-nums">
        <span class="text-muted">Projected</span>
        <strong class="font-semibold text-fg">
          {{ hoveredWeek.projected !== null ? points(hoveredWeek.projected) : '–' }}
        </strong>
      </div>
      <div
        v-if="hoveredWeek.floor != null && hoveredWeek.ceiling != null"
        class="mt-0.5 flex items-baseline justify-between gap-3 text-[12px] tabular-nums"
      >
        <span class="text-muted">80% range</span>
        <span class="font-semibold text-fg">{{ points(hoveredWeek.floor) }}–{{ points(hoveredWeek.ceiling) }}</span>
      </div>
      <div class="mt-0.5 flex items-baseline justify-between gap-3 tabular-nums">
        <span class="text-muted">Actual</span>
        <span v-if="hoveredWeek.actual !== null" class="font-bold">
          <span
            :class="
              hoveredWeek.projected !== null
                ? hoveredWeek.actual >= hoveredWeek.projected
                  ? 'text-good'
                  : 'text-bad'
                : 'text-fg'
            "
            >{{ points(hoveredWeek.actual) }}</span
          >
          <span
            v-if="hoveredWeek.projected !== null"
            class="ml-1 text-[11.5px]"
            :class="hoveredWeek.actual >= hoveredWeek.projected ? 'text-good' : 'text-bad'"
            >({{ signedPoints(hoveredWeek.actual - hoveredWeek.projected) }})</span
          >
        </span>
        <span v-else class="font-semibold text-accent">{{ hoveredWeek.projected !== null ? 'Upcoming' : '–' }}</span>
      </div>
      <div v-if="hoveredStatLine" class="mt-1.5 border-t border-line/80 pt-1 text-[11.5px] leading-snug text-muted">
        {{ hoveredStatLine }}
      </div>
    </div>

    <svg
      class="block h-auto w-full"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      aria-label="Weekly fantasy points: bars are actual scores, markers are projections"
    >
      <g v-for="t in ticks" :key="t">
        <line
          :x1="PAD.left"
          :x2="W - PAD.right"
          :y1="y(t)"
          :y2="y(t)"
          :class="t === 0 ? 'stroke-muted [stroke-opacity:0.5]' : 'stroke-line'"
          stroke-width="1"
        />
        <text :x="PAD.left - 8" :y="y(t) + 4" class="fill-muted font-sans text-[11px]" text-anchor="end">{{ t }}</text>
      </g>
      <g v-for="(w, i) in weeks" :key="w.week">
        <rect
          v-if="hoveredIdx === i"
          :x="PAD.left + slot * i"
          :y="PAD.top"
          :width="slot"
          :height="H - PAD.top - PAD.bottom"
          rx="6"
          class="fill-fg [fill-opacity:0.06]"
        />
        <g
          class="transition-opacity duration-150"
          :class="hoveredIdx !== null && hoveredIdx !== i ? 'opacity-45' : 'opacity-100'"
        >
          <rect
            v-if="w.actual !== null"
            :x="x(i) - barW / 2"
            :width="barW"
            :y="Math.min(y(w.actual), y(0))"
            :height="Math.max(1, Math.abs(y(0) - y(w.actual)))"
            rx="4"
            :class="w.projected !== null && w.actual >= w.projected ? 'fill-accent [fill-opacity:0.85]' : 'fill-muted [fill-opacity:0.45]'"
          />
          <rect
            v-if="w.projected !== null && w.actual === null"
            :x="x(i) - barW / 2"
            :width="barW"
            :y="y(w.projected)"
            :height="Math.max(1, y(0) - y(w.projected))"
            rx="4"
            class="fill-none stroke-accent stroke-[1.5] [stroke-dasharray:4_3]"
          />
          <g v-if="w.floor != null && w.ceiling != null">
            <line
              :x1="x(i)"
              :x2="x(i)"
              :y1="y(w.ceiling)"
              :y2="y(w.floor)"
              class="stroke-accent [stroke-opacity:0.7] stroke-[2]"
            />
            <line
              :x1="x(i) - 5"
              :x2="x(i) + 5"
              :y1="y(w.ceiling)"
              :y2="y(w.ceiling)"
              class="stroke-accent stroke-[2] [stroke-linecap:round]"
            />
            <line
              :x1="x(i) - 5"
              :x2="x(i) + 5"
              :y1="y(w.floor)"
              :y2="y(w.floor)"
              class="stroke-accent stroke-[2] [stroke-linecap:round]"
            />
          </g>
          <line
            v-if="w.projected !== null"
            :x1="x(i) - barW / 2 - 4"
            :x2="x(i) + barW / 2 + 4"
            :y1="y(w.projected)"
            :y2="y(w.projected)"
            class="stroke-fg stroke-[2.5] [stroke-linecap:round]"
          />
        </g>
        <text :x="x(i)" :y="H - 10" class="fill-muted font-sans text-[11px]" text-anchor="middle">{{ w.week }}</text>
        <rect
          :x="PAD.left + slot * i"
          :y="PAD.top"
          :width="slot"
          :height="H - PAD.top"
          fill="transparent"
          class="cursor-pointer outline-none"
          tabindex="0"
          :aria-label="`Week ${w.week}: ${w.actual !== null ? `${points(w.actual)} actual` : 'upcoming'}${w.projected !== null ? `, ${points(w.projected)} projected` : ''}`"
          @mouseenter="hoveredIdx = i"
          @focus="hoveredIdx = i"
          @click="hoveredIdx = hoveredIdx === i ? null : i"
        />
      </g>
    </svg>
    <div class="mt-2.5 flex flex-wrap gap-[18px] text-[13px] text-muted">
      <span><i :class="swatch" class="bg-accent" /> Beat projection</span>
      <span><i :class="swatch" class="bg-muted/45" /> Fell short</span>
      <span><i :class="swatch" class="h-[3px]! bg-fg align-[3px]!" /> Projection</span>
      <span><i :class="swatch" class="border-[1.5px] border-dashed border-accent" /> Upcoming</span>
      <span v-if="hasAnyRange"><i :class="swatch" class="w-[3px]! bg-accent mx-1.5" /> Floor–ceiling (80%)</span>
    </div>
  </div>
</template>
