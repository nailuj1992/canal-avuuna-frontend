import StarterKit from '@tiptap/starter-kit'
import TextAlign from '@tiptap/extension-text-align'
import Placeholder from '@tiptap/extension-placeholder'
import Typography from '@tiptap/extension-typography'
import type { Extensions } from '@tiptap/core'
import { StoryImage } from './story-image'

/**
 * Esquema de los capitulos, igual en el editor y en la lectura publica. El back (TiptapDocument) solo acepta estos
 * nodos y marcas: si se agrega uno aqui, hay que agregarlo alla. Sin enlaces ni codigo a proposito; las imagenes son
 * solo las subidas a nuestro almacenamiento (StoryImage).
 */
export function storyExtensions(placeholder?: string): Extensions {
  const extensions: Extensions = [
    StarterKit.configure({
      heading: { levels: [2, 3] },
      code: false,
      codeBlock: false,
      link: false,
    }),
    TextAlign.configure({ types: ['heading', 'paragraph'], alignments: ['left', 'center', 'right', 'justify'] }),
    StoryImage,
  ]
  if (placeholder) {
    // Solo al escribir (el editor pasa placeholder): "--" se vuelve raya (—) para los dialogos, las comillas dobles
    // se vuelven latinas («»), "..." se vuelve "…". No crea nodos nuevos: el back no necesita cambios.
    extensions.push(
      Placeholder.configure({ placeholder }),
      Typography.configure({ openDoubleQuote: '«', closeDoubleQuote: '»' }),
    )
  }
  return extensions
}
