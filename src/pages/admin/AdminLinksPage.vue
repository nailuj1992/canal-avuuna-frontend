<template>
  <q-page class="ca-page">
    <div class="row items-center q-mb-md">
      <div class="col">
        <h1 class="text-h5 q-my-none">{{ t('links.admin.title') }}</h1>
        <p class="text-muted q-mb-none">{{ t('links.admin.subtitle') }}</p>
      </div>
      <q-btn unelevated no-caps color="primary" icon="add" :label="t('links.admin.add')" @click="openForm(null)" />
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('links.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="load" /></template>
    </q-banner>

    <div v-if="loading" class="column q-gutter-sm">
      <q-skeleton v-for="n in 4" :key="n" type="rect" height="64px" />
    </div>

    <div v-else-if="links.length === 0 && !failed" class="ca-card q-pa-xl text-center text-muted">
      {{ t('links.admin.empty') }}
    </div>

    <q-list v-else class="ca-card" separator>
      <q-item v-for="(link, index) in links" :key="link.id" :class="{ 'admin-link--hidden': !link.visible }">
        <q-item-section side class="q-pr-sm">
          <div class="column">
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="keyboard_arrow_up"
              :disable="index === 0 || busy"
              :aria-label="t('links.admin.moveUp', { name: link.label })"
              @click="move(index, -1)"
            />
            <q-btn
              flat
              round
              dense
              size="sm"
              icon="keyboard_arrow_down"
              :disable="index === links.length - 1 || busy"
              :aria-label="t('links.admin.moveDown', { name: link.label })"
              @click="move(index, 1)"
            />
          </div>
        </q-item-section>
        <q-item-section avatar><PlatformIcon :platform="link.platform" size="38px" /></q-item-section>
        <q-item-section>
          <q-item-label class="text-weight-bold">
            {{ link.label }}
            <q-badge v-if="!link.visible" color="grey-7" class="q-ml-sm" :label="t('links.admin.hidden')" />
          </q-item-label>
          <q-item-label caption class="ellipsis">
            <a :href="link.url" target="_blank" rel="noopener noreferrer">{{ link.url }}</a>
          </q-item-label>
          <q-item-label v-if="link.description" caption>{{ link.description }}</q-item-label>
        </q-item-section>
        <q-item-section side>
          <div class="row no-wrap items-center">
            <q-toggle
              :model-value="link.visible"
              :disable="busy"
              :aria-label="t('links.admin.visibleFor', { name: link.label })"
              @update:model-value="toggleVisible(link)"
            >
              <q-tooltip>{{ link.visible ? t('links.admin.hide') : t('links.admin.show') }}</q-tooltip>
            </q-toggle>
            <q-btn flat round dense icon="edit" :aria-label="t('common.edit')" @click="openForm(link)" />
            <q-btn
              flat
              round
              dense
              icon="delete"
              color="negative"
              :aria-label="t('common.delete')"
              @click="confirmDelete(link)"
            />
          </div>
        </q-item-section>
      </q-item>
    </q-list>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminLink, LinkInput } from 'src/types/link'
import LinkFormDialog from 'components/links/LinkFormDialog.vue'
import PlatformIcon from 'components/links/PlatformIcon.vue'

const { t } = useI18n()
const $q = useQuasar()
const links = ref<AdminLink[]>([])
const loading = ref(true)
const failed = ref(false)
// Una escritura a la vez: dos reordenamientos seguidos con la lista vieja chocarian (409 LNK-0409).
const busy = ref(false)

// El servidor manda: tras cada escritura se vuelve a pedir la lista.
async function load() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<AdminLink[]>>('/api/admin/links')
    links.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

async function run(action: () => Promise<unknown>, successKey: string) {
  busy.value = true
  try {
    await action()
    $q.notify({ type: 'positive', message: t(successKey) })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    await load()
    busy.value = false
  }
}

function openForm(link: AdminLink | null) {
  $q.dialog({ component: LinkFormDialog, componentProps: { link } }).onOk(() => {
    $q.notify({ type: 'positive', message: t(link ? 'links.admin.updated' : 'links.admin.created') })
    void load()
  })
}

function move(index: number, delta: number) {
  const ids = links.value.map((l) => l.id)
  const target = index + delta
  ;[ids[index], ids[target]] = [ids[target] as string, ids[index] as string]
  void run(() => api.put('/api/admin/links/order', { ids }), 'links.admin.reordered')
}

function toggleVisible(link: AdminLink) {
  const body: LinkInput = {
    platform: link.platform,
    label: link.label,
    url: link.url,
    description: link.description,
    visible: !link.visible,
  }
  void run(() => api.put(`/api/admin/links/${link.id}`, body), 'links.admin.updated')
}

function confirmDelete(link: AdminLink) {
  $q.dialog({
    title: t('links.admin.deleteTitle'),
    message: t('links.admin.deleteText', { name: link.label }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('common.delete') },
    persistent: true,
  }).onOk(() => {
    void run(() => api.delete(`/api/admin/links/${link.id}`), 'links.admin.deleted')
  })
}

onMounted(load)
</script>

<style lang="scss">
.admin-link--hidden {
  opacity: 0.6;
}
</style>
