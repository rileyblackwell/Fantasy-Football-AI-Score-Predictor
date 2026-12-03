<script setup lang="ts">
// The dark green banner at the top of the projections, scorecard and about pages.
// Wrap a word of the title in <span> to highlight it.
defineProps<{ eyebrow: string }>()
</script>

<template>
  <div
    class="hero-surface px-8 pt-8 pb-7 max-tab:px-5 max-tab:pt-6 max-tab:pb-[22px] *:relative *:z-1"
  >
    <div class="eyebrow">{{ eyebrow }}</div>
    <h1
      class="mt-1.5 mb-2 font-display text-[clamp(38px,6vw,60px)] leading-[0.98] font-extrabold tracking-[-0.01em] uppercase [&_span]:text-highlight"
    >
      <slot name="title" />
    </h1>
    <div class="max-w-[620px] text-[15.5px] leading-[1.55] text-pretty text-hero-muted">
      <slot />
    </div>
    <slot name="after" />
  </div>
</template>
