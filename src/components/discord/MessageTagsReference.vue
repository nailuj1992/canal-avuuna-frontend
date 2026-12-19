<template>
  <div class="ca-card q-pa-lg q-mb-md">
    <div class="text-subtitle1 text-weight-bold">{{ t('discord.reference.title') }}</div>
    <p class="text-muted q-mb-md">{{ t('discord.reference.intro') }}</p>

    <div class="row q-col-gutter-md">
      <div v-for="group in groups" :key="group.purpose" class="col-12 col-md-4">
        <div class="reference-group">
          <div class="row items-center q-mb-xs no-wrap">
            <q-icon :name="group.icon" :style="{ color: group.color }" size="20px" class="q-mr-sm" />
            <div class="text-weight-bold">{{ t(`discord.reference.groups.${group.purpose}.title`) }}</div>
          </div>
          <div class="text-caption text-muted q-mb-sm">{{ t(`discord.reference.groups.${group.purpose}.kinds`) }}</div>
          <q-list dense separator>
            <q-item v-for="variable in group.variables" :key="variable.name" class="q-px-none">
              <q-item-section>
                <q-item-label>
                  <code class="reference-tag" role="button" tabindex="0" :title="t('discord.reference.copy')"
                    @click="copy(variable.tag)" @keydown.enter="copy(variable.tag)">{{ variable.tag }}</code>
                  <q-badge v-if="variable.name === LINK && group.linkRequired" color="primary" class="q-ml-xs"
                    :label="t('discord.reference.required')" />
                </q-item-label>
                <q-item-label caption>{{ variable.label }}</q-item-label>
                <q-item-label caption class="ellipsis">
                  {{ t('discord.reference.example') }} <span class="text-italic">{{ variable.example }}</span>
                </q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </div>
      </div>
    </div>

    <div class="row q-col-gutter-md q-mt-sm">
      <div class="col-12 col-md-6">
        <div class="reference-group">
          <div class="text-weight-bold q-mb-xs">{{ t('discord.reference.mentions.title') }}</div>
          <div class="text-caption text-muted q-mb-sm">{{ t('discord.reference.mentions.intro') }}</div>
          <q-list dense separator>
            <q-item v-for="mention in MENTIONS" :key="mention.value" class="q-px-none">
              <q-item-section>
                <q-item-label>
                  <code class="reference-tag reference-tag--static">{{ mention.tag ?? t('discord.mentions.NONE') }}</code>
                </q-item-label>
                <q-item-label caption>{{ t(`discord.reference.mentions.${mention.value}`) }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </div>
      </div>
      <div class="col-12 col-md-6">
        <div class="reference-group">
          <div class="text-weight-bold q-mb-xs">{{ t('discord.reference.format.title') }}</div>
          <div class="text-caption text-muted q-mb-sm">{{ t('discord.reference.format.intro') }}</div>
          <q-list dense separator>
            <q-item v-for="format in FORMATS" :key="format.key" class="q-px-none">
              <q-item-section>
                <q-item-label><code class="reference-tag reference-tag--static">{{ format.tag }}</code></q-item-label>
                <q-item-label caption>{{ t(`discord.reference.format.${format.key}`) }}</q-item-label>
              </q-item-section>
            </q-item>
          </q-list>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { copyToClipboard, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { fabTwitch, fabYoutube } from '@quasar/extras/fontawesome-v6'
import { DISCORD_PURPOSES, type DiscordPurpose, type MessageTemplate } from 'src/types/discord'

const LINK = 'enlace'
const VISUALS: Record<DiscordPurpose, { icon: string; color: string }> = {
  CHAPTERS: { icon: 'menu_book', color: 'var(--q-primary)' },
  YOUTUBE: { icon: fabYoutube, color: '#ff0033' },
  LIVE: { icon: fabTwitch, color: '#9146ff' },
}
/** Se eligen en "Mencionar a" de cada mensaje; escritas en el texto no notifican. */
const MENTIONS = [
  { value: 'EVERYONE', tag: '@everyone' },
  { value: 'HERE', tag: '@here' },
  { value: 'ROLE', tag: '@rol' },
  { value: 'NONE', tag: null },
] as const
const FORMATS = [
  { key: 'bold', tag: '**texto**' },
  { key: 'italic', tag: '*texto*' },
  { key: 'heading', tag: '## Título' },
  { key: 'strike', tag: '~~texto~~' },
  { key: 'spoiler', tag: '||texto||' },
] as const

const props = defineProps<{ templates: MessageTemplate[] }>()
const { t, te } = useI18n()
const $q = useQuasar()

/** Variables de cada canal (union de las de sus tipos de aviso), con un valor de ejemplo. */
const groups = computed(() => DISCORD_PURPOSES.map((purpose) => {
  const variables: { name: string; tag: string; label: string; example: string }[] = []
  for (const template of props.templates.filter((tpl) => tpl.purpose === purpose)) {
    for (const name of template.variables) {
      if (!variables.some((v) => v.name === name)) {
        // Una variable puede significar algo distinto en cada canal ({titulo}: video o directo).
        const specific = `discord.reference.vars.${purpose}.${name}`
        const label = te(specific) ? t(specific) : t(`discord.variables.${name}`)
        variables.push({ name, tag: `{${name}}`, label, example: (template.sample[name] ?? '').replace(/\n/g, ', ') })
      }
    }
  }
  const linkRequired = props.templates.some((tpl) => tpl.purpose === purpose && tpl.linkRequired)
  return { purpose, ...VISUALS[purpose], variables, linkRequired }
}))

async function copy(tag: string) {
  try {
    await copyToClipboard(tag)
    $q.notify({ type: 'positive', message: t('discord.reference.copied', { tag }), timeout: 1200 })
  } catch {
    // Sin permiso de portapapeles: no pasa nada, el texto se ve en pantalla.
  }
}
</script>

<style scoped lang="scss">
.reference-group {
  height: 100%;
  border: 1px solid rgba(128, 128, 128, 0.25);
  border-radius: 8px;
  padding: 12px 16px;
}

.reference-tag {
  cursor: pointer;
  padding: 1px 6px;
  border-radius: 4px;
  background: rgba(128, 128, 128, 0.18);
  font-size: 0.9rem;
}

.reference-tag--static {
  cursor: default;
}
</style>
