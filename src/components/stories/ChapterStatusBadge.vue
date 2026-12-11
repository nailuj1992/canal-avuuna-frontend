<template>
  <q-badge :color="color" :text-color="status === 'SCHEDULED' ? 'dark' : 'white'" class="chapter-status">
    <q-icon :name="icon" size="14px" class="q-mr-xs" />
    {{ status === 'SCHEDULED' && publishAt ? t('stories.status.scheduledFor', { date: formatDateTime(publishAt) }) : t(`stories.status.${status}`) }}
  </q-badge>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatDateTime } from 'components/videos/format'
import type { ChapterStatus } from 'src/types/story'

const props = defineProps<{ status: ChapterStatus; publishAt: string | null }>()
const { t } = useI18n()

const color = computed(() => ({ DRAFT: 'grey-7', SCHEDULED: 'amber-6', PUBLISHED: 'positive' })[props.status])
const icon = computed(() => ({ DRAFT: 'edit_note', SCHEDULED: 'schedule', PUBLISHED: 'public' })[props.status])
</script>
