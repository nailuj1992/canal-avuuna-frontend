<template>
  <q-layout view="hHh Lpr lFf">
    <q-header class="app-header">
      <q-toolbar class="q-px-md">
        <q-btn flat round dense icon="menu" class="q-mr-xs" :aria-label="t('nav.menu')" @click="drawer = !drawer" />
        <BrandLink to="/admin" />
        <q-badge color="secondary" class="q-ml-sm" :label="t('nav.admin')" />
        <q-space />
        <ThemeToggle class="q-mr-sm" />
        <LanguageSwitcher class="q-mr-md" />
        <template v-if="admin.profile">
          <q-avatar size="32px" class="q-mr-sm">
            <img v-if="admin.profile.avatarUrl" :src="admin.profile.avatarUrl" alt="" />
            <q-icon v-else name="person" />
            <q-tooltip>{{ t('admin.signedInAs', { name: admin.profile.githubLogin }) }}</q-tooltip>
          </q-avatar>
        </template>
        <q-btn flat round dense icon="logout" :aria-label="t('admin.logout')" :loading="loggingOut" @click="onLogout">
          <q-tooltip>{{ t('admin.logout') }}</q-tooltip>
        </q-btn>
      </q-toolbar>
    </q-header>

    <q-drawer v-model="drawer" show-if-above bordered :width="240">
      <q-list padding>
        <q-item clickable to="/admin" exact>
          <q-item-section avatar><q-icon name="dashboard" /></q-item-section>
          <q-item-section>{{ t('admin.title') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/enlaces">
          <q-item-section avatar><q-icon name="link" /></q-item-section>
          <q-item-section>{{ t('admin.sections.links') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/youtube">
          <q-item-section avatar><q-icon name="smart_display" /></q-item-section>
          <q-item-section>{{ t('admin.sections.youtube') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/clips">
          <q-item-section avatar><q-icon :name="fabTwitch" /></q-item-section>
          <q-item-section>{{ t('admin.sections.clips') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/relatos">
          <q-item-section avatar><q-icon name="auto_stories" /></q-item-section>
          <q-item-section>{{ t('admin.sections.stories') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/discord">
          <q-item-section avatar><q-icon :name="fabDiscord" /></q-item-section>
          <q-item-section>{{ t('admin.sections.discord') }}</q-item-section>
        </q-item>
        <q-item clickable to="/admin/respaldos">
          <q-item-section avatar><q-icon name="inventory_2" /></q-item-section>
          <q-item-section>{{ t('admin.sections.backups') }}</q-item-section>
        </q-item>
        <q-separator spaced />
        <q-item clickable to="/">
          <q-item-section avatar><q-icon name="public" /></q-item-section>
          <q-item-section>{{ t('admin.viewSite') }}</q-item-section>
        </q-item>
      </q-list>
    </q-drawer>

    <q-page-container>
      <router-view />
      <ScrollTopButton />
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import ScrollTopButton from 'components/ScrollTopButton.vue'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRouter } from 'vue-router'
import { fabDiscord, fabTwitch } from '@quasar/extras/fontawesome-v6'
import BrandLink from 'components/BrandLink.vue'
import LanguageSwitcher from 'components/LanguageSwitcher.vue'
import ThemeToggle from 'components/ThemeToggle.vue'
import { useAdminStore } from 'stores/admin-store'

const { t } = useI18n()
const router = useRouter()
const admin = useAdminStore()
const drawer = ref(false)
const loggingOut = ref(false)

async function onLogout() {
  loggingOut.value = true
  try {
    await admin.logout()
  } catch {
    // aunque el back no responda, la sesion local ya se limpio (admin.logout usa finally)
  } finally {
    loggingOut.value = false
    void router.push({ name: 'admin-login' })
  }
}
</script>
