<template>
  <q-dialog ref="dialogRef" persistent @hide="onDialogHide">
    <q-card class="q-dialog-plugin" style="width: 520px; max-width: 95vw">
      <q-form @submit="submit">
        <q-card-section>
          <div class="text-h6">{{ link ? t('links.admin.editTitle') : t('links.admin.newTitle') }}</div>
        </q-card-section>

        <q-card-section class="q-gutter-md">
          <q-select
            v-model="form.platform"
            :options="platformOptions"
            emit-value
            map-options
            outlined
            :label="t('links.admin.platform')"
            @update:model-value="onPlatformChange"
          >
            <template #option="scope">
              <q-item v-bind="scope.itemProps">
                <q-item-section avatar><PlatformIcon :platform="scope.opt.value" size="28px" /></q-item-section>
                <q-item-section>{{ scope.opt.label }}</q-item-section>
              </q-item>
            </template>
          </q-select>
          <q-input
            v-model="form.label"
            outlined
            :label="t('links.admin.label')"
            :maxlength="60"
            counter
            :rules="[(v: string) => v.trim() !== '' || t('links.admin.required')]"
          />
          <q-input
            v-model="form.url"
            outlined
            type="url"
            inputmode="url"
            :label="t('links.admin.url')"
            :placeholder="PLATFORMS[form.platform].example"
            :maxlength="500"
            :rules="[(v: string) => isHttpsUrl(v) || t('links.admin.httpsOnly')]"
          />
          <q-input
            v-model="form.description"
            outlined
            :label="t('links.admin.description')"
            :hint="t('links.admin.descriptionHint')"
            :maxlength="160"
            counter
          />
          <q-toggle v-model="form.visible" :label="t('links.admin.visible')" />
        </q-card-section>

        <q-card-actions align="right">
          <q-btn flat no-caps :label="t('common.cancel')" :disable="saving" @click="onDialogCancel" />
          <q-btn unelevated no-caps color="primary" type="submit" :label="t('common.save')" :loading="saving" />
        </q-card-actions>
      </q-form>
    </q-card>
  </q-dialog>
</template>

<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useDialogPluginComponent, useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import type { AdminLink, LinkInput, Platform } from 'src/types/link'
import PlatformIcon from './PlatformIcon.vue'
import { isHttpsUrl, PLATFORM_ORDER, PLATFORMS } from './platforms'

const props = defineProps<{ link?: AdminLink | null }>()
defineEmits([...useDialogPluginComponent.emits])

const { dialogRef, onDialogHide, onDialogOK, onDialogCancel } = useDialogPluginComponent()
const { t } = useI18n()
const $q = useQuasar()
const saving = ref(false)

const form = reactive<LinkInput>({
  platform: props.link?.platform ?? 'YOUTUBE',
  label: props.link?.label ?? PLATFORMS.YOUTUBE.name,
  url: props.link?.url ?? '',
  description: props.link?.description ?? '',
  visible: props.link?.visible ?? true,
})

const platformOptions = computed(() =>
  PLATFORM_ORDER.map((value) => ({ value, label: PLATFORMS[value].name || t('links.admin.otherPlatform') })),
)

// Al cambiar de plataforma, el nombre sigue a la plataforma solo si aun era el nombre por defecto de la anterior.
let previousPlatform: Platform = form.platform
function onPlatformChange(platform: Platform) {
  if (form.label.trim() === '' || form.label === PLATFORMS[previousPlatform].name) {
    form.label = PLATFORMS[platform].name
  }
  previousPlatform = platform
}

async function submit() {
  saving.value = true
  const body: LinkInput = {
    ...form,
    label: form.label.trim(),
    url: form.url.trim(),
    description: form.description?.trim() || null,
  }
  try {
    const { data } = props.link
      ? await api.put<ApiEnvelope<AdminLink>>(`/api/admin/links/${props.link.id}`, body)
      : await api.post<ApiEnvelope<AdminLink>>('/api/admin/links', body)
    onDialogOK(data.data)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    saving.value = false
  }
}
</script>
