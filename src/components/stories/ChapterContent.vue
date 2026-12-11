<template>
  <editor-content :editor="editor" class="chapter-text" />
</template>

<script setup lang="ts">
import { onBeforeUnmount, watch } from 'vue'
import { EditorContent, useEditor } from '@tiptap/vue-3'
import type { JSONContent } from '@tiptap/core'
import { storyExtensions } from './extensions'

/** Texto de un capitulo en solo lectura: lo pinta el mismo esquema del editor, sin HTML crudo. */
const props = defineProps<{ content: JSONContent }>()

const editor = useEditor({ content: props.content, editable: false, extensions: storyExtensions() })

watch(
  () => props.content,
  (value) => editor.value?.commands.setContent(value, { emitUpdate: false }),
)

onBeforeUnmount(() => editor.value?.destroy())
</script>
