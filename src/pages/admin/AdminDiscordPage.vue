<template>
  <q-page class="ca-page">
    <div class="q-mb-md">
      <h1 class="text-h5 q-my-none">{{ t('discord.title') }}</h1>
      <p class="text-muted q-mb-none">{{ t('discord.subtitle') }}</p>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('discord.loadError') }}
      <template #action><q-btn flat no-caps :label="t('links.retry')" @click="load" /></template>
    </q-banner>

    <q-skeleton v-if="!status && !failed" type="rect" height="180px" />

    <template v-if="status">
      <q-banner v-if="!status.configured" rounded class="bg-orange-1 text-orange-10 q-mb-md">
        <template #avatar><q-icon name="key_off" /></template>
        <i18n-t keypath="discord.notConfigured" tag="span">
          <template #vars><code>DISCORD_CLIENT_ID</code> / <code>DISCORD_CLIENT_SECRET</code></template>
        </i18n-t>
      </q-banner>

      <div v-if="!status.connected" class="ca-card q-pa-lg q-mb-md">
        <div class="row items-center q-gutter-md">
          <q-icon :name="fabDiscord" size="40px" style="color: #5865f2" />
          <div class="col">
            <div class="text-subtitle1 text-weight-bold">{{ t('discord.notConnected.title') }}</div>
            <p class="text-muted q-mb-none">{{ t('discord.notConnected.text') }}</p>
          </div>
          <q-btn
            unelevated
            no-caps
            color="primary"
            :icon="fabDiscord"
            :label="t('discord.connect')"
            :disable="!status.configured"
            @click="connect"
          />
        </div>
      </div>

      <div v-else class="ca-card q-pa-lg q-mb-md">
        <div class="row items-start q-gutter-md">
          <q-icon :name="fabDiscord" size="40px" style="color: #5865f2" />
          <div class="col">
            <div class="text-caption text-muted">{{ t('discord.channel') }}</div>
            <div class="text-subtitle1 text-weight-bold">
              {{ status.webhookName ? t('discord.webhook', { name: status.webhookName }) : status.channelId }}
            </div>
            <div class="text-muted text-caption">
              <template v-if="status.connectedAt">{{ t('discord.connectedAt', { date: formatDateTime(status.connectedAt) }) }} · </template>
              <a v-if="status.channelUrl" :href="status.channelUrl" target="_blank" rel="noopener noreferrer">
                {{ t('discord.openChannel') }}
              </a>
            </div>
          </div>
        </div>

        <q-banner v-if="status.lastError" rounded class="bg-red-1 text-red-10 q-mt-md" role="alert">
          <template #avatar><q-icon name="error_outline" /></template>
          <span style="word-break: break-word">
            {{ t('discord.lastError', { date: formatDateTime(status.lastErrorAt ?? ''), error: status.lastError }) }}
          </span>
        </q-banner>

        <q-form class="row items-start q-col-gutter-sm q-mt-md" @submit.prevent="saveRole">
          <div class="col-12 col-sm">
            <q-input
              v-model="roleId"
              outlined
              dense
              inputmode="numeric"
              maxlength="20"
              :label="t('discord.role.label')"
              :hint="t('discord.role.hint')"
              :rules="[(v: string) => v.trim() === '' || /^\d{1,20}$/.test(v.trim()) || t('discord.role.invalid')]"
            />
          </div>
          <div class="col-12 col-sm-auto">
            <q-btn
              type="submit"
              unelevated
              no-caps
              color="primary"
              :label="t('discord.role.save')"
              :loading="busy === 'role'"
              :disable="!!busy || roleId.trim() === (status.roleId ?? '')"
            />
          </div>
        </q-form>

        <q-separator class="q-my-md" />

        <div class="row q-gutter-sm">
          <q-btn
            outline
            no-caps
            color="primary"
            icon="send"
            :label="t('discord.test')"
            :loading="busy === 'test'"
            :disable="!!busy"
            @click="sendTest"
          />
          <q-btn
            flat
            no-caps
            color="primary"
            icon="swap_horiz"
            :label="t('discord.change')"
            :disable="!!busy || !status.configured"
            @click="connect"
          />
          <q-space />
          <q-btn
            flat
            no-caps
            color="negative"
            icon="link_off"
            :label="t('discord.disconnect')"
            :loading="busy === 'disconnect'"
            :disable="!!busy"
            @click="confirmDisconnect"
          />
        </div>
      </div>

      <div class="ca-card q-pa-lg">
        <div class="text-subtitle1 text-weight-bold q-mb-sm">{{ t('discord.how.title') }}</div>
        <ul class="q-my-none q-pl-md text-muted">
          <li v-for="step in HOW_STEPS" :key="step">{{ t(`discord.how.${step}`) }}</li>
        </ul>
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { fabDiscord } from '@quasar/extras/fontawesome-v6'
import { api, API_BASE_URL } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import { DISCORD_CONNECT_ERRORS, type DiscordConnectError, type DiscordStatus } from 'src/types/discord'
import { formatDateTime } from 'components/videos/format'

const HOW_STEPS = ['step1', 'step2', 'step3', 'step4'] as const

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const status = ref<DiscordStatus | null>(null)
const failed = ref(false)
const roleId = ref('')
const busy = ref<'role' | 'test' | 'disconnect' | null>(null)

function show(next: DiscordStatus) {
  status.value = next
  roleId.value = next.roleId ?? ''
}

async function load() {
  failed.value = false
  try {
    const { data } = await api.get<ApiEnvelope<DiscordStatus>>('/api/admin/discord')
    show(data.data)
  } catch {
    failed.value = true
  }
}

/** Navegacion de pagina completa: el back redirige a Discord y, al volver, a esta pagina con ?connected o ?error. */
function connect() {
  window.location.assign(`${API_BASE_URL}/api/admin/discord/connect`)
}

/** Resultado de la vuelta desde Discord. Solo se muestran los codigos conocidos; luego se limpia la URL. */
function showConnectResult() {
  const { connected, error } = route.query
  if (connected === '1') {
    $q.notify({ type: 'positive', message: t('discord.connected') })
  } else if (typeof error === 'string' && (DISCORD_CONNECT_ERRORS as readonly string[]).includes(error)) {
    $q.notify({ type: 'negative', message: t(`discord.errors.${error as DiscordConnectError}`) })
  }
  if (connected !== undefined || error !== undefined) {
    void router.replace({ query: {} })
  }
}

async function run(kind: 'role' | 'test' | 'disconnect', request: () => Promise<{ data: ApiEnvelope<DiscordStatus> }>,
  success: string) {
  busy.value = kind
  try {
    const { data } = await request()
    show(data.data)
    $q.notify({ type: 'positive', message: t(success) })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
    // Un envio fallido deja el ultimo error en el estado: recargarlo para mostrarlo.
    await load()
  } finally {
    busy.value = null
  }
}

function saveRole() {
  const value = roleId.value.trim()
  if (value !== '' && !/^\d{1,20}$/.test(value)) return
  void run('role', () => api.put('/api/admin/discord/role', { roleId: value === '' ? null : value }),
    'discord.role.saved')
}

function sendTest() {
  void run('test', () => api.post('/api/admin/discord/test'), 'discord.testSent')
}

function confirmDisconnect() {
  $q.dialog({
    title: t('discord.disconnectTitle'),
    message: t('discord.disconnectText'),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('discord.disconnect') },
    persistent: true,
  }).onOk(() => {
    void run('disconnect', () => api.delete('/api/admin/discord'), 'discord.disconnected')
  })
}

onMounted(() => {
  showConnectResult()
  void load()
})
</script>
