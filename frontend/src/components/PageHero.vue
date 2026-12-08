<script setup lang="ts">
// The football-field banner at the top of most pages. Wrap a word of the title in <span>
// to highlight it. The #aside slot sits to the right on desktop (stat tiles), and the
// #after slot runs full width under the text.
defineProps<{ eyebrow: string }>()
</script>

<template>
  <div class="hero-surface px-9 py-10 max-tab:px-5 max-tab:py-7 *:relative *:z-1">
    <div class="flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
      <div class="max-w-[620px] min-w-0 flex-[1_1_440px]">
        <div class="eyebrow">{{ eyebrow }}</div>
        <h1
          class="mt-2.5 mb-3 text-[clamp(30px,4.4vw,44px)] leading-[1.1] font-bold tracking-[-0.015em] text-balance text-white [&_span]:text-highlight"
        >
          <slot name="title" />
        </h1>
        <div class="text-[16px] leading-[1.6] text-pretty text-hero-muted [&_strong]:font-semibold [&_strong]:text-white">
          <slot />
        </div>
      </div>
      <slot name="aside" />
    </div>
    <slot name="after" />
  </div>
</template>
