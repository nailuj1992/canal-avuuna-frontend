<template>
  <!-- Boton claro/oscuro: muestra el icono del modo al que se cambiaria. -->
  <q-btn
    flat
    round
    dense
    :icon="$q.dark.isActive ? 'light_mode' : 'dark_mode'"
    :aria-label="$q.dark.isActive ? t('theme.toLight') : t('theme.toDark')"
    @click="toggleTheme"
  >
    <q-tooltip>{{ $q.dark.isActive ? t('theme.toLight') : t('theme.toDark') }}</q-tooltip>
  </q-btn>
</template>

<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { toggleTheme } from 'src/theme/theme'

const { t } = useI18n()
</script>
