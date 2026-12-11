<template>
  <div class="links-list">
    <div v-if="loading" class="column q-gutter-md">
      <q-skeleton v-for="n in 4" :key="n" type="rect" height="76px" class="links-page__item" />
    </div>

    <q-banner v-else-if="failed" rounded class="bg-negative text-white" role="alert">
      {{ t('links.loadError') }}
      <template #action>
        <q-btn flat no-caps :label="t('links.retry')" @click="load" />
      </template>
    </q-banner>

    <p v-else-if="links.length === 0" class="text-center text-muted">{{ t('links.empty') }}</p>

    <ul v-else class="links-page__list">
      <li v-for="link in links" :key="link.id">
        <a :href="link.url" target="_blank" rel="noopener noreferrer me" class="ca-card links-page__item">
          <PlatformIcon :platform="link.platform" />
          <span class="links-page__text">
            <span class="links-page__label">{{ link.label }}</span>
            <span v-if="link.description" class="links-page__description">{{ link.description }}</span>
          </span>
          <q-icon name="open_in_new" size="18px" class="links-page__arrow" />
          <span class="sr-only">{{ t('links.opensInNewTab') }}</span>
        </a>
      </li>
    </ul>
  </div>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import type { ApiEnvelope } from 'src/types/api'
import type { PublicLink } from 'src/types/link'
import PlatformIcon from './PlatformIcon.vue'

/** Enlaces oficiales visibles: en la portada y en /enlaces. */
const { t } = useI18n()
const links = ref<PublicLink[]>([])
const loading = ref(true)
const failed = ref(false)

async function load() {
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<PublicLink[]>>('/api/public/links')
    links.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

onMounted(load)
</script>

<style lang="scss">
.links-page {
  &__list {
    list-style: none;
    margin: 0;
    padding: 0;
    display: flex;
    flex-direction: column;
    gap: 14px;
  }

  &__item {
    display: flex;
    align-items: center;
    gap: 16px;
    padding: 14px 18px;
    color: inherit;
    text-decoration: none;
    transition: transform 0.15s ease, border-color 0.15s ease;

    &:hover,
    &:focus-visible {
      transform: translateY(-2px);
      border-color: var(--ca-gold);
    }
  }

  &__text {
    display: flex;
    flex-direction: column;
    flex: 1;
    min-width: 0;
  }

  &__label {
    font-weight: 700;
    font-size: 1.05rem;
  }

  &__description {
    color: var(--ca-muted);
    font-size: 0.9rem;
  }

  &__arrow {
    color: var(--ca-muted);
  }
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
}
</style>
