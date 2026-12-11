<template>
  <q-page class="flex flex-center q-pa-md">
    <div class="ca-card q-pa-xl text-center" style="max-width: 420px; width: 100%">
      <img src="/logo-320.webp" alt="" width="64" height="64" class="login-logo" />
      <h1 class="text-h5 q-mt-md q-mb-sm">{{ t('admin.login.title') }}</h1>
      <p class="text-muted">{{ t('admin.login.text') }}</p>

      <q-banner v-if="errorKey" rounded class="bg-negative text-white q-mb-md text-left" role="alert">
        <template #avatar><q-icon name="error_outline" /></template>
        {{ t(errorKey) }}
      </q-banner>

      <!-- Navegacion completa (no fetch): el login con GitHub es una cadena de redirecciones del back. -->
      <q-btn
        unelevated
        no-caps
        size="lg"
        color="primary"
        icon="login"
        class="full-width"
        :label="t('admin.login.button')"
        :href="githubLoginUrl"
      />
    </div>
  </q-page>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useRoute } from 'vue-router'
import { GITHUB_LOGIN_URL } from 'boot/axios'

const { t } = useI18n()
const route = useRoute()
const githubLoginUrl = GITHUB_LOGIN_URL

// El back vuelve aqui con ?error=not_allowed | oauth_failed. Solo se muestran codigos conocidos, nunca el texto
// de la URL.
const KNOWN_ERRORS = ['not_allowed', 'oauth_failed']
const errorKey = computed(() => {
  const error = route.query.error
  if (typeof error !== 'string' || error === '') return null
  return `admin.login.errors.${KNOWN_ERRORS.includes(error) ? error : 'unknown'}`
})
</script>

<style lang="scss">
.login-logo {
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--ca-gold);
}
</style>
