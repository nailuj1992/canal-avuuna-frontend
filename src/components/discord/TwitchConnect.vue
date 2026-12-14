<template>
  <div class="q-mt-md">
    <q-separator class="q-mb-md" />
    <div class="text-subtitle2 q-mb-sm">
      <q-icon :name="fabTwitch" style="color: #9146ff" /> {{ t('discord.twitch.title') }}
    </div>

    <q-banner v-if="!status.configured" rounded dense class="bg-orange-1 text-orange-10 q-mb-sm">
      <template #avatar><q-icon name="key_off" /></template>
      <i18n-t keypath="discord.twitch.notConfigured" tag="span">
        <template #vars><code>TWITCH_CLIENT_ID</code> / <code>TWITCH_CLIENT_SECRET</code></template>
      </i18n-t>
    </q-banner>

    <div v-if="status.connected && !editing" class="row items-center q-col-gutter-sm">
      <div class="col-12 col-sm">
        <a :href="status.channelUrl ?? undefined" target="_blank" rel="noopener noreferrer" class="text-weight-medium">
          twitch.tv/{{ status.login }}
        </a>
        <q-chip dense square :color="state.color" text-color="white" :icon="state.icon" class="q-ml-sm">
          {{ state.label }}
        </q-chip>
        <div v-if="status.lastAnnouncedAt" class="text-caption text-muted">
          {{ t('discord.twitch.lastAnnounced', { date: formatDateTime(status.lastAnnouncedAt) }) }}
        </div>
        <div v-if="!status.active" class="text-caption text-negative">{{ t('discord.twitch.failedHint') }}</div>
      </div>
      <div class="col-12 col-sm-auto row q-gutter-xs">
      <q-btn flat dense no-caps icon="refresh" :label="t('discord.twitch.refresh')" :disable="!!busy" @click="refresh" />
      <q-btn flat dense no-caps color="primary" icon="edit" :label="t('discord.twitch.change')" :disable="!!busy"
        @click="startEditing" />
      <q-btn flat dense no-caps color="negative" icon="link_off" :label="t('discord.twitch.disconnect')"
        :loading="busy === 'disconnect'" :disable="!!busy" @click="confirmDisconnect" />
      </div>
    </div>

    <q-form v-else class="row items-start q-col-gutter-sm" @submit.prevent="connect">
      <div class="col-12 col-sm">
        <q-input
          v-model="login"
          outlined
          dense
          maxlength="25"
          autocomplete="off"
          prefix="twitch.tv/"
          :label="t('discord.twitch.login')"
          :hint="t('discord.twitch.hint')"
          :disable="!status.configured"
          :rules="[(v: string) => LOGIN.test(v.trim()) || t('discord.twitch.invalid')]"
        />
      </div>
      <div class="col-12 col-sm-auto row q-gutter-sm">
        <q-btn type="submit" unelevated no-caps color="primary" :label="t('discord.twitch.connect')"
          :loading="busy === 'connect'" :disable="!status.configured || !!busy" />
        <q-btn v-if="editing" flat no-caps :label="t('common.cancel')" :disable="!!busy" @click="editing = false" />
      </div>
    </q-form>

    <div v-if="status.configured" class="row q-mt-sm">
      <q-select
        :model-value="delay"
        class="col-12 col-sm-6"
        outlined
        dense
        emit-value
        map-options
        options-dense
        :options="delayOptions"
        :label="t('discord.twitch.delay')"
        :hint="t('discord.twitch.delayHint')"
        :loading="busy === 'delay'"
        :disable="!!busy"
        @update:model-value="saveDelay"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { fabTwitch } from '@quasar/extras/fontawesome-v6'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import { TWITCH_ANNOUNCE_DELAYS, TWITCH_ENABLED, TWITCH_PENDING, type TwitchStatus } from 'src/types/discord'
import { formatDateTime } from 'components/videos/format'

/** Nombres de usuario de Twitch. */
const LOGIN = /^[a-zA-Z0-9_]{3,25}$/

const props = defineProps<{ status: TwitchStatus }>()
const emit = defineEmits<{ update: [status: TwitchStatus] }>()
const { t } = useI18n()
const $q = useQuasar()
const login = ref('')
const editing = ref(false)
const busy = ref<'connect' | 'disconnect' | 'refresh' | 'delay' | null>(null)

const state = computed(() => {
  if (props.status.status === TWITCH_ENABLED) {
    return { label: t('discord.twitch.states.enabled'), color: 'positive', icon: 'check_circle' }
  }
  if (props.status.status === TWITCH_PENDING) {
    return { label: t('discord.twitch.states.pending'), color: 'warning', icon: 'hourglass_top' }
  }
  return { label: t('discord.twitch.states.failed'), color: 'negative', icon: 'error_outline' }
})

function delayLabel(seconds: number): string {
  if (seconds === 0) return t('discord.twitch.delayNone')
  if (seconds % 60 === 0) return t('discord.twitch.delayMinutes', { n: seconds / 60 }, seconds / 60)
  return t('discord.twitch.delaySeconds', { n: seconds })
}

/** La guardada (60 s si el back aun no la envia). */
const delay = computed(() => props.status.announceDelaySeconds ?? 60)

/** Las de siempre, mas la guardada si no es una de ellas. */
const delayOptions = computed(() => {
  const values = new Set([...TWITCH_ANNOUNCE_DELAYS, delay.value])
  return [...values].sort((a, b) => a - b).map((value) => ({ value, label: delayLabel(value) }))
})

function saveDelay(seconds: number) {
  if (seconds === delay.value) return
  void run('delay', () => api.patch('/api/admin/twitch', { announceDelaySeconds: seconds }),
    'discord.twitch.delaySaved', false)
}

function startEditing() {
  login.value = props.status.login ?? ''
  editing.value = true
}

async function run(kind: 'connect' | 'disconnect' | 'refresh' | 'delay',
  request: () => Promise<{ data: ApiEnvelope<TwitchStatus> }>, success: string | null, closeEditor = true) {
  busy.value = kind
  try {
    const { data } = await request()
    emit('update', data.data)
    if (closeEditor) editing.value = false
    if (success) $q.notify({ type: 'positive', message: t(success) })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    busy.value = null
  }
}

function connect() {
  const value = login.value.trim()
  if (!LOGIN.test(value)) return
  void run('connect', () => api.put(`/api/admin/twitch/${encodeURIComponent(value)}`), 'discord.twitch.connected')
}

function refresh() {
  void run('refresh', () => api.get('/api/admin/twitch'), null)
}

function confirmDisconnect() {
  $q.dialog({
    title: t('discord.twitch.disconnectTitle'),
    message: t('discord.twitch.disconnectText'),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('discord.twitch.disconnect') },
    persistent: true,
  }).onOk(() => {
    void run('disconnect', () => api.delete('/api/admin/twitch'), 'discord.twitch.disconnected')
  })
}
</script>
