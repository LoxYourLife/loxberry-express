<template>
  <svg class="ex-curve" viewBox="0 0 100 30" preserveAspectRatio="none" role="img" :aria-label="t('sinceOpen')">
    <title>{{ t('sinceOpen') }}</title>
    <template v-if="values.length > 1">
      <path class="ex-area" :d="`${line}L100 30L0 30Z`" />
      <path class="ex-line" :d="line" />
    </template>
  </svg>
</template>

<script setup>
import { computed } from 'vue';
import { t } from '../lib/i18n';

// floor: the axis always reaches this value, so small changes do not look big
const props = defineProps({ values: Array, floor: Number });
const line = computed(() => {
  const top = Math.max(props.floor, ...props.values) * 1.1;
  return props.values.map((v, i) => `${i ? 'L' : 'M'}${((i / (props.values.length - 1)) * 100).toFixed(2)} ${(29 - (v / top) * 28).toFixed(2)}`).join('');
});
</script>
