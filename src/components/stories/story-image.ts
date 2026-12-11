import { Node } from '@tiptap/core'

export type ImageAlign = 'left' | 'right' | 'center' | 'full'

/** Ancho por defecto (% del texto): a un lado deja sitio al texto; centrada, algo mas grande. */
export const DEFAULT_WIDTH: Record<ImageAlign, number> = { left: 40, right: 40, center: 60, full: 100 }

/**
 * Imagen de un capitulo. A la izquierda o derecha "flota" y el texto la rodea; centrada o a todo el ancho va sola. En
 * pantallas pequeñas siempre ocupa el ancho completo (ver .story-image en app.scss). Las imagenes solo entran
 * subiendolas desde el editor: al pegar HTML de fuera se descartan, y el back solo acepta URLs de nuestro almacenamiento.
 */
export const StoryImage = Node.create({
  name: 'image',
  group: 'block',
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      src: { default: null, rendered: false },
      alt: { default: null, rendered: false },
      align: { default: 'center', rendered: false },
      width: { default: null, rendered: false },
    }
  },

  // Solo las figuras del propio editor (copiar y pegar dentro del capitulo), no <img> de otras paginas.
  parseHTML() {
    return [
      {
        tag: 'figure.story-image',
        getAttrs: (element) => {
          const img = (element as HTMLElement).querySelector('img')
          if (!img) return false
          const align = (element as HTMLElement).dataset.align as ImageAlign | undefined
          const width = Number((element as HTMLElement).dataset.width)
          return {
            src: img.getAttribute('src'),
            alt: img.getAttribute('alt') || null,
            align: align && align in DEFAULT_WIDTH ? align : 'center',
            width: Number.isFinite(width) && width >= 20 && width <= 100 ? width : null,
          }
        },
      },
    ]
  },

  renderHTML({ node }) {
    const align = (node.attrs.align as ImageAlign) ?? 'center'
    const width = align === 'full' ? 100 : ((node.attrs.width as number | null) ?? DEFAULT_WIDTH[align])
    return [
      'figure',
      {
        class: `story-image story-image--${align}`,
        'data-align': align,
        'data-width': String(width),
        style: `--story-image-width: ${width}%`,
      },
      ['img', { src: node.attrs.src, alt: node.attrs.alt ?? '', loading: 'lazy', decoding: 'async' }],
    ]
  },
})
