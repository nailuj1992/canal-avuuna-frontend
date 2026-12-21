<template>
  <q-page class="ca-page glossary-page">
    <q-btn flat dense no-caps icon="arrow_back" :label="t('stories.admin.allStories')" :to="{ name: 'admin-stories' }" />
    <div class="row items-center q-my-md q-col-gutter-sm">
      <div class="col-12 col-sm">
        <div class="text-overline text-gold">{{ t('adaptation.title') }}</div>
        <h1 class="text-h5 q-my-none">{{ t('adaptation.glossary.title') }}</h1>
        <p class="text-muted q-mt-sm q-mb-none">{{ t('adaptation.glossary.intro') }}</p>
      </div>
      <div class="col-auto">
        <q-btn unelevated no-caps color="primary" icon="add" :label="t('adaptation.glossary.add')" @click="openTerm(null)" />
      </div>
    </div>

    <q-banner v-if="failed" rounded class="bg-negative text-white q-mb-md" role="alert">
      {{ t('adaptation.loadError') }}
      <template #action><q-btn flat no-caps :label="t('common.retry')" @click="load" /></template>
    </q-banner>

    <q-table
      flat
      dense
      :rows="terms"
      :columns="columns"
      row-key="id"
      :loading="loading"
      :pagination="{ rowsPerPage: 0, sortBy: 'term' }"
      :no-data-label="t('adaptation.glossary.empty')"
      class="q-mb-lg"
    >
      <template #body-cell-active="props">
        <q-td :props="props">
          <q-icon :name="props.row.active ? 'check' : 'remove'" :color="props.row.active ? 'positive' : 'grey'" />
        </q-td>
      </template>
      <template #body-cell-actions="props">
        <q-td :props="props">
          <q-btn flat round dense icon="edit" :aria-label="t('common.edit')" @click="openTerm(props.row)" />
          <q-btn
            flat
            round
            dense
            icon="delete_outline"
            color="negative"
            :aria-label="t('common.delete')"
            @click="removeTerm(props.row)"
          />
        </q-td>
      </template>
    </q-table>

    <section class="ca-card q-pa-md">
      <h2 class="text-h6 q-mt-none">{{ t('adaptation.style.title') }}</h2>
      <q-form @submit="saveGuide">
        <div class="row q-col-gutter-md">
          <q-input
            v-for="field in STYLE_GUIDE_FIELDS"
            :key="field"
            v-model="guideForm[field]"
            class="col-12 col-md-6"
            outlined
            autogrow
            type="textarea"
            :maxlength="field === 'additionalRules' ? 4000 : 2000"
            :label="t(`adaptation.style.fields.${field}`)"
          />
        </div>
        <div class="row justify-end q-mt-md">
          <q-btn
            unelevated
            no-caps
            color="primary"
            icon="save"
            type="submit"
            :label="t('adaptation.style.save')"
            :loading="savingGuide"
            :disable="!guide"
          />
        </div>
      </q-form>
    </section>

    <q-dialog v-model="termDialog">
      <q-card style="width: 520px; max-width: 95vw">
        <q-form @submit="saveTerm">
          <q-card-section>
            <div class="text-h6">{{ termForm.id ? t('adaptation.glossary.edit') : t('adaptation.glossary.add') }}</div>
          </q-card-section>
          <q-card-section class="column q-gutter-sm">
            <q-input
              v-model="termForm.sourceTerm"
              outlined
              :maxlength="120"
              :label="t('adaptation.col.term')"
              :rules="[(v: string) => v.trim() !== '' || t('stories.admin.required')]"
            />
            <q-input
              v-model="termForm.targetTerm"
              outlined
              :maxlength="120"
              :label="t('adaptation.col.target')"
              :rules="[(v: string) => v.trim() !== '' || t('stories.admin.required')]"
            />
            <q-select
              v-model="termForm.treatment"
              outlined
              emit-value
              map-options
              :options="treatmentOptions"
              :label="t('adaptation.col.treatment')"
            />
            <q-input v-model="termForm.notes" outlined autogrow :maxlength="500" :label="t('adaptation.col.notes')" />
            <q-toggle v-model="termForm.active" :label="t('adaptation.col.active')" />
          </q-card-section>
          <q-card-actions align="right">
            <q-btn v-close-popup flat no-caps :label="t('common.cancel')" />
            <q-btn unelevated no-caps color="primary" type="submit" :label="t('common.save')" :loading="savingTerm" />
          </q-card-actions>
        </q-form>
      </q-card>
    </q-dialog>
  </q-page>
</template>

<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useQuasar } from 'quasar'
import type { QTableColumn } from 'quasar'
import { useI18n } from 'vue-i18n'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import {
  STYLE_GUIDE_FIELDS,
  type GlossaryTerm,
  type GlossaryTreatment,
  type StyleGuide,
  type StyleGuideField,
} from 'src/types/adaptation'

const LOCALE = 'en'
const TREATMENTS: GlossaryTreatment[] = ['KEEP', 'OFFICIAL', 'PROPER_NOUN', 'TRANSLATE']

const { t } = useI18n()
const $q = useQuasar()

const terms = ref<GlossaryTerm[]>([])
const guide = ref<StyleGuide | null>(null)
const loading = ref(true)
const failed = ref(false)
const savingGuide = ref(false)
const savingTerm = ref(false)
const termDialog = ref(false)
const guideForm = reactive<Record<StyleGuideField, string>>(
  Object.fromEntries(STYLE_GUIDE_FIELDS.map((f) => [f, ''])) as Record<StyleGuideField, string>,
)
const termForm = reactive({
  id: null as string | null,
  sourceTerm: '',
  targetTerm: '',
  treatment: 'OFFICIAL' as GlossaryTreatment,
  notes: '',
  active: true,
})

const treatmentOptions = computed(() =>
  TREATMENTS.map((value) => ({ value, label: t(`adaptation.glossary.treatment.${value}`) })),
)

const columns = computed<QTableColumn<GlossaryTerm>[]>(() => [
  { name: 'term', label: t('adaptation.col.term'), field: 'sourceTerm', align: 'left', sortable: true },
  { name: 'target', label: t('adaptation.col.target'), field: 'targetTerm', align: 'left', sortable: true },
  {
    name: 'treatment',
    label: t('adaptation.col.treatment'),
    field: (r) => t(`adaptation.glossary.treatment.${r.treatment}`),
    align: 'left',
  },
  { name: 'notes', label: t('adaptation.col.notes'), field: (r) => r.notes ?? '', align: 'left' },
  { name: 'active', label: t('adaptation.col.active'), field: 'active', align: 'center' },
  { name: 'actions', label: '', field: 'id', align: 'right' },
])

function applyGuide(g: StyleGuide) {
  guide.value = g
  for (const f of STYLE_GUIDE_FIELDS) guideForm[f] = g[f] ?? ''
}

async function load() {
  loading.value = true
  failed.value = false
  try {
    const [list, g] = await Promise.all([
      api.get<ApiEnvelope<GlossaryTerm[]>>('/api/admin/adaptation-glossary', { params: { locale: LOCALE } }),
      api.get<ApiEnvelope<StyleGuide>>(`/api/admin/adaptation-style-guides/${LOCALE}`),
    ])
    terms.value = list.data.data
    applyGuide(g.data.data)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

function openTerm(term: GlossaryTerm | null) {
  termForm.id = term?.id ?? null
  termForm.sourceTerm = term?.sourceTerm ?? ''
  termForm.targetTerm = term?.targetTerm ?? ''
  termForm.treatment = term?.treatment ?? 'OFFICIAL'
  termForm.notes = term?.notes ?? ''
  termForm.active = term?.active ?? true
  termDialog.value = true
}

async function saveTerm() {
  savingTerm.value = true
  const body = {
    locale: LOCALE,
    sourceTerm: termForm.sourceTerm.trim(),
    targetTerm: termForm.targetTerm.trim(),
    treatment: termForm.treatment,
    notes: termForm.notes.trim() || null,
    active: termForm.active,
  }
  try {
    if (termForm.id) await api.put(`/api/admin/adaptation-glossary/${encodeURIComponent(termForm.id)}`, body)
    else await api.post('/api/admin/adaptation-glossary', body)
    termDialog.value = false
    $q.notify({ type: 'positive', message: t('adaptation.glossary.saved'), timeout: 1500 })
    await load()
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
  } finally {
    savingTerm.value = false
  }
}

function removeTerm(term: GlossaryTerm) {
  $q.dialog({
    message: t('adaptation.glossary.deleteConfirm', { term: term.sourceTerm }),
    cancel: { flat: true, noCaps: true, label: t('common.cancel') },
    ok: { unelevated: true, noCaps: true, color: 'negative', label: t('common.delete') },
  }).onOk(async () => {
    try {
      await api.delete(`/api/admin/adaptation-glossary/${encodeURIComponent(term.id)}`)
      $q.notify({ type: 'positive', message: t('adaptation.glossary.deleted'), timeout: 1500 })
      await load()
    } catch (error) {
      $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
    }
  })
}

async function saveGuide() {
  if (!guide.value) return
  savingGuide.value = true
  const body: Record<string, string | number | null> = { version: guide.value.version }
  for (const f of STYLE_GUIDE_FIELDS) body[f] = guideForm[f].trim() || null
  try {
    const { data } = await api.put<ApiEnvelope<StyleGuide>>(`/api/admin/adaptation-style-guides/${LOCALE}`, body)
    applyGuide(data.data)
    $q.notify({ type: 'positive', message: t('adaptation.style.saved'), timeout: 1500 })
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error), timeout: 8000 })
    if ((error as { response?: { status?: number } }).response?.status === 409) await load()
  } finally {
    savingGuide.value = false
  }
}

onMounted(load)
</script>

<style lang="scss">
.glossary-page {
  max-width: 1100px;
}
</style>
