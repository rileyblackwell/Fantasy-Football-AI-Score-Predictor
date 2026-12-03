<script setup lang="ts">
// The loading, empty and error message shown in place of a page's content.
withDefaults(defineProps<{ kind?: 'loading' | 'empty' | 'error'; title?: string; icon?: string }>(), {
  kind: 'empty',
  title: '',
  icon: '',
})
</script>

<template>
  <div
    class="flex flex-col items-center gap-1.5 px-5 py-14 text-center text-balance text-muted"
    :role="kind === 'error' ? 'alert' : undefined"
    :aria-busy="kind === 'loading' ? 'true' : undefined"
  >
    <span
      v-if="kind === 'loading'"
      class="mb-1.5 size-[26px] animate-[spin_0.8s_linear_infinite] rounded-full border-3 border-surface-3 border-t-accent"
      aria-hidden="true"
    />
    <span
      v-else-if="kind === 'error' || icon"
      class="mb-1.5 grid size-11 place-items-center rounded-full border text-[18px] shadow-xs"
      :class="kind === 'error' ? 'border-bad/25 bg-bad/10 text-bad' : 'border-line bg-surface-2 text-muted'"
      aria-hidden="true"
    >
      <template v-if="kind === 'error'">!</template>
      <svg
        v-else-if="icon === 'search'"
        viewBox="0 0 24 24"
        class="size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
      >
        <circle cx="11" cy="11" r="7" />
        <path d="m20 20-3.5-3.5" />
      </svg>
      <svg
        v-else-if="icon === 'trend'"
        viewBox="0 0 24 24"
        class="size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M17 7h4v4" />
      </svg>
      <svg
        v-else-if="icon === 'calendar'"
        viewBox="0 0 24 24"
        class="size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M16 2v4M8 2v4M3 10h18" />
      </svg>
      <svg
        v-else-if="icon === 'football'"
        viewBox="0 0 24 24"
        class="size-5"
        fill="none"
        stroke="currentColor"
        stroke-width="1.9"
        stroke-linecap="round"
        stroke-linejoin="round"
      >
        <ellipse cx="12" cy="12" rx="9" ry="5.5" transform="rotate(-35 12 12)" />
        <path d="M9.5 14.5l5-5M10.5 11.5l2 2M12.5 9.5l2 2" />
      </svg>
      <template v-else>{{ icon }}</template>
    </span>
    <span v-if="title" class="text-[16px] font-bold text-fg">{{ title }}</span>
    <slot />
  </div>
</template>
