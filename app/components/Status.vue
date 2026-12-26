<template>
  <section class="ex-card ex-status" :data-state="state">
    <span class="ex-dot" aria-hidden="true"></span>
    <div class="ex-status-text" role="status">
      <h2>{{ title }}</h2>
      <p v-if="details">{{ details }}</p>
    </div>
    <div class="ex-actions">
      <button v-if="live.connection !== 'open'" type="button" class="ex-btn" data-role="none" :disabled="restarting" @click="restartAll">{{ t('restartServices') }}</button>
      <template v-else-if="live.status">
        <button v-if="live.status !== 'online'" type="button" class="ex-btn ex-primary" data-role="none" :disabled="busy" @click="send('start')">{{ t('start') }}</button>
        <template v-else>
          <button type="button" class="ex-btn" data-role="none" :disabled="busy" @click="send('restart')">{{ t('restart') }}</button>
          <button type="button" class="ex-btn ex-danger" data-role="none" :disabled="busy" @click="send('stop')">{{ t('stop') }}</button>
        </template>
      </template>
    </div>
    <p v-if="failed" class="ex-error" role="alert">{{ t('restartError') }}</p>
  </section>
</template>

<script setup>
import { computed, ref } from 'vue';
import { t } from '../lib/i18n';
import { live, send, connect } from '../lib/live';
import { restartServices } from '../lib/api';

const restarting = ref(false);
const failed = ref(false);
const busy = computed(() => live.pending !== null);
const pendingText = { start: 'starting', stop: 'stopping', restart: 'restarting' };

const state = computed(() => {
  if (restarting.value || busy.value || live.connection === 'connecting') return 'wait';
  if (live.connection !== 'open') return 'off';
  if (live.status === null) return 'wait';
  if (live.status === 'online') return 'on';
  return live.status === 'errored' ? 'error' : 'off';
});

const title = computed(() => {
  if (restarting.value) return t('restarting');
  if (live.connection === 'connecting') return t('connecting');
  if (live.connection !== 'open') return t('noConnection');
  if (busy.value) return t(pendingText[live.pending]);
  if (live.status === null) return t('connecting');
  return t({ online: 'online', errored: 'errored', launching: 'starting', stopping: 'stopping' }[live.status] || 'stopped');
});

// The manager sends "4d", "3h", "12m" or "7.512s"
const duration = (uptime) => {
  const [, value, unit] = /^([\d.]+)([dhms])$/.exec(uptime || '') || [];
  if (!unit) return null;
  const n = Math.floor(value);
  const name = { d: 'day', h: 'hour', m: 'minute', s: 'second' }[unit];
  return t(n === 1 && unit !== 's' ? name : `${name}s`, { n });
};

const details = computed(() => {
  if (live.connection === 'blocked') return t('httpsHint');
  if (live.connection === 'lost') return t('noConnectionHint', { port: live.port });
  if (live.status !== 'online' || busy.value) return null;
  const time = duration(live.telemetry.uptime);
  return [time && t('since', { time }), t('version', { v: live.telemetry.version }), `PID ${live.telemetry.pid}`].filter(Boolean).join(' · ');
});

const restartAll = async () => {
  restarting.value = true;
  failed.value = false;
  try {
    await restartServices();
    connect();
  } catch {
    failed.value = true;
  }
  restarting.value = false;
};
</script>
