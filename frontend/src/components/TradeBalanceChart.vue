<script setup lang="ts">
import { computed, ref } from 'vue'
import { points, signedPoints } from '../lib/format'
import { isPlayoffWeek, type WeekRow } from '../lib/trade'

const props = defineProps<{ weeks: WeekRow[] }>()

const W = 720
const H = 196
const PAD = { top: 22, right: 16, bottom: 28, left: 42 }

const hoveredIdx = ref<number | null>(null)

const maxAbs = computed(() => {
  const peak = Math.max(1, ...props.weeks.map((w) => Math.abs(w.get - w.give)))
  return Math.max(4, Math.ceil(peak / 2) * 2)
})

const plotH = H - PAD.top - PAD.bottom
const midY = PAD.top + plotH / 2
const halfH = plotH / 2

const slot = computed(() => (W - PAD.left - PAD.right) / Math.max(props.weeks.length, 1))
const barW = computed(() => Math.min(34, slot.value * 0.62))
const x = (i: number) => PAD.left + slot.value * i + slot.value / 2
const y = (delta: number) => midY - (delta / maxAbs.value) * halfH

const yTicks = computed(() => {
  const m = maxAbs.value
  return [m, m / 2, 0, -m / 2, -m]
})

const playoffSpan = computed(() => {
  const indices = props.weeks.map((w, i) => (isPlayoffWeek(w.week) ? i : -1)).filter((i) => i >= 0)
  if (!indices.length) return null
  const first = indices[0]
  const count = indices[indices.length - 1] - first + 1
  const left = PAD.left + slot.value * first
  const width = slot.value * count
  return { left, width, center: left + width / 2 }
})

const hoveredWeek = computed(() => (hoveredIdx.value !== null ? props.weeks[hoveredIdx.value] ?? null : null))
const hoveredDelta = computed(() =>
  hoveredWeek.value ? Math.round((hoveredWeek.value.get - hoveredWeek.value.give) * 10) / 10 : 0,
)
const popoverLeft = computed(() => {
  if (hoveredIdx.value === null) return '50%'
  const pct = (x(hoveredIdx.value) / W) * 100
  return `${Math.min(82, Math.max(18, pct))}%`
})

const swatch = 'mr-[5px] inline-block size-3 rounded-[3px] align-[-1px]'
</script>

<template>
  <div class="relative" @mouseleave="hoveredIdx = null">
    <div
      v-if="hoveredWeek"
      class="pointer-events-none absolute top-1 z-20 min-w-[180px] -translate-x-1/2 rounded-control border border-line bg-surface/96 px-3 py-2 text-[12.5px] shadow-card-hover backdrop-blur-sm"
      :style="{ left: popoverLeft }"
    >
      <div class="flex items-center justify-between gap-3">
        <span class="font-bold text-fg">
          Week {{ hoveredWeek.week }}
          <span
            v-if="isPlayoffWeek(hoveredWeek.week)"
            class="ml-1 rounded-sm bg-accent-soft px-1.5 py-px text-[10px] font-extrabold text-accent uppercase"
          >
            Playoffs
          </span>
        </span>
        <span
          class="font-display text-[15px] font-extrabold tabular-nums"
          :class="hoveredDelta > 0.05 ? 'text-good' : hoveredDelta < -0.05 ? 'text-bad' : 'text-muted'"
        >
          {{ signedPoints(hoveredDelta) }} pts
        </span>
      </div>
      <div class="mt-1 flex justify-between gap-4 text-[12px] text-muted tabular-nums">
        <span>Get: <strong class="text-fg">{{ points(hoveredWeek.get) }}</strong></span>
        <span>Give: <strong class="text-fg">{{ points(hoveredWeek.give) }}</strong></span>
      </div>
      <div
        v-if="hoveredWeek.giveIdle.length || hoveredWeek.getIdle.length"
        class="mt-1 truncate text-[11px] text-muted"
      >
        No game: {{ [...hoveredWeek.giveIdle, ...hoveredWeek.getIdle].join(', ') }}
      </div>
    </div>

    <svg
      class="block h-auto w-full"
      :viewBox="`0 0 ${W} ${H}`"
      role="img"
      aria-label="Week-by-week trade points balance: green bars above zero favor you, red bars below zero favor them"
    >
      <g v-if="playoffSpan">
        <rect
          :x="playoffSpan.left"
          :y="PAD.top"
          :width="playoffSpan.width"
          :height="plotH"
          rx="8"
          class="fill-accent [fill-opacity:0.08]"
        />
        <text
          :x="playoffSpan.center"
          :y="PAD.top - 7"
          class="fill-accent font-sans text-[10px] font-extrabold tracking-[0.08em] uppercase"
          text-anchor="middle"
        >
          Playoffs
        </text>
      </g>

      <g v-for="t in yTicks" :key="t">
        <line
          :x1="PAD.left"
          :x2="W - PAD.right"
          :y1="y(t)"
          :y2="y(t)"
          :class="t === 0 ? 'stroke-muted [stroke-opacity:0.55]' : 'stroke-line'"
          :stroke-width="t === 0 ? 1.5 : 1"
        />
        <text :x="PAD.left - 8" :y="y(t) + 4" class="fill-muted font-sans text-[10.5px] tabular-nums" text-anchor="end">
          {{ t > 0 ? `+${t}` : t }}
        </text>
      </g>

      <g v-for="(w, i) in weeks" :key="w.week">
        <rect
          v-if="hoveredIdx === i"
          :x="PAD.left + slot * i"
          :y="PAD.top"
          :width="slot"
          :height="plotH"
          rx="6"
          class="fill-fg [fill-opacity:0.06]"
        />
        <rect
          :x="x(i) - barW / 2"
          :width="barW"
          :y="w.get - w.give >= 0 ? y(w.get - w.give) : midY"
          :height="Math.max(2, Math.abs(y(w.get - w.give) - midY))"
          rx="4"
          class="transition-opacity duration-150"
          :class="[
            hoveredIdx !== null && hoveredIdx !== i ? 'opacity-45' : 'opacity-100',
            w.get - w.give > 0.05
              ? 'fill-good [fill-opacity:0.85]'
              : w.get - w.give < -0.05
                ? 'fill-bad [fill-opacity:0.8]'
                : 'fill-muted [fill-opacity:0.35]',
          ]"
        />
        <text
          :x="x(i)"
          :y="H - 9"
          class="font-sans text-[11px]"
          :class="isPlayoffWeek(w.week) ? 'fill-accent font-bold' : 'fill-muted'"
          text-anchor="middle"
        >
          {{ w.week }}
        </text>
        <rect
          :x="PAD.left + slot * i"
          :y="PAD.top"
          :width="slot"
          :height="H - PAD.top"
          fill="transparent"
          class="cursor-pointer outline-none"
          tabindex="0"
          :aria-label="`Week ${w.week}: ${signedPoints(w.get - w.give)} points`"
          @mouseenter="hoveredIdx = i"
          @focus="hoveredIdx = i"
          @click="hoveredIdx = hoveredIdx === i ? null : i"
        />
      </g>
    </svg>

    <div class="mt-2 flex flex-wrap gap-[18px] text-[13px] text-muted">
      <span><i :class="swatch" class="bg-good/85" /> You gain</span>
      <span><i :class="swatch" class="bg-bad/80" /> You give up</span>
      <span v-if="playoffSpan"><i :class="swatch" class="bg-accent/15 border border-accent/35" /> Playoffs (Wks 15–17)</span>
    </div>
  </div>
</template>
