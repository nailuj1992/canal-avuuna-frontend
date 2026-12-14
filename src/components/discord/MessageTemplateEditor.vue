<template>
  <div class="ca-card q-pa-lg q-mb-md">
    <div class="row items-center q-mb-sm">
      <div class="col">
        <div class="text-subtitle1 text-weight-bold">{{ t(`discord.kinds.${template.kind}.title`) }}</div>
        <div class="text-caption text-muted">
          {{ t(`discord.kinds.${template.kind}.text`) }} · {{ t(`discord.purposes.${template.purpose}.title`) }}
        </div>
      </div>
      <q-badge v-if="template.usesDefaultText" outline color="grey-7" :label="t('discord.messages.default')" />
    </div>

    <div class="row q-col-gutter-md">
      <div class="col-12 col-md-6">
        <q-input
          ref="textInput"
          v-model="text"
          type="textarea"
          outlined
          autogrow
          :maxlength="MESSAGE_TEXT_MAX"
          counter
          :label="t('discord.messages.text')"
          :error="!!textError"
          :error-message="textError ?? undefined"
          input-style="font-family: monospace; min-height: 96px"
        />
        <div class="q-mt-xs">
          <span class="text-caption text-muted q-mr-xs">{{ t('discord.messages.variables') }}</span>
          <q-chip
            v-for="variable in template.variables"
            :key="variable"
            dense
            clickable
            :color="variable === LINK && template.linkRequired ? 'primary' : undefined"
            :text-color="variable === LINK && template.linkRequired ? 'white' : undefined"
            @click="insert(variable)"
          >
            <span v-text="token(variable)" />
            <q-tooltip>{{ t(`discord.variables.${variable}`) }}</q-tooltip>
          </q-chip>
        </div>

        <div class="row q-col-gutter-sm q-mt-sm">
          <div class="col-12 col-sm-6">
            <q-select
              v-model="mention"
              outlined
              dense
              emit-value
              map-options
              :options="mentionOptions"
              :label="t('discord.messages.mention')"
            />
          </div>
          <div v-if="mention === 'ROLE'" class="col-12 col-sm-6">
            <q-input
              v-model="roleId"
              outlined
              dense
              inputmode="numeric"
              maxlength="20"
              :label="t('discord.messages.roleId')"
              :error="!roleValid"
              :error-message="t('discord.messages.roleInvalid')"
            >
              <template #append>
                <q-icon name="help_outline">
                  <q-tooltip max-width="260px">{{ t('discord.messages.roleHint') }}</q-tooltip>
                </q-icon>
              </template>
            </q-input>
          </div>
        </div>
        <div v-if="mention === 'EVERYONE' || mention === 'HERE'" class="text-caption text-warning q-mt-xs">
          <q-icon name="campaign" /> {{ t('discord.messages.everyoneWarning') }}
        </div>
      </div>

      <div class="col-12 col-md-6">
        <div class="text-caption text-muted q-mb-xs">{{ t('discord.messages.preview') }}</div>
        <div class="discord-preview">
          <div class="discord-preview__author">{{ t('discord.messages.previewAuthor') }}</div>
          <!-- eslint-disable-next-line vue/no-v-html -- previewHtml escapa todo el texto antes de dar formato -->
          <div class="discord-preview__text" v-html="previewHtml" />
          <LiveCardPreview v-if="template.kind === 'LIVE'" :sample="template.sample" class="q-mt-sm" />
        </div>
        <div v-if="template.kind === 'LIVE'" class="text-caption text-muted q-mt-xs">
          {{ t('discord.messages.liveCard') }}
        </div>
      </div>
    </div>

    <div class="row q-gutter-sm q-mt-md items-center">
      <q-btn unelevated no-caps color="primary" icon="save" :label="t('discord.messages.save')" :loading="busy === 'save'"
        :disable="!!busy || !dirty || !valid" @click="save" />
      <q-btn flat no-caps color="primary" icon="restart_alt" :label="t('discord.messages.reset')"
        :loading="busy === 'reset'" :disable="!!busy || (template.usesDefaultText && text === template.defaultText)"
        @click="reset" />
      <q-space />
      <q-btn outline no-caps color="primary" icon="send" :label="t('discord.messages.test')" :loading="busy === 'test'"
        :disable="!!busy || dirty || !channelConnected" @click="emit('test', template.kind)">
        <q-tooltip v-if="dirty || !channelConnected">
          {{ dirty ? t('discord.messages.saveFirst') : t('discord.messages.connectFirst') }}
        </q-tooltip>
      </q-btn>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'
import type { QInput } from 'quasar'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import LiveCardPreview from './LiveCardPreview.vue'
import type { ApiEnvelope } from 'src/types/api'
import {
  MESSAGE_TEXT_MAX, previewToHtml, renderPreview, unknownVariables, type Mention, type MessageKind, type MessageTemplate,
} from 'src/types/discord'

const LINK = 'enlace'

const props = defineProps<{
  template: MessageTemplate
  /** Hay canal conectado para este tipo (sin el, no hay donde enviar la prueba). */
  channelConnected: boolean
  /** La prueba la envia la pagina (actualiza el estado de los canales). */
  testing: boolean
}>()
const emit = defineEmits<{ saved: [template: MessageTemplate]; test: [kind: MessageKind] }>()
const { t } = useI18n()
const $q = useQuasar()

const text = ref('')
const mention = ref<Mention>('NONE')
const roleId = ref('')
const saving = ref<'save' | 'reset' | null>(null)
const textInput = ref<QInput | null>(null)
const busy = computed(() => saving.value ?? (props.testing ? 'test' : null))

function fill(template: MessageTemplate) {
  text.value = template.text
  mention.value = template.mention
  roleId.value = template.roleId ?? ''
}
watch(() => props.template, fill, { immediate: true })

const mentionOptions = computed(() => (['NONE', 'ROLE', 'EVERYONE', 'HERE'] as const)
  .map((value) => ({ value, label: t(`discord.mentions.${value}`) })))

const textError = computed(() => {
  const value = text.value.trim()
  if (value === '') return t('discord.messages.required')
  if (props.template.linkRequired && !value.includes(`{${LINK}}`)) return t('discord.messages.linkRequired')
  const unknown = unknownVariables(value, props.template.variables)
  if (unknown.length > 0) return t('discord.messages.unknownVariables', { names: unknown.map((v) => `{${v}}`).join(', ') })
  return null
})
const roleValid = computed(() => mention.value !== 'ROLE' || /^\d{1,20}$/.test(roleId.value.trim()))
const valid = computed(() => !textError.value && roleValid.value)
const dirty = computed(() => text.value.replace(/\r\n/g, '\n').trim() !== props.template.text
  || mention.value !== props.template.mention
  || (mention.value === 'ROLE' && roleId.value.trim() !== (props.template.roleId ?? '')))

const preview = computed(() => renderPreview(text.value, props.template.sample, mention.value,
  mention.value === 'ROLE' ? roleId.value.trim() : null))

function token(variable: string): string {
  return `{${variable}}`
}

const previewHtml = computed(() => previewToHtml(preview.value))

/** Inserta la variable donde esta el cursor. */
async function insert(variable: string) {
  const element = textInput.value?.getNativeElement() as HTMLTextAreaElement | undefined
  const inserted = token(variable)
  const start = element?.selectionStart ?? text.value.length
  const end = element?.selectionEnd ?? text.value.length
  text.value = text.value.slice(0, start) + inserted + text.value.slice(end)
  await nextTick()
  element?.focus()
  element?.setSelectionRange(start + inserted.length, start + inserted.length)
}

async function request(kind: 'save' | 'reset', call: () => Promise<{ data: ApiEnvelope<MessageTemplate> }>,
  success: string) {
  saving.value = kind
  try {
    const { data } = await call()
    emit('saved', data.data)
    $q.notify({ type: 'positive', message: t(success) })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    saving.value = null
  }
}

function save() {
  if (!valid.value) return
  void request('save', () => api.put(`/api/admin/discord/messages/${props.template.kind}`, {
    text: text.value,
    mention: mention.value,
    roleId: mention.value === 'ROLE' ? roleId.value.trim() : null,
  }), 'discord.messages.saved')
}

function reset() {
  void request('reset', () => api.delete(`/api/admin/discord/messages/${props.template.kind}/text`),
    'discord.messages.resetDone')
}
</script>

<style scoped lang="scss">
.discord-preview {
  background: #313338;
  color: #dbdee1;
  border-radius: 8px;
  padding: 12px 16px;
  min-height: 96px;
}

.discord-preview__author {
  color: #f2f3f5;
  font-weight: 600;
  margin-bottom: 4px;
}

.discord-preview__text :deep(.md-h) {
  display: inline-block;
  font-size: 1.25rem;
  font-weight: 700;
  color: #f2f3f5;
}

.discord-preview__text :deep(.md-spoiler) {
  background: #1e1f22;
  border-radius: 3px;
  padding: 0 2px;
}

.discord-preview__text :deep(.md-mention) {
  background: rgba(88, 101, 242, 0.3);
  color: #c9cdfb;
  border-radius: 3px;
  padding: 0 2px;
}

.discord-preview__text {
  white-space: pre-wrap;
  word-break: break-word;
  font-size: 0.95rem;
  line-height: 1.4;
}
</style>
