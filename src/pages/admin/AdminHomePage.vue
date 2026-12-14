<template>
  <q-page class="ca-page">
    <div v-if="admin.profile" class="row items-center q-gutter-md q-mb-lg">
      <q-avatar size="56px">
        <img v-if="admin.profile.avatarUrl" :src="admin.profile.avatarUrl" alt="" />
        <q-icon v-else name="person" />
      </q-avatar>
      <div>
        <h1 class="text-h5 q-my-none">{{ t('admin.welcome', { name: admin.profile.displayName }) }}</h1>
        <div class="text-muted">@{{ admin.profile.githubLogin }}</div>
      </div>
    </div>

    <p class="text-muted">{{ t('admin.welcomeText') }}</p>

    <div class="row q-col-gutter-md q-mt-sm">
      <div v-for="item in sections" :key="item.label" class="col-12 col-sm-4">
        <component
          :is="item.to ? 'router-link' : 'div'"
          :to="item.to"
          class="ca-card q-pa-lg"
          :class="{ 'ca-section-card': item.to }"
        >
          <q-icon :name="item.icon" size="28px" class="text-gold" />
          <div class="text-subtitle1 text-weight-bold q-mt-sm">{{ t(item.label) }}</div>
          <q-badge v-if="!item.to" color="secondary" class="q-mt-sm" :label="t('comingSoon.badge')" />
        </component>
      </div>
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { fabDiscord, fabTwitch } from '@quasar/extras/fontawesome-v6'
import { useAdminStore } from 'stores/admin-store'

const { t } = useI18n()
const admin = useAdminStore()

const sections: { label: string; icon: string; to?: string }[] = [
  { label: 'admin.sections.links', icon: 'link', to: '/admin/enlaces' },
  { label: 'admin.sections.stories', icon: 'auto_stories', to: '/admin/relatos' },
  { label: 'admin.sections.youtube', icon: 'smart_display', to: '/admin/youtube' },
  { label: 'admin.sections.clips', icon: fabTwitch, to: '/admin/clips' },
  { label: 'admin.sections.discord', icon: fabDiscord, to: '/admin/discord' },
  { label: 'admin.sections.backups', icon: 'inventory_2', to: '/admin/respaldos' },
]
</script>
