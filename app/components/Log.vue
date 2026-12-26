<template>
  <section class="ex-card ex-log">
    <header>
      <h2>{{ t('log') }}</h2>
      <select v-model="level" :aria-label="t('level')" data-role="none">
        <option value="">{{ t('allLevels') }}</option>
        <option v-for="name in ['error', 'warning', 'info', 'debug']" :key="name" :value="name">{{ t(name) }}</option>
      </select>
      <select v-model="source" :aria-label="t('source')" data-role="none">
        <option value="">{{ t('allSources') }}</option>
        <option v-for="name in sources" :key="name">{{ name }}</option>
      </select>
      <input v-model.trim="search" type="search" :placeholder="t('search')" :aria-label="t('search')" data-role="none" />
      <label class="ex-check"><input v-model="follow" type="checkbox" data-role="none" />{{ t('follow') }}</label>
    </header>
    <div ref="box" class="ex-lines" tabindex="0" @scroll="onScroll">
      <p v-if="!visible.length" class="ex-empty">{{ t(entries.length ? 'logNoMatch' : 'logEmpty') }}</p>
      <div v-for="entry in visible" :key="entry.key" class="ex-line-row" :data-level="entry.type">
        <time>{{ entry.time }}</time>
        <b>{{ entry.level }}</b>
        <span class="ex-source">{{ entry.plugin }}</span>
        <span class="ex-message">{{ entry.message }}<pre v-if="entry.error">{{ entry.error }}</pre></span>
      </div>
    </div>
    <footer>
      <a href="/admin/express/system/log" target="_blank" data-role="none">{{ t('openLog') }}</a>
      <a href="/admin/express/system/error-log" target="_blank" data-role="none">{{ t('openErrorLog') }}</a>
      <span v-if="failed" class="ex-error" role="alert">{{ t('clearError') }}</span>
      <button type="button" class="ex-btn ex-small" data-role="none" :disabled="clearing || !entries.length" @click="clear">{{ t('clear') }}</button>
    </footer>
  </section>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue';
import { t, language } from '../lib/i18n';
import { live } from '../lib/live';
import { clearLogs } from '../lib/api';

const shown = 500;
const box = ref(null);
const level = ref('');
const source = ref('');
const search = ref('');
const follow = ref(true);
const clearing = ref(false);
const failed = ref(false);

const types = { ERROR: 'error', WARN: 'warning', INFO: 'info', DEBUG: 'debug' };
const format = new Intl.DateTimeFormat(language, { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' });

// The log contains UTC. Lines without a time belong to the entry before.
const prepare = (list, name) => {
  let last = 0;
  return list.map((entry, i) => {
    const time = Date.parse(`${entry.date.replace(' ', 'T')}Z`);
    if (!Number.isNaN(time)) last = time;
    return {
      ...entry,
      key: `${name}${i}`,
      at: last,
      time: Number.isNaN(time) ? '' : format.format(time).replace(',', ''),
      plugin: entry.plugin === 'unknown' ? '' : entry.plugin,
      type: types[entry.level.toUpperCase()] || 'info',
      error: entry.error && entry.error.replace(/^> {4}/gm, '').trimEnd()
    };
  });
};
const entries = computed(() => [...prepare(live.logs, 'l'), ...prepare(live.errorLogs, 'e')].sort((a, b) => a.at - b.at));
const sources = computed(() => [...new Set(entries.value.map((entry) => entry.plugin).filter(Boolean))].sort());
const visible = computed(() => {
  const text = search.value.toLowerCase();
  return entries.value
    .filter((entry) => !level.value || entry.type === level.value)
    .filter((entry) => !source.value || entry.plugin === source.value)
    .filter((entry) => !text || `${entry.message}\n${entry.error || ''}`.toLowerCase().includes(text))
    .slice(-shown);
});

const toEnd = async () => {
  await nextTick();
  if (follow.value && box.value) box.value.scrollTop = box.value.scrollHeight;
};
watch([visible, follow], toEnd);
// Other line breaks move the content, that is not the user scrolling
let width = 0;
const observer = new ResizeObserver(toEnd);
onMounted(() => {
  toEnd();
  observer.observe(box.value);
});
onBeforeUnmount(() => observer.disconnect());

// Scrolling up stops following, scrolling to the end starts it again
let position = 0;
const onScroll = () => {
  const { scrollTop, scrollHeight, clientHeight, clientWidth } = box.value;
  const resized = clientWidth !== width;
  width = clientWidth;
  if (resized) position = scrollTop;
  else if (scrollTop < position - 2 && scrollTop + clientHeight < scrollHeight - 20) follow.value = false;
  else if (scrollTop + clientHeight >= scrollHeight - 5) follow.value = true;
  position = scrollTop;
};

const clear = async () => {
  if (!window.confirm(t('clearConfirm'))) return;
  clearing.value = true;
  failed.value = false;
  try {
    await clearLogs();
    live.logs.splice(0);
    live.errorLogs.splice(0);
  } catch {
    failed.value = true;
  }
  clearing.value = false;
};
</script>
