<template>
  <div class="diff-block" :class="[`diff-block--${block.kind}`, block.level ? `diff-block--h${block.level}` : '']">
    <span v-if="prefix" class="diff-block__container text-muted">{{ prefix }}</span>
    <template v-if="block.kind === 'image'">
      <figure class="diff-block__image">
        <img v-if="src" :src="src" :alt="block.image?.alt ?? ''" loading="lazy" decoding="async" />
        <figcaption class="text-caption text-muted">
          {{ t('diff.image') }}<template v-if="block.image?.alt"> · {{ block.image.alt }}</template>
          · {{ block.image?.align ?? 'center' }}<template v-if="block.image?.width"> · {{ block.image.width }}%</template>
        </figcaption>
      </figure>
    </template>
    <span v-else-if="block.kind === 'rule'" class="diff-block__rule" :aria-label="t('diff.rule')">* * *</span>
    <template v-else>
      <span
        v-for="(seg, i) in segments"
        :key="i"
        :class="segmentClass(seg)"
        >{{ seg.text === '\n' ? '↵\n' : seg.text }}</span
      ><span v-if="segments.length === 0" class="text-muted">{{ t('diff.emptyParagraph') }}</span>
    </template>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { DiffBlock, Segment } from 'src/diff/tiptap-diff'

/** Un bloque del diff: texto con sus marcas y, si es un bloque modificado, sus palabras añadidas o borradas. */
const props = defineProps<{
  block: DiffBlock
  segments?: Segment[] | undefined
  imageSrc?: ((src: string) => string) | undefined
}>()
const { t } = useI18n()

const segments = computed<Segment[]>(
  () => props.segments ?? props.block.runs.map((r) => ({ ...r, op: 'equal' as const })),
)
const src = computed(() => {
  const value = props.block.image?.src ?? ''
  return props.imageSrc ? props.imageSrc(value) : value
})
/** Contenedor (cita, lista) como prefijo discreto: el diff es plano pero no pierde la estructura. */
const prefix = computed(() => {
  const marks = props.block.container.map((c) => (c === 'blockquote' ? '›' : c === 'orderedList' ? '1.' : '•'))
  const heading = props.block.kind === 'heading' ? '#'.repeat(props.block.level ?? 2) : ''
  return [...marks, heading].filter(Boolean).join(' ')
})

function segmentClass(seg: Segment) {
  return [
    seg.op !== 'equal' ? `diff-seg--${seg.op}` : '',
    ...seg.marks.map((m) => `diff-mark--${m}`),
  ]
}
</script>
