<template>
  <section v-if="state === 'failed'" class="ex-card ex-settings">
    <p class="ex-error" role="alert">{{ t('loadError') }}</p>
    <button type="button" class="ex-btn" data-role="none" @click="load">{{ t('retry') }}</button>
  </section>
  <form v-else-if="config" class="ex-card ex-settings" data-role="none" data-ajax="false" novalidate @submit.prevent="save">
    <fieldset>
      <legend>{{ t('ports') }}</legend>
      <div v-for="name in ['expressPort', 'managerPort']" :key="name" class="ex-field">
        <label :for="`ex-${name}`">{{ t(name) }}</label>
        <input :id="`ex-${name}`" v-model.trim="config[name]" type="text" inputmode="numeric" maxlength="5" autocomplete="off" data-role="none" :aria-invalid="!!errors[name]" :aria-describedby="`ex-${name}-hint`" @input="message = null" />
        <p :id="`ex-${name}-hint`" :class="{ 'ex-error': errors[name] }">{{ errors[name] || t(`${name}Hint`) }}</p>
      </div>
    </fieldset>
    <fieldset>
      <legend>{{ t('loglevel') }}</legend>
      <p>{{ t('loglevelHint') }}</p>
      <label v-for="name in ['error', 'warning', 'info', 'debug']" :key="name" class="ex-check ex-level" :data-level="name">
        <input v-model="config.loglevel[name]" type="checkbox" data-role="none" @change="message = null" />
        <span><b>{{ t(name) }}</b><small>{{ t(`${name}Hint`) }}</small></span>
      </label>
    </fieldset>
    <footer>
      <button type="submit" class="ex-btn ex-primary" data-role="none" :disabled="state === 'saving' || invalid">{{ t(state === 'saving' ? 'saving' : 'save') }}</button>
      <span v-if="message" role="status" :class="{ 'ex-error': message === 'saveError' }">{{ t(message) }}</span>
    </footer>
  </form>
</template>

<script setup>
import { computed, ref } from 'vue';
import { t } from '../lib/i18n';
import { live, connect } from '../lib/live';
import { loadConfig, saveConfig } from '../lib/api';

const config = ref(null);
const state = ref('loading'); // loading, ready, saving, failed
const message = ref(null);
let saved = null;

const load = async () => {
  state.value = 'loading';
  try {
    const data = await loadConfig();
    config.value = { ...data, expressPort: `${data.expressPort}`, managerPort: `${data.managerPort}` };
    saved = { ...config.value };
    state.value = 'ready';
  } catch {
    state.value = 'failed';
  }
};

const errors = computed(() => {
  const { expressPort, managerPort } = config.value;
  const check = (port) => (/^[1-9]\d{0,4}$/.test(port) && Number(port) <= 65535 ? null : t('portInvalid'));
  const result = { expressPort: check(expressPort), managerPort: check(managerPort) };
  if (!result.managerPort && expressPort === managerPort) result.managerPort = t('portSame');
  return result;
});
const invalid = computed(() => !!(errors.value.expressPort || errors.value.managerPort));

const save = async () => {
  if (invalid.value) return;
  state.value = 'saving';
  message.value = null;
  const data = { ...config.value };
  try {
    await saveConfig(data);
    const restart = data.expressPort !== saved.expressPort || data.managerPort !== saved.managerPort;
    message.value = restart ? 'savedRestart' : 'saved';
    saved = data;
    if (data.managerPort !== live.port) connect(data.managerPort);
  } catch {
    message.value = 'saveError';
  }
  state.value = 'ready';
};

load();
</script>
