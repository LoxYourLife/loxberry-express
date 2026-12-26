<template>
  <section class="ex-values" :class="{ 'ex-pale': !on }">
    <div class="ex-card ex-value" data-value="cpu">
      <h3>{{ t('cpu') }}</h3>
      <strong>{{ on ? `${number(live.telemetry.cpu, 1)} %` : '–' }}</strong>
      <Curve :values="live.cpu" :floor="10" />
    </div>
    <div class="ex-card ex-value" data-value="memory">
      <h3>{{ t('memory') }}</h3>
      <strong>{{ on ? `${number(live.telemetry.memory.value)} ${live.telemetry.memory.unit}` : '–' }}</strong>
      <Curve :values="live.memory" :floor="100" />
    </div>
    <div class="ex-card ex-value" data-value="heap">
      <h3>{{ t('heap') }}</h3>
      <strong>{{ value('HeapUsage', 0, ' %') }}</strong>
      <div class="ex-bar"><i :style="{ width: `${on ? live.telemetry.HeapUsage.value || 0 : 0}%` }"></i></div>
      <small>{{ on ? t('heapOf', { used: value('UsedHeapSize', 1), size: value('HeapSize', 1) }) : ' ' }}</small>
    </div>
    <div class="ex-card ex-value" data-value="latency">
      <h3>{{ t('latency') }}</h3>
      <strong>{{ value('EventLoopLatency', 2) }}</strong>
      <small>{{ t('requests', { n: count('ActiveRequests') }) }}<br />{{ t('handles', { n: count('ActiveHandles') }) }}</small>
    </div>
  </section>
</template>

<script setup>
import { computed } from 'vue';
import { t, number } from '../lib/i18n';
import { live } from '../lib/live';
import Curve from './Curve.vue';

const on = computed(() => live.connection === 'open' && live.status === 'online');
// Some values are missing in the first seconds after a start
const value = (name, digits, unit) => {
  const item = on.value && live.telemetry[name];
  if (!item || item.value === undefined || item.value === null) return '–';
  // The delay is measured with a timer and can be slightly below zero
  return `${number(Math.max(0, item.value), digits)}${unit || ` ${(item.unit || '').replace('iB', 'B')}`}`;
};
const count = (name) => (on.value && live.telemetry[name] !== undefined ? live.telemetry[name] : '–');
</script>
