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

      <q-tabs v-model="tab" dense no-caps align="left" active-color="primary" indicator-color="primary" class="q-mb-md">
        <q-tab name="channels" icon="forum" :label="t('discord.tabs.channels')" />
        <q-tab name="messages" icon="edit_note" :label="t('discord.tabs.messages')" />
      </q-tabs>

      <div v-show="tab === 'channels'">
        <DiscordChannelCard
          v-for="purpose in DISCORD_PURPOSES"
          :key="purpose"
          :purpose="purpose"
          :channel="channelOf(purpose)"
          :configured="status.configured"
          :busy="busy?.purpose === purpose ? busy.action : null"
          @connect="connect(purpose)"
          @test="sendTest(TEST_KIND[purpose], purpose)"
          @disconnect="confirmDisconnect(purpose)"
        >
          <TwitchConnect v-if="purpose === 'LIVE' && twitch" :status="twitch" @update="twitch = $event" />
        </DiscordChannelCard>

        <div class="ca-card q-pa-lg">
          <div class="text-subtitle1 text-weight-bold q-mb-sm">{{ t('discord.how.title') }}</div>
          <ul class="q-my-none q-pl-md text-muted">
            <li v-for="step in HOW_STEPS" :key="step">{{ t(`discord.how.${step}`) }}</li>
          </ul>
        </div>
      </div>

      <div v-show="tab === 'messages'">
        <p class="text-muted">{{ t('discord.messages.intro') }}</p>
        <q-skeleton v-if="!templates" type="rect" height="240px" />
        <MessageTagsReference v-else :templates="templates" />
        <MessageTemplateEditor
          v-for="template in templates ?? []"
          :key="template.kind"
          :template="template"
          :channel-connected="!!channelOf(template.purpose)"
          :testing="testingKind === template.kind"
          @saved="replaceTemplate"
          @test="sendTest($event, template.purpose)"
        />
      </div>
    </template>
  </q-page>
</template>

<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { useRoute, useRouter } from 'vue-router'
import { api, API_BASE_URL } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import {
  DISCORD_CONNECT_ERRORS, DISCORD_PURPOSES, type DiscordChannel, type DiscordConnectError, type DiscordPurpose,
  type DiscordStatus, type MessageKind, type MessageTemplate, type TwitchStatus,
} from 'src/types/discord'
import DiscordChannelCard from 'components/discord/DiscordChannelCard.vue'
import MessageTagsReference from 'components/discord/MessageTagsReference.vue'
import MessageTemplateEditor from 'components/discord/MessageTemplateEditor.vue'
import TwitchConnect from 'components/discord/TwitchConnect.vue'

const HOW_STEPS = ['step1', 'step2', 'step3', 'step4'] as const
/** Mensaje de prueba del boton de cada canal. */
const TEST_KIND: Record<DiscordPurpose, MessageKind> = { CHAPTERS: 'CHAPTER', YOUTUBE: 'VIDEO', LIVE: 'LIVE' }

const { t } = useI18n()
const $q = useQuasar()
const route = useRoute()
const router = useRouter()
const status = ref<DiscordStatus | null>(null)
const templates = ref<MessageTemplate[] | null>(null)
const twitch = ref<TwitchStatus | null>(null)
const failed = ref(false)
const tab = ref<'channels' | 'messages'>('channels')
const busy = ref<{ purpose: DiscordPurpose; action: 'test' | 'disconnect' } | null>(null)
const testingKind = ref<MessageKind | null>(null)

function channelOf(purpose: DiscordPurpose): DiscordChannel | null {
  return status.value?.channels.find((c) => c.purpose === purpose) ?? null
}

async function loadStatus() {
  const { data } = await api.get<ApiEnvelope<DiscordStatus>>('/api/admin/discord')
  status.value = data.data
}

async function load() {
  failed.value = false
  try {
    const [, messages, live] = await Promise.all([
      loadStatus(),
      api.get<ApiEnvelope<MessageTemplate[]>>('/api/admin/discord/messages'),
      api.get<ApiEnvelope<TwitchStatus>>('/api/admin/twitch'),
    ])
    templates.value = messages.data.data
    twitch.value = live.data.data
  } catch {
    failed.value = true
  }
}

/** Navegacion de pagina completa: el back redirige a Discord y, al volver, a esta pagina con ?connected o ?error. */
function connect(purpose: DiscordPurpose) {
  window.location.assign(`${API_BASE_URL}/api/admin/discord/connect?purpose=${purpose}`)
}

/** Resultado de la vuelta desde Discord. Solo se muestran los codigos conocidos; luego se limpia la URL. */
function showConnectResult() {
  const { connected, error } = route.query
  if (typeof connected === 'string' && (DISCORD_PURPOSES as readonly string[]).includes(connected)) {
    $q.notify({
      type: 'positive',
      message: t('discord.connected', { channel: t(`discord.purposes.${connected}.title`) }),
    })
  } else if (typeof error === 'string' && (DISCORD_CONNECT_ERRORS as readonly string[]).includes(error)) {
    $q.notify({ type: 'negative', message: t(`discord.errors.${error as DiscordConnectError}`) })
  }
  if (connected !== undefined || error !== undefined) {
    void router.replace({ query: {} })
  }
}

async function sendTest(kind: MessageKind, purpose: DiscordPurpose) {
  busy.value = { purpose, action: 'test' }
  testingKind.value = kind
  try {
    const { data } = await api.post<ApiEnvelope<DiscordStatus>>(`/api/admin/discord/test/${kind}`)
    status.value = data.data
    $q.notify({ type: 'positive', message: t('discord.testSent') })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
    // Un envio fallido deja el ultimo error en el estado: recargarlo para mostrarlo.
    await loadStatus().catch(() => undefined)
  } finally {
    busy.value = null
    testingKind.value = null
  }
}

function confirmDisconnect(purpose: DiscordPurpose) {
  $q.dialog({
    title: t('discord.disconnectTitle'),
    message: t('discord.disconnectText', { channel: t(`discord.purposes.${purpose}.title`) }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('discord.disconnect') },
    persistent: true,
  }).onOk(() => {
    void disconnect(purpose)
  })
}

async function disconnect(purpose: DiscordPurpose) {
  busy.value = { purpose, action: 'disconnect' }
  try {
    const { data } = await api.delete<ApiEnvelope<DiscordStatus>>(`/api/admin/discord/${purpose}`)
    status.value = data.data
    $q.notify({ type: 'positive', message: t('discord.disconnected') })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    busy.value = null
  }
}

function replaceTemplate(saved: MessageTemplate) {
  templates.value = (templates.value ?? []).map((tpl) => (tpl.kind === saved.kind ? saved : tpl))
}

onMounted(() => {
  showConnectResult()
  void load()
})
</script>
