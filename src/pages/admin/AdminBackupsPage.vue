<template>
  <q-page padding class="admin-backups">
    <div class="row items-center q-mb-md">
      <div class="col">
        <h1 class="text-h5 q-my-none">{{ t('backups.title') }}</h1>
        <p class="text-muted q-mb-none">{{ t('backups.subtitle') }}</p>
      </div>
    </div>

    <q-card flat bordered class="q-mb-lg">
      <q-card-section>
        <div class="text-subtitle1 text-weight-bold">{{ t('backups.now.title') }}</div>
        <p class="text-muted q-mb-md">{{ t('backups.now.text') }}</p>
        <q-btn
          color="primary"
          unelevated
          no-caps
          icon="download"
          :label="t('backups.now.download')"
          :loading="downloadingNow"
          @click="downloadNow"
        />
      </q-card-section>
    </q-card>

    <q-card flat bordered>
      <q-card-section class="row items-center q-gutter-sm">
        <div class="col">
          <div class="text-subtitle1 text-weight-bold">{{ t('backups.saved.title') }}</div>
          <p class="text-muted q-mb-none">
            {{ list?.configured ? t('backups.saved.text', { keep: list.keep }) : t('backups.saved.notConfigured') }}
          </p>
        </div>
        <q-btn
          v-if="list?.configured"
          outline
          color="primary"
          no-caps
          icon="cloud_upload"
          :label="t('backups.saved.create')"
          :loading="creating"
          @click="createNow"
        />
      </q-card-section>
      <q-separator />

      <q-card-section v-if="loading">
        <q-skeleton v-for="n in 3" :key="n" type="text" class="q-mb-sm" />
      </q-card-section>

      <q-banner v-else-if="failed" class="bg-negative text-white" role="alert">
        {{ t('backups.loadError') }}
        <template #action>
          <q-btn flat no-caps :label="t('common.retry')" @click="load" />
        </template>
      </q-banner>

      <q-card-section v-else-if="list?.configured && list.files.length === 0" class="text-muted">
        {{ t('backups.saved.empty') }}
      </q-card-section>

      <q-list v-else-if="list?.configured" separator>
        <q-item v-for="file in list.files" :key="file.name">
          <q-item-section avatar><q-icon name="inventory_2" class="text-gold" /></q-item-section>
          <q-item-section>
            <q-item-label>{{ formatDate(file.createdAt) }}</q-item-label>
            <q-item-label caption>{{ file.name }} · {{ formatSize(file.sizeBytes) }}</q-item-label>
          </q-item-section>
          <q-item-section side>
            <q-btn
              flat
              round
              icon="download"
              :aria-label="t('backups.saved.download', { date: formatDate(file.createdAt) })"
              :loading="downloading === file.name"
              @click="downloadSaved(file)"
            />
          </q-item-section>
        </q-item>
      </q-list>
    </q-card>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Notify } from 'quasar'
import { api } from 'boot/axios'
import { downloadFromApi } from 'src/composables/download'
import type { ApiEnvelope } from 'src/types/api'
import type { BackupFile, BackupList } from 'src/types/backup'

const { t, locale } = useI18n()
const list = ref<BackupList | null>(null)
const loading = ref(true)
const failed = ref(false)
const creating = ref(false)
const downloadingNow = ref(false)
const downloading = ref<string | null>(null)

async function load() {
  loading.value = true
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<BackupList>>('/api/admin/backups')
    list.value = data.data
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

async function downloadNow() {
  downloadingNow.value = true
  try {
    await downloadFromApi('/api/admin/backups/now', 'avuuna-backup.json')
  } finally {
    downloadingNow.value = false
  }
}

async function downloadSaved(file: BackupFile) {
  downloading.value = file.name
  try {
    await downloadFromApi(`/api/admin/backups/${encodeURIComponent(file.name)}`, `avuuna-${file.name}`)
  } finally {
    downloading.value = null
  }
}

async function createNow() {
  creating.value = true
  try {
    await api.post('/api/admin/backups')
    Notify.create({ type: 'positive', message: t('backups.saved.created') })
    await load()
  } finally {
    creating.value = false
  }
}

function formatDate(iso: string) {
  return new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
}

function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`
}

onMounted(load)
</script>

<style lang="scss">
.admin-backups {
  max-width: 820px;
}
</style>
