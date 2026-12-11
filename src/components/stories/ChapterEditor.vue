<template>
  <div class="chapter-editor ca-card">
    <div class="chapter-editor__toolbar" role="toolbar" :aria-label="t('stories.editor.toolbar')">
      <q-btn
        v-for="tool in tools"
        :key="tool.key"
        dense
        flat
        no-caps
        :icon="tool.icon"
        :label="tool.label"
        :color="tool.active() ? 'primary' : undefined"
        :class="{ 'chapter-editor__tool--active': tool.active() }"
        :disable="!editor"
        :aria-label="t(`stories.editor.${tool.key}`)"
        :aria-pressed="tool.active()"
        @click="tool.run()"
      >
        <q-tooltip>{{ t(`stories.editor.${tool.key}`) }}</q-tooltip>
      </q-btn>
      <q-btn
        dense
        flat
        icon="add_photo_alternate"
        :disable="!editor || uploading"
        :loading="uploading"
        :aria-label="t('stories.editor.image')"
        @click="fileInput?.click()"
      >
        <q-tooltip>{{ t('stories.editor.image') }}</q-tooltip>
      </q-btn>
      <input
        ref="fileInput"
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif"
        class="hidden"
        @change="onFile"
      />
      <q-space />
      <span class="text-caption text-muted q-px-sm">{{ t('stories.words', { n: words }, words) }}</span>
    </div>
    <!-- Con una imagen seleccionada: posicion, tamaño, descripcion y quitar. -->
    <div v-if="imageSelected" class="chapter-editor__toolbar chapter-editor__image-bar" role="toolbar" :aria-label="t('stories.editor.imageOptions')">
      <span class="text-caption text-muted q-px-sm">{{ t('stories.editor.imageOptions') }}</span>
      <q-btn
        v-for="option in alignOptions"
        :key="option.value"
        dense
        flat
        no-caps
        :icon="option.icon"
        :label="$q.screen.gt.sm ? t(`stories.editor.align.${option.value}`) : undefined"
        :color="imageAttrs.align === option.value ? 'primary' : undefined"
        :class="{ 'chapter-editor__tool--active': imageAttrs.align === option.value }"
        :aria-label="t(`stories.editor.align.${option.value}`)"
        :aria-pressed="imageAttrs.align === option.value"
        @click="setImage({ align: option.value, width: DEFAULT_WIDTH[option.value] })"
      >
        <q-tooltip>{{ t(`stories.editor.align.${option.value}`) }}</q-tooltip>
      </q-btn>
      <template v-if="imageAttrs.align !== 'full'">
        <q-separator vertical inset class="q-mx-xs" />
        <q-btn
          v-for="size in sizeOptions"
          :key="size.label"
          dense
          flat
          :label="size.label"
          :color="currentWidth === size.width ? 'primary' : undefined"
          :class="{ 'chapter-editor__tool--active': currentWidth === size.width }"
          :aria-label="t('stories.editor.size', { n: size.width })"
          @click="setImage({ width: size.width })"
        >
          <q-tooltip>{{ t('stories.editor.size', { n: size.width }) }}</q-tooltip>
        </q-btn>
      </template>
      <q-separator vertical inset class="q-mx-xs" />
      <q-btn dense flat no-caps icon="short_text" :label="t('stories.editor.alt')" @click="void editAlt()" />
      <q-btn
        dense
        flat
        icon="delete"
        color="negative"
        :aria-label="t('stories.editor.removeImage')"
        @click="chain().deleteSelection().run()"
      >
        <q-tooltip>{{ t('stories.editor.removeImage') }}</q-tooltip>
      </q-btn>
    </div>
    <q-separator />
    <editor-content :editor="editor" class="chapter-editor__body chapter-text" />
  </div>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useQuasar } from 'quasar'
import { useI18n } from 'vue-i18n'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import type { JSONContent } from '@tiptap/core'
import { api } from 'boot/axios'
import { apiErrorMessage } from 'src/composables/apiError'
import type { ApiEnvelope } from 'src/types/api'
import { storyExtensions } from './extensions'
import { DEFAULT_WIDTH, type ImageAlign } from './story-image'
import { countWords } from './story'

const props = defineProps<{ modelValue: JSONContent }>()
const emit = defineEmits<{ 'update:modelValue': [value: JSONContent] }>()
const { t } = useI18n()
const $q = useQuasar()
const words = ref(0)
const uploading = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)
const MAX_IMAGE_BYTES = 5 * 1024 * 1024

const editor = useEditor({
  content: props.modelValue,
  extensions: storyExtensions(t('stories.editor.placeholder')),
  onCreate: ({ editor: ed }) => {
    words.value = countWords(ed.getText({ blockSeparator: ' ' }))
  },
  onUpdate: ({ editor: ed }) => {
    words.value = countWords(ed.getText({ blockSeparator: ' ' }))
    emit('update:modelValue', ed.getJSON())
  },
})

// El contenido llega despues (al cargar el capitulo); si es el mismo que ya tiene, no lo vuelve a poner.
watch(
  () => props.modelValue,
  (value) => {
    const current = editor.value
    if (!current || current.isDestroyed) return
    if (JSON.stringify(value) !== JSON.stringify(current.getJSON())) {
      current.commands.setContent(value, { emitUpdate: false })
      words.value = countWords(current.getText({ blockSeparator: ' ' }))
    }
  },
)

const chain = () => editor.value!.chain().focus()
const is = (name: string, attrs?: Record<string, unknown>) => editor.value?.isActive(name, attrs) ?? false
const aligned = (align: string) => editor.value?.isActive({ textAlign: align }) ?? false

const tools = computed(() => [
  { key: 'bold', icon: 'format_bold', active: () => is('bold'), run: () => chain().toggleBold().run() },
  { key: 'italic', icon: 'format_italic', active: () => is('italic'), run: () => chain().toggleItalic().run() },
  {
    key: 'underline',
    icon: 'format_underlined',
    active: () => is('underline'),
    run: () => chain().toggleUnderline().run(),
  },
  {
    key: 'strike',
    icon: 'format_strikethrough',
    active: () => is('strike'),
    run: () => chain().toggleStrike().run(),
  },
  {
    key: 'h2',
    label: 'H2',
    active: () => is('heading', { level: 2 }),
    run: () => chain().toggleHeading({ level: 2 }).run(),
  },
  {
    key: 'h3',
    label: 'H3',
    active: () => is('heading', { level: 3 }),
    run: () => chain().toggleHeading({ level: 3 }).run(),
  },
  {
    key: 'quote',
    icon: 'format_quote',
    active: () => is('blockquote'),
    run: () => chain().toggleBlockquote().run(),
  },
  {
    key: 'bullets',
    icon: 'format_list_bulleted',
    active: () => is('bulletList'),
    run: () => chain().toggleBulletList().run(),
  },
  {
    key: 'numbers',
    icon: 'format_list_numbered',
    active: () => is('orderedList'),
    run: () => chain().toggleOrderedList().run(),
  },
  {
    key: 'alignLeft',
    icon: 'format_align_left',
    active: () => aligned('left'),
    run: () => chain().setTextAlign('left').run(),
  },
  {
    key: 'alignCenter',
    icon: 'format_align_center',
    active: () => aligned('center'),
    run: () => chain().setTextAlign('center').run(),
  },
  {
    key: 'alignJustify',
    icon: 'format_align_justify',
    active: () => aligned('justify'),
    run: () => chain().setTextAlign('justify').run(),
  },
  { key: 'divider', icon: 'horizontal_rule', active: () => false, run: () => chain().setHorizontalRule().run() },
  { key: 'undo', icon: 'undo', active: () => false, run: () => chain().undo().run() },
  { key: 'redo', icon: 'redo', active: () => false, run: () => chain().redo().run() },
])

// --- Imagenes ---

const imageSelected = computed(() => editor.value?.isActive('image') ?? false)
const imageAttrs = computed(() => editor.value?.getAttributes('image') ?? {})
const currentWidth = computed(
  () => (imageAttrs.value.width as number | null) ?? DEFAULT_WIDTH[(imageAttrs.value.align as ImageAlign) ?? 'center'],
)
const alignOptions: { value: ImageAlign; icon: string }[] = [
  { value: 'left', icon: 'align_horizontal_left' },
  { value: 'center', icon: 'align_horizontal_center' },
  { value: 'right', icon: 'align_horizontal_right' },
  { value: 'full', icon: 'width_full' },
]
const sizeOptions = [
  { label: 'S', width: 30 },
  { label: 'M', width: 45 },
  { label: 'L', width: 60 },
]

function setImage(attrs: Record<string, unknown>) {
  chain().updateAttributes('image', attrs).run()
}

/** Pide la descripcion; resuelve con el texto (o null si se deja vacia) y con undefined si se cancela. */
function promptAlt(initial: string | null): Promise<string | null | undefined> {
  return new Promise((resolve) => {
    $q.dialog({
      title: t('stories.editor.alt'),
      message: t('stories.editor.altHint'),
      prompt: { model: initial ?? '', type: 'text', maxlength: 300 },
      cancel: { flat: true, noCaps: true, label: t('common.cancel') },
      ok: { unelevated: true, noCaps: true, label: t('common.save') },
    })
      .onOk((alt: string) => resolve(alt.trim() || null))
      .onCancel(() => resolve(undefined))
  })
}

async function editAlt() {
  const alt = await promptAlt((imageAttrs.value.alt as string | null) ?? null)
  if (alt !== undefined) setImage({ alt })
}

/** Deja seleccionada la imagen con esa URL, para que aparezca su barra de opciones. */
function selectImage(src: string) {
  const ed = editor.value
  if (!ed) return
  let found: number | null = null
  ed.state.doc.descendants((node, pos) => {
    if (found === null && node.type.name === 'image' && node.attrs.src === src) found = pos
    return found === null
  })
  if (found !== null) ed.chain().focus().setNodeSelection(found).run()
}

async function onFile(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  if (file.size > MAX_IMAGE_BYTES) {
    $q.notify({ type: 'negative', message: t('stories.editor.imageTooLarge') })
    return
  }
  uploading.value = true
  try {
    const body = new FormData()
    body.append('file', file)
    const { data } = await api.post<ApiEnvelope<{ url: string }>>('/api/admin/images', body)
    const alt = await promptAlt(null)
    // Nueva imagen a la derecha: el texto que sigue la rodea. Se cambia con la barra de la imagen.
    chain()
      .insertContent({ type: 'image', attrs: { src: data.data.url, alt: alt ?? null, align: 'right', width: 40 } })
      .run()
    selectImage(data.data.url)
  } catch (error) {
    $q.notify({ type: 'negative', message: apiErrorMessage(error) })
  } finally {
    uploading.value = false
  }
}

onBeforeUnmount(() => editor.value?.destroy())
</script>

<style lang="scss">
.chapter-editor {
  overflow: hidden;

  &__toolbar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 2px;
    padding: 4px;
    position: sticky;
    top: 0;
    z-index: 1;
    background: var(--ca-card);
  }

  &__image-bar {
    top: 44px;
    border-top: 1px solid var(--ca-border);
    background: color-mix(in srgb, var(--ca-primary) 6%, var(--ca-card));
  }

  &__tool--active {
    background: color-mix(in srgb, var(--ca-primary) 14%, transparent);
  }

  &__body {
    min-height: 420px;
    padding: 24px clamp(16px, 4vw, 48px);
    cursor: text;

    .ProseMirror {
      outline: none;
      min-height: 380px;
    }

    p.is-editor-empty:first-child::before {
      content: attr(data-placeholder);
      float: left;
      color: var(--ca-muted);
      pointer-events: none;
      height: 0;
    }
  }
}
</style>
