<template>
  <div class="ex">
    <nav class="ex-tabs">
      <a v-for="name in ['overview', 'settings']" :key="name" :href="`#${name}`" :aria-current="tab === name ? 'page' : null" data-role="none" data-ajax="false" @click.prevent="open(name)">{{ t(name) }}</a>
      <a class="ex-doc" href="https://wiki.loxberry.de/plugins/express_server/start" target="_blank" rel="noopener" data-role="none">{{ t('documentation') }}</a>
    </nav>
    <Status />
    <template v-if="tab === 'overview'">
      <Values />
      <Log />
    </template>
    <Settings v-else />
  </div>
</template>

<script setup>
import { ref } from 'vue';
import { t } from './lib/i18n';
import { connect } from './lib/live';
import Status from './components/Status.vue';
import Values from './components/Values.vue';
import Log from './components/Log.vue';
import Settings from './components/Settings.vue';

const tab = ref(window.location.hash === '#settings' ? 'settings' : 'overview');
const open = (name) => {
  tab.value = name;
  window.history.replaceState(null, '', `#${name}`);
};

connect();
</script>
